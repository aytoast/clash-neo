//! Android routing evidence. Store only validated fields, never the original log or socket ID.
use super::{TrafficDb, DAY_MS};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, VecDeque};

const WINDOW: i64 = 5 * 60_000;
const SLOW_MS: u32 = 1_500;

pub(super) fn valid_package(name: &str) -> bool {
    name == "android"
        || (name.len() <= 255
            && name.contains('.')
            && name.split('.').all(|part| {
                let mut bytes = part.bytes();
                bytes.next().is_some_and(|b| b.is_ascii_alphabetic())
                    && bytes.all(|b| b.is_ascii_alphanumeric() || b == b'_')
            }))
}

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all(serialize = "camelCase", deserialize = "PascalCase"))]
struct Sample {
    at: i64,
    host: String,
    #[serde(default)]
    port: u16,
    #[serde(default)]
    package: String,
    #[serde(default)]
    uid: u32,
    #[serde(default)]
    phase: String,
    #[serde(default)]
    retransmits: u32,
    #[serde(default)]
    dropped_packets: u32,
    #[serde(default)]
    tcp_measured: bool,
    #[serde(default)]
    bytes_out: u64,
    #[serde(default)]
    bytes_in: u64,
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

enum Wait {
    Pending,
    Reported(Option<i64>),
}

impl Sample {
    fn persist(&self, conn: &Connection, issue: bool) -> rusqlite::Result<i64> {
        let expires = self
            .at
            .saturating_add(if issue { 7 * DAY_MS } else { DAY_MS });
        conn.prepare_cached("INSERT INTO route_history
            (at,expires,issue,host,network,rule,payload,policy,node,lookup,dial,attempts,error,wait_ms,replied,port,
             package,uid,phase,retransmits,tcp_measured,bytes_out,bytes_in,dropped_packets)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")?
            .insert(params![self.at, expires, issue, self.host, self.network, self.rule, self.payload,
                self.group, self.node, self.lookup, self.dial, self.attempts, self.error,
                self.wait_ms, self.replied, self.port, self.package, self.uid, self.phase,
                self.retransmits, self.tcp_measured, self.bytes_out, self.bytes_in, self.dropped_packets])
    }
}

#[derive(Default)]
pub(super) struct RecentRoutes {
    // Keep a burst of ordinary connections from displacing failures.
    ordinary: VecDeque<Sample>,
    issues: VecDeque<Sample>,
    waiting: HashMap<String, (i64, Wait)>,
}

impl RecentRoutes {
    fn save(&mut self, mut s: Sample, db: Option<&Connection>) -> Option<i64> {
        if !valid_package(&s.package) {
            s.package.clear();
        }
        match s.phase.as_str() {
            "" => s.phase = "setup".into(),
            "proxy"
                if s.host.is_empty()
                    && s.network == "tcp"
                    && s.tcp_measured
                    && s.uid == 0
                    && s.package.is_empty()
                    && !s.node.is_empty() => {}
            "setup" | "waiting" | "transport" => {}
            _ => return None,
        }
        s.host = s.host.trim_end_matches('.').to_ascii_lowercase();
        let ip = s.host.parse::<std::net::IpAddr>().ok();
        if s.host.len() > 253
            || (s.phase != "proxy"
                && ip.is_none()
                && (!s.host.contains('.')
                    || !s.host.split('.').all(|label| {
                        !label.is_empty()
                            && label.len() <= 63
                            && label
                                .bytes()
                                .all(|c| c.is_ascii_alphanumeric() || c == b'-')
                    })))
            || !matches!(s.network.as_str(), "tcp" | "udp")
            || !matches!(
                s.error.as_str(),
                "" | "waiting"
                    | "timeout"
                    | "dns"
                    | "tls"
                    | "blocked"
                    | "refused"
                    | "failed"
                    | "retransmit"
                    | "no_reply"
                    | "reset"
                    | "udp_drop"
            )
        {
            return None;
        }
        if let Some(addr) = ip {
            s.host = addr.to_string();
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
        let issue = !s.error.is_empty()
            || (s.phase != "transport"
                && (s.attempts > 1 || s.lookup.saturating_add(s.dial) >= SLOW_MS));
        let row = db.and_then(|conn| {
            s.persist(conn, issue)
                .map_err(|_| {
                    eprintln!("Unable to write route observation");
                })
                .ok()
        });
        // The recent activity screen groups domain-based setup and waiting observations.
        if ip.is_some() || matches!(s.phase.as_str(), "transport" | "proxy") {
            return row;
        }
        let (queue, limit) = if issue {
            (&mut self.issues, 128)
        } else {
            (&mut self.ordinary, 256)
        };
        if queue.len() >= limit {
            queue.pop_front();
        }
        queue.push_back(s);
        row
    }

    fn expire(&mut self, now: i64) {
        for queue in [&mut self.issues, &mut self.ordinary] {
            queue.retain(|s| s.at >= now - WINDOW && s.at <= now);
        }
    }

    // Time from the first observed upload, not from opening an idle socket.
    // This is a lower bound on waiting, never an HTTP or playback measurement.
    pub(super) fn observe(
        &mut self,
        snapshot: &Value,
        now: i64,
        history: Option<(&Connection, i64)>,
    ) {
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
            let (start, mut state) = self.waiting.remove(id).unwrap_or((now, Wait::Pending));
            let db = history
                .filter(|(_, since)| start >= *since)
                .map(|(conn, _)| conn);
            let elapsed = now.saturating_sub(start).clamp(0, 600_000) as u32;
            if let Wait::Reported(row) = state {
                // Retain the SQLite row ID in memory even after the five-minute UI window.
                if let (Some(conn), Some(row)) = (db, row) {
                    let _ = conn
                        .prepare_cached(
                            "UPDATE route_history SET
                        wait_ms=CASE WHEN ?1 THEN wait_ms ELSE ?2 END, replied=?1
                        WHERE id=?3 AND (replied<>?1 OR wait_ms<>?2)",
                        )
                        .and_then(|mut stmt| stmt.execute(params![received > 0, elapsed, row]));
                }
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
            if matches!(state, Wait::Pending) && elapsed >= 3000 {
                let chain = c["chains"].as_array();
                let row = self.save(
                    Sample {
                        at: now,
                        phase: "waiting".into(),
                        package: meta["process"].as_str().unwrap_or_default().into(),
                        uid: meta["uid"]
                            .as_u64()
                            .and_then(|uid| u32::try_from(uid).ok())
                            .unwrap_or_default(),
                        host: meta["host"]
                            .as_str()
                            .filter(|h| !h.is_empty())
                            .or_else(|| meta["sniffHost"].as_str().filter(|h| !h.is_empty()))
                            .or_else(|| {
                                meta["destinationIP"]
                                    .as_str()
                                    .filter(|ip| ip.parse::<std::net::IpAddr>().is_ok())
                            })
                            .unwrap_or_default()
                            .into(),
                        port: meta["destinationPort"]
                            .as_u64()
                            .and_then(|port| u16::try_from(port).ok())
                            .or_else(|| meta["destinationPort"].as_str()?.parse().ok())
                            .unwrap_or_default(),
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
                    },
                    db,
                );
                state = Wait::Reported(row);
            }
            if next.len() < 1024 {
                next.insert(id.to_owned(), (start, state));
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
            let conn = rec
                .history_since
                .filter(|start| sample.at >= *start)
                .and_then(|_| self.conn.lock().ok());
            if let Some(db) = conn.as_deref() {
                let _ = super::history::expire(db, now);
            }
            rec.routes.save(sample, conn.as_deref());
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
