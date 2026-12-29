//! Android owns scheduled checks and installation, even with no active WebView.
use jni::{
    objects::{JClass, JString},
    sys::jint,
    JNIEnv,
};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::{LazyLock, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tokio::sync::oneshot;

type Reply = oneshot::Sender<Result<Value, String>>;
static PENDING: LazyLock<Mutex<HashMap<i32, Reply>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
static NEXT_ID: AtomicI32 = AtomicI32::new(1);

pub fn configure(app: &AppHandle, config: &Value, core: &Value) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let enabled = config["autoCheckUpdate"].as_bool().unwrap_or(true);
    let silent = config["silentUpdate"].as_bool().unwrap_or(true);
    let port = core["mixed-port"]
        .as_u64()
        .filter(|p| *p <= 65535)
        .unwrap_or(0) as i32;
    let _ = window.with_webview(move |view| {
        view.jni_handle().exec(move |env, activity, _| {
            if env
                .call_method(
                    activity,
                    "configureUpdates",
                    "(ZZI)V",
                    &[(enabled as u8).into(), (silent as u8).into(), port.into()],
                )
                .is_err()
            {
                let _ = env.exception_clear();
            }
        });
    });
}

fn finish(id: i32, result: Result<Value, String>) {
    if let Some(tx) = PENDING.lock().unwrap().remove(&id) {
        let _ = tx.send(result);
    }
}

struct Pending(i32);
impl Drop for Pending {
    fn drop(&mut self) {
        PENDING.lock().unwrap().remove(&self.0);
    }
}

pub async fn request(app: &AppHandle, version: &str) -> Result<Value, String> {
    let window = app
        .get_webview_window("main")
        .ok_or("Android window is unavailable")?;
    let version = version.to_owned();
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let (tx, rx) = oneshot::channel();
    let _pending = Pending(id);
    PENDING.lock().unwrap().insert(id, tx);
    window
        .with_webview(move |view| {
            view.jni_handle().exec(move |env, activity, _| {
                let result = env.new_string(version).and_then(|value| {
                    env.call_method(
                        activity,
                        "requestAppUpdate",
                        "(ILjava/lang/String;)V",
                        &[id.into(), (&value).into()],
                    )
                });
                if result.is_err() {
                    let _ = env.exception_clear();
                    finish(id, Err("Cannot start Android updater".into()));
                }
            });
        })
        .map_err(|e| e.to_string())?;
    tokio::time::timeout(Duration::from_secs(300), rx)
        .await
        .map_err(|_| "Update request timed out".to_string())?
        .map_err(|_| "Update request cancelled".to_string())?
}

#[no_mangle]
pub extern "system" fn Java_party_mihomo_app_VpnBridge_completeUpdate(
    mut env: JNIEnv,
    _: JClass,
    id: jint,
    data: JString,
) {
    let result = (|| {
        let json: String = env.get_string(&data).map_err(|e| e.to_string())?.into();
        let mut response: Value = serde_json::from_str(&json).map_err(|e| e.to_string())?;
        if let Some(message) = response["error"].as_str() {
            return Err(message.to_string());
        }
        Ok(response["result"].take())
    })();
    finish(id, result);
}

pub fn permission(app: &AppHandle) -> Result<Value, String> {
    let window = app
        .get_webview_window("main")
        .ok_or("Android window unavailable")?;
    window
        .with_webview(move |view| {
            view.jni_handle().exec(move |env, activity, _| {
                if env
                    .call_method(activity, "manageUpdatePermission", "()V", &[])
                    .is_err()
                {
                    let _ = env.exception_clear();
                }
            });
        })
        .map_err(|e| e.to_string())?;
    Ok(Value::Null)
}
