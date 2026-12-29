use super::*;
use serde_json::{json, Value};

const NOW: i64 = 1_700_000_000_000;

fn database() -> TrafficDb {
    let db = TrafficDb::open(Path::new(":memory:")).unwrap();
    db.set_enabled(true).unwrap();
    db
}

fn overview(db: &TrafficDb) -> Value {
    db.query_overview("host", NOW - 1000, NOW, MINUTE_MS)
        .unwrap()
}

fn snapshot(up: i64) -> Value {
    json!({"connections": [
        {"id":"a","upload":up,"download":2000,"metadata":{"host":"","sniffHost":"example.com","process":"browser"},"chains":["Proxy"]},
        {"id":"b","upload":10,"download":100,"metadata":{"destinationIP":"1.1.1.1","process":"other"}}
    ]})
}

#[test]
fn overview_matches_renderer_and_includes_partial_buckets() {
    let db = database();
    db.record_snapshot(&snapshot(500), NOW).unwrap();
    db.record_snapshot(&snapshot(600), NOW).unwrap();
    let result = overview(&db);
    assert_eq!(
        result["totals"],
        json!({"upload":610,"download":2100,"total":2710,"count":3})
    );
    assert_eq!(result["rankings"][0]["label"], "example.com");
    assert_eq!(result["rankings"][1]["label"], "1.1.1.1");
    assert_eq!(result["trend"][0]["upload"], 610);
    let session = result["sessions"]
        .as_array()
        .unwrap()
        .iter()
        .find(|s| s["host"] == "example.com")
        .unwrap();
    assert_eq!(session["lastSeen"], NOW);
    assert_eq!(session["spans"][0]["startMs"], NOW / MINUTE_MS * MINUTE_MS);
    assert_eq!(session["spans"][0]["endMs"], NOW);
    let query = json!({"startTime":NOW-1000,"endTime":NOW,"groupBy":"process","filters":{"outbound":"Proxy"}});
    let rows = db.query_breakdown(&query).unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0]["label"], "browser");
    assert_eq!(rows[0]["upload"], 600);
}

#[test]
fn import_is_atomic_and_retry_safe() {
    let db = database();
    let row = json!({"resolution":MINUTE_MS,"bucket":NOW/MINUTE_MS*MINUTE_MS,
        "sourceIP":"127.0.0.1","host":"example.com","process":"browser","outbound":"Proxy",
        "upload":125,"download":500,"count":4});
    let mut bad = row.clone();
    bad["count"] = json!(-1);
    assert!(db
        .import_batch(&json!({"id":"batch","records":[row,bad]}))
        .is_err());
    assert_eq!(overview(&db)["totals"]["upload"], 0);
    let batch = json!({"id":"batch","records":[row]});
    db.import_batch(&batch).unwrap();
    db.import_batch(&batch).unwrap();
    assert_eq!(overview(&db)["totals"]["upload"], 125);
    assert_eq!(overview(&db)["totals"]["count"], 4);
    db.clear_all().unwrap();
    assert_eq!(overview(&db)["sessions"], json!([]));
}

#[test]
fn failed_snapshot_does_not_advance_counters_or_commit_partial_data() {
    let db = database();
    db.conn
        .lock()
        .unwrap()
        .execute_batch(
            "CREATE TRIGGER fail_insert BEFORE INSERT ON traffic_usage WHEN NEW.host = '1.1.1.1'
         BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;",
        )
        .unwrap();
    assert!(db.record_snapshot(&snapshot(100), NOW).is_err());
    assert_eq!(overview(&db)["totals"]["upload"], 0);
    db.conn
        .lock()
        .unwrap()
        .execute_batch("DROP TRIGGER fail_insert")
        .unwrap();
    db.record_snapshot(&snapshot(200), NOW).unwrap();
    assert_eq!(overview(&db)["totals"]["upload"], 210);
}

#[test]
fn disabled_logging_excludes_traffic_before_reenable() {
    let db = database();
    db.set_enabled(false).unwrap();
    db.record_snapshot(&snapshot(50), NOW).unwrap();
    assert_eq!(overview(&db)["totals"]["upload"], 0);
    db.set_enabled(true).unwrap();
    for up in [100, 130] {
        let mut payload = snapshot(up);
        for conn in payload["connections"].as_array_mut().unwrap() {
            conn["start"] = json!("2020-01-01T00:00:00Z");
        }
        db.record_snapshot(&payload, NOW).unwrap();
    }
    assert_eq!(overview(&db)["totals"]["upload"], 30);
}
