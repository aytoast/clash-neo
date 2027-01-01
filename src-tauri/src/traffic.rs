#[cfg(any(test, target_os = "android"))]
mod history;
mod queries;
mod recording;
#[cfg(any(test, target_os = "android"))]
mod routes;
#[cfg(test)]
mod tests;

use std::path::Path;
use std::sync::Mutex;

use recording::Recorder;
use rusqlite::Connection;

const MINUTE_MS: i64 = 60_000;
const HOUR_MS: i64 = 3_600_000;
const DAY_MS: i64 = 86_400_000;

pub struct TrafficDb {
    conn: Mutex<Connection>,
    recorder: Mutex<Recorder>,
}

impl TrafficDb {
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create traffic db parent: {e}"))?;
        }
        let conn = Connection::open(path)
            .map_err(|e| format!("Failed to open traffic db {}: {e}", path.display()))?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 5000;
             PRAGMA cache_size = -4096;",
        )
        .map_err(|e| format!("Failed to set SQLite pragmas: {e}"))?;

        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap_or(0);
        if version == 0 {
            conn.execute_batch(
                "CREATE TABLE IF NOT EXISTS traffic_usage (
                   resolution INTEGER NOT NULL,
                   bucket INTEGER NOT NULL,
                   source_ip TEXT NOT NULL,
                   host TEXT NOT NULL,
                   outbound TEXT NOT NULL,
                   process TEXT NOT NULL,
                   upload INTEGER NOT NULL,
                   download INTEGER NOT NULL,
                   samples INTEGER NOT NULL,
                   PRIMARY KEY (resolution, bucket, source_ip, host, outbound, process)
                 ) WITHOUT ROWID, STRICT;
                 CREATE TABLE IF NOT EXISTS traffic_usage_batches (
                   id TEXT PRIMARY KEY,
                   created_at INTEGER NOT NULL
                 ) WITHOUT ROWID, STRICT;
                 PRAGMA user_version = 1;",
            )
            .map_err(|e| format!("Failed to migrate traffic db: {e}"))?;
        }

        let recorder = Recorder {
            #[cfg(any(test, target_os = "android"))]
            history_since: history::open(&conn).unwrap_or_else(|_| {
                eprintln!("Route history unavailable; continuing with live diagnostics");
                None
            }),
            ..Default::default()
        };
        Ok(Self {
            conn: Mutex::new(conn),
            recorder: Mutex::new(recorder),
        })
    }

    pub fn clear_all(&self) -> Result<(), String> {
        #[cfg(any(test, target_os = "android"))]
        let mut recorder = self.recorder.lock().map_err(|e| e.to_string())?;
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute_batch("DELETE FROM traffic_usage; DELETE FROM traffic_usage_batches;")
            .map_err(|e| e.to_string())?;
        #[cfg(any(test, target_os = "android"))]
        tx.execute("DELETE FROM route_history", [])
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        #[cfg(any(test, target_os = "android"))]
        {
            recorder.routes = Default::default();
        }
        Ok(())
    }
}
