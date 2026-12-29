use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

use serde_json::{json, Map, Value};

use crate::paths::AppPaths;

const REGION_PRIORITY: &[&str] = &[
    "HK", "TW", "JP", "SG", "US", "KR", "GB", "DE", "FR", "CA", "AU", "NL", "IN", "RU",
];

fn is_internal_local_profile_id(id: &str) -> bool {
    matches!(id, "local" | "simple-mode" | "default")
}

fn is_info_node_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    [
        "剩余流量",
        "距离下次重置",
        "套餐到期",
        "官网",
        "到期时间",
        "traffic",
        "expire",
    ]
    .iter()
    .any(|kw| lower.contains(kw))
}

fn has_ascii_word(lower: &str, word: &str) -> bool {
    let bytes = lower.as_bytes();
    let wlen = word.len();
    if wlen == 0 || bytes.len() < wlen {
        return false;
    }
    let mut start = 0;
    while let Some(pos) = lower[start..].find(word) {
        let abs = start + pos;
        let left_ok =
            abs == 0 || !(bytes[abs - 1].is_ascii_alphanumeric() || bytes[abs - 1] == b'_');
        let end = abs + wlen;
        let right_ok =
            end == bytes.len() || !(bytes[end].is_ascii_alphanumeric() || bytes[end] == b'_');
        if left_ok && right_ok {
            return true;
        }
        start = abs + 1;
    }
    false
}

fn infer_country_from_name(name: &str) -> Option<&'static str> {
    let lower = name.to_lowercase();
    if name.contains('🇭') && name.contains('🇰')
        || has_ascii_word(&lower, "hk")
        || lower.contains("hong kong")
        || lower.contains("hongkong")
        || name.contains("香港")
    {
        return Some("HK");
    }
    if name.contains("🇹🇼")
        || has_ascii_word(&lower, "tw")
        || lower.contains("taiwan")
        || name.contains("台北")
        || name.contains("台湾")
        || name.contains("台灣")
    {
        return Some("TW");
    }
    if name.contains("🇯🇵")
        || has_ascii_word(&lower, "jp")
        || lower.contains("japan")
        || lower.contains("tokyo")
        || lower.contains("osaka")
        || name.contains("日本")
        || name.contains("东京")
        || name.contains("大阪")
    {
        return Some("JP");
    }
    if name.contains("🇸🇬")
        || has_ascii_word(&lower, "sg")
        || lower.contains("singapore")
        || name.contains("新加坡")
        || name.contains("狮城")
    {
        return Some("SG");
    }
    if name.contains("🇺🇸")
        || has_ascii_word(&lower, "us")
        || lower.contains("united states")
        || lower.contains("america")
        || lower.contains("los angeles")
        || lower.contains("san jose")
        || lower.contains("seattle")
        || lower.contains("new york")
        || name.contains("美国")
        || name.contains("洛杉矶")
        || name.contains("圣何塞")
    {
        return Some("US");
    }
    if name.contains("🇰🇷")
        || has_ascii_word(&lower, "kr")
        || lower.contains("korea")
        || lower.contains("seoul")
        || name.contains("韩国")
        || name.contains("首尔")
    {
        return Some("KR");
    }
    if name.contains("🇬🇧")
        || has_ascii_word(&lower, "uk")
        || has_ascii_word(&lower, "gb")
        || lower.contains("united kingdom")
        || lower.contains("london")
        || lower.contains("britain")
        || name.contains("英国")
        || name.contains("伦敦")
    {
        return Some("GB");
    }
    if name.contains("🇩🇪")
        || has_ascii_word(&lower, "de")
        || lower.contains("germany")
        || lower.contains("frankfurt")
        || name.contains("德国")
        || name.contains("法兰克福")
    {
        return Some("DE");
    }
    if name.contains("🇫🇷")
        || has_ascii_word(&lower, "fr")
        || lower.contains("france")
        || lower.contains("paris")
        || name.contains("法国")
        || name.contains("巴黎")
    {
        return Some("FR");
    }
    if name.contains("🇨🇦")
        || has_ascii_word(&lower, "ca")
        || lower.contains("canada")
        || lower.contains("toronto")
        || lower.contains("vancouver")
        || name.contains("加拿大")
    {
        return Some("CA");
    }
    if name.contains("🇦🇺")
        || has_ascii_word(&lower, "au")
        || lower.contains("australia")
        || lower.contains("sydney")
        || lower.contains("melbourne")
        || name.contains("澳大利亚")
        || name.contains("澳洲")
    {
        return Some("AU");
    }
    if name.contains("🇳🇱")
        || has_ascii_word(&lower, "nl")
        || lower.contains("netherlands")
        || lower.contains("amsterdam")
        || name.contains("荷兰")
    {
        return Some("NL");
    }
    if name.contains("🇮🇳")
        || has_ascii_word(&lower, "in")
        || lower.contains("india")
        || lower.contains("mumbai")
        || (name.contains("印度") && !name.contains("印度尼西亚"))
    {
        return Some("IN");
    }
    if name.contains("🇷🇺")
        || has_ascii_word(&lower, "ru")
        || lower.contains("russia")
        || lower.contains("moscow")
        || name.contains("俄罗斯")
    {
        return Some("RU");
    }
    if name.contains("🇦🇱")
        || has_ascii_word(&lower, "al")
        || lower.contains("albania")
        || name.contains("阿尔巴尼亚")
    {
        return Some("AL");
    }
    if name.contains("🇦🇲")
        || has_ascii_word(&lower, "am")
        || lower.contains("armenia")
        || name.contains("亚美尼亚")
    {
        return Some("AM");
    }
    if name.contains("🇬🇪")
        || has_ascii_word(&lower, "ge")
        || lower.contains("georgia")
        || name.contains("格鲁吉亚")
    {
        return Some("GE");
    }
    if name.contains("🇲🇩")
        || has_ascii_word(&lower, "md")
        || lower.contains("moldova")
        || name.contains("摩尔多瓦")
    {
        return Some("MD");
    }
    if name.contains("🇹🇷")
        || has_ascii_word(&lower, "tr")
        || lower.contains("turkey")
        || lower.contains("istanbul")
        || name.contains("土耳其")
    {
        return Some("TR");
    }
    if name.contains("🇹🇭")
        || has_ascii_word(&lower, "th")
        || lower.contains("thailand")
        || lower.contains("bangkok")
        || name.contains("泰国")
    {
        return Some("TH");
    }
    if name.contains("🇻🇳")
        || has_ascii_word(&lower, "vn")
        || lower.contains("vietnam")
        || name.contains("越南")
    {
        return Some("VN");
    }
    if name.contains("🇲🇾")
        || has_ascii_word(&lower, "my")
        || lower.contains("malaysia")
        || name.contains("马来西亚")
    {
        return Some("MY");
    }
    if name.contains("🇮🇩")
        || has_ascii_word(&lower, "id")
        || lower.contains("indonesia")
        || lower.contains("jakarta")
        || name.contains("印尼")
        || name.contains("印度尼西亚")
    {
        return Some("ID");
    }
    if name.contains("🇵🇭")
        || has_ascii_word(&lower, "ph")
        || lower.contains("philippines")
        || lower.contains("manila")
        || name.contains("菲律宾")
    {
        return Some("PH");
    }
    None
}

fn is_two_letter_country(s: &str) -> bool {
    s.len() == 2 && s.bytes().all(|b| b.is_ascii_uppercase())
}

fn load_measured_exit_countries(paths: &AppPaths) -> HashMap<String, String> {
    let mut result = HashMap::new();
    if let Ok(raw) = fs::read_to_string(paths.proxy_catalog_path()) {
        if let Ok(parsed) = serde_json::from_str::<Value>(&raw) {
            let names = parsed.get("names").and_then(|v| v.as_object());
            let locations = parsed.get("locations").and_then(|v| v.as_object());
            if let (Some(names_map), Some(loc_map)) = (names, locations) {
                for (id, loc) in loc_map {
                    let Some(name) = names_map.get(id).and_then(|v| v.as_str()) else {
                        continue;
                    };
                    let country = loc
                        .get("country")
                        .and_then(|v| v.as_str())
                        .map(|s| s.trim().to_uppercase())
                        .unwrap_or_default();
                    if !name.is_empty() && is_two_letter_country(&country) {
                        result.insert(name.to_string(), country);
                    }
                }
            }
        }
    }
    if let Ok(raw) = fs::read_to_string(paths.proxy_health_path()) {
        if let Ok(Value::Object(map)) = serde_json::from_str::<Value>(&raw) {
            for (name, info) in map {
                let country = info
                    .get("country")
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim().to_uppercase())
                    .unwrap_or_default();
                if !name.is_empty() && is_two_letter_country(&country) {
                    result.insert(name, country);
                }
            }
        }
    }
    result
}

fn proxy_fingerprint(proxy: &Map<String, Value>) -> String {
    let server = proxy.get("server").and_then(|v| match v {
        Value::String(s) => Some(s.trim().to_string()),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    });
    let port = proxy.get("port").and_then(|v| match v {
        Value::Number(n) => Some(n.to_string()),
        Value::String(s) => Some(s.trim().to_string()),
        _ => None,
    });
    if let (Some(srv), Some(prt)) = (
        server.filter(|s| !s.is_empty()),
        port.filter(|p| !p.is_empty()),
    ) {
        let kind = proxy.get("type").and_then(|v| v.as_str()).unwrap_or("");
        let cred = proxy
            .get("uuid")
            .or_else(|| proxy.get("password"))
            .or_else(|| proxy.get("username"))
            .and_then(|v| v.as_str())
            .unwrap_or("");
        return format!("{kind}|{srv}|{prt}|{cred}");
    }
    let name = proxy.get("name").and_then(|v| v.as_str()).unwrap_or("");
    format!("name:{name}")
}

fn merge_all_profile_proxies(
    paths: &AppPaths,
    profile_cfg: &Value,
    primary_id: Option<&str>,
    base_profile: &mut Value,
) {
    let Some(base_obj) = base_profile.as_object_mut() else {
        return;
    };
    let mut merged_proxies: Vec<Value> = base_obj
        .get("proxies")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut seen_fps: HashSet<String> = HashSet::new();
    let mut occupied_names: HashSet<String> = HashSet::new();
    for proxy in &merged_proxies {
        if let Some(obj) = proxy.as_object() {
            seen_fps.insert(proxy_fingerprint(obj));
            if let Some(name) = obj.get("name").and_then(|v| v.as_str()) {
                occupied_names.insert(name.to_string());
            }
        }
    }

    let Some(items) = profile_cfg.get("items").and_then(|v| v.as_array()) else {
        return;
    };
    for item in items {
        let Some(id) = item.get("id").and_then(|v| v.as_str()) else {
            continue;
        };
        if id.is_empty() || is_internal_local_profile_id(id) || Some(id) == primary_id {
            continue;
        }
        let doc = read_yaml_as_json(&paths.profile_file_path(id));
        let Some(extra_proxies) = doc.get("proxies").and_then(|v| v.as_array()) else {
            continue;
        };
        for proxy in extra_proxies {
            let Some(mut obj) = proxy.as_object().cloned() else {
                continue;
            };
            let Some(raw_name) = obj
                .get("name")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
            else {
                continue;
            };
            let fp = proxy_fingerprint(&obj);
            if !seen_fps.insert(fp) {
                continue;
            }
            let mut final_name = raw_name.clone();
            if occupied_names.contains(&final_name) {
                let mut suffix = 2u32;
                while occupied_names.contains(&format!("{raw_name} ({suffix})")) {
                    suffix += 1;
                }
                final_name = format!("{raw_name} ({suffix})");
                obj.insert("name".to_string(), Value::String(final_name.clone()));
            }
            occupied_names.insert(final_name);
            merged_proxies.push(Value::Object(obj));
        }
    }

    base_obj.insert("proxies".to_string(), Value::Array(merged_proxies));
}

fn ensure_location_proxy_groups(paths: &AppPaths, profile: &mut Value) {
    let Some(profile_obj) = profile.as_object_mut() else {
        return;
    };
    let Some(proxies) = profile_obj.get("proxies").and_then(|v| v.as_array()) else {
        return;
    };
    if proxies.is_empty() {
        return;
    }

    let measured_countries = load_measured_exit_countries(paths);
    let mut buckets: HashMap<String, Vec<String>> = HashMap::new();
    let mut all_names: Vec<String> = Vec::new();

    for proxy in proxies {
        let Some(name) = proxy.get("name").and_then(|v| v.as_str()) else {
            continue;
        };
        if is_info_node_name(name) {
            continue;
        }
        all_names.push(name.to_string());
        let region = measured_countries
            .get(name)
            .cloned()
            .or_else(|| infer_country_from_name(name).map(|s| s.to_string()))
            .unwrap_or_else(|| "Other".to_string());
        buckets.entry(region).or_default().push(name.to_string());
    }

    if all_names.is_empty() {
        return;
    }

    let mut ordered_regions: Vec<String> = buckets.keys().cloned().collect();
    ordered_regions.sort_by(|a, b| {
        if a == "Other" {
            return std::cmp::Ordering::Greater;
        }
        if b == "Other" {
            return std::cmp::Ordering::Less;
        }
        let ia = REGION_PRIORITY.iter().position(|r| r == a);
        let ib = REGION_PRIORITY.iter().position(|r| r == b);
        match (ia, ib) {
            (Some(x), Some(y)) => x.cmp(&y),
            (Some(_), None) => std::cmp::Ordering::Less,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (None, None) => a.cmp(b),
        }
    });

    let mut proxy_selector_members: Vec<String> = Vec::with_capacity(ordered_regions.len() + 2);
    proxy_selector_members.push("Auto".to_string());
    proxy_selector_members.extend(ordered_regions.iter().cloned());
    proxy_selector_members.push("DIRECT".to_string());

    let mut next_groups: Vec<Value> = Vec::with_capacity(ordered_regions.len() + 2);
    next_groups.push(json!({
        "name": "Proxy",
        "type": "select",
        "proxies": proxy_selector_members,
    }));
    next_groups.push(json!({
        "name": "Auto",
        "type": "url-test",
        "url": "https://www.gstatic.com/generate_204",
        "interval": 300,
        "tolerance": 10,
        "proxies": all_names,
    }));
    for region in &ordered_regions {
        let members = buckets.get(region).cloned().unwrap_or_default();
        next_groups.push(json!({
            "name": region,
            "type": "url-test",
            "url": "https://www.gstatic.com/generate_204",
            "interval": 300,
            "tolerance": 10,
            "proxies": members,
        }));
    }

    // A subscription can route to a selector whose default is another
    // selector, e.g. Domestic -> 全球直连 -> DIRECT. Resolve before replacing groups.
    let defaults: HashMap<String, String> = profile_obj
        .get("proxy-groups")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter(|g| g["type"] == "select")
        .filter_map(|g| {
            Some((
                g["name"].as_str()?.to_string(),
                g["proxies"][0].as_str()?.to_string(),
            ))
        })
        .collect();
    profile_obj.insert("proxy-groups".to_string(), Value::Array(next_groups));

    let mut valid_targets: HashSet<String> = HashSet::new();
    valid_targets.insert("Proxy".to_string());
    valid_targets.insert("Auto".to_string());
    for r in &ordered_regions {
        valid_targets.insert(r.clone());
    }
    for n in &all_names {
        valid_targets.insert(n.clone());
    }

    if let Some(rules_val) = profile_obj.get("rules").and_then(|v| v.as_array()) {
        let rewritten: Vec<Value> = rules_val
            .iter()
            .map(|rule| {
                let Some(rule_str) = rule.as_str() else {
                    return rule.clone();
                };
                let mut parts: Vec<String> = rule_str.split(',').map(|s| s.to_string()).collect();
                if parts.len() < 2 {
                    return rule.clone();
                }
                let last = parts[parts.len() - 1].trim();
                let idx = if parts.len() >= 4 && (last == "no-resolve" || last == "src") {
                    parts.len() - 2
                } else {
                    parts.len() - 1
                };
                let target = parts[idx].trim();
                let upper = target.to_uppercase();
                let is_builtin = matches!(
                    upper.as_str(),
                    "DIRECT" | "REJECT" | "REJECT-DROP" | "PASS" | "COMPATIBLE"
                );
                if is_builtin || valid_targets.contains(target) {
                    return rule.clone();
                }
                let mut member = target;
                for _ in 0..defaults.len() {
                    let Some(next) = defaults.get(member) else {
                        break;
                    };
                    member = next;
                    if matches!(member, "DIRECT" | "REJECT" | "REJECT-DROP" | "PASS") {
                        parts[idx] = member.to_string();
                        return Value::String(parts.join(","));
                    }
                }
                let lower_target = target.to_lowercase();
                parts[idx] = if lower_target.contains("auto") || target.contains("自动") {
                    "Auto".to_string()
                } else {
                    "Proxy".to_string()
                };
                Value::String(parts.join(","))
            })
            .collect();
        profile_obj.insert("rules".to_string(), Value::Array(rewritten));
    }
}

pub fn atomic_write_str(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create parent dir {}: {e}", parent.display()))?;
    }
    let tmp = path.with_extension(format!(
        "tmp.{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    ));
    fs::write(&tmp, content.as_bytes())
        .map_err(|e| format!("Failed to write temp file {}: {e}", tmp.display()))?;
    if path.exists() {
        let _ = fs::remove_file(path);
    }
    fs::rename(&tmp, path).map_err(|e| {
        format!(
            "Failed to rename {} -> {}: {e}",
            tmp.display(),
            path.display()
        )
    })
}

pub fn read_yaml_as_json(path: &Path) -> Value {
    let Ok(raw) = fs::read_to_string(path) else {
        return Value::Object(Map::new());
    };
    if raw.trim().is_empty() {
        return Value::Object(Map::new());
    }
    serde_yaml::from_str::<Value>(&raw).unwrap_or_else(|_| Value::Object(Map::new()))
}

pub fn write_json_as_yaml(path: &Path, value: &Value) -> Result<(), String> {
    let yaml = serde_yaml::to_string(value)
        .map_err(|e| format!("Failed to serialize YAML for {}: {e}", path.display()))?;
    atomic_write_str(path, &yaml)
}

pub fn deep_merge_json(base: Value, patch: Value) -> Value {
    match (base, patch) {
        (Value::Object(mut base_map), Value::Object(patch_map)) => {
            for (k, v) in patch_map {
                if v.is_null() {
                    base_map.remove(&k);
                    continue;
                }
                if let Some(existing) = base_map.remove(&k) {
                    base_map.insert(k, deep_merge_json(existing, v));
                } else {
                    base_map.insert(k, v);
                }
            }
            Value::Object(base_map)
        }
        (_, patch_val) => patch_val,
    }
}

pub fn default_app_config() -> Value {
    json!({
        "appTheme": "system",
        "language": "en-US",
        "useWindowFrame": false,
        "silentStart": false,
        "autoCheckUpdate": true,
        "autoUpdateProfileOnStart": true,
        "proxyDisplayOrder": "name",
        "proxyCols": "auto",
        "autoCloseConnection": true,
        "autoCloseConnectionOnlyGroup": false,
        "enableTrafficLogger": true,
        "controlDns": true,
        "controlSniff": true,
        "disableRoutingRules": false,
        "useHotReloadProfile": true
    })
}

pub fn default_mihomo_config() -> Value {
    json!({
        "mode": "rule",
        // Keep the original Android install's loopback proxy separate.
        "mixed-port": if cfg!(target_os = "android") { 27890 } else { 7890 },
        "allow-lan": false,
        "ipv6": false,
        "log-level": "info",
        "unified-delay": true,
        "tcp-concurrent": true,
        "tun": {
            "enable": false,
            "stack": "mixed",
            "auto-route": true,
            "auto-detect-interface": true,
            "dns-hijack": ["any:53"],
            "mtu": 1500
        },
        "dns": {
            "enable": true,
            "enhanced-mode": "fake-ip",
            "fake-ip-range": "198.18.0.1/16"
        }
    })
}

pub fn get_app_config(paths: &AppPaths) -> Value {
    let mut base = default_app_config();
    let disk = read_yaml_as_json(&paths.config_path());
    base = deep_merge_json(base, disk);
    base
}

pub fn patch_app_config(paths: &AppPaths, patch: Value) -> Result<Value, String> {
    let current = get_app_config(paths);
    let next = deep_merge_json(current, patch);
    write_json_as_yaml(&paths.config_path(), &next)?;
    Ok(next)
}

pub fn get_mihomo_config(paths: &AppPaths) -> Value {
    let mut base = default_mihomo_config();
    let disk = read_yaml_as_json(&paths.mihomo_config_path());
    base = deep_merge_json(base, disk);
    #[cfg(target_os = "android")]
    {
        base["tun"]["enable"] = json!(crate::android_vpn::active());
    }
    base
}

pub fn patch_mihomo_config(paths: &AppPaths, patch: Value) -> Result<Value, String> {
    let current = get_mihomo_config(paths);
    let next = deep_merge_json(current, patch);
    write_json_as_yaml(&paths.mihomo_config_path(), &next)?;
    Ok(next)
}

pub fn get_profile_config(paths: &AppPaths) -> Value {
    let mut disk = read_yaml_as_json(&paths.profile_config_path());
    if let Some(obj) = disk.as_object_mut() {
        if !obj.contains_key("items") || !obj["items"].is_array() {
            obj.insert("items".to_string(), Value::Array(Vec::new()));
        }
    } else {
        disk = json!({ "items": [] });
    }
    disk
}

pub fn set_profile_config(paths: &AppPaths, cfg: &Value) -> Result<(), String> {
    write_json_as_yaml(&paths.profile_config_path(), cfg)
}

pub fn get_override_config(paths: &AppPaths) -> Value {
    let mut disk = read_yaml_as_json(&paths.override_config_path());
    if let Some(obj) = disk.as_object_mut() {
        if !obj.contains_key("items") || !obj["items"].is_array() {
            obj.insert("items".to_string(), Value::Array(Vec::new()));
        }
    } else {
        disk = json!({ "items": [] });
    }
    disk
}

pub fn set_override_config(paths: &AppPaths, cfg: &Value) -> Result<(), String> {
    write_json_as_yaml(&paths.override_config_path(), cfg)
}

pub fn generate_runtime_config(
    paths: &AppPaths,
    ext_ctl_addr: &str,
    secret: &str,
) -> Result<Value, String> {
    paths.ensure_dirs()?;
    paths.ensure_geo_files();

    let app_cfg = get_app_config(paths);
    let profile_cfg = get_profile_config(paths);
    let override_cfg = get_override_config(paths);
    let mut mihomo_ctrl = get_mihomo_config(paths);

    let current_id = profile_cfg
        .get("current")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty() && !is_internal_local_profile_id(s))
        .map(|s| s.to_string())
        .or_else(|| {
            profile_cfg
                .get("items")
                .and_then(|v| v.as_array())
                .and_then(|arr| {
                    arr.iter().find_map(|item| {
                        item.get("id")
                            .and_then(|v| v.as_str())
                            .filter(|s| !s.is_empty() && !is_internal_local_profile_id(s))
                            .map(|s| s.to_string())
                    })
                })
        });

    let mut base_profile = match current_id.as_deref() {
        Some(id) if !id.is_empty() => read_yaml_as_json(&paths.profile_file_path(id)),
        _ => json!({
            "proxies": [],
            "proxy-groups": [
                { "name": "Proxy", "type": "select", "proxies": ["DIRECT"] }
            ],
            "rules": ["MATCH,Proxy"]
        }),
    };

    if !base_profile.is_object() {
        base_profile = Value::Object(Map::new());
    }

    merge_all_profile_proxies(
        paths,
        &profile_cfg,
        current_id.as_deref(),
        &mut base_profile,
    );

    // Apply global YAML overrides (+rules / rules+ / rules)
    if let Some(items) = override_cfg.get("items").and_then(|v| v.as_array()) {
        for item in items {
            let is_global = item
                .get("global")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let ext = item.get("ext").and_then(|v| v.as_str()).unwrap_or("");
            let id = item.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if !is_global || ext != "yaml" || id.is_empty() {
                continue;
            }
            let ovr = read_yaml_as_json(&paths.override_file_path(id, "yaml"));
            if let Some(ovr_obj) = ovr.as_object() {
                if id.starts_with("neo-cli-") {
                    if let Some(hosts) = ovr_obj.get("hosts").and_then(Value::as_object) {
                        for (name, addr) in hosts {
                            base_profile["hosts"][name] = addr.clone();
                        }
                    }
                }
                let prepend = ovr_obj
                    .get("+rules")
                    .or_else(|| ovr_obj.get("prepend-rules"))
                    .and_then(|v| v.as_array())
                    .cloned();
                let append = ovr_obj.get("rules+").and_then(|v| v.as_array()).cloned();
                let replace = ovr_obj.get("rules").and_then(|v| v.as_array()).cloned();

                if let Some(base_obj) = base_profile.as_object_mut() {
                    let mut rules_vec = base_obj
                        .get("rules")
                        .and_then(|v| v.as_array())
                        .cloned()
                        .unwrap_or_default();
                    if let Some(rep) = replace {
                        rules_vec = rep;
                    }
                    if let Some(mut pre) = prepend {
                        pre.extend(rules_vec);
                        rules_vec = pre;
                    }
                    if let Some(app) = append {
                        rules_vec.extend(app);
                    }
                    base_obj.insert("rules".to_string(), Value::Array(rules_vec));
                }
            }
        }
    }

    // Honor controlDns / controlSniff / disableRoutingRules from appConfig
    let control_dns = app_cfg
        .get("controlDns")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let control_sniff = app_cfg
        .get("controlSniff")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let disable_routing_rules = app_cfg
        .get("disableRoutingRules")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    if let Some(ctrl_obj) = mihomo_ctrl.as_object_mut() {
        if !control_dns {
            ctrl_obj.remove("dns");
            ctrl_obj.remove("hosts");
        }
        if !control_sniff {
            ctrl_obj.remove("sniffer");
        }
    }

    let mut merged = deep_merge_json(base_profile, mihomo_ctrl);
    ensure_location_proxy_groups(paths, &mut merged);
    if let Some(obj) = merged.as_object_mut() {
        if disable_routing_rules {
            let primary_group = obj
                .get("proxy-groups")
                .and_then(|v| v.as_array())
                .and_then(|arr| arr.first())
                .and_then(|g| g.get("name"))
                .and_then(|n| n.as_str())
                .unwrap_or("DIRECT")
                .to_string();
            obj.insert(
                "rules".to_string(),
                json!([format!("MATCH,{primary_group}")]),
            );
        }
        obj.insert(
            "external-controller".to_string(),
            Value::String(ext_ctl_addr.to_string()),
        );
        obj.insert("secret".to_string(), Value::String(secret.to_string()));
    }

    #[cfg(target_os = "android")]
    if !disable_routing_rules
        && app_cfg["domesticDirect"]
            .as_bool()
            .unwrap_or_else(|| std::env::var("CLASH_NEO_DOMESTIC_DIRECT").as_deref() == Ok("1"))
    {
        domestic_default(&mut merged);
    }
    #[cfg(target_os = "android")]
    apply_android_tunnel(
        &mut merged,
        crate::android_vpn::fd()
            .as_deref()
            .map(std::os::fd::AsRawFd::as_raw_fd),
    );
    write_json_as_yaml(&paths.work_config_path(), &merged)?;
    Ok(merged)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deep_merge_overrides_nested_maps_and_preserves_siblings() {
        let base = json!({
            "mode": "rule",
            "tun": { "enable": false, "mtu": 1500 },
            "dns": { "enable": true }
        });
        let patch = json!({
            "tun": { "enable": true }
        });
        let merged = deep_merge_json(base, patch);
        assert_eq!(merged["mode"], "rule");
        assert_eq!(merged["tun"]["enable"], true);
        assert_eq!(merged["tun"]["mtu"], 1500);
        assert_eq!(merged["dns"]["enable"], true);
    }

    #[test]
    fn generate_runtime_config_writes_controller_and_overrides() {
        let tmp = std::env::temp_dir().join(format!(
            "clash-neo-cfg-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let paths = AppPaths {
            data_dir: tmp.clone(),
            resource_dir: tmp.join("res"),
        };
        paths.ensure_dirs().unwrap();
        atomic_write_str(
            &paths.profile_config_path(),
            "current: p1\nitems:\n  - id: p1\n    name: Test\n    type: local\n",
        )
        .unwrap();
        atomic_write_str(
            &paths.profile_file_path("p1"),
            "proxies: []\nproxy-groups:\n  - name: Proxy\n    type: select\n    proxies: [DIRECT]\nrules:\n  - MATCH,Proxy\n",
        )
        .unwrap();

        let runtime = generate_runtime_config(&paths, "127.0.0.1:19999", "sec").unwrap();
        assert_eq!(runtime["external-controller"], "127.0.0.1:19999");
        assert_eq!(runtime["secret"], "sec");
        assert!(paths.work_config_path().exists());
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn generate_runtime_config_merges_sources_and_synthesizes_region_groups() {
        let tmp = std::env::temp_dir().join(format!(
            "clash-neo-region-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let paths = AppPaths {
            data_dir: tmp.clone(),
            resource_dir: tmp.join("res"),
        };
        paths.ensure_dirs().unwrap();
        atomic_write_str(
            &paths.profile_config_path(),
            "current: p1\nitems:\n  - id: p1\n    name: CokeCloud\n    type: remote\n  - id: p2\n    name: GLaDOS\n    type: remote\n  - id: local\n    name: 本地配置\n    type: local\n",
        )
        .unwrap();
        atomic_write_str(
            &paths.profile_file_path("p1"),
            r#"
proxies:
  - { name: "剩余流量：100 GB", type: ss, server: 1.1.1.1, port: 443, cipher: aes-128-gcm, password: x }
  - { name: "🇭🇰 香港01", type: vless, server: hk1.example.com, port: 443, uuid: u1 }
  - { name: "🇸🇬 新加坡01", type: vless, server: sg1.example.com, port: 443, uuid: u2 }
proxy-groups:
  - name: "🚀 节点选择"
    type: select
    proxies: ["♻️ 自动选择", "🇭🇰 香港01"]
  - name: "♻️ 自动选择"
    type: url-test
    proxies: ["🇭🇰 香港01"]
  - {name: "🎯 全球直连", type: select, proxies: [DIRECT, "🇭🇰 香港01"]}
  - {name: "Domestic", type: select, proxies: ["🎯 全球直连", "🚀 节点选择"]}
  - {name: "Ads", type: select, proxies: [REJECT, DIRECT]}
rules:
  - DOMAIN-SUFFIX,local,🎯 全球直连
  - DOMAIN-SUFFIX,cn,Domestic
  - IP-CIDR,192.168.0.0/16,🎯 全球直连,no-resolve
  - GEOIP,CN,🎯 全球直连
  - DOMAIN,ads.example,Ads
  - DOMAIN-SUFFIX,openai.com,🚀 节点选择
  - DOMAIN-SUFFIX,fast.com,♻️ 自动选择
  - DOMAIN-SUFFIX,local.dev,DIRECT
  - MATCH,🚀 节点选择
"#,
        )
        .unwrap();
        atomic_write_str(
            &paths.profile_file_path("p2"),
            r#"
proxies:
  - { name: "JP-Express-01", type: ss, server: jp1.example.com, port: 443, cipher: aes-128-gcm, password: p2 }
  - { name: "TLS-T1-1", type: ss, server: tw1.example.com, port: 443, cipher: aes-128-gcm, password: p3 }
  - { name: "Duplicate-HK", type: vless, server: hk1.example.com, port: 443, uuid: u1 }
"#,
        )
        .unwrap();
        atomic_write_str(
            &paths.proxy_catalog_path(),
            r#"{"names":{"id1":"TLS-T1-1"},"locations":{"id1":{"country":"TW"}}}"#,
        )
        .unwrap();

        let runtime = generate_runtime_config(&paths, "127.0.0.1:19998", "sec").unwrap();
        let groups = runtime["proxy-groups"].as_array().unwrap();
        let group_names: Vec<&str> = groups
            .iter()
            .filter_map(|g| g.get("name").and_then(|v| v.as_str()))
            .collect();
        // Predefined subscription groups are replaced by Proxy + Auto + region groups only
        assert_eq!(group_names, vec!["Proxy", "Auto", "HK", "TW", "JP", "SG"]);
        assert!(!group_names.contains(&"🚀 节点选择"));
        assert!(!group_names.contains(&"♻️ 自动选择"));

        // Auto excludes info nodes and duplicate server fingerprints, includes merged p2 nodes
        let auto_members: Vec<&str> = groups[1]["proxies"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|v| v.as_str())
            .collect();
        assert_eq!(
            auto_members,
            vec!["🇭🇰 香港01", "🇸🇬 新加坡01", "JP-Express-01", "TLS-T1-1"]
        );

        // Rules referencing removed predefined groups are rewritten to Proxy / Auto
        let rules: Vec<&str> = runtime["rules"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|v| v.as_str())
            .collect();
        assert_eq!(
            rules,
            vec![
                "DOMAIN-SUFFIX,local,DIRECT",
                "DOMAIN-SUFFIX,cn,DIRECT",
                "IP-CIDR,192.168.0.0/16,DIRECT,no-resolve",
                "GEOIP,CN,DIRECT",
                "DOMAIN,ads.example,REJECT",
                "DOMAIN-SUFFIX,openai.com,Proxy",
                "DOMAIN-SUFFIX,fast.com,Auto",
                "DOMAIN-SUFFIX,local.dev,DIRECT",
                "MATCH,Proxy",
            ]
        );
        let _ = fs::remove_dir_all(&tmp);
    }
}

#[cfg(any(test, target_os = "android"))]
fn apply_android_tunnel(cfg: &mut Value, fd: Option<i32>) {
    // Android owns routes, addresses and DNS interception. Never reuse an fd from YAML.
    cfg["tun"] = json!({
        "enable": fd.is_some(), "file-descriptor": fd.unwrap_or(0),
        "stack": "gvisor", "mtu": 1500,
        "auto-route": false, "auto-detect-interface": false, "auto-redirect": false,
        "dns-hijack": ["any:53"]
    });
    if fd.is_some() {
        cfg["dns"]["enable"] = json!(true);
        if cfg["dns"]["nameserver"]
            .as_array()
            .is_none_or(|a| a.is_empty())
        {
            cfg["dns"]["nameserver"] = json!(["223.5.5.5", "1.1.1.1"]);
        }
    }
}

#[test]
fn android_tunnel_uses_only_live_descriptors() {
    let mut cfg = json!({"tun":{"enable":true,"file-descriptor":999,"auto-route":true},
                      "dns":{"enable":false,"nameserver":["9.9.9.9"]}});
    apply_android_tunnel(&mut cfg, None);
    assert_eq!(cfg["tun"]["enable"], false);
    assert_eq!(cfg["tun"]["file-descriptor"], 0);
    apply_android_tunnel(&mut cfg, Some(81));
    assert_eq!(cfg["tun"]["file-descriptor"], 81);
    assert_eq!(cfg["tun"]["enable"], true);
    assert_eq!(cfg["tun"]["auto-route"], false);
    assert_eq!(cfg["tun"]["auto-detect-interface"], false);
    assert_eq!(cfg["dns"]["enable"], true);
    assert_eq!(cfg["dns"]["nameserver"][0], "9.9.9.9");
}

#[cfg(any(test, target_os = "android"))]
fn domestic_default(cfg: &mut Value) {
    if !cfg["proxy-groups"]
        .as_array()
        .is_some_and(|gs| gs.iter().any(|g| g["name"] == "Proxy"))
    {
        return;
    }
    let Some(rules) = cfg["rules"].as_array_mut() else {
        return;
    };
    // Match literal LAN addresses without forcing DNS before service rules.
    for rule in rules.iter_mut() {
        if let Some(
            text @ ("IP-CIDR,10.0.0.0/8,DIRECT"
            | "IP-CIDR,172.16.0.0/12,DIRECT"
            | "IP-CIDR,192.168.0.0/16,DIRECT"),
        ) = rule.as_str()
        {
            *rule = json!(format!("{text},no-resolve"));
        }
    }
    // Keep explicit service, LAN and deny rules. Add missing service domains
    // before GeoIP fallbacks, then send unclassified traffic directly.
    if let Some(i) = rules.iter().position(|r| {
        r.as_str()
            .is_some_and(|v| v.starts_with("MATCH,") || v.starts_with("FINAL,"))
    }) {
        if matches!(
            rules[i].as_str().and_then(|s| s.split(',').nth(1)),
            Some("REJECT" | "REJECT-DROP")
        ) {
            return;
        }
        rules.truncate(i);
    }
    let idx = rules
        .iter()
        .position(|r| {
            r.as_str()
                .is_some_and(|s| s.starts_with("GEOIP,CN,") || s.starts_with("GEOIP,cn,"))
        })
        .unwrap_or(rules.len());
    let mut extra = Vec::new();
    for domain in [
        "x.com",
        "twitter.com",
        "twimg.com",
        "t.co",
        "facebook.com",
        "facebook.net",
        "fbcdn.net",
        "messenger.com",
        "instagram.com",
        "cdninstagram.com",
        "whatsapp.com",
        "whatsapp.net",
        "telegram.org",
        "t.me",
        "discord.com",
        "discord.gg",
        "discordapp.net",
        "youtube.com",
        "youtu.be",
        "ytimg.com",
        "googlevideo.com",
        "youtubei.googleapis.com",
        "ggpht.com",
        "google.com",
        "gstatic.com",
        "googleapis.com",
        "googleusercontent.com",
        "gmail.com",
        "tiktok.com",
        "tiktokcdn.com",
        "tiktokv.com",
        "reddit.com",
        "redd.it",
        "netflix.com",
        "nflxvideo.net",
        "chatgpt.com",
        "openai.com",
        "oaistatic.com",
        "oaiusercontent.com",
        "claude.ai",
        "anthropic.com",
        "perplexity.ai",
        "grok.com",
        "x.ai",
    ] {
        let prefix = format!("DOMAIN-SUFFIX,{domain},");
        if !rules
            .iter()
            .any(|r| r.as_str().is_some_and(|s| s.starts_with(&prefix)))
        {
            extra.push(json!(format!("{prefix}Proxy")));
        }
    }
    rules.splice(idx..idx, extra);
    rules.push(json!("MATCH,DIRECT"));
}

#[test]
fn domestic_default_retains_explicit_actions_and_covers_services() {
    let mut cfg = json!({"proxy-groups":[{"name":"Proxy"}],"rules":[
        "DOMAIN-SUFFIX,local,DIRECT","DOMAIN,blocked.example,REJECT",
        "DOMAIN-SUFFIX,facebook.com,Proxy","GEOIP,CN,DIRECT","MATCH,Proxy"
    ]});
    domestic_default(&mut cfg);
    let rules = cfg["rules"].as_array().unwrap();
    for rule in [
        "DOMAIN-SUFFIX,local,DIRECT",
        "DOMAIN,blocked.example,REJECT",
        "DOMAIN-SUFFIX,facebook.com,Proxy",
        "DOMAIN-SUFFIX,youtube.com,Proxy",
        "DOMAIN-SUFFIX,x.com,Proxy",
        "DOMAIN-SUFFIX,chatgpt.com,Proxy",
    ] {
        assert_eq!(rules.iter().filter(|v| **v == rule).count(), 1);
    }
    assert_eq!(rules.last().unwrap(), "MATCH,DIRECT");
    assert!(!rules.contains(&json!("MATCH,Proxy")));
}

#[test]
fn private_ranges_skip_preemptive_domain_lookup() {
    let mut cfg = json!({"proxy-groups":[{"name":"Proxy"}],"rules":[
        "IP-CIDR,10.0.0.0/8,DIRECT","IP-CIDR,192.168.0.0/16,DIRECT,no-resolve",
        "IP-CIDR,172.16.0.0/12,DIRECT","IP-CIDR,203.0.113.0/24,REJECT","MATCH,Proxy"
    ]});
    domestic_default(&mut cfg);
    assert_eq!(cfg["rules"][0], "IP-CIDR,10.0.0.0/8,DIRECT,no-resolve");
    assert_eq!(cfg["rules"][1], "IP-CIDR,192.168.0.0/16,DIRECT,no-resolve");
    assert_eq!(cfg["rules"][2], "IP-CIDR,172.16.0.0/12,DIRECT,no-resolve");
    assert_eq!(cfg["rules"][3], "IP-CIDR,203.0.113.0/24,REJECT");
}
