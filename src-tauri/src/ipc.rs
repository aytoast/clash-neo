use std::fs;
use std::io::Read;
use std::path::Path;
use std::sync::{Arc, OnceLock};

use serde_json::{json, Value};
#[cfg(desktop)]
use tauri::Manager;
use tauri::{AppHandle, Emitter, State};

use crate::config::{
    atomic_write_str, get_app_config, get_mihomo_config, get_override_config, get_profile_config,
    patch_app_config, patch_mihomo_config, set_override_config, set_profile_config,
};
use crate::mihomo::MihomoManager;
use crate::paths::AppPaths;
use crate::profiles::{
    add_profile_item, change_current_profile, fetch_ip_info, measure_latency, remove_profile_item,
    update_profile_item,
};
use crate::traffic::TrafficDb;

#[derive(Clone)]
pub struct AppState {
    pub paths: AppPaths,
    pub mihomo: Arc<MihomoManager>,
    pub traffic_db: Arc<TrafficDb>,
}

fn read_geo_site_data(dir: &Path) -> Result<Vec<u8>, String> {
    let path = fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
        .filter(|entry| {
            entry
                .file_name()
                .eq_ignore_ascii_case(std::ffi::OsStr::new("geosite.dat"))
        })
        .map(|entry| entry.path())
        .min()
        .ok_or_else(|| "Local GeoSite database unavailable".to_string())?;
    let mut file = fs::File::open(path).map_err(|e| e.to_string())?;
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    if size == 0 || size > 32 * 1024 * 1024 {
        return Err("Invalid GeoSite database size".to_string());
    }
    let mut bytes = vec![0; size as usize];
    file.read_exact(&mut bytes).map_err(|e| e.to_string())?;
    Ok(bytes)
}

// Return raw bytes so the database never becomes a JSON array of numbers.
#[tauri::command]
pub async fn geo_site_data(state: State<'_, AppState>) -> Result<tauri::ipc::Response, String> {
    let dir = state.paths.work_dir();
    tauri::async_runtime::spawn_blocking(move || {
        read_geo_site_data(&dir).map(tauri::ipc::Response::new)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ipc_invoke(
    app: AppHandle,
    state: State<'_, AppState>,
    channel: String,
    args: Option<Vec<Value>>,
) -> Result<Value, String> {
    let argv = args.unwrap_or_default();
    match dispatch_invoke(&app, &state, &channel, &argv).await {
        Ok(val) => Ok(val),
        Err(err) => Ok(json!({ "invokeError": err })),
    }
}

#[tauri::command]
pub async fn ipc_send(
    app: AppHandle,
    state: State<'_, AppState>,
    channel: String,
    args: Option<Vec<Value>>,
) -> Result<(), String> {
    let argv = args.unwrap_or_default();
    let _ = dispatch_invoke(&app, &state, &channel, &argv).await;
    Ok(())
}

async fn dispatch_invoke(
    app: &AppHandle,
    state: &AppState,
    channel: &str,
    args: &[Value],
) -> Result<Value, String> {
    let paths = &state.paths;
    let mihomo = &state.mihomo;

    match channel {
        // Basic environment
        "getVersion" => Ok(json!(app.package_info().version.to_string())),
        #[cfg(target_os = "android")]
        "checkUpdate" => crate::android_updates::request(app, "").await,
        #[cfg(target_os = "android")]
        "downloadAndInstallUpdate" => {
            let version = args
                .first()
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty() && s.len() <= 11)
                .ok_or("Missing Android version")?;
            crate::android_updates::request(app, version).await
        }
        #[cfg(target_os = "android")]
        "manageUpdatePermission" => crate::android_updates::permission(app),
        "platform" => Ok(json!(if cfg!(target_os = "windows") {
            "win32"
        } else if cfg!(target_os = "macos") {
            "darwin"
        } else if cfg!(target_os = "android") {
            "android"
        } else if cfg!(target_os = "ios") {
            "ios"
        } else {
            "linux"
        })),

        // App config
        "getAppConfig" => {
            let config = get_app_config(paths);
            #[cfg(target_os = "android")]
            crate::android_updates::configure(app, &config, &get_mihomo_config(paths));
            Ok(config)
        }
        "patchAppConfig" => {
            let patch = args.first().cloned().unwrap_or_else(|| json!({}));
            let next = patch_app_config(paths, patch)?;
            #[cfg(target_os = "android")]
            crate::android_updates::configure(app, &next, &get_mihomo_config(paths));
            mihomo.apply_traffic_config(&next)?;
            let _ = app.emit("appConfigUpdated", json!(null));
            Ok(next)
        }
        "setRoutingRulesDisabled" => {
            let disabled = args.first().and_then(|v| v.as_bool()).unwrap_or(false);
            patch_app_config(paths, json!({ "disableRoutingRules": disabled }))?;
            let _ = mihomo.hot_reload(app).await;
            let _ = app.emit("appConfigUpdated", json!(null));
            let _ = app.emit("rulesUpdated", json!(null));
            Ok(Value::Null)
        }
        "takeDnsOverrideAutoDisabledNotice" => Ok(json!(false)),

        // Controled Mihomo config
        "getControledMihomoConfig" => Ok(get_mihomo_config(paths)),
        "patchControledMihomoConfig" => {
            let patch = args.first().cloned().unwrap_or_else(|| json!({}));
            #[cfg(target_os = "android")]
            if let Some(enable) = patch.pointer("/tun/enable").and_then(Value::as_bool) {
                if enable != crate::android_vpn::active() {
                    crate::android_vpn::request(app, enable).await?;
                    return Ok(get_mihomo_config(paths));
                }
            }
            let next = patch_mihomo_config(paths, patch)?;
            #[cfg(target_os = "android")]
            crate::android_updates::configure(app, &get_app_config(paths), &next);
            let _ = app.emit("controledMihomoConfigUpdated", json!(null));
            let _ = mihomo.hot_reload(app).await;
            Ok(next)
        }
        "patchMihomoConfig" => {
            let patch = args.first().cloned().unwrap_or_else(|| json!({}));
            mihomo.patch_json("/configs", patch).await
        }

        // Mihomo runtime APIs
        "mihomoVersion" => mihomo.get_json("/version").await,
        "mihomoProxies" => mihomo.get_json("/proxies").await,
        "mihomoGroups" => {
            let include_hidden = args.first().and_then(|v| v.as_bool()).unwrap_or(false);
            mihomo.groups(include_hidden).await
        }
        "mihomoRules" => mihomo.get_json("/rules").await,
        "mihomoRulesDisable" => {
            let patch = args.first().cloned().unwrap_or_else(|| json!({}));
            mihomo.patch_json("/rules/disable", patch).await
        }
        "mihomoProxyProviders" => mihomo.get_json("/providers/proxies").await,
        "mihomoUpdateProxyProviders" => {
            let name = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let enc = urlencoding::encode(name);
            mihomo
                .put_json(&format!("/providers/proxies/{enc}"), json!({}))
                .await
        }
        "mihomoRuleProviders" => mihomo.get_json("/providers/rules").await,
        "mihomoUpdateRuleProviders" => {
            let name = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let enc = urlencoding::encode(name);
            mihomo
                .put_json(&format!("/providers/rules/{enc}"), json!({}))
                .await
        }
        "mihomoChangeProxy" => {
            let group = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let proxy = args.get(1).and_then(|v| v.as_str()).unwrap_or("");
            mihomo.change_proxy(app, group, proxy).await
        }
        "mihomoUnfixedProxy" => {
            let group = args.first().and_then(|v| v.as_str()).unwrap_or("");
            mihomo.unfixed_proxy(app, group).await
        }
        "mihomoProxyDelay" => {
            let proxy = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let url = args.get(1).and_then(|v| v.as_str());
            mihomo.proxy_delay(proxy, url).await
        }
        "mihomoGroupDelay" => {
            let group = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let url = args.get(1).and_then(|v| v.as_str());
            let res = mihomo.group_delay(group, url).await?;
            let _ = app.emit("groupsUpdated", json!(null));
            Ok(res)
        }
        "mihomoCloseConnection" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let enc = urlencoding::encode(id);
            mihomo.delete_path(&format!("/connections/{enc}")).await?;
            Ok(Value::Null)
        }
        "mihomoCloseAllConnections" => {
            mihomo.delete_path("/connections").await?;
            Ok(Value::Null)
        }
        "mihomoUpgradeGeo" => {
            mihomo.post_empty("/configs/geo").await?;
            Ok(Value::Null)
        }
        "mihomoHotReloadConfig" => {
            mihomo.hot_reload(app).await?;
            Ok(Value::Null)
        }
        "restartCore" => {
            mihomo.start(app.clone()).await?;
            Ok(Value::Null)
        }
        "getProxyRuntimeStatus" => Ok(mihomo
            .runtime_status(is_elevated(), is_sysproxy_enabled())
            .await),
        "triggerSysProxy" => {
            let enable = args.first().and_then(|v| v.as_bool()).unwrap_or(false);
            let port = get_mihomo_config(paths)
                .get("mixed-port")
                .and_then(|v| v.as_u64())
                .unwrap_or(7890) as u16;
            set_windows_sysproxy(enable, port)?;
            Ok(Value::Null)
        }

        // Traffic DB
        "queryTrafficUsageOverview" => {
            let dim = args.first().and_then(|v| v.as_str()).unwrap_or("host");
            let start = args.get(1).and_then(|v| v.as_i64()).unwrap_or(0);
            let end = args
                .get(2)
                .and_then(|v| v.as_i64())
                .unwrap_or_else(|| chrono::Utc::now().timestamp_millis());
            let bucket = args.get(3).and_then(|v| v.as_i64()).unwrap_or(60_000);
            let overview = state.traffic_db.query_overview(dim, start, end, bucket)?;
            #[cfg(target_os = "android")]
            if args.get(4).and_then(Value::as_bool) == Some(true) {
                let mut result = overview;
                result["routeSamples"] = state
                    .traffic_db
                    .recent_routes(chrono::Utc::now().timestamp_millis());
                return Ok(result);
            }
            Ok(overview)
        }
        "queryTrafficUsageBreakdown" => {
            let query = args.first().ok_or("Missing traffic query")?;
            let list = state.traffic_db.query_breakdown(query)?;
            Ok(Value::Array(list))
        }
        "clearTrafficUsage" => {
            state.traffic_db.clear_all()?;
            Ok(Value::Null)
        }
        "importTrafficUsage" => {
            let batch = args.first().ok_or("Missing traffic migration batch")?;
            state.traffic_db.import_batch(batch)?;
            Ok(Value::Null)
        }

        // Profiles
        "getProfileConfig" => Ok(get_profile_config(paths)),
        "setProfileConfig" => {
            let cfg = args
                .first()
                .cloned()
                .unwrap_or_else(|| json!({ "items": [] }));
            set_profile_config(paths, &cfg)?;
            let _ = app.emit("profileConfigUpdated", json!(null));
            Ok(Value::Null)
        }
        "getCurrentProfileItem" => {
            let cfg = get_profile_config(paths);
            let cur = cfg.get("current").and_then(|v| v.as_str()).unwrap_or("");
            let found = cfg
                .get("items")
                .and_then(|v| v.as_array())
                .and_then(|arr| {
                    arr.iter()
                        .find(|x| x.get("id").and_then(|v| v.as_str()) == Some(cur))
                })
                .cloned()
                .unwrap_or_else(|| json!({ "id": "default", "type": "local", "name": "Default" }));
            Ok(found)
        }
        "getProfileItem" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let cfg = get_profile_config(paths);
            let found = cfg
                .get("items")
                .and_then(|v| v.as_array())
                .and_then(|arr| {
                    arr.iter()
                        .find(|x| x.get("id").and_then(|v| v.as_str()) == Some(id))
                })
                .cloned()
                .unwrap_or(Value::Null);
            Ok(found)
        }
        "getProfileStr" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let txt = fs::read_to_string(paths.profile_file_path(id)).unwrap_or_default();
            Ok(Value::String(txt))
        }
        "setProfileStr" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let content = args.get(1).and_then(|v| v.as_str()).unwrap_or("");
            atomic_write_str(&paths.profile_file_path(id), content)?;
            let _ = mihomo.hot_reload(app).await;
            Ok(Value::Null)
        }
        "addProfileItem" => {
            let item = args.first().cloned().unwrap_or_else(|| json!({}));
            add_profile_item(paths, app, mihomo, item).await
        }
        "updateProfileItem" => {
            let item = args.first().cloned().unwrap_or_else(|| json!({}));
            update_profile_item(paths, item)?;
            let _ = app.emit("profileConfigUpdated", json!(null));
            Ok(Value::Null)
        }
        "removeProfileItem" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            remove_profile_item(paths, app, mihomo, id).await?;
            Ok(Value::Null)
        }
        "changeCurrentProfile" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            change_current_profile(paths, app, mihomo, id).await?;
            Ok(Value::Null)
        }
        "getProfileImportInfo" | "localSwitchNeedsDnsConfirm" => Ok(json!(false)),

        // Overrides
        "getOverrideConfig" => Ok(get_override_config(paths)),
        "setOverrideConfig" => {
            let cfg = args
                .first()
                .cloned()
                .unwrap_or_else(|| json!({ "items": [] }));
            set_override_config(paths, &cfg)?;
            let _ = app.emit("overrideConfigUpdated", json!(null));
            let _ = mihomo.hot_reload(app).await;
            Ok(Value::Null)
        }
        "getOverrideItem" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let cfg = get_override_config(paths);
            let found = cfg
                .get("items")
                .and_then(|v| v.as_array())
                .and_then(|arr| {
                    arr.iter()
                        .find(|x| x.get("id").and_then(|v| v.as_str()) == Some(id))
                })
                .cloned()
                .unwrap_or(Value::Null);
            Ok(found)
        }
        "addOverrideItem" | "updateOverrideItem" => {
            let mut item = args.first().cloned().unwrap_or_else(|| json!({}));
            let id = item
                .get("id")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("{:x}", chrono::Utc::now().timestamp_millis()));
            let ext = item
                .get("ext")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .unwrap_or("yaml")
                .to_string();
            if let Some(content) = item
                .get("file")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
            {
                atomic_write_str(&paths.override_file_path(&id, &ext), &content)?;
            }
            if let Some(obj) = item.as_object_mut() {
                obj.insert("id".to_string(), Value::String(id.clone()));
                obj.entry("ext".to_string())
                    .or_insert_with(|| Value::String(ext.clone()));
                obj.entry("type".to_string())
                    .or_insert_with(|| Value::String("local".to_string()));
                obj.insert(
                    "updated".to_string(),
                    json!(chrono::Utc::now().timestamp_millis()),
                );
                obj.remove("file");
            }
            let mut cfg = get_override_config(paths);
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
            }
            set_override_config(paths, &cfg)?;
            let _ = app.emit("overrideConfigUpdated", json!(null));
            let _ = mihomo.hot_reload(app).await;
            Ok(Value::Null)
        }
        "removeOverrideItem" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let mut cfg = get_override_config(paths);
            let mut ext = "yaml".to_string();
            if let Some(obj) = cfg.as_object_mut() {
                if let Some(arr) = obj.get_mut("items").and_then(|v| v.as_array_mut()) {
                    if let Some(found) = arr
                        .iter()
                        .find(|x| x.get("id").and_then(|v| v.as_str()) == Some(id))
                    {
                        if let Some(e) = found.get("ext").and_then(|v| v.as_str()) {
                            ext = e.to_string();
                        }
                    }
                    arr.retain(|x| x.get("id").and_then(|v| v.as_str()) != Some(id));
                }
            }
            set_override_config(paths, &cfg)?;
            let _ = fs::remove_file(paths.override_file_path(id, &ext));
            let _ = app.emit("overrideConfigUpdated", json!(null));
            let _ = mihomo.hot_reload(app).await;
            Ok(Value::Null)
        }
        "getOverride" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let ext = args.get(1).and_then(|v| v.as_str()).unwrap_or("yaml");
            let txt = fs::read_to_string(paths.override_file_path(id, ext)).unwrap_or_default();
            Ok(Value::String(txt))
        }
        "setOverride" => {
            let id = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let ext = args.get(1).and_then(|v| v.as_str()).unwrap_or("yaml");
            let content = args.get(2).and_then(|v| v.as_str()).unwrap_or("");
            atomic_write_str(&paths.override_file_path(id, ext), content)?;
            let _ = app.emit("overrideConfigUpdated", json!(null));
            let _ = mihomo.hot_reload(app).await;
            Ok(Value::Null)
        }

        // Catalog, Health, Local, Plugins lightweight fallbacks
        "getUnifiedProxyCatalog" => {
            if let Ok(raw) = fs::read_to_string(paths.proxy_catalog_path()) {
                if let Ok(val) = serde_json::from_str::<Value>(&raw) {
                    return Ok(val);
                }
            }
            Ok(json!({ "sources": [], "proxies": [], "groups": [] }))
        }
        "getProxyHealth" => {
            if let Ok(raw) = fs::read_to_string(paths.proxy_health_path()) {
                if let Ok(val) = serde_json::from_str::<Value>(&raw) {
                    return Ok(val);
                }
            }
            Ok(json!({}))
        }
        "getProxyTags" => Ok(json!({})),
        "getPluginConfig" => Ok(json!({ "items": [] })),
        "getLocalConfig" => Ok(json!({
            "version": 2,
            "revision": 0,
            "draft": { "sources": [], "modules": {} },
            "published": { "sources": [], "modules": {} }
        })),
        "getRuntimeConfigStr" => {
            let txt = fs::read_to_string(paths.work_config_path()).unwrap_or_default();
            Ok(Value::String(txt))
        }
        "getRuntimeConfig" => Ok(crate::config::read_yaml_as_json(&paths.work_config_path())),

        // Network helpers
        "fetchIPInfo" => {
            let url = args
                .first()
                .and_then(|v| v.as_str())
                .unwrap_or("https://api.ip.sb/geoip");
            let direct = args.get(1).and_then(|v| v.as_bool()).unwrap_or(false);
            fetch_ip_info(paths, url, direct).await
        }
        "measureLatency" => {
            let url = args
                .first()
                .and_then(|v| v.as_str())
                .unwrap_or("https://www.gstatic.com/generate_204");
            measure_latency(url).await
        }

        // Themes
        "resolveThemes" => Ok(json!([{ "key": "default.css", "label": "Default", "content": "" }])),
        "applyTheme"
        | "setNativeTheme"
        | "setTitleBarOverlay"
        | "updateTrayIcon"
        | "updateTrayIconImmediate"
        | "updateTrayMenu"
        | "updateFloatingWindow"
        | "startMonitor" => Ok(Value::Null),

        // Window controls (desktop only)
        "windowMinimize" => {
            #[cfg(desktop)]
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.minimize();
            }
            Ok(Value::Null)
        }
        "windowMaximize" => {
            #[cfg(desktop)]
            if let Some(w) = app.get_webview_window("main") {
                let is_max = w.is_maximized().unwrap_or(false);
                if is_max {
                    let _ = w.unmaximize();
                } else {
                    let _ = w.maximize();
                }
                let _ = app.emit("windowMaximizedState", json!(!is_max));
            }
            Ok(Value::Null)
        }
        "windowIsMaximized" => {
            #[cfg(desktop)]
            let is_max = app
                .get_webview_window("main")
                .and_then(|w| w.is_maximized().ok())
                .unwrap_or(false);
            #[cfg(not(desktop))]
            let is_max = false;
            Ok(json!(is_max))
        }
        "windowClose" | "closeMainWindow" => {
            #[cfg(desktop)]
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.hide();
            }
            Ok(Value::Null)
        }
        "showMainWindow" => {
            #[cfg(desktop)]
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.set_focus();
            }
            Ok(Value::Null)
        }
        "setAlwaysOnTop" => {
            let top = args.first().and_then(|v| v.as_bool()).unwrap_or(false);
            #[cfg(desktop)]
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.set_always_on_top(top);
            }
            #[cfg(not(desktop))]
            let _ = top;
            Ok(Value::Null)
        }
        "isAlwaysOnTop" => {
            #[cfg(desktop)]
            let top = app
                .get_webview_window("main")
                .and_then(|w| w.is_always_on_top().ok())
                .unwrap_or(false);
            #[cfg(not(desktop))]
            let top = false;
            Ok(json!(top))
        }
        "quitApp" => {
            mihomo.stop().await;
            app.exit(0);
            Ok(Value::Null)
        }
        "readTextFile" => {
            let p = args.first().and_then(|v| v.as_str()).unwrap_or("");
            let txt = fs::read_to_string(p).map_err(|e| e.to_string())?;
            Ok(Value::String(txt))
        }
        "checkAdminPrivileges"
        | "checkTunPermissions"
        | "checkMihomoCorePermissions"
        | "checkHighPrivilegeCore" => Ok(json!(is_elevated())),
        "checkAutoRun" => Ok(json!(false)),
        "showTunPermissionDialog" => Ok(json!(true)),
        "restartAsAdmin" => {
            restart_as_admin(app, mihomo).await?;
            Ok(Value::Null)
        }

        _ => Ok(Value::Null),
    }
}

fn is_sysproxy_enabled() -> bool {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(key) =
            hkcu.open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings")
        {
            let enabled: u32 = key.get_value("ProxyEnable").unwrap_or(0);
            return enabled == 1;
        }
        false
    }
    #[cfg(not(target_os = "windows"))]
    {
        false
    }
}

fn set_windows_sysproxy(enable: bool, port: u16) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::{HKEY_CURRENT_USER, KEY_WRITE};
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let key = hkcu
            .open_subkey_with_flags(
                "Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings",
                KEY_WRITE,
            )
            .map_err(|e| format!("Failed opening Internet Settings key: {e}"))?;
        let val: u32 = if enable { 1 } else { 0 };
        key.set_value("ProxyEnable", &val)
            .map_err(|e| format!("Failed setting ProxyEnable: {e}"))?;
        if enable {
            key.set_value("ProxyServer", &format!("127.0.0.1:{port}"))
                .map_err(|e| format!("Failed setting ProxyServer: {e}"))?;
        }
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (enable, port);
        Ok(())
    }
}

fn is_elevated() -> bool {
    static CACHED: OnceLock<bool> = OnceLock::new();
    *CACHED.get_or_init(|| {
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            let output = std::process::Command::new("whoami")
                .arg("/groups")
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            if let Ok(out) = output {
                let text = String::from_utf8_lossy(&out.stdout);
                return text.contains("S-1-16-12288") || text.contains("S-1-16-16384");
            }
            false
        }
        #[cfg(not(target_os = "windows"))]
        {
            false
        }
    })
}

async fn restart_as_admin(app: &AppHandle, mihomo: &Arc<MihomoManager>) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let exe = std::env::current_exe()
            .map_err(|e| format!("Failed to resolve current executable: {e}"))?;
        let exe_escaped = exe.to_string_lossy().replace('\'', "''");
        let ps_cmd = format!("Start-Process -FilePath '{exe_escaped}' -Verb RunAs");
        mihomo.stop().await;
        let status = std::process::Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_cmd])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| format!("Failed to request elevation: {e}"))?;
        if !status.success() {
            return Err("Elevation was cancelled or denied".to_string());
        }
        app.exit(0);
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, mihomo);
        Err("Elevation restart is only supported on Windows".to_string())
    }
}
