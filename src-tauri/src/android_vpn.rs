//! The VPN service owns the Android tunnel. Only the child inherits a duplicate.
use jni::{
    objects::{JClass, JValue},
    sys::{jboolean, jint},
    JNIEnv,
};
use std::os::fd::{AsRawFd, BorrowedFd, OwnedFd};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::oneshot;

pub static APP: OnceLock<AppHandle> = OnceLock::new();
static TUN: Mutex<Option<Arc<OwnedFd>>> = Mutex::new(None);
static ACTIVE: AtomicBool = AtomicBool::new(false);
static REQUEST: Mutex<Option<oneshot::Sender<bool>>> = Mutex::new(None);

pub fn active() -> bool {
    ACTIVE.load(Ordering::Acquire)
}
pub fn fd() -> Option<Arc<OwnedFd>> {
    TUN.lock().unwrap().clone()
}

pub fn inherit(cmd: &mut tokio::process::Command) {
    if let Some(tun) = fd() {
        // SAFETY: after fork, change only the child's copy of the VPN fd.
        // The Arc keeps the descriptor valid until spawn returns.
        unsafe {
            cmd.pre_exec(move || {
                if libc::fcntl(tun.as_raw_fd(), libc::F_SETFD, 0) == -1 {
                    return Err(std::io::Error::last_os_error());
                }
                Ok(())
            });
        }
    }
}

fn complete(ok: bool) {
    if let Some(tx) = REQUEST.lock().unwrap().take() {
        let _ = tx.send(ok);
    }
}

pub async fn request(app: &AppHandle, enable: bool) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or("No Android activity")?;
    let (tx, rx) = oneshot::channel();
    {
        let mut current = REQUEST.lock().unwrap();
        if current.is_some() {
            return Err("VPN request in progress".into());
        }
        *current = Some(tx);
    }
    if window
        .with_webview(move |view| {
            view.jni_handle().exec(move |env, activity, _| {
                if env
                    .call_method(
                        activity,
                        "requestVpn",
                        "(Z)V",
                        &[JValue::Bool(enable as u8)],
                    )
                    .is_err()
                {
                    let _ = env.exception_clear();
                    complete(false);
                }
            });
        })
        .is_err()
    {
        complete(false);
    }
    match tokio::time::timeout(Duration::from_secs(120), rx).await {
        Ok(Ok(true)) => Ok(()),
        Ok(_) => Err("VPN request declined or tunnel unavailable".into()),
        Err(_) => {
            complete(false);
            Err("VPN approval timed out".into())
        }
    }
}

#[no_mangle]
pub extern "system" fn Java_party_mihomo_app_VpnBridge_completeRequest(
    _: JNIEnv,
    _: JClass,
    ok: jboolean,
) {
    complete(ok != 0);
}

#[no_mangle]
pub extern "system" fn Java_party_mihomo_app_VpnBridge_ready(_: JNIEnv, _: JClass) -> jboolean {
    APP.get().is_some() as u8
}

#[no_mangle]
pub extern "system" fn Java_party_mihomo_app_VpnBridge_healthy(_: JNIEnv, _: JClass) -> jboolean {
    let Some(app) = APP.get() else {
        return 0;
    };
    let state = app.state::<crate::ipc::AppState>();
    if !active() {
        return 0;
    }
    // Defer the check while a configuration reload or restart owns the core.
    let Ok(_lock) = state.mihomo.lifecycle.try_lock() else {
        return 1;
    };
    tauri::async_runtime::block_on(state.mihomo.tunnel_running()) as u8
}

// Called on the service's serial worker, never the UI thread.
#[no_mangle]
pub extern "system" fn Java_party_mihomo_app_VpnBridge_setTunnel(
    mut env: JNIEnv,
    _: JClass,
    raw_fd: jint,
) -> jboolean {
    let Some(app) = APP.get() else {
        return 0;
    };
    let next = if raw_fd >= 0 {
        // SAFETY: the service holds its ParcelFileDescriptor across this call.
        let raw = unsafe { BorrowedFd::borrow_raw(raw_fd) };
        let Ok(copy) = raw.try_clone_to_owned() else {
            return 0;
        };
        Some(Arc::new(copy))
    } else {
        None
    };
    let state = app.state::<crate::ipc::AppState>();
    let m = &state.mihomo;
    tauri::async_runtime::block_on(async {
        let _lock = m.lifecycle.lock().await;
        ACTIVE.store(false, Ordering::Release);
        *TUN.lock().unwrap() = next;
        let mut ok = m.start_locked(app.clone()).await.is_ok();
        if raw_fd >= 0 {
            ok = ok && m.tunnel_running().await;
            if !ok {
                // Preserve the TUN-specific failure before the proxy-only restart truncates the log.
                let log = std::fs::read_to_string(state.paths.data_dir.join("logs/tauri-core.log"))
                    .unwrap_or_default();
                let detail = log
                    .lines()
                    .rev()
                    .find(|line| line.contains("Start TUN listening error"))
                    .unwrap_or("No active TUN listener after startup");
                if let (Ok(tag), Ok(msg)) = (
                    env.new_string("NeoVPN"),
                    env.new_string(detail.chars().take(350).collect::<String>()),
                ) {
                    let _ = env.call_static_method(
                        "android/util/Log",
                        "e",
                        "(Ljava/lang/String;Ljava/lang/String;)I",
                        &[JValue::Object(&tag), JValue::Object(&msg)],
                    );
                }
                TUN.lock().unwrap().take();
                let _ = m.start_locked(app.clone()).await;
            }
            ACTIVE.store(ok, Ordering::Release);
        }
        let _ = app.emit("controledMihomoConfigUpdated", ());
        ok as u8
    })
}
