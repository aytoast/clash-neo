use serde_json::{json, Value};
use std::collections::HashSet;

fn selected_node(groups: &Value, mode: &str) -> String {
    if mode == "direct" {
        return "DIRECT".into();
    }
    let mut name = if mode == "global" { "GLOBAL" } else { "Proxy" };
    let mut seen = HashSet::new();
    while seen.insert(name) {
        match groups[name]["now"].as_str() {
            Some(next) if !next.is_empty() => name = next,
            _ if !groups[name].is_null() || matches!(name, "DIRECT" | "REJECT") => {
                return name.chars().filter(|c| !c.is_control()).take(96).collect()
            }
            _ => break,
        }
    }
    "Unavailable".into()
}

fn speed(bytes: u64) -> String {
    let mut scaled = bytes as f64;
    for unit in ["B/s", "KB/s", "MB/s", "GB/s", "TB/s"] {
        if scaled < 1024.0 || unit == "TB/s" {
            return if unit == "B/s" {
                format!("{bytes} {unit}")
            } else {
                format!("{scaled:.1} {unit}")
            };
        }
        scaled /= 1024.0;
    }
    unreachable!()
}

fn valid_id(id: &str) -> bool {
    id.strip_prefix("neo-cli-").is_some_and(|s| {
        !s.is_empty()
            && s.len() <= 48
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    })
}

fn validate(patch: &Value) -> Result<(), String> {
    let obj = patch.as_object().ok_or("Expected object")?;
    if obj.is_empty() || obj.keys().any(|key| key != "+rules" && key != "hosts") {
        return Err("Only +rules and hosts are supported".into());
    }
    if let Some(r) = obj.get("+rules") {
        let rules = r.as_array().ok_or("Expected a rule list")?;
        if rules.is_empty() || rules.len() > 250 {
            return Err("Expected 1-250 rules".into());
        }
        for (index, value) in rules.iter().enumerate() {
            let rule = value.as_str().ok_or("Expected a rule")?;
            let parts: Vec<_> = rule.split(',').collect();
            if let ["MATCH", target] = parts.as_slice() {
                if index + 1 != rules.len()
                    || target.trim().is_empty()
                    || rule.chars().any(char::is_control)
                {
                    return Err("Expected a final MATCH with a target".into());
                }
                continue;
            }
            if !matches!(parts.len(), 3 | 4)
                || !matches!(
                    parts[0],
                    "PROCESS-NAME"
                        | "DOMAIN"
                        | "DOMAIN-SUFFIX"
                        | "DOMAIN-KEYWORD"
                        | "IP-CIDR"
                        | "IP-CIDR6"
                        | "GEOIP"
                        | "GEOSITE"
                        | "DST-PORT"
                        | "NETWORK"
                )
                || parts.iter().any(|s| s.trim().is_empty())
                || rule.chars().any(char::is_control)
                || (parts.len() == 4 && parts[3] != "no-resolve")
            {
                return Err("Invalid routing rule".into());
            }
        }
    }
    if let Some(h) = obj.get("hosts") {
        let hosts = h.as_object().ok_or("Expected a hosts map")?;
        if hosts.is_empty()
            || hosts.iter().any(|(host, ip)| {
                host.is_empty()
                    || !host.contains('.')
                    || !host
                        .bytes()
                        .all(|c| c.is_ascii_alphanumeric() || b".-".contains(&c))
                    || ip
                        .as_str()
                        .and_then(|s| s.parse::<std::net::IpAddr>().ok())
                        .is_none()
            })
        {
            return Err("Invalid host entry".into());
        }
    }
    Ok(())
}

#[cfg(target_os = "android")]
mod bridge {
    use super::*;
    use crate::{
        android_vpn::{active, APP, STATE},
        config::{
            atomic_write_str, get_override_config, read_yaml_as_json, set_override_config,
            write_json_as_yaml,
        },
        ipc::AppState,
    };
    use jni::{
        objects::{JClass, JString},
        sys::{jboolean, jstring},
        JNIEnv,
    };
    use std::{
        fs,
        sync::Mutex,
        time::{Duration, Instant},
    };
    use tauri::{Emitter, Manager};
    static RATES: Mutex<Option<(Instant, u64, u64)>> = Mutex::new(None);
    static WRITES: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

    pub fn record_rates(v: &Value) {
        if let (Some(up), Some(down)) = (v["up"].as_u64(), v["down"].as_u64()) {
            *RATES.lock().unwrap() = Some((Instant::now(), up, down));
        }
    }
    pub fn reset_rates() {
        RATES.lock().unwrap().take();
    }

    async fn node(state: &AppState) -> Result<String, String> {
        let (cfg, groups) = tokio::try_join!(
            state.mihomo.get_json("/configs"),
            state.mihomo.get_json("/proxies")
        )?;
        Ok(selected_node(
            &groups["proxies"],
            cfg["mode"].as_str().unwrap_or("rule"),
        ))
    }

    #[no_mangle]
    pub extern "system" fn Java_party_mihomo_app_VpnBridge_notificationStats(
        env: JNIEnv,
        _: JClass,
        refresh: jboolean,
    ) -> jstring {
        let Some(st) = STATE.get() else {
            return std::ptr::null_mut();
        };
        let name = if refresh != 0 {
            tauri::async_runtime::block_on(async {
                tokio::time::timeout(Duration::from_millis(800), node(st))
                    .await
                    .ok()
                    .and_then(Result::ok)
                    .unwrap_or_default()
            })
        } else {
            String::new()
        };
        let rate = match *RATES.lock().unwrap() {
            Some((when, up, down)) if when.elapsed() < Duration::from_secs(4) => {
                format!("↑ {}     ↓ {}", speed(up), speed(down))
            }
            _ => "↑ —     ↓ —".to_string(),
        };
        env.new_string(format!("{name}\n{rate}"))
            .map(JString::into_raw)
            .unwrap_or(std::ptr::null_mut())
    }

    fn managed_value(state: &AppState, id: &str) -> Result<Value, String> {
        let cfg = get_override_config(&state.paths);
        let Some(item) = cfg["items"]
            .as_array()
            .and_then(|a| a.iter().find(|v| v["id"] == id))
        else {
            return Ok(Value::Null);
        };
        if !valid_id(id)
            || item["type"] != "local"
            || item["ext"] != "yaml"
            || item["global"] != true
            || (item["name"] != format!("CLI · {}", &id[8..])
                && item["name"] != format!("Route: {}", &id[8..]))
        {
            return Err("Override is not CLI-managed".into());
        }
        let value = read_yaml_as_json(&state.paths.override_file_path(id, "yaml"));
        validate(&value)?;
        Ok(value)
    }

    async fn dispatch(req: Value) -> Result<Value, String> {
        let op = req["op"].as_str().ok_or("Missing operation")?;
        // The VPN tile can start the backend without creating a Tauri window.
        if matches!(op, "routeHistory" | "setRouteHistory") {
            let st = STATE.get().ok_or("NOT_READY")?;
            if op == "routeHistory" {
                return st.traffic_db.route_history(&req);
            }
            let enabled = req["enabled"].as_bool().ok_or("Expected enabled boolean")?;
            let _guard = WRITES.lock().await;
            st.traffic_db.set_route_history_enabled(enabled)?;
            return Ok(json!({"enabled":enabled}));
        }
        let app = APP.get().ok_or("NOT_READY")?;
        let st = app.state::<AppState>();
        let m = &st.mihomo;
        let id = req["id"].as_str().unwrap_or("");
        match op {
            "status" => Ok(
                json!({"vpn":active(),"node":node(&st).await?,"mode":m.get_json("/configs").await?["mode"]}),
            ),
            "groups" => {
                let raw = m.get_json("/proxies").await?;
                let mut rows = vec![];
                for (key, item) in raw["proxies"].as_object().ok_or("No groups")? {
                    if item["all"].is_array() {
                        rows.push(json!({"name":key,"type":item["type"],"now":item["now"],"all":item["all"]}));
                    }
                }
                Ok(json!(rows))
            }
            "select" => {
                let g = req["group"].as_str().ok_or("Missing group")?;
                let p = req["proxy"].as_str().ok_or("Missing node")?;
                m.change_proxy(app, g, p).await?;
                Ok(json!({"group":g,"proxy":p}))
            }
            "rules" => {
                let data = m.get_json("/rules").await?;
                let search = req["search"].as_str().unwrap_or("").to_lowercase();
                let results:Vec<_>=data["rules"].as_array().ok_or("No rules")?.iter()
                .filter(|r|r["payload"].as_str().unwrap_or("").to_lowercase().contains(&search))
                .take(100).map(|r|json!({"index":r["index"],"type":r["type"],"payload":r["payload"],"proxy":r["proxy"]})).collect();
                Ok(json!(results))
            }
            "list" => {
                let cfg = get_override_config(&st.paths);
                Ok(json!(cfg["items"].as_array().ok_or("Missing overrides")?.iter().map(|r|json!({"id":r["id"],"name":r["name"],"global":r["global"],"ext":r["ext"],"type":r["type"]})).collect::<Vec<_>>()))
            }
            "get" if valid_id(id) => managed_value(&st, id),
            "put" if valid_id(id) => {
                let _guard = WRITES.lock().await;
                let old = managed_value(&st, id)?;
                if req.get("expected") != Some(&old) {
                    return Err("Override changed, reread first".into());
                }
                let next = req.get("value").ok_or("Missing value")?;
                if !next.is_null() {
                    validate(next)?;
                }
                if *next == old {
                    return Ok(json!({"changed":false}));
                }
                let path = st.paths.override_file_path(id, "yaml");
                let backup = match fs::read_to_string(&path) {
                    Ok(text) if !old.is_null() => Some(text),
                    Ok(_) => return Err("Unmanaged file exists".into()),
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
                    Err(_) => return Err("Cannot back up override".into()),
                };
                let original = get_override_config(&st.paths);
                let mut cfg = original.clone();
                let items = cfg["items"]
                    .as_array_mut()
                    .ok_or("Invalid override index")?;
                if next.is_null() {
                    items.retain(|x| x["id"] != id);
                } else {
                    let item = json!({"id":id,"type":"local","ext":"yaml","global":true,"name":format!("Route: {}",&id[8..]),"updated":chrono::Utc::now().timestamp_millis()});
                    if let Some(slot) = items.iter_mut().find(|v| v["id"] == id) {
                        slot["updated"] = item["updated"].clone();
                    } else if next["+rules"]
                        .as_array()
                        .and_then(|rules| rules.last())
                        .and_then(Value::as_str)
                        .is_some_and(|rule| rule.starts_with("MATCH,"))
                    {
                        // Prepend lower-priority defaults before existing custom overrides.
                        items.insert(0, item);
                    } else {
                        items.push(item);
                    }
                    write_json_as_yaml(&path, next)?;
                }
                let result = async {
                    set_override_config(&st.paths, &cfg)?;
                    m.hot_reload(app).await?;
                    if active() && !m.wait_for_tunnel(Duration::from_secs(4)).await {
                        return Err("VPN listener unavailable".to_string());
                    }
                    Ok::<(), String>(())
                }
                .await;
                if result.is_err() {
                    if let Some(text) = backup {
                        atomic_write_str(&path, &text)?;
                    } else {
                        let _ = fs::remove_file(&path);
                    }
                    set_override_config(&st.paths, &original)?;
                    m.hot_reload(app)
                        .await
                        .map_err(|_| "Reload failed after restoring override")?;
                    return Err("Core rejected change. Override restored".into());
                }
                if next.is_null() {
                    fs::remove_file(&path).map_err(|_| "Failed to remove override file")?;
                }
                let _ = app.emit("overrideConfigUpdated", ());
                Ok(json!({"changed":true}))
            }
            _ => Err("Unsupported operation or override name".into()),
        }
    }

    #[no_mangle]
    pub extern "system" fn Java_party_mihomo_app_VpnBridge_control(
        mut env: JNIEnv,
        _: JClass,
        request: JString,
    ) -> jstring {
        let input: String = match env.get_string(&request) {
            Ok(v) => v.into(),
            Err(_) => return std::ptr::null_mut(),
        };
        let response = match serde_json::from_str::<Value>(&input) {
            Ok(req) => match tauri::async_runtime::block_on(dispatch(req)) {
                Ok(data) => json!({"result":data}),
                Err(e) => json!({"error":e.chars().take(180).collect::<String>()}),
            },
            Err(_) => json!({"error":"Malformed request"}),
        };
        env.new_string(response.to_string())
            .map(JString::into_raw)
            .unwrap_or(std::ptr::null_mut())
    }
}
#[cfg(target_os = "android")]
pub use bridge::{record_rates, reset_rates};

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn node_follows_selection_without_showing_a_group() {
        let groups = json!({"Proxy":{"now":"Auto"},"Auto":{"now":"JP-4"},"JP-4":{"type":"Vmess"},"GLOBAL":{"now":"DIRECT"}});
        assert_eq!(selected_node(&groups, "rule"), "JP-4");
        assert_eq!(selected_node(&groups, "global"), "DIRECT");
        assert_eq!(selected_node(&groups, "direct"), "DIRECT");
        assert_eq!(
            selected_node(&json!({"Proxy":{"now":"Proxy"}}), "rule"),
            "Unavailable"
        );
    }
    #[test]
    fn rates_keep_direction_and_units() {
        assert_eq!(speed(0), "0 B/s");
        assert_eq!(speed(1536), "1.5 KB/s");
        assert_eq!(speed(1048576), "1.0 MB/s");
        assert_eq!(speed(1073741824), "1.0 GB/s");
    }
    #[test]
    fn limit_phone_commands_to_owned_routing_files() {
        assert!(valid_id("neo-cli-personal"));
        for bad in [
            "neo-cli-",
            "neo-cli-../work/config",
            "custom",
            "neo-cli-foo.yaml",
        ] {
            assert!(!valid_id(bad));
        }
        assert!(validate(&json!({"+rules":["DOMAIN-SUFFIX,example.org,DIRECT"]})).is_ok());
        assert!(validate(&json!({"secret":"s"})).is_err());
        assert!(
            validate(&json!({"+rules":["PROCESS-NAME,com.test.app,DIRECT","MATCH,Proxy"]})).is_ok()
        );
        assert!(validate(&json!({"+rules":["MATCH,Proxy","DOMAIN,foo,DIRECT"]})).is_err());
        assert!(validate(&json!({"+rules":["MATCH,"]})).is_err());
        assert!(validate(&json!({"+rules":["MATCH,Proxy\n"]})).is_err());
        assert!(validate(&json!({"+rules":["DOMAIN,foo,Proxy\nMATCH,Proxy"]})).is_err());
    }
}
