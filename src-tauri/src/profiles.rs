use std::fs;
use std::sync::Arc;
use std::time::Duration;

use reqwest::{Client, Proxy};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

use crate::config::{atomic_write_str, get_mihomo_config, get_profile_config, set_profile_config};
use crate::mihomo::MihomoManager;
use crate::paths::AppPaths;

fn build_http_client(mixed_port: Option<u16>) -> Client {
    let mut builder = Client::builder().timeout(Duration::from_secs(20));
    if let Some(port) = mixed_port.filter(|p| *p > 0) {
        if let Ok(proxy) = Proxy::all(format!("http://127.0.0.1:{port}")) {
            builder = builder.proxy(proxy);
        }
    } else {
        builder = builder.no_proxy();
    }
    builder.build().unwrap_or_else(|_| Client::new())
}

fn subscription_error(error: reqwest::Error) -> String {
    // URLs can contain subscription credentials, including in the path.
    if error.is_timeout() {
        "Subscription request timed out. Check your connection and retry.".into()
    } else if error.is_connect() {
        "Could not connect to the subscription server. Check the address and connection.".into()
    } else if error.is_builder() {
        "Invalid subscription URL or request settings.".into()
    } else {
        "Subscription download failed. Check the subscription link and retry.".into()
    }
}

pub async fn fetch_remote_text(
    paths: &AppPaths,
    url: &str,
    use_proxy: bool,
    user_agent: Option<&str>,
) -> Result<(String, reqwest::header::HeaderMap), String> {
    let mixed_port = get_mihomo_config(paths)
        .get("mixed-port")
        .and_then(|v| v.as_u64())
        .and_then(|p| u16::try_from(p).ok());

    let ua = user_agent
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("clash-neo/2.1.0 (clash.meta)");

    let primary_client = if use_proxy {
        build_http_client(mixed_port)
    } else {
        build_http_client(None)
    };

    let resp = match primary_client
        .get(url)
        .header("User-Agent", ua)
        .send()
        .await
    {
        Ok(r) => r,
        Err(_) if use_proxy => build_http_client(None)
            .get(url)
            .header("User-Agent", ua)
            .send()
            .await
            .map_err(subscription_error)?,
        Err(e) => return Err(subscription_error(e)),
    };

    if !resp.status().is_success() {
        return Err(format!("Subscription request returned {}", resp.status()));
    }
    let headers = resp.headers().clone();
    let text = resp.text().await.map_err(subscription_error)?;
    Ok((text, headers))
}

// Editing settings must leave the last successful download and its metadata intact.
pub fn update_profile_item(paths: &AppPaths, mut item: Value) -> Result<(), String> {
    let mut config = get_profile_config(paths);
    let id = item
        .get("id")
        .and_then(Value::as_str)
        .filter(|id| !id.is_empty())
        .ok_or("Missing profile ID")?;
    let current = config["items"]
        .as_array_mut()
        .and_then(|items| {
            items
                .iter_mut()
                .find(|entry| entry["id"].as_str() == Some(id))
        })
        .ok_or("Profile not found")?;
    if item["type"] == "local" {
        if let Some(file) = item["file"].as_str() {
            if file.trim().is_empty() {
                return Err("The selected profile file is empty".into());
            }
            atomic_write_str(&paths.profile_file_path(id), file)?;
        }
    }
    let fields = item.as_object_mut().ok_or("Invalid profile")?;
    fields.remove("file");
    for key in [
        "updated",
        "home",
        "extra",
        "sourceBase",
        "sourceHash",
        "sourceNodeKey",
        "sourceNodeNames",
        "sourceNodeSticky",
        "sourceNodeDeduplicate",
    ] {
        if let Some(value) = current.get(key) {
            fields.insert(key.into(), value.clone());
        } else {
            fields.remove(key);
        }
    }
    *current = item;
    set_profile_config(paths, &config)
}

pub async fn add_profile_item(
    paths: &AppPaths,
    app: &AppHandle,
    mihomo: &Arc<MihomoManager>,
    mut item: Value,
) -> Result<Value, String> {
    let id = item
        .get("id")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("{:x}", chrono::Utc::now().timestamp_millis()));

    let kind = item
        .get("type")
        .and_then(|v| v.as_str())
        .unwrap_or("remote")
        .to_string();

    if kind == "remote" {
        let url = item
            .get("url")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "Remote profile requires url".to_string())?
            .to_string();
        let use_proxy = item
            .get("useProxy")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let ua = item
            .get("userAgent")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let (content, headers) = fetch_remote_text(paths, &url, use_proxy, ua.as_deref()).await?;

        if let Some(obj) = item.as_object_mut() {
            if let Some(subinfo) = headers
                .get("subscription-userinfo")
                .and_then(|v| v.to_str().ok())
            {
                obj.insert("extra".to_string(), parse_subinfo(subinfo));
            }
            if let Some(home) = headers
                .get("profile-web-page-url")
                .and_then(|v| v.to_str().ok())
            {
                obj.entry("home".to_string())
                    .or_insert_with(|| Value::String(home.to_string()));
            }
        }
        atomic_write_str(&paths.profile_file_path(&id), &content)?;
    } else {
        let content = item
            .get("file")
            .and_then(|v| v.as_str())
            .filter(|s| !s.trim().is_empty())
            .ok_or("A local profile requires a non-empty file")?
            .to_string();
        atomic_write_str(&paths.profile_file_path(&id), &content)?;
    }

    if let Some(obj) = item.as_object_mut() {
        obj.insert("id".to_string(), Value::String(id.clone()));
        obj.entry("name".to_string()).or_insert_with(|| {
            Value::String(if kind == "remote" {
                "Remote Profile".to_string()
            } else {
                "Local Profile".to_string()
            })
        });
        obj.insert(
            "updated".to_string(),
            json!(chrono::Utc::now().timestamp_millis()),
        );
        obj.remove("file");
    }

    let mut cfg = get_profile_config(paths);
    if let Some(cfg_obj) = cfg.as_object_mut() {
        let items = cfg_obj
            .entry("items".to_string())
            .or_insert_with(|| Value::Array(Vec::new()));
        if let Some(arr) = items.as_array_mut() {
            if let Some(idx) = arr
                .iter()
                .position(|x| x.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
            {
                arr[idx] = item.clone();
            } else {
                arr.push(item.clone());
            }
        }
        let has_current = cfg_obj
            .get("current")
            .and_then(|v| v.as_str())
            .is_some_and(|s| !s.is_empty() && s != "local" && s != "simple-mode");
        if !has_current {
            cfg_obj.insert("current".to_string(), Value::String(id.clone()));
        }
    }
    set_profile_config(paths, &cfg)?;
    let _ = app.emit("profileConfigUpdated", json!(null));
    let _ = mihomo.hot_reload(app).await;
    Ok(item)
}

pub async fn change_current_profile(
    paths: &AppPaths,
    app: &AppHandle,
    mihomo: &Arc<MihomoManager>,
    id: &str,
) -> Result<(), String> {
    let mut cfg = get_profile_config(paths);
    if let Some(obj) = cfg.as_object_mut() {
        obj.insert("current".to_string(), Value::String(id.to_string()));
    }
    set_profile_config(paths, &cfg)?;
    let _ = app.emit("profileConfigUpdated", json!(null));
    mihomo.hot_reload(app).await
}

pub async fn remove_profile_item(
    paths: &AppPaths,
    app: &AppHandle,
    mihomo: &Arc<MihomoManager>,
    id: &str,
) -> Result<(), String> {
    let mut cfg = get_profile_config(paths);
    if let Some(obj) = cfg.as_object_mut() {
        if let Some(arr) = obj.get_mut("items").and_then(|v| v.as_array_mut()) {
            arr.retain(|x| x.get("id").and_then(|v| v.as_str()) != Some(id));
        }
        if obj.get("current").and_then(|v| v.as_str()) == Some(id) {
            let next = obj
                .get("items")
                .and_then(|v| v.as_array())
                .and_then(|arr| {
                    arr.iter().find_map(|x| {
                        x.get("id")
                            .and_then(|v| v.as_str())
                            .filter(|s| !s.is_empty() && *s != "local" && *s != "simple-mode")
                    })
                })
                .map(|s| Value::String(s.to_string()))
                .unwrap_or(Value::Null);
            obj.insert("current".to_string(), next);
        }
    }
    set_profile_config(paths, &cfg)?;
    let _ = fs::remove_file(paths.profile_file_path(id));
    let _ = app.emit("profileConfigUpdated", json!(null));
    let _ = mihomo.hot_reload(app).await;
    Ok(())
}

pub async fn fetch_ip_info(paths: &AppPaths, url: &str, direct: bool) -> Result<Value, String> {
    let mixed_port = if direct {
        None
    } else {
        get_mihomo_config(paths)
            .get("mixed-port")
            .and_then(|v| v.as_u64())
            .and_then(|p| u16::try_from(p).ok())
    };

    let client = build_http_client(mixed_port);
    let resp = match client.get(url).send().await {
        Ok(r) => r,
        Err(_) => build_http_client(None)
            .get(url)
            .send()
            .await
            .map_err(|e| format!("fetchIPInfo failed: {e}"))?,
    };
    resp.json::<Value>()
        .await
        .map_err(|e| format!("Invalid IP info JSON: {e}"))
}

pub async fn measure_latency(url: &str) -> Result<Value, String> {
    let client = Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(5))
        .build()
        .unwrap_or_else(|_| Client::new());
    let start = std::time::Instant::now();
    match client.head(url).send().await {
        Ok(_) => Ok(json!(start.elapsed().as_millis() as u64)),
        Err(_) => Ok(Value::Null),
    }
}

fn parse_subinfo(raw: &str) -> Value {
    let mut map = serde_json::Map::new();
    for part in raw.split(';') {
        let mut kv = part.trim().splitn(2, '=');
        if let (Some(k), Some(v)) = (kv.next(), kv.next()) {
            if let Ok(num) = v.trim().parse::<u64>() {
                map.insert(k.trim().to_string(), json!(num));
            }
        }
    }
    Value::Object(map)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profile_edits_preserve_saved_content_and_download_metadata() {
        let root =
            std::env::temp_dir().join(format!("clash-neo-profile-{}", rand::random::<u64>()));
        let paths = AppPaths {
            data_dir: root.clone(),
            resource_dir: root.join("res"),
        };
        paths.ensure_dirs().unwrap();
        set_profile_config(
            &paths,
            &json!({"current":"r","items":[
                {"id":"r","type":"remote","updated":30,"extra":{"total":42}},
                {"id":"l","type":"local"}
            ]}),
        )
        .unwrap();
        for id in ["r", "l"] {
            atomic_write_str(&paths.profile_file_path(id), "proxies: []").unwrap();
        }
        update_profile_item(&paths, json!({"id":"r","type":"remote","name":"New","url":"https://offline.invalid","updated":0})).unwrap();
        update_profile_item(&paths, json!({"id":"l","type":"local","name":"Local"})).unwrap();
        for id in ["r", "l"] {
            assert_eq!(
                fs::read_to_string(paths.profile_file_path(id)).unwrap(),
                "proxies: []"
            );
        }
        let cfg = get_profile_config(&paths);
        assert_eq!(cfg["current"], "r");
        assert_eq!(cfg["items"][0]["name"], "New");
        assert_eq!(cfg["items"][0]["updated"], 30);
        assert_eq!(cfg["items"][0]["extra"]["total"], 42);
        assert!(update_profile_item(&paths, json!({"id":"missing","type":"local"})).is_err());
        assert!(update_profile_item(&paths, json!({"id":"l","type":"local","file":" "})).is_err());
        assert_eq!(get_profile_config(&paths), cfg);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn subscription_errors_exclude_request_urls() {
        let error = Client::new()
            .get("https://example.invalid/private?token=secret")
            .header("User-Agent", "invalid\nheader")
            .build()
            .unwrap_err();
        let message = subscription_error(error);
        assert!(!message.contains("example.invalid"));
        assert!(!message.contains("secret"));
    }
}
