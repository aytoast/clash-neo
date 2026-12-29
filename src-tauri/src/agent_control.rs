use std::sync::Arc;

use serde_json::{json, Value};
use tauri::AppHandle;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

use crate::config::{
    atomic_write_str, get_app_config, get_mihomo_config, get_override_config, get_profile_config,
    patch_app_config, patch_mihomo_config,
};
use crate::mihomo::{random_hex, MihomoManager};
use crate::paths::AppPaths;
use crate::profiles::add_profile_item;

pub async fn start_agent_control(
    app: AppHandle,
    paths: AppPaths,
    mihomo: Arc<MihomoManager>,
) -> Result<(), String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("Failed to bind agent-control port: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read agent-control addr: {e}"))?
        .port();
    let token = random_hex(32);

    let meta = json!({
        "pid": std::process::id(),
        "app": "clash-neo",
        "version": env!("CARGO_PKG_VERSION"),
        "port": port,
        "baseUrl": format!("http://127.0.0.1:{port}"),
        "token": token,
        "dataDir": paths.data_dir.to_string_lossy(),
        "startedAt": chrono::Utc::now().to_rfc3339(),
        "endpoints": [
            "GET /state",
            "GET /sources",
            "POST /sources",
            "GET /proxies",
            "PUT /proxies/select",
            "POST /core/reload",
            "POST /invoke"
        ]
    });
    let _ = atomic_write_str(
        &paths.agent_control_path(),
        &serde_json::to_string_pretty(&meta).unwrap_or_default(),
    );

    tokio::spawn(async move {
        loop {
            let Ok((stream, _)) = listener.accept().await else {
                break;
            };
            let app_c = app.clone();
            let paths_c = paths.clone();
            let mihomo_c = mihomo.clone();
            let tok_c = token.clone();
            tokio::spawn(async move {
                let _ = handle_conn(stream, app_c, paths_c, mihomo_c, tok_c).await;
            });
        }
    });
    Ok(())
}

async fn handle_conn(
    mut stream: TcpStream,
    app: AppHandle,
    paths: AppPaths,
    mihomo: Arc<MihomoManager>,
    expected_token: String,
) -> Result<(), String> {
    let mut buf = vec![0u8; 64 * 1024];
    let n = stream.read(&mut buf).await.map_err(|e| e.to_string())?;
    if n == 0 {
        return Ok(());
    }
    let raw = String::from_utf8_lossy(&buf[..n]);
    let mut parts = raw.splitn(2, "\r\n\r\n");
    let head = parts.next().unwrap_or("");
    let body_str = parts.next().unwrap_or("");

    let mut lines = head.lines();
    let request_line = lines.next().unwrap_or("");
    let mut rl_parts = request_line.split_whitespace();
    let method = rl_parts.next().unwrap_or("GET");
    let full_path = rl_parts.next().unwrap_or("/");
    let path = full_path.split('?').next().unwrap_or("/");

    let mut auth_ok = false;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("authorization")
                && v.trim() == format!("Bearer {expected_token}")
            {
                auth_ok = true;
                break;
            }
        }
    }
    if !auth_ok {
        return write_http(&mut stream, 401, &json!({ "error": "Unauthorized" })).await;
    }

    let body: Value = if body_str.trim().is_empty() {
        Value::Null
    } else {
        serde_json::from_str(body_str).unwrap_or(Value::Null)
    };

    let result: Result<Value, String> = match (method, path) {
        ("GET", "/state") => {
            let groups = mihomo.groups(false).await.unwrap_or_else(|_| json!([]));
            Ok(json!({
                "app": "clash-neo",
                "version": env!("CARGO_PKG_VERSION"),
                "dataDir": paths.data_dir.to_string_lossy(),
                "appConfig": get_app_config(&paths),
                "mihomoConfig": get_mihomo_config(&paths),
                "profileConfig": get_profile_config(&paths),
                "overrideConfig": get_override_config(&paths),
                "groups": groups
            }))
        }
        ("GET", "/sources") => Ok(get_profile_config(&paths)),
        ("POST", "/sources") => add_profile_item(&paths, &app, &mihomo, body).await,
        ("GET", "/proxies") => mihomo.groups(false).await,
        ("PUT", "/proxies/select") => {
            let group = body.get("group").and_then(|v| v.as_str()).unwrap_or("");
            let proxy = body.get("proxy").and_then(|v| v.as_str()).unwrap_or("");
            mihomo.change_proxy(&app, group, proxy).await
        }
        ("PATCH", "/config/app") => patch_app_config(&paths, body).and_then(|next| {
            mihomo.apply_traffic_config(&next)?;
            Ok(next)
        }),
        ("PATCH", "/config/mihomo") => {
            let next = patch_mihomo_config(&paths, body)?;
            let _ = mihomo.hot_reload(&app).await;
            Ok(next)
        }
        ("POST", "/core/reload") => mihomo.hot_reload(&app).await.map(|_| json!({ "ok": true })),
        _ => Err(format!("Unsupported route: {method} {path}")),
    };

    match result {
        Ok(val) => write_http(&mut stream, 200, &val).await,
        Err(err) => write_http(&mut stream, 400, &json!({ "error": err })).await,
    }
}

async fn write_http(stream: &mut TcpStream, status: u16, body: &Value) -> Result<(), String> {
    let payload = serde_json::to_string(body).unwrap_or_else(|_| "{}".to_string());
    let reason = if status == 200 {
        "OK"
    } else if status == 401 {
        "Unauthorized"
    } else {
        "Bad Request"
    };
    let resp = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        payload.len(),
        payload
    );
    stream
        .write_all(resp.as_bytes())
        .await
        .map_err(|e| e.to_string())
}
