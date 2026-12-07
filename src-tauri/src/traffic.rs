use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::Mutex;

use rusqlite::{params, Connection};
use serde_json::{json, Value};

const TRAFFIC_USAGE_RESULT_LIMIT: usize = 50;
const MINUTE_MS: i64 = 60_000;
const HOUR_MS: i64 = 3_600_000;
const DAY_MS: i64 = 86_400_000;

pub struct TrafficDb {
    conn: Mutex<Connection>,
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

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn record_sample(
        &self,
        ts_ms: i64,
        source_ip: &str,
        host: &str,
        outbound: &str,
        process: &str,
        upload: i64,
        download: i64,
    ) -> Result<(), String> {
        if upload <= 0 && download <= 0 {
            return Ok(());
        }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
        let mut stmt = tx
            .prepare_cached(
                "INSERT INTO traffic_usage (
                   resolution, bucket, source_ip, host, outbound, process, upload, download, samples
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
                 ON CONFLICT (resolution, bucket, source_ip, host, outbound, process) DO UPDATE SET
                   upload = upload + excluded.upload,
                   download = download + excluded.download,
                   samples = samples + 1",
            )
            .map_err(|e| e.to_string())?;

        for res in [MINUTE_MS, HOUR_MS, DAY_MS] {
            let bucket = (ts_ms / res) * res;
            stmt.execute(params![
                res,
                bucket,
                source_ip,
                host,
                outbound,
                process,
                upload,
                download
            ])
            .map_err(|e| e.to_string())?;
        }
        drop(stmt);
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn query_overview(
        &self,
        dimension: &str,
        start_time: i64,
        end_time: i64,
        bucket_size_ms: i64,
    ) -> Result<Value, String> {
        let col = dimension_column(dimension)?;
        let span = (end_time - start_time).max(1);
        let resolution = if span <= 2 * HOUR_MS {
            MINUTE_MS
        } else if span <= 3 * DAY_MS {
            HOUR_MS
        } else {
            DAY_MS
        };
        let bucket_ms = bucket_size_ms.max(resolution);

        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let (total_up, total_down, total_count): (i64, i64, i64) = conn
            .query_row(
                "SELECT COALESCE(SUM(upload), 0), COALESCE(SUM(download), 0), COALESCE(SUM(samples), 0)
                 FROM traffic_usage WHERE resolution = ? AND bucket BETWEEN ? AND ?",
                params![resolution, start_time, end_time],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .map_err(|e| e.to_string())?;

        let mut trend_stmt = conn
            .prepare_cached(
                "SELECT CAST(bucket / ? AS INTEGER) * ? AS ts,
                        COALESCE(SUM(upload), 0),
                        COALESCE(SUM(download), 0)
                 FROM traffic_usage
                 WHERE resolution = ? AND bucket BETWEEN ? AND ?
                 GROUP BY CAST(bucket / ? AS INTEGER)
                 ORDER BY ts",
            )
            .map_err(|e| e.to_string())?;
        let trend_rows = trend_stmt
            .query_map(
                params![
                    bucket_ms,
                    bucket_ms,
                    resolution,
                    start_time,
                    end_time,
                    bucket_ms
                ],
                |row| {
                    Ok(json!({
                        "timestamp": row.get::<_, i64>(0)?,
                        "upload": row.get::<_, i64>(1)?,
                        "download": row.get::<_, i64>(2)?,
                    }))
                },
            )
            .map_err(|e| e.to_string())?;
        let mut trend = Vec::new();
        for r in trend_rows {
            trend.push(r.map_err(|e| e.to_string())?);
        }

        let top_sql = format!(
            "SELECT {col} AS k,
                    COALESCE(SUM(upload), 0) AS up,
                    COALESCE(SUM(download), 0) AS dn,
                    COALESCE(SUM(samples), 0) AS cnt
             FROM traffic_usage
             WHERE resolution = ? AND bucket BETWEEN ? AND ?
             GROUP BY {col}
             ORDER BY (up + dn) DESC
             LIMIT {TRAFFIC_USAGE_RESULT_LIMIT}"
        );
        let mut top_stmt = conn.prepare(&top_sql).map_err(|e| e.to_string())?;
        let top_rows = top_stmt
            .query_map(params![resolution, start_time, end_time], |row| {
                let k: String = row.get(0)?;
                let up: i64 = row.get(1)?;
                let dn: i64 = row.get(2)?;
                let cnt: i64 = row.get(3)?;
                Ok(json!({
                    "key": k,
                    "upload": up,
                    "download": dn,
                    "total": up + dn,
                    "count": cnt,
                }))
            })
            .map_err(|e| e.to_string())?;
        let mut top_dimensions = Vec::new();
        for r in top_rows {
            top_dimensions.push(r.map_err(|e| e.to_string())?);
        }

        // Build compact timeline sessions grouped by (host, process, outbound)
        let mut sess_stmt = conn
            .prepare_cached(
                "SELECT host, process, outbound, bucket,
                        COALESCE(SUM(upload), 0), COALESCE(SUM(download), 0), COALESCE(SUM(samples), 0)
                 FROM traffic_usage
                 WHERE resolution = ? AND bucket BETWEEN ? AND ?
                 GROUP BY host, process, outbound, bucket
                 ORDER BY bucket ASC
                 LIMIT 2000",
            )
            .map_err(|e| e.to_string())?;
        let sess_rows = sess_stmt
            .query_map(params![resolution, start_time, end_time], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i64>(3)?,
                    row.get::<_, i64>(4)?,
                    row.get::<_, i64>(5)?,
                    row.get::<_, i64>(6)?,
                ))
            })
            .map_err(|e| e.to_string())?;

        #[allow(clippy::type_complexity)]
        let mut grouped: HashMap<(String, String, String), Vec<(i64, i64, i64, i64)>> =
            HashMap::new();
        for row in sess_rows {
            let (host, process, outbound, bucket, up, dn, cnt) = row.map_err(|e| e.to_string())?;
            grouped
                .entry((host, process, outbound))
                .or_default()
                .push((bucket, up, dn, cnt));
        }

        let mut sessions: Vec<(i64, Value)> = grouped
            .into_iter()
            .map(|((host, process, outbound), buckets)| {
                let mut total_up = 0i64;
                let mut total_dn = 0i64;
                let mut total_cnt = 0i64;
                let mut latest_ts = 0i64;
                let mut spans = Vec::new();
                for (b, up, dn, cnt) in buckets {
                    total_up += up;
                    total_dn += dn;
                    total_cnt += cnt;
                    let end = b + resolution;
                    if end > latest_ts {
                        latest_ts = end;
                    }
                    spans.push(json!({
                        "startTime": b,
                        "endTime": end,
                        "upload": up,
                        "download": dn,
                        "total": up + dn,
                        "count": cnt,
                    }));
                }
                let total = total_up + total_dn;
                (
                    total,
                    json!({
                        "host": host,
                        "process": process,
                        "outbound": outbound,
                        "upload": total_up,
                        "download": total_dn,
                        "total": total,
                        "count": total_cnt,
                        "lastTimestamp": latest_ts,
                        "spans": spans,
                    }),
                )
            })
            .collect();
        sessions.sort_by(|a, b| b.0.cmp(&a.0));
        sessions.truncate(200);
        let timeline: Vec<Value> = sessions.into_iter().map(|(_, v)| v).collect();

        let _ = BTreeMap::<String, i64>::new();
        Ok(json!({
            "startTime": start_time,
            "endTime": end_time,
            "resolution": resolution,
            "bucketSizeMs": bucket_ms,
            "totalUpload": total_up,
            "totalDownload": total_down,
            "totalCount": total_count,
            "trend": trend,
            "topDimensions": top_dimensions,
            "timeline": timeline,
        }))
    }

    pub fn query_breakdown(
        &self,
        dimension: &str,
        start_time: i64,
        end_time: i64,
    ) -> Result<Vec<Value>, String> {
        let col = dimension_column(dimension)?;
        let span = (end_time - start_time).max(1);
        let resolution = if span <= 2 * HOUR_MS {
            MINUTE_MS
        } else if span <= 3 * DAY_MS {
            HOUR_MS
        } else {
            DAY_MS
        };
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let sql = format!(
            "SELECT {col} AS k,
                    COALESCE(SUM(upload), 0) AS up,
                    COALESCE(SUM(download), 0) AS dn,
                    COALESCE(SUM(samples), 0) AS cnt
             FROM traffic_usage
             WHERE resolution = ? AND bucket BETWEEN ? AND ?
             GROUP BY {col}
             ORDER BY (up + dn) DESC
             LIMIT {TRAFFIC_USAGE_RESULT_LIMIT}"
        );
        let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![resolution, start_time, end_time], |row| {
                let k: String = row.get(0)?;
                let up: i64 = row.get(1)?;
                let dn: i64 = row.get(2)?;
                let cnt: i64 = row.get(3)?;
                Ok(json!({
                    "key": k,
                    "upload": up,
                    "download": dn,
                    "total": up + dn,
                    "count": cnt,
                }))
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r.map_err(|e| e.to_string())?);
        }
        Ok(out)
    }

    pub fn clear_all(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute_batch("DELETE FROM traffic_usage; DELETE FROM traffic_usage_batches;")
            .map_err(|e| e.to_string())
    }
}

fn dimension_column(dim: &str) -> Result<&'static str, String> {
    match dim {
        "sourceIP" => Ok("source_ip"),
        "host" => Ok("host"),
        "outbound" => Ok("outbound"),
        "process" => Ok("process"),
        other => Err(format!("Unsupported traffic dimension: {other}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn records_and_queries_traffic_overview() {
        let tmp = std::env::temp_dir().join(format!(
            "clash-neo-traffic-test-{}.db",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let db = TrafficDb::open(&tmp).unwrap();
        let now = 1_700_000_000_000i64;
        db.record_sample(now, "127.0.0.1", "example.com", "Proxy", "chrome.exe", 500, 2000)
            .unwrap();
        let overview = db
            .query_overview("host", now - 300_000, now + 300_000, 60_000)
            .unwrap();
        assert_eq!(overview["totalUpload"], 500);
        assert_eq!(overview["totalDownload"], 2000);
        assert_eq!(overview["topDimensions"][0]["key"], "example.com");
        let _ = std::fs::remove_file(&tmp);
    }
}
