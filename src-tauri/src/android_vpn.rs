//! The VPN service owns the Android tunnel. Only the child inherits a duplicate.
use jni::{
    objects::{JClass, JString, JValue},
    sys::{jboolean, jint},
    JNIEnv,
};
use std::os::fd::{AsRawFd, BorrowedFd, OwnedFd};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::oneshot;

use crate::{ipc::AppState, paths::AppPaths};

pub static APP: OnceLock<AppHandle> = OnceLock::new();
pub(crate) static STATE: OnceLock<AppState> = OnceLock::new();
static TUN: Mutex<Option<Arc<OwnedFd>>> = Mutex::new(None);
static ACTIVE: AtomicBool = AtomicBool::new(false);
static REQUEST: Mutex<Option<oneshot::Sender<bool>>> = Mutex::new(None);

// The service and Tauri can race on a cold start. Open the database and
// manager once, and leave initialization retryable after an I/O error.
pub(crate) fn shared_state(paths: AppPaths) -> Result<&'static AppState, String> {
    static INIT: Mutex<()> = Mutex::new(());
    let _guard = INIT.lock().map_err(|_| "VPN initialization failed")?;
    if let Some(state) = STATE.get() {
        return Ok(state);
    }
    let state = crate::open_state(paths)?;
    Ok(STATE.get_or_init(|| state))
}

#[no_mangle]
pub extern "system" fn Java_party_mihomo_app_VpnBridge_initializeBackend(
    mut env: JNIEnv,
    _: JClass,
    data_dir: JString,
) -> jboolean {
    let Ok(path) = env.get_string(&data_dir) else {
        return 0;
    };
    let path = std::path::PathBuf::from(String::from(path));
    if !path.is_absolute() {
        return 0;
    }
    shared_state(AppPaths::resolve(None, Some(path))).is_ok() as u8
}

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
    STATE.get().is_some() as u8
}

#[no_mangle]
pub extern "system" fn Java_party_mihomo_app_VpnBridge_healthy(_: JNIEnv, _: JClass) -> jboolean {
    let Some(state) = STATE.get() else {
        return 0;
    };
    if !active() {
        return 0;
    }
    // Defer the check while a configuration reload or restart owns the core.
    let Ok(_lock) = state.mihomo.lifecycle.try_lock() else {
        return 1;
    };
    tauri::async_runtime::block_on(state.mihomo.wait_for_tunnel(Duration::from_secs(4))) as u8
}

// Called on the service's serial worker, never the UI thread.
#[no_mangle]
pub extern "system" fn Java_party_mihomo_app_VpnBridge_setTunnel(
    mut env: JNIEnv,
    _: JClass,
    raw_fd: jint,
) -> jboolean {
    let Some(state) = STATE.get() else {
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
    let m = &state.mihomo;
    tauri::async_runtime::block_on(async {
        let _lock = m.lifecycle.lock().await;
        ACTIVE.store(false, Ordering::Release);
        *TUN.lock().unwrap() = next;
        // With no UI there is no proxy-only session to restore on disconnect.
        if raw_fd < 0 && APP.get().is_none() {
            m.stop().await;
            return 1;
        }
        let mut ok = m.start_locked(APP.get()).await.is_ok();
        if raw_fd >= 0 {
            ok = ok && m.wait_for_tunnel(Duration::from_secs(16)).await;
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
                if let Some(app) = APP.get() {
                    let _ = m.start_locked(Some(app)).await;
                } else {
                    m.stop().await;
                }
            }
            ACTIVE.store(ok, Ordering::Release);
        }
        if let Some(app) = APP.get() {
            let _ = app.emit("controledMihomoConfigUpdated", ());
        }
        ok as u8
    })
}
