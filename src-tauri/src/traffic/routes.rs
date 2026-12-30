//! Recent Android routing evidence. Never written to SQLite or the application log.
use super::TrafficDb;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, VecDeque};

const WINDOW: i64 = 5 * 60_000;
const SLOW_MS: u32 = 1_500;

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all(serialize = "camelCase", deserialize = "PascalCase"))]
struct Sample {
    at: i64,
    host: String,
    network: String,
    rule: String,
    payload: String,
    group: String,
    node: String,
    lookup: u32,
    dial: u32,
    attempts: u32,
    error: String,
    #[serde(default)]
    wait_ms: u32,
    #[serde(skip_deserializing)]
    replied: bool,
    #[serde(skip)]
    waiting_id: Option<String>,
}

#[derive(Default)]
pub(super) struct RecentRoutes {
    // Keep a burst of ordinary connections from displacing failures.
    ordinary: VecDeque<Sample>,
    issues: VecDeque<Sample>,
    waiting: HashMap<String, (i64, bool)>,
}

impl RecentRoutes {
    fn save(&mut self, mut s: Sample) {
        s.host = s.host.trim_end_matches('.').to_ascii_lowercase();
        if s.host.len() > 253
            || !s.host.contains('.')
            || s.host.parse::<std::net::IpAddr>().is_ok()
            || !s.host.split('.').all(|label| {
                !label.is_empty()
                    && label.len() <= 63
                    && label
                        .bytes()
                        .all(|c| c.is_ascii_alphanumeric() || c == b'-')
            })
            || !matches!(s.network.as_str(), "tcp" | "udp")
            || !matches!(
                s.error.as_str(),
                "" | "waiting" | "timeout" | "dns" | "tls" | "blocked" | "refused" | "failed"
            )
        {
            return;
        }
        for field in [&mut s.rule, &mut s.payload, &mut s.group, &mut s.node] {
            if field.len() > 256
                || field.chars().any(char::is_control)
                || field.contains("://")
                || field.contains('@')
            {
                field.clear();
            }
        }
        let (queue, limit) =
            if s.error.is_empty() && s.attempts <= 1 && s.lookup.saturating_add(s.dial) < SLOW_MS {
                (&mut self.ordinary, 256)
            } else {
                (&mut self.issues, 128)
            };
        if queue.len() >= limit {
            queue.pop_front();
        }
        queue.push_back(s);
    }

    fn expire(&mut self, now: i64) {
        for queue in [&mut self.issues, &mut self.ordinary] {
            queue.retain(|s| s.at >= now - WINDOW && s.at <= now);
        }
    }

    // Time from the first observed upload, not from opening an idle socket.
    // This is a lower bound on waiting, never an HTTP or playback measurement.
    pub(super) fn observe(&mut self, snapshot: &Value, now: i64) {
        self.expire(now);
        let mut next = HashMap::new();
        for c in snapshot["connections"].as_array().into_iter().flatten() {
            let meta = &c["metadata"];
            if meta["type"] != "Tun" || c["upload"].as_u64().unwrap_or(0) == 0 {
                continue;
            }
            let Some(id) = c["id"].as_str().filter(|s| !s.is_empty() && s.len() <= 128) else {
                continue;
            };
            let Some(received) = c["download"].as_u64() else {
                continue;
            };
            let (start, mut reported) = self.waiting.remove(id).unwrap_or((now, false));
            let elapsed = now.saturating_sub(start).clamp(0, 600_000) as u32;
            if reported {
                // Only update the observation for this socket, never infer recovery
                // from another connection with the same hostname.
                if let Some(sample) = self
                    .issues
                    .iter_mut()
                    .rev()
                    .find(|s| s.waiting_id.as_deref() == Some(id))
                {
                    if received > 0 {
                        sample.replied = true;
                        sample.waiting_id = None;
                    } else {
                        sample.wait_ms = elapsed;
                    }
                }
            }
            if received > 0 {
                continue;
            }
            if !reported && elapsed >= 3000 {
                let chain = c["chains"].as_array();
                self.save(Sample {
                    at: now,
                    host: meta["host"]
                        .as_str()
                        .filter(|h| !h.is_empty())
                        .or_else(|| meta["sniffHost"].as_str())
                        .unwrap_or_default()
                        .into(),
                    network: meta["network"].as_str().unwrap_or_default().into(),
                    rule: c["rule"].as_str().unwrap_or_default().into(),
                    payload: c["rulePayload"].as_str().unwrap_or_default().into(),
                    group: chain
                        .and_then(|a| a.last())
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .into(),
                    node: c["chains"][0].as_str().unwrap_or_default().into(),
                    error: "waiting".into(),
                    wait_ms: elapsed,
                    waiting_id: Some(id.into()),
                    ..Default::default()
                });
                reported = true;
            }
            if next.len() < 1024 {
                next.insert(id.to_owned(), (start, reported));
            }
        }
        self.waiting = next;
    }
}

impl TrafficDb {
    pub fn record_route(&self, raw: &str, now: i64) {
        if raw.len() > 4096 {
            return;
        }
        let Ok(mut rec) = self.recorder.lock() else {
            return;
        };
        let Some(since) = rec.enabled_at else { return };
        let Ok(sample) = serde_json::from_str::<Sample>(raw) else {
            return;
        };
        if sample.at >= since.max(now - WINDOW) && sample.at <= now {
            rec.routes.save(sample);
        }
    }

    pub fn recent_routes(&self, now: i64) -> Value {
        let Ok(mut rec) = self.recorder.lock() else {
            return json!([]);
        };
        rec.routes.expire(now);
        let mut samples: Vec<_> = rec
            .routes
            .issues
            .iter()
            .chain(rec.routes.ordinary.iter())
            .collect();
        samples.sort_unstable_by_key(|s| std::cmp::Reverse(s.at));
        json!(samples)
    }
}
