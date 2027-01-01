//! Local Android diagnostic history. The opt-in is independent of traffic accounting.
use super::{TrafficDb, DAY_MS};
use rusqlite::{params_from_iter, types::Value as SqlValue, Connection};
use serde::Deserialize;
use serde_json::{json, Value};

pub(super) fn open(conn: &Connection) -> rusqlite::Result<Option<i64>> {
    let tx = conn.unchecked_transaction()?;
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS route_history_config (
            id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL
         ) STRICT;
         INSERT OR IGNORE INTO route_history_config VALUES (1,0);
         CREATE TABLE IF NOT EXISTS route_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL,
            expires INTEGER NOT NULL, issue INTEGER NOT NULL,
            host TEXT NOT NULL, network TEXT NOT NULL, rule TEXT NOT NULL,
            payload TEXT NOT NULL, policy TEXT NOT NULL, node TEXT NOT NULL,
            lookup INTEGER NOT NULL, dial INTEGER NOT NULL, attempts INTEGER NOT NULL,
            error TEXT NOT NULL, wait_ms INTEGER NOT NULL, replied INTEGER NOT NULL, port INTEGER NOT NULL
         ) STRICT;
         CREATE INDEX IF NOT EXISTS route_expiry ON route_history(expires);
         CREATE INDEX IF NOT EXISTS route_host ON route_history(host,id);
         CREATE INDEX IF NOT EXISTS route_issues ON route_history(id) WHERE issue=1;",
    )?;
    // 2.1.13 has no owner or transport metadata. Keep existing IDs and expiry times.
    for (column, definition) in [
        ("package", "TEXT NOT NULL DEFAULT ''"),
        ("uid", "INTEGER NOT NULL DEFAULT 0"),
        ("phase", "TEXT NOT NULL DEFAULT 'setup'"),
        ("retransmits", "INTEGER NOT NULL DEFAULT 0"),
        ("tcp_measured", "INTEGER NOT NULL DEFAULT 0"),
        ("bytes_out", "INTEGER NOT NULL DEFAULT 0"),
        ("bytes_in", "INTEGER NOT NULL DEFAULT 0"),
        ("dropped_packets", "INTEGER NOT NULL DEFAULT 0"),
    ] {
        let exists: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('route_history') WHERE name=?)",
            [column],
            |r| r.get(0),
        )?;
        if !exists {
            tx.execute(
                &format!("ALTER TABLE route_history ADD COLUMN {column} {definition}"),
                [],
            )?;
            if column == "phase" {
                tx.execute(
                    "UPDATE route_history SET phase='waiting' WHERE error='waiting'",
                    [],
                )?;
            }
        }
    }
    tx.execute(
        "CREATE INDEX IF NOT EXISTS route_package ON route_history(package,id)",
        [],
    )?;
    expire(&tx, chrono::Utc::now().timestamp_millis())?;
    let enabled: bool = tx.query_row(
        "SELECT enabled FROM route_history_config WHERE id=1",
        [],
        |r| r.get(0),
    )?;
    tx.commit()?;
    Ok(enabled.then_some(0))
}

pub(super) fn expire(conn: &Connection, now: i64) -> rusqlite::Result<()> {
    conn.prepare_cached("DELETE FROM route_history WHERE expires <= ?")?
        .execute([now])?;
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Query {
    since: Option<i64>,
    until: Option<i64>,
    before_id: Option<i64>,
    issues_only: Option<bool>,
    host: Option<String>,
    package: Option<String>,
    limit: Option<usize>,
}

impl TrafficDb {
    pub fn set_route_history_enabled(&self, enabled: bool) -> Result<(), String> {
        let mut rec = self.recorder.lock().map_err(|e| e.to_string())?;
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE route_history_config SET enabled=? WHERE id=1",
            [enabled],
        )
        .map_err(|e| e.to_string())?;
        if enabled != rec.history_since.is_some() {
            rec.history_since = enabled.then(|| chrono::Utc::now().timestamp_millis());
        }
        Ok(())
    }

    pub fn route_history(&self, req: &Value) -> Result<Value, String> {
        let q: Query =
            serde_json::from_value(req.clone()).map_err(|_| "Invalid route history query")?;
        let now = chrono::Utc::now().timestamp_millis();
        let since = q.since.unwrap_or(now - 7 * DAY_MS);
        let until = q.until.unwrap_or(now + 1);
        let limit = q.limit.unwrap_or(100).clamp(1, 100);
        let before = q.before_id.unwrap_or(i64::MAX);
        if since < 0 || until <= since || before <= 0 {
            return Err("Invalid route history range or cursor".into());
        }
        // An empty package explicitly selects observations with no known owner.
        if q.package
            .as_deref()
            .is_some_and(|p| !p.is_empty() && !super::routes::valid_package(p))
        {
            return Err("Invalid package name".into());
        }
        let host = q.host.map(|h| {
            h.trim()
                .parse::<std::net::IpAddr>()
                .map(|ip| ip.to_string())
                .unwrap_or_else(|_| h.trim().trim_end_matches('.').to_ascii_lowercase())
        });
        let rec = self.recorder.lock().map_err(|e| e.to_string())?;
        let enabled = rec.history_since.is_some();
        let traffic_enabled = rec.enabled_at.is_some();
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        drop(rec);
        expire(&conn, now).map_err(|e| e.to_string())?;

        let mut sql = String::from(
            "SELECT id,at,issue,host,network,rule,payload,policy,node,
                lookup,dial,attempts,error,wait_ms,replied,port,
                package,uid,phase,retransmits,tcp_measured,bytes_out,bytes_in,dropped_packets FROM route_history
                WHERE id < ? AND at >= ? AND at < ?",
        );
        if q.issues_only == Some(true) {
            sql.push_str(" AND issue=1");
        }
        let mut args = vec![SqlValue::from(before), since.into(), until.into()];
        if let Some(host) = host {
            args.push(host.into());
            sql.push_str(" AND host=?");
        }
        if let Some(package) = q.package {
            args.push(package.into());
            sql.push_str(" AND package=?");
        }
        args.push(((limit + 1) as i64).into());
        sql.push_str(" ORDER BY id DESC LIMIT ?");
        let mut stmt = conn.prepare_cached(&sql).map_err(|e| e.to_string())?;
        let mut result = stmt
            .query(params_from_iter(args))
            .map_err(|e| e.to_string())?;
        let mut rows = Vec::new();
        let mut next = None;
        let mut last = 0;
        let mut bytes = 0;
        while let Some(r) = result.next().map_err(|e| e.to_string())? {
            let row = read_sample(r).map_err(|e| e.to_string())?;
            // Bound the encoded ADB response even for long, heavily escaped rule names.
            bytes += row.to_string().len() + 1;
            if rows.len() == limit || bytes > 72 * 1024 {
                next = Some(last);
                break;
            }
            last = row["id"].as_i64().unwrap_or_default();
            rows.push(row);
        }
        Ok(
            json!({"enabled":enabled,"trafficEnabled":traffic_enabled,"rows":rows,"nextBeforeId":next}),
        )
    }
}

fn read_sample(r: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(json!({
        "id":r.get::<_,i64>(0)?, "at":r.get::<_,i64>(1)?, "issue":r.get::<_,bool>(2)?,
        "host":r.get::<_,String>(3)?, "network":r.get::<_,String>(4)?,
        "rule":r.get::<_,String>(5)?, "payload":r.get::<_,String>(6)?,
        "group":r.get::<_,String>(7)?, "node":r.get::<_,String>(8)?,
        "lookup":r.get::<_,u32>(9)?, "dial":r.get::<_,u32>(10)?, "attempts":r.get::<_,u32>(11)?,
        "error":r.get::<_,String>(12)?, "waitMs":r.get::<_,u32>(13)?, "replied":r.get::<_,bool>(14)?, "port":r.get::<_,u16>(15)?,
        "package":r.get::<_,String>(16)?, "uid":r.get::<_,u32>(17)?, "phase":r.get::<_,String>(18)?,
        "retransmits":r.get::<_,u32>(19)?, "tcpMeasured":r.get::<_,bool>(20)?,
        "bytesOut":r.get::<_,u64>(21)?, "bytesIn":r.get::<_,u64>(22)?,
        "droppedPackets":r.get::<_,u32>(23)?
    }))
}
