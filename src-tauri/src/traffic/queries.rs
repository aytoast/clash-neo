use std::collections::HashMap;

use rusqlite::{params, params_from_iter, types::Value as SqlValue, Connection};
use serde_json::{json, Value};

use super::{TrafficDb, DAY_MS, HOUR_MS, MINUTE_MS};

const TRAFFIC_USAGE_RESULT_LIMIT: usize = 50;

fn resolution_for(start: i64, end: i64) -> i64 {
    let span = end.saturating_sub(start);
    if span <= 2 * HOUR_MS {
        MINUTE_MS
    } else if span <= 3 * DAY_MS {
        HOUR_MS
    } else {
        DAY_MS
    }
}

impl TrafficDb {
    pub fn query_overview(
        &self,
        dimension: &str,
        start_time: i64,
        end_time: i64,
        bucket_size_ms: i64,
    ) -> Result<Value, String> {
        let resolution = resolution_for(start_time, end_time);
        let start = start_time / resolution * resolution;
        let bucket_ms = bucket_size_ms.max(resolution);

        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let (total_up, total_down, total_count): (i64, i64, i64) = conn
            .query_row(
                "SELECT COALESCE(SUM(upload), 0), COALESCE(SUM(download), 0), COALESCE(SUM(samples), 0)
                 FROM traffic_usage WHERE resolution = ? AND bucket BETWEEN ? AND ?",
                params![resolution, start, end_time],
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
                params![bucket_ms, bucket_ms, resolution, start, end_time, bucket_ms],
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

        let rankings = aggregate(&conn, dimension, &Value::Null, start_time, end_time)?;

        // Build compact timeline sessions grouped by (host, process, outbound)
        let mut sess_stmt = conn
            .prepare_cached(
                "SELECT host, process, outbound, bucket,
                        COALESCE(SUM(upload), 0), COALESCE(SUM(download), 0), COALESCE(SUM(samples), 0)
                 FROM traffic_usage
                 WHERE resolution = ? AND bucket BETWEEN ? AND ?
                 GROUP BY host, process, outbound, bucket
                 ORDER BY bucket DESC
                 LIMIT 2000",
            )
            .map_err(|e| e.to_string())?;
        let sess_rows = sess_stmt
            .query_map(params![resolution, start, end_time], |row| {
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
                for (b, up, dn, cnt) in buckets.into_iter().rev() {
                    total_up += up;
                    total_dn += dn;
                    total_cnt += cnt;
                    let end = end_time.min(b.saturating_add(resolution));
                    if end > latest_ts {
                        latest_ts = end;
                    }
                    spans.push(json!({
                        "startMs": b,
                        "endMs": end,
                        "upload": up,
                        "download": dn,
                        "total": up + dn,
                        "count": cnt,
                    }));
                }
                let total = total_up + total_dn;
                (
                    latest_ts,
                    json!({
                        "host": host,
                        "process": process,
                        "outbound": outbound,
                        "upload": total_up,
                        "download": total_dn,
                        "total": total,
                        "count": total_cnt,
                        "lastSeen": latest_ts,
                        "spans": spans,
                    }),
                )
            })
            .collect();
        sessions.sort_by(|a, b| b.0.cmp(&a.0));
        sessions.truncate(200);
        let timeline: Vec<Value> = sessions.into_iter().map(|(_, v)| v).collect();

        Ok(json!({
            "totals": {
                "upload": total_up,
                "download": total_down,
                "total": total_up + total_down,
                "count": total_count,
            },
            "trend": trend,
            "rankings": rankings,
            "sessions": timeline,
        }))
    }

    pub fn query_breakdown(&self, query: &Value) -> Result<Vec<Value>, String> {
        let dimension = query["groupBy"].as_str().ok_or("Missing groupBy")?;
        let start = query["startTime"].as_i64().ok_or("Missing startTime")?;
        let end = query["endTime"].as_i64().ok_or("Missing endTime")?;
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        aggregate(&conn, dimension, &query["filters"], start, end)
    }
}

fn aggregate(
    conn: &Connection,
    dimension: &str,
    filters: &Value,
    start: i64,
    end: i64,
) -> Result<Vec<Value>, String> {
    let col = dimension_column(dimension)?;
    let resolution = resolution_for(start, end);
    let mut values: Vec<SqlValue> = vec![
        resolution.into(),
        (start / resolution * resolution).into(),
        end.into(),
    ];
    let mut conditions = String::new();
    if let Some(filters) = filters.as_object() {
        for (name, value) in filters {
            let column = dimension_column(name)?;
            conditions.push_str(&format!(" AND {column} = ?"));
            values.push(
                value
                    .as_str()
                    .ok_or("Invalid traffic filter")?
                    .to_owned()
                    .into(),
            );
        }
    }
    let sql = format!(
        "SELECT {col}, SUM(upload) AS up, SUM(download) AS dn, SUM(samples), MIN(bucket), MAX(bucket)
         FROM traffic_usage
         WHERE resolution = ? AND bucket BETWEEN ? AND ?{conditions}
         GROUP BY {col}
         ORDER BY (up + dn) DESC
         LIMIT {TRAFFIC_USAGE_RESULT_LIMIT}"
    );
    let mut stmt = conn.prepare_cached(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params_from_iter(values), |row| {
            let up: i64 = row.get(1)?;
            let dn: i64 = row.get(2)?;
            let last: i64 = row.get(5)?;
            Ok(json!({
                "label": row.get::<_, String>(0)?,
                "upload": up,
                "download": dn,
                "total": up + dn,
                "count": row.get::<_, i64>(3)?,
                "firstSeen": row.get::<_, i64>(4)?,
                "lastSeen": end.min(last.saturating_add(resolution)),
            }))
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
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
