use std::collections::HashMap;

use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::Value;

use super::{TrafficDb, DAY_MS, HOUR_MS, MINUTE_MS};

const UPSERT: &str = "INSERT INTO traffic_usage (
    resolution, bucket, source_ip, host, outbound, process, upload, download, samples
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (resolution, bucket, source_ip, host, outbound, process) DO UPDATE SET
    upload = upload + excluded.upload,
    download = download + excluded.download,
    samples = samples + excluded.samples";

#[derive(Default)]
pub(super) struct Recorder {
    pub(super) enabled_at: Option<i64>,
    #[cfg(any(test, target_os = "android"))]
    pub(super) routes: super::routes::RecentRoutes,
    #[cfg(any(test, target_os = "android"))]
    pub(super) history_since: Option<i64>,
    #[cfg(any(test, target_os = "android"))]
    pub(super) next_history_expiry: i64,
    pub(super) totals: HashMap<String, (i64, i64)>,
}

#[derive(Deserialize)]
struct ImportBatch<'a> {
    id: &'a str,
    #[serde(borrow)]
    records: Vec<Record<'a>>,
}

#[derive(Deserialize)]
struct Record<'a> {
    resolution: i64,
    bucket: i64,
    #[serde(rename = "sourceIP")]
    source_ip: &'a str,
    host: &'a str,
    outbound: &'a str,
    process: &'a str,
    upload: i64,
    download: i64,
    count: i64,
}

fn nonempty(value: &Value) -> Option<&str> {
    value.as_str().filter(|s| !s.is_empty())
}

impl TrafficDb {
    pub fn set_enabled(&self, enabled: bool) -> Result<(), String> {
        let mut recorder = self.recorder.lock().map_err(|e| e.to_string())?;
        if enabled != recorder.enabled_at.is_some() {
            #[cfg(any(test, target_os = "android"))]
            {
                recorder.routes = Default::default();
            }
            recorder.enabled_at = enabled.then(|| chrono::Utc::now().timestamp_millis());
            recorder.totals.clear();
        }
        Ok(())
    }

    pub fn record_snapshot(&self, payload: &Value, now: i64) -> Result<(), String> {
        let mut recorder = self.recorder.lock().map_err(|e| e.to_string())?;
        #[cfg(any(test, target_os = "android"))]
        if now >= recorder.next_history_expiry {
            if let Ok(conn) = self.conn.lock() {
                let _ = super::history::expire(&conn, now);
            }
            recorder.next_history_expiry = now.saturating_add(MINUTE_MS);
        }
        let Some(enabled_at) = recorder.enabled_at else {
            return Ok(());
        };
        #[cfg(any(test, target_os = "android"))]
        {
            let conn = recorder
                .history_since
                .and_then(|since| self.conn.lock().ok().map(|db| (db, since)));
            recorder.routes.observe(
                payload,
                now,
                conn.as_ref().map(|(db, since)| (&**db, *since)),
            );
        }
        let Some(connections) = payload["connections"].as_array() else {
            if payload.get("connections") == Some(&Value::Null) {
                recorder.totals.clear();
            }
            return Ok(());
        };

        let mut next = HashMap::with_capacity(connections.len());
        let mut changes = Vec::new();
        for c in connections {
            let Some(id) = nonempty(&c["id"]) else {
                continue;
            };
            let up = c["upload"].as_i64().unwrap_or(0).max(0);
            let dn = c["download"].as_i64().unwrap_or(0).max(0);
            let (old_up, old_dn) = recorder.totals.get(id).copied().unwrap_or_else(|| {
                let started = c["start"]
                    .as_str()
                    .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok());
                if started.is_some_and(|t| t.timestamp_millis() < enabled_at) {
                    (up, dn)
                } else {
                    (0, 0)
                }
            });
            next.insert(id.to_owned(), (up, dn));
            if up > old_up || dn > old_dn {
                changes.push((c, (up - old_up).max(0), (dn - old_dn).max(0)));
            }
        }

        // Advance counters only after the whole snapshot commits. A failed write
        // can then be recovered from the next cumulative connection update.
        if !changes.is_empty() {
            let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
            write_changes(&mut conn, now, changes).map_err(|e| e.to_string())?;
        }
        recorder.totals = next;
        Ok(())
    }

    pub fn import_batch(&self, payload: &Value) -> Result<(), String> {
        let batch = ImportBatch::deserialize(payload).map_err(|e| e.to_string())?;
        if batch.id.is_empty() || batch.records.len() > 500 {
            return Err("Invalid traffic migration batch".into());
        }
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let inserted = tx
            .execute(
                "INSERT OR IGNORE INTO traffic_usage_batches (id, created_at) VALUES (?, ?)",
                params![
                    format!("indexeddb:{}", batch.id),
                    chrono::Utc::now().timestamp_millis()
                ],
            )
            .map_err(|e| e.to_string())?;
        if inserted > 0 {
            let mut stmt = tx.prepare_cached(UPSERT).map_err(|e| e.to_string())?;
            for r in batch.records {
                if r.resolution <= 0 || r.upload < 0 || r.download < 0 || r.count < 0 {
                    return Err("Invalid traffic migration record".into());
                }
                stmt.execute(params![
                    r.resolution,
                    r.bucket,
                    r.source_ip,
                    r.host,
                    r.outbound,
                    r.process,
                    r.upload,
                    r.download,
                    r.count
                ])
                .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())
    }
}

fn write_changes(
    conn: &mut Connection,
    now: i64,
    changes: Vec<(&Value, i64, i64)>,
) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    let mut stmt = tx.prepare_cached(UPSERT)?;
    for (c, up, dn) in changes {
        let meta = &c["metadata"];
        let source = nonempty(&meta["sourceIP"]).unwrap_or("Inner");
        let host = nonempty(&meta["host"])
            .or_else(|| nonempty(&meta["sniffHost"]))
            .or_else(|| nonempty(&meta["destinationIP"]))
            .unwrap_or("Unknown");
        let process = nonempty(&meta["process"]).unwrap_or("Unknown");
        let outbound = nonempty(&c["chains"][0]).unwrap_or("DIRECT");
        for res in [MINUTE_MS, HOUR_MS, DAY_MS] {
            stmt.execute(params![
                res,
                now / res * res,
                source,
                host,
                outbound,
                process,
                up,
                dn,
                1
            ])?;
        }
    }
    drop(stmt);
    tx.commit()
}
