use std::collections::{HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use futures_util::StreamExt;
use rand::Rng;
use reqwest::Client;
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Emitter};
use tokio::process::{Child, Command};
use tokio::sync::{watch, Mutex};
use tokio::task::JoinHandle;
use tokio_tungstenite::{connect_async, tungstenite::client::IntoClientRequest};

use crate::config::{generate_runtime_config, get_mihomo_config, read_yaml_as_json};
use crate::paths::AppPaths;
use crate::traffic::TrafficDb;

// A tunnel started by Android may outlive the window that observes it, or
// already be carrying traffic when the first window is opened.
fn emit_core_event(app: Option<&AppHandle>, event: &str, value: Value) {
    #[cfg(target_os = "android")]
    let app = app.or_else(|| crate::android_vpn::APP.get());
    if let Some(app) = app {
        let _ = app.emit(event, value);
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
enum CoreReadyState {
    Starting,
    Ready,
    Failed(String),
}

pub struct MihomoManager {
    paths: AppPaths,
    http: Client,
    traffic_db: Arc<TrafficDb>,
    pub(crate) lifecycle: Mutex<()>,
    inner: Mutex<MihomoRuntime>,
    ready_tx: watch::Sender<CoreReadyState>,
    ready_rx: watch::Receiver<CoreReadyState>,
}

struct MihomoRuntime {
    child: Option<Child>,
    ctl_addr: String,
    secret: String,
    stream_tasks: Vec<JoinHandle<()>>,
    log_offset: u64,
}

impl MihomoManager {
    pub fn apply_traffic_config(&self, config: &Value) -> Result<(), String> {
        self.traffic_db
            .set_enabled(config["enableTrafficLogger"] == true)
    }

    pub fn new(paths: AppPaths, traffic_db: Arc<TrafficDb>) -> Self {
        let http = Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(15))
            .build()
            .unwrap_or_else(|_| Client::new());
        let (ready_tx, ready_rx) = watch::channel(CoreReadyState::Starting);

        Self {
            paths,
            http,
            traffic_db,
            lifecycle: Mutex::new(()),
            inner: Mutex::new(MihomoRuntime {
                child: None,
                ctl_addr: String::new(),
                secret: String::new(),
                stream_tasks: Vec::new(),
                log_offset: 0,
            }),
            ready_tx,
            ready_rx,
        }
    }

    pub async fn start(self: &Arc<Self>, app: AppHandle) -> Result<(), String> {
        let _lock = self.lifecycle.lock().await;
        self.start_locked(Some(&app)).await
    }

    #[cfg(target_os = "android")]
    pub(crate) async fn wait_for_tunnel(&self, timeout: Duration) -> bool {
        // The controller can answer /version before the providers and TUN are ready.
        tokio::time::timeout(timeout, async {
            loop {
                if let Ok(cfg) = self.get_json("/configs").await {
                    if cfg["tun"]["enable"] == true {
                        return true;
                    }
                }
                tokio::time::sleep(Duration::from_millis(150)).await;
            }
        })
        .await
        .unwrap_or(false)
    }

    pub(crate) async fn start_locked(
        self: &Arc<Self>,
        app: Option<&AppHandle>,
    ) -> Result<(), String> {
        #[cfg(target_os = "android")]
        crate::mobile_control::reset_rates();
        let _ = self.ready_tx.send(CoreReadyState::Starting);
        let res = self.start_inner(app).await;
        match &res {
            Ok(()) => {
                let _ = self.ready_tx.send(CoreReadyState::Ready);
            }
            Err(err) => {
                self.append_app_log(&format!("Mihomo start failed: {err}"));
                let _ = self.ready_tx.send(CoreReadyState::Failed(err.clone()));
                emit_core_event(app, "core-error", json!(err));
            }
        }
        res
    }

    async fn start_inner(self: &Arc<Self>, app: Option<&AppHandle>) -> Result<(), String> {
        self.stop().await;

        let port = find_free_port()?;
        let ctl_addr = format!("127.0.0.1:{port}");
        let secret = random_hex(16);

        generate_runtime_config(&self.paths, &ctl_addr, &secret)?;

        let bin = self.paths.mihomo_bin_path();
        if !bin.exists() {
            return Err(format!("Mihomo binary not found at {}", bin.display()));
        }

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if let Ok(meta) = fs::metadata(&bin) {
                let mut perms = meta.permissions();
                if perms.mode() & 0o111 == 0 {
                    perms.set_mode(0o755);
                    let _ = fs::set_permissions(&bin, perms);
                }
            }
        }

        let log_path = self.paths.data_dir.join("logs").join("tauri-core.log");
        let _ = fs::create_dir_all(self.paths.data_dir.join("logs"));
        let (stdout_cfg, stderr_cfg) = match OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(&log_path)
        {
            Ok(out_file) => match out_file.try_clone() {
                Ok(err_file) => (Stdio::from(out_file), Stdio::from(err_file)),
                Err(_) => (Stdio::from(out_file), Stdio::null()),
            },
            Err(_) => (Stdio::null(), Stdio::null()),
        };

        let mut cmd = Command::new(&bin);
        cmd.arg("-d")
            .arg(self.paths.work_dir())
            .arg("-f")
            .arg(self.paths.work_config_path())
            .arg("-ext-ctl")
            .arg(&ctl_addr)
            .arg("-secret")
            .arg(&secret)
            .stdin(Stdio::null())
            .stdout(stdout_cfg)
            .stderr(stderr_cfg);

        #[cfg(target_os = "windows")]
        {
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        #[cfg(target_os = "android")]
        crate::android_vpn::inherit(&mut cmd);
        let child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn {}: {e}", bin.display()))?;

        {
            let mut guard = self.inner.lock().await;
            guard.child = Some(child);
            guard.ctl_addr = ctl_addr.clone();
            guard.secret = secret.clone();
            guard.log_offset = 0;
        }

        let readiness = self.wait_until_ready(&ctl_addr, &secret, &log_path);
        #[cfg(target_os = "android")]
        let result = tokio::time::timeout(Duration::from_secs(16), readiness)
            .await
            .unwrap_or_else(|_| Err("Mihomo controller startup timed out".into()));
        #[cfg(not(target_os = "android"))]
        let result = readiness.await;
        if let Err(err) = result {
            self.stop().await;
            return Err(err);
        }
        emit_core_event(app, "core-started", json!(null));
        self.spawn_streams(app.cloned(), ctl_addr, secret).await;
        Ok(())
    }

    fn append_app_log(&self, line: &str) {
        let log_dir = self.paths.data_dir.join("logs");
        let _ = fs::create_dir_all(&log_dir);
        let log_path = log_dir.join("tauri-app.log");
        if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(&log_path) {
            use std::io::Write;
            let ts = chrono::Utc::now().to_rfc3339();
            let _ = writeln!(f, "[{ts}] {line}");
        }
    }

    pub async fn stop(&self) {
        let mut guard = self.inner.lock().await;
        for h in guard.stream_tasks.drain(..) {
            h.abort();
        }
        guard.ctl_addr.clear();
        guard.secret.clear();
        if let Some(mut child) = guard.child.take() {
            let _ = child.kill().await;
            let _ = child.wait().await;
        }
    }

    pub async fn hot_reload(&self, app: &AppHandle) -> Result<(), String> {
        let _lock = self.lifecycle.lock().await;
        let (ctl_addr, secret) = self.controller().await?;
        let merged = generate_runtime_config(&self.paths, &ctl_addr, &secret)?;
        let log_path = self.paths.data_dir.join("logs").join("tauri-core.log");
        let next_offset = fs::metadata(&log_path).map(|m| m.len()).unwrap_or(0);
        {
            let mut guard = self.inner.lock().await;
            guard.log_offset = next_offset;
        }
        let path_str = self.paths.work_config_path().to_string_lossy().to_string();
        self.put_json("/configs?force=true", json!({ "path": path_str }))
            .await?;
        let tun_wanted = merged
            .get("tun")
            .and_then(|t| t.get("enable"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        if tun_wanted {
            tokio::time::sleep(Duration::from_millis(350)).await;
        }
        let _ = app.emit("groupsUpdated", json!(null));
        let _ = app.emit("rulesUpdated", json!(null));
        Ok(())
    }

    async fn wait_until_ready(
        &self,
        ctl_addr: &str,
        secret: &str,
        log_path: &std::path::Path,
    ) -> Result<(), String> {
        let url = format!("http://{ctl_addr}/version");
        for _ in 0..150 {
            {
                let mut guard = self.inner.lock().await;
                if let Some(child) = guard.child.as_mut() {
                    if let Ok(Some(status)) = child.try_wait() {
                        let tail = read_log_tail(log_path);
                        return Err(if tail.is_empty() {
                            format!("Mihomo exited early with status {status}")
                        } else {
                            format!("Mihomo exited early ({status}): {tail}")
                        });
                    }
                }
            }
            let resp = self
                .http
                .get(&url)
                .header("Authorization", format!("Bearer {secret}"))
                .send()
                .await;
            if let Ok(r) = resp {
                if r.status().is_success() {
                    return Ok(());
                }
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        let tail = read_log_tail(log_path);
        Err(if tail.is_empty() {
            "Mihomo controller did not become ready in time".to_string()
        } else {
            format!("Mihomo controller did not become ready in time: {tail}")
        })
    }

    async fn spawn_streams(
        self: &Arc<Self>,
        app: Option<AppHandle>,
        ctl_addr: String,
        secret: String,
    ) {
        let mut tasks = Vec::new();
        for (endpoint, event_name) in [
            ("/traffic", "mihomoTraffic"),
            ("/logs?level=info", "mihomoLogs"),
            ("/memory", "mihomoMemory"),
        ] {
            let app_clone = app.clone();
            let addr = ctl_addr.clone();
            let sec = secret.clone();
            let ep = endpoint.to_string();
            let ev = event_name.to_string();
            tasks.push(tokio::spawn(async move {
                ws_forward_loop(app_clone, addr, sec, ep, ev).await;
            }));
        }

        // Connections stream also records byte deltas into SQLite traffic DB
        let app_clone = app.clone();
        let db = self.traffic_db.clone();
        tasks.push(tokio::spawn(async move {
            ws_connections_loop(app_clone, ctl_addr, secret, db).await;
        }));

        let mut guard = self.inner.lock().await;
        guard.stream_tasks = tasks;
    }

    async fn controller(&self) -> Result<(String, String), String> {
        let mut rx = self.ready_rx.clone();
        if *rx.borrow() == CoreReadyState::Starting {
            let _ = tokio::time::timeout(Duration::from_secs(12), async {
                while *rx.borrow() == CoreReadyState::Starting {
                    if rx.changed().await.is_err() {
                        break;
                    }
                }
            })
            .await;
        }
        let guard = self.inner.lock().await;
        if guard.ctl_addr.is_empty() {
            return match rx.borrow().clone() {
                CoreReadyState::Failed(err) => Err(err),
                _ => Err("Core is not running".to_string()),
            };
        }
        Ok((guard.ctl_addr.clone(), guard.secret.clone()))
    }

    pub async fn runtime_status(&self, elevated: bool, sys_proxy_active: bool) -> Value {
        let mut guard = self.inner.lock().await;
        let child_alive = match guard.child.as_mut() {
            Some(child) => matches!(child.try_wait(), Ok(None)),
            None => false,
        };
        let core_running = child_alive && !guard.ctl_addr.is_empty();
        let log_offset = guard.log_offset;
        drop(guard);

        let mihomo_cfg = get_mihomo_config(&self.paths);
        let tun_configured = mihomo_cfg
            .get("tun")
            .and_then(|t| t.get("enable"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let mode = mihomo_cfg
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("rule")
            .to_string();

        let log_path = self.paths.data_dir.join("logs").join("tauri-core.log");
        let recent_log = read_log_from_offset(&log_path, log_offset);
        let core_error = match self.ready_rx.borrow().clone() {
            CoreReadyState::Failed(err) => Some(err),
            _ => None,
        };
        let diag = evaluate_runtime_diagnostics(
            core_running,
            tun_configured,
            sys_proxy_active,
            elevated,
            &mode,
            &recent_log,
            core_error.as_deref(),
        );

        json!({
            "coreRunning": core_running,
            "tunConfigured": tun_configured,
            "tunActive": diag.tun_active,
            "sysProxyActive": core_running && sys_proxy_active && diag.error_code != Some("PORT_IN_USE"),
            "mode": mode,
            "errorCode": diag.error_code,
            "errorDetail": diag.error_detail,
            "tunError": if tun_configured && !diag.tun_active { diag.error_detail.clone() } else { None },
            "coreError": core_error,
        })
    }

    pub async fn get_json(&self, path: &str) -> Result<Value, String> {
        let (addr, secret) = self.controller().await?;
        let url = format!("http://{addr}{path}");
        let resp = self
            .http
            .get(&url)
            .header("Authorization", format!("Bearer {secret}"))
            .send()
            .await
            .map_err(|e| format!("GET {path} failed: {e}"))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(format!("GET {path} -> {status}: {text}"));
        }
        resp.json::<Value>()
            .await
            .map_err(|e| format!("Invalid JSON from {path}: {e}"))
    }

    pub async fn put_json(&self, path: &str, body: Value) -> Result<Value, String> {
        let (addr, secret) = self.controller().await?;
        let url = format!("http://{addr}{path}");
        let resp = self
            .http
            .put(&url)
            .header("Authorization", format!("Bearer {secret}"))
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("PUT {path} failed: {e}"))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(format!("PUT {path} -> {status}: {text}"));
        }
        let txt = resp.text().await.unwrap_or_default();
        if txt.trim().is_empty() {
            Ok(Value::Null)
        } else {
            Ok(serde_json::from_str(&txt).unwrap_or(Value::Null))
        }
    }

    pub async fn patch_json(&self, path: &str, body: Value) -> Result<Value, String> {
        let (addr, secret) = self.controller().await?;
        let url = format!("http://{addr}{path}");
        let resp = self
            .http
            .patch(&url)
            .header("Authorization", format!("Bearer {secret}"))
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("PATCH {path} failed: {e}"))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(format!("PATCH {path} -> {status}: {text}"));
        }
        Ok(Value::Null)
    }

    pub async fn post_empty(&self, path: &str) -> Result<(), String> {
        let (addr, secret) = self.controller().await?;
        let url = format!("http://{addr}{path}");
        let resp = self
            .http
            .post(&url)
            .header("Authorization", format!("Bearer {secret}"))
            .send()
            .await
            .map_err(|e| format!("POST {path} failed: {e}"))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(format!("POST {path} -> {status}: {text}"));
        }
        Ok(())
    }

    pub async fn delete_path(&self, path: &str) -> Result<(), String> {
        let (addr, secret) = self.controller().await?;
        let url = format!("http://{addr}{path}");
        let resp = self
            .http
            .delete(&url)
            .header("Authorization", format!("Bearer {secret}"))
            .send()
            .await
            .map_err(|e| format!("DELETE {path} failed: {e}"))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(format!("DELETE {path} -> {status}: {text}"));
        }
        Ok(())
    }

    pub async fn groups(&self, include_hidden: bool) -> Result<Value, String> {
        let mihomo_cfg = get_mihomo_config(&self.paths);
        let mode = mihomo_cfg
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("rule");
        if mode == "direct" {
            return Ok(Value::Array(Vec::new()));
        }
        let raw = self.get_json("/proxies").await?;
        let work_cfg = read_yaml_as_json(&self.paths.work_config_path());
        let configured_groups = work_cfg
            .get("proxy-groups")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        Ok(shape_mihomo_groups_ordered(
            &raw,
            &configured_groups,
            mode,
            include_hidden,
        ))
    }

    pub async fn change_proxy(
        &self,
        app: &AppHandle,
        group: &str,
        proxy: &str,
    ) -> Result<Value, String> {
        let enc = urlencoding::encode(group);
        let res = self
            .put_json(&format!("/proxies/{enc}"), json!({ "name": proxy }))
            .await?;
        let _ = app.emit("groupsUpdated", json!(null));
        Ok(res)
    }

    pub async fn unfixed_proxy(&self, app: &AppHandle, group: &str) -> Result<Value, String> {
        let enc = urlencoding::encode(group);
        self.delete_path(&format!("/proxies/{enc}/fixed")).await?;
        let _ = app.emit("groupsUpdated", json!(null));
        Ok(Value::Null)
    }

    pub async fn proxy_delay(&self, proxy: &str, test_url: Option<&str>) -> Result<Value, String> {
        let enc = urlencoding::encode(proxy);
        let target = test_url.unwrap_or("https://www.gstatic.com/generate_204");
        let enc_url = urlencoding::encode(target);
        self.get_json(&format!("/proxies/{enc}/delay?url={enc_url}&timeout=5000"))
            .await
    }

    pub async fn group_delay(&self, group: &str, test_url: Option<&str>) -> Result<Value, String> {
        let enc = urlencoding::encode(group);
        let target = test_url.unwrap_or("https://www.gstatic.com/generate_204");
        let enc_url = urlencoding::encode(target);
        self.get_json(&format!("/group/{enc}/delay?url={enc_url}&timeout=5000"))
            .await
    }
}

#[cfg(test)]
pub fn shape_mihomo_groups(proxies_resp: &Value, include_hidden: bool) -> Value {
    shape_mihomo_groups_ordered(proxies_resp, &[], "rule", include_hidden)
}

pub fn shape_mihomo_groups_ordered(
    proxies_resp: &Value,
    configured_groups: &[Value],
    mode: &str,
    include_hidden: bool,
) -> Value {
    let Some(proxies_map) = proxies_resp.get("proxies").and_then(|v| v.as_object()) else {
        return Value::Array(Vec::new());
    };

    let mut groups: Vec<Value> = Vec::new();
    let mut test_urls: HashMap<String, String> = HashMap::new();
    let mut ordered_names: Vec<String> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for grp in configured_groups {
        if let Some(name) = grp.get("name").and_then(|v| v.as_str()) {
            if let Some(url) = grp.get("url").and_then(|v| v.as_str()) {
                test_urls.insert(name.to_string(), url.to_string());
            }
            if seen.insert(name.to_string()) {
                ordered_names.push(name.to_string());
            }
        }
    }

    if ordered_names.is_empty() {
        let global_all: Vec<String> = proxies_map
            .get("GLOBAL")
            .and_then(|g| g.get("all"))
            .and_then(|a| a.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        for name in global_all {
            if seen.insert(name.clone()) {
                ordered_names.push(name);
            }
        }
        for name in proxies_map.keys() {
            if seen.insert(name.clone()) {
                ordered_names.push(name.clone());
            }
        }
    } else if seen.insert("GLOBAL".to_string()) {
        ordered_names.push("GLOBAL".to_string());
    }

    for name in ordered_names {
        let Some(obj) = proxies_map.get(&name).and_then(|v| v.as_object()) else {
            continue;
        };
        let Some(all_arr) = obj.get("all").and_then(|v| v.as_array()) else {
            continue;
        };
        if !include_hidden && obj.get("hidden").and_then(|v| v.as_bool()).unwrap_or(false) {
            continue;
        }
        let expanded_all: Vec<Value> = all_arr
            .iter()
            .filter_map(|member| {
                let member_name = member.as_str()?;
                if let Some(m) = proxies_map.get(member_name) {
                    Some(m.clone())
                } else {
                    Some(json!({ "name": member_name, "type": "Unknown", "alive": true, "history": [] }))
                }
            })
            .collect();

        let mut group_obj: Map<String, Value> = obj.clone();
        if let Some(url) = test_urls.get(&name) {
            group_obj.insert("testUrl".to_string(), Value::String(url.clone()));
        }
        group_obj.insert("all".to_string(), Value::Array(expanded_all));
        groups.push(Value::Object(group_obj));
    }

    if mode == "global" {
        if let Some(pos) = groups
            .iter()
            .position(|g| g.get("name").and_then(|v| v.as_str()) == Some("GLOBAL"))
        {
            if pos > 0 {
                let global = groups.remove(pos);
                groups.insert(0, global);
            }
        }
    }

    Value::Array(groups)
}

async fn ws_forward_loop(
    app: Option<AppHandle>,
    ctl_addr: String,
    secret: String,
    endpoint: String,
    event_name: String,
) {
    loop {
        let ws_url = format!("ws://{ctl_addr}{endpoint}");
        if let Ok(mut req) = ws_url.into_client_request() {
            if let Ok(hv) = format!("Bearer {secret}").parse() {
                req.headers_mut().insert("Authorization", hv);
            }
            if let Ok((mut stream, _)) = connect_async(req).await {
                while let Some(msg) = stream.next().await {
                    match msg {
                        Ok(m) if m.is_text() => {
                            if let Ok(text) = m.to_text() {
                                if let Ok(val) = serde_json::from_str::<Value>(text) {
                                    #[cfg(target_os = "android")]
                                    if endpoint == "/traffic" {
                                        crate::mobile_control::record_rates(&val);
                                    } else if event_name == "mihomoLogs" {
                                        if let Some(raw) = val["payload"]
                                            .as_str()
                                            .and_then(|p| p.strip_prefix("[NeoRoute] "))
                                        {
                                            if let Some(st) = crate::android_vpn::STATE.get() {
                                                st.traffic_db.record_route(
                                                    raw,
                                                    chrono::Utc::now().timestamp_millis(),
                                                );
                                            }
                                            continue;
                                        }
                                    }
                                    emit_core_event(app.as_ref(), &event_name, val);
                                }
                            }
                        }
                        Ok(m) if m.is_close() => break,
                        Err(_) => break,
                        _ => {}
                    }
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(1200)).await;
    }
}

async fn ws_connections_loop(
    app: Option<AppHandle>,
    ctl_addr: String,
    secret: String,
    traffic_db: Arc<TrafficDb>,
) {
    loop {
        let ws_url = format!("ws://{ctl_addr}/connections");
        if let Ok(mut req) = ws_url.into_client_request() {
            if let Ok(hv) = format!("Bearer {secret}").parse() {
                req.headers_mut().insert("Authorization", hv);
            }
            if let Ok((mut stream, _)) = connect_async(req).await {
                while let Some(msg) = stream.next().await {
                    match msg {
                        Ok(m) if m.is_text() => {
                            if let Ok(text) = m.to_text() {
                                if let Ok(val) = serde_json::from_str::<Value>(text) {
                                    let now = chrono::Utc::now().timestamp_millis();
                                    if let Err(err) = traffic_db.record_snapshot(&val, now) {
                                        eprintln!("Traffic recording failed: {err}");
                                    }
                                    emit_core_event(app.as_ref(), "mihomoConnections", val);
                                }
                            }
                        }
                        Ok(m) if m.is_close() => break,
                        Err(_) => break,
                        _ => {}
                    }
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(1200)).await;
    }
}

struct RuntimeDiagnostics {
    tun_active: bool,
    error_code: Option<&'static str>,
    error_detail: Option<String>,
}

fn extract_mihomo_msg(line: &str) -> String {
    if let Some(pos) = line.find("msg=\"") {
        let rest = &line[pos + 5..];
        if let Some(end) = rest.rfind('"') {
            return rest[..end].to_string();
        }
        return rest.trim().to_string();
    }
    line.trim().to_string()
}

fn read_log_from_offset(path: &std::path::Path, offset: u64) -> String {
    use std::io::{Read, Seek, SeekFrom};
    let Ok(mut file) = fs::File::open(path) else {
        return String::new();
    };
    let len = file.metadata().map(|m| m.len()).unwrap_or(0);
    let start = if offset <= len { offset } else { 0 };
    if file.seek(SeekFrom::Start(start)).is_err() {
        return String::new();
    }
    let mut buf = String::new();
    let _ = file.read_to_string(&mut buf);
    buf
}

fn evaluate_runtime_diagnostics(
    core_running: bool,
    tun_configured: bool,
    sys_proxy_active: bool,
    elevated: bool,
    mode: &str,
    recent_log: &str,
    core_error: Option<&str>,
) -> RuntimeDiagnostics {
    if !core_running {
        let detail = core_error
            .map(|s| s.to_string())
            .unwrap_or_else(|| "Mihomo core process is not running".to_string());
        let code = if detail.contains("binary not found") {
            "CORE_BIN_MISSING"
        } else if detail.contains("did not become ready") {
            "CORE_START_TIMEOUT"
        } else if detail.contains("Failed to serialize") || detail.contains("config") {
            "CORE_CONFIG_ERROR"
        } else {
            "CORE_NOT_RUNNING"
        };
        return RuntimeDiagnostics {
            tun_active: false,
            error_code: Some(code),
            error_detail: Some(detail),
        };
    }

    let port_conflict_line = recent_log.lines().rev().find(|l| {
        l.contains("Only one usage of each socket address") || l.contains("address already in use")
    });

    if tun_configured {
        #[cfg(target_os = "windows")]
        if !elevated {
            return RuntimeDiagnostics {
                tun_active: false,
                error_code: Some("TUN_ADMIN_REQUIRED"),
                error_detail: Some(
                    "Administrator permission required to start TUN adapter".to_string(),
                ),
            };
        }
        #[cfg(not(target_os = "windows"))]
        let _ = elevated;

        if let Some(err_line) = recent_log.lines().rev().find(|l| {
            l.contains("Start TUN listening error") || l.contains("configure tun interface:")
        }) {
            let msg = extract_mihomo_msg(err_line);
            let code = if msg.contains("Access is denied") {
                "TUN_ADMIN_REQUIRED"
            } else if msg.contains("already exists")
                || msg.contains("Cannot create a file")
                || msg.contains("in use")
            {
                "TUN_ADAPTER_CONFLICT"
            } else {
                "TUN_BIND_FAILED"
            };
            return RuntimeDiagnostics {
                tun_active: false,
                error_code: Some(code),
                error_detail: Some(msg),
            };
        }

        if mode == "direct" {
            return RuntimeDiagnostics {
                tun_active: true,
                error_code: Some("MODE_DIRECT"),
                error_detail: Some("Proxy mode is Direct; traffic bypasses VPN".to_string()),
            };
        }

        return RuntimeDiagnostics {
            tun_active: true,
            error_code: None,
            error_detail: None,
        };
    }

    if sys_proxy_active {
        if let Some(conflict) = port_conflict_line {
            return RuntimeDiagnostics {
                tun_active: false,
                error_code: Some("PORT_IN_USE"),
                error_detail: Some(extract_mihomo_msg(conflict)),
            };
        }
        if mode == "direct" {
            return RuntimeDiagnostics {
                tun_active: false,
                error_code: Some("MODE_DIRECT"),
                error_detail: Some("Proxy mode is Direct; traffic bypasses VPN".to_string()),
            };
        }
    }

    RuntimeDiagnostics {
        tun_active: false,
        error_code: None,
        error_detail: None,
    }
}

fn read_log_tail(path: &std::path::Path) -> String {
    let Ok(raw) = fs::read_to_string(path) else {
        return String::new();
    };
    raw.lines()
        .rev()
        .find(|l| l.contains("level=error") || l.contains("level=fatal") || !l.trim().is_empty())
        .map(|l| l.trim().to_string())
        .unwrap_or_default()
}

fn find_free_port() -> Result<u16, String> {
    let listener = std::net::TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Failed to bind free port: {e}"))?;
    listener
        .local_addr()
        .map(|a| a.port())
        .map_err(|e| format!("Failed to read local port: {e}"))
}

pub fn random_hex(bytes: usize) -> String {
    let mut rng = rand::rng();
    let mut out = String::with_capacity(bytes * 2);
    for _ in 0..bytes {
        let b: u8 = rng.random();
        out.push_str(&format!("{b:02x}"));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shape_mihomo_groups_expands_members_and_skips_hidden() {
        let resp = json!({
            "proxies": {
                "GLOBAL": { "name": "GLOBAL", "type": "Selector", "now": "Proxy", "all": ["Proxy", "HiddenGrp"] },
                "Proxy": { "name": "Proxy", "type": "Selector", "now": "HK-1", "all": ["HK-1", "DIRECT"] },
                "HiddenGrp": { "name": "HiddenGrp", "type": "Selector", "hidden": true, "all": ["HK-1"] },
                "HK-1": { "name": "HK-1", "type": "Shadowsocks", "history": [{"delay": 32}] },
                "DIRECT": { "name": "DIRECT", "type": "Direct", "history": [] }
            }
        });
        let visible = shape_mihomo_groups(&resp, false);
        let arr = visible.as_array().unwrap();
        assert_eq!(arr.len(), 2);
        assert_eq!(arr[0]["name"], "Proxy");
        assert_eq!(arr[1]["name"], "GLOBAL");
        assert_eq!(arr[0]["all"][0]["name"], "HK-1");
        assert_eq!(arr[0]["all"][0]["history"][0]["delay"], 32);
    }

    #[test]
    fn evaluate_runtime_diagnostics_reports_exact_error_codes() {
        let stopped = evaluate_runtime_diagnostics(false, true, false, true, "rule", "", None);
        assert!(!stopped.tun_active);
        assert_eq!(stopped.error_code, Some("CORE_NOT_RUNNING"));

        let off = evaluate_runtime_diagnostics(true, false, false, true, "rule", "", None);
        assert!(!off.tun_active);
        assert_eq!(off.error_code, None);

        let denied = evaluate_runtime_diagnostics(
            true,
            true,
            false,
            true,
            "rule",
            r#"time="2026" level=error msg="Start TUN listening error: configure tun interface: Access is denied.""#,
            None,
        );
        assert!(!denied.tun_active);
        assert_eq!(denied.error_code, Some("TUN_ADMIN_REQUIRED"));

        let conflict = evaluate_runtime_diagnostics(
            true,
            true,
            false,
            true,
            "rule",
            r#"time="2026" level=error msg="Start TUN listening error: configure tun interface: Cannot create a file when that file already exists.""#,
            None,
        );
        assert!(!conflict.tun_active);
        assert_eq!(conflict.error_code, Some("TUN_ADAPTER_CONFLICT"));

        let port_busy = evaluate_runtime_diagnostics(
            true,
            false,
            true,
            true,
            "rule",
            r#"time="2026" level=error msg="Start Mixed(http+socks) server error: listen tcp :7890: bind: Only one usage of each socket address""#,
            None,
        );
        assert_eq!(port_busy.error_code, Some("PORT_IN_USE"));

        #[cfg(target_os = "windows")]
        {
            let non_admin =
                evaluate_runtime_diagnostics(true, true, false, false, "rule", "", None);
            assert!(!non_admin.tun_active);
            assert_eq!(non_admin.error_code, Some("TUN_ADMIN_REQUIRED"));
        }

        let healthy = evaluate_runtime_diagnostics(
            true,
            true,
            false,
            true,
            "rule",
            r#"level=info msg="TUN listening""#,
            None,
        );
        assert!(healthy.tun_active);
        assert_eq!(healthy.error_code, None);
    }
}
