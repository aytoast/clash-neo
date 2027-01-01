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

#[test]
fn android_activity_retains_short_failures_without_recording_sensitive_fields() {
    let db = database();
    let t = chrono::Utc::now().timestamp_millis();
    let event = json!({"Host":"V3.DOUYINVOD.COM.","Network":"tcp","Rule":"DomainSuffix",
        "Payload":"douyinvod.com","Group":"Proxy","Node":"","Error":"timeout",
        "At":t,"Lookup":22,"Dial":2050,"Attempts":3,"sourceIP":"192.0.2.5","url":"secret"});
    db.record_route(&event.to_string(), t);
    let samples = db.recent_routes(t);
    assert_eq!(samples[0]["host"], "v3.douyinvod.com");
    assert_eq!(samples[0]["attempts"], 3);
    assert_eq!(samples[0]["error"], "timeout");
    assert!(!samples.to_string().contains("secret"));
    assert!(!samples.to_string().contains("192.0.2.5"));
    assert_eq!(db.recent_routes(t + 300_001), json!([]));
    db.record_route(&event.to_string(), t);
    db.clear_all().unwrap();
    assert_eq!(db.recent_routes(t), json!([]));
    db.set_enabled(false).unwrap();
    db.record_route(&event.to_string(), t);
    assert_eq!(db.recent_routes(t), json!([]));
}

#[test]
fn activity_waits_for_outgoing_data_and_reports_each_stall_once() {
    let db = database();
    let t = chrono::Utc::now().timestamp_millis();
    let sample = |up, down| {
        json!({"connections":[{
            "id":"x","metadata":{"host":"p3.douyinpic.com","network":"tcp","type":"Tun"},
            "rule":"GeoSite","rulePayload":"cn","chains":["JP","Proxy"],"upload":up,"download":down
        }]})
    };
    db.record_snapshot(&sample(0, 0), t).unwrap();
    db.record_snapshot(&sample(200, 0), t + 9000).unwrap();
    db.record_snapshot(&sample(300, 0), t + 11999).unwrap();
    assert_eq!(db.recent_routes(t + 11999), json!([]));
    db.record_snapshot(&sample(300, 0), t + 12000).unwrap();
    db.record_snapshot(&sample(300, 0), t + 14000).unwrap();
    assert_eq!(db.recent_routes(t + 14000)[0]["replied"], false);
    db.record_snapshot(&sample(300, 1100), t + 15000).unwrap();
    let events = db.recent_routes(t + 15000);
    assert_eq!(events.as_array().unwrap().len(), 1);
    assert_eq!(events[0]["error"], "waiting");
    assert_eq!(events[0]["waitMs"], 5000);
    assert_eq!(events[0]["replied"], true);
    assert!(events[0].get("waitingId").is_none());
    assert_eq!(events[0]["node"], "JP");
    assert_eq!(events[0]["group"], "Proxy");
    db.set_enabled(false).unwrap();
    assert_eq!(db.recent_routes(t + 15000), json!([]));
}

fn route_event(t: i64, host: &str, error: &str) -> Value {
    json!({"At":t, "Host":host, "Network":"tcp", "Port":443, "Rule":"Match", "Payload":"",
           "Group":"Proxy", "Node":"SG", "Lookup":0, "Dial":10, "Attempts":1, "Error":error})
}

#[test]
fn history_requires_both_switches_and_only_retains_sanitized_destinations() {
    let db = database();
    let t = chrono::Utc::now().timestamp_millis();
    let event = route_event(t, "demo.example", "");
    db.record_route(&event.to_string(), t);
    assert_eq!(db.recent_routes(t)[0]["host"], "demo.example");
    let initial = db.route_history(&json!({})).unwrap();
    assert_eq!(initial["enabled"], false);
    assert_eq!(initial["trafficEnabled"], true);
    assert_eq!(initial["rows"], json!([]));
    db.set_route_history_enabled(true).unwrap();
    let t = chrono::Utc::now().timestamp_millis();
    for host in [
        "",
        "https://secret.invalid/foo",
        "secret@bad.invalid",
        "secret.invalid/?q=x",
    ] {
        db.record_route(&route_event(t, host, "").to_string(), t);
    }
    db.record_route("{}", t);
    let mut event = route_event(t, "2001:0DB8::1", "tls");
    event["Node"] = json!("https://secret.invalid/");
    event["Payload"] = json!("secret@invalid");
    event["sourceIP"] = json!("192.0.2.99");
    event["Cookie"] = json!("secret");
    db.record_route(&event.to_string(), t);
    assert_eq!(db.recent_routes(t).as_array().unwrap().len(), 1);
    db.set_enabled(false).unwrap();
    db.record_route(&route_event(t, "disabled.example", "dns").to_string(), t);
    let query = db.route_history(&json!({"host":"2001:db8::1"})).unwrap();
    assert_eq!(query["trafficEnabled"], false);
    assert_eq!(query["rows"][0]["port"], 443);
    assert_eq!(query["rows"][0]["error"], "tls");
    assert!(!query.to_string().contains("secret"));
    assert!(!query.to_string().contains("192.0.2.99"));
    db.set_enabled(true).unwrap();
    db.set_route_history_enabled(false).unwrap();
    let t = chrono::Utc::now().timestamp_millis();
    db.record_route(&route_event(t, "off.example", "").to_string(), t);
    assert_eq!(db.route_history(&json!({})).unwrap()["rows"], query["rows"]);
    db.clear_all().unwrap();
    assert_eq!(db.route_history(&json!({})).unwrap()["rows"], json!([]));
}

#[test]
fn history_survives_reopen_filters_and_expires_at_both_boundaries() {
    let path = std::env::temp_dir().join(format!("neo-route-{}.db", rand::random::<u64>()));
    let db = TrafficDb::open(&path).unwrap();
    db.set_enabled(true).unwrap();
    db.set_route_history_enabled(true).unwrap();
    let t = chrono::Utc::now().timestamp_millis();
    for (host, err, attempts, dial) in [
        ("ok.example", "", 1, 1499),
        ("bad.example", "timeout", 1, 100),
        ("BAD.EXAMPLE.", "", 1, 1500),
        ("retry.example", "", 2, 50),
    ] {
        let mut e = route_event(t, host, err);
        e["Dial"] = json!(dial);
        e["Attempts"] = json!(attempts);
        db.record_route(&e.to_string(), t);
    }
    drop(db);
    let db = TrafficDb::open(&path).unwrap();
    let page = db
        .route_history(&json!({"limit":2,"since":t,"until":t+1}))
        .unwrap();
    assert_eq!(page["enabled"], true);
    assert_eq!(page["rows"][0]["host"], "retry.example");
    assert_eq!(page["rows"][1]["dial"], 1500);
    assert_eq!(page["nextBeforeId"], page["rows"][1]["id"]);
    let next = db
        .route_history(&json!({"beforeId":page["nextBeforeId"]}))
        .unwrap();
    assert_eq!(next["rows"][0]["error"], "timeout");
    assert_eq!(next["rows"][1]["issue"], false);
    assert!(next["nextBeforeId"].is_null());
    assert_eq!(
        db.route_history(&json!({"host":"BAD.example.","issuesOnly":true}))
            .unwrap()["rows"]
            .as_array()
            .unwrap()
            .len(),
        2
    );
    assert_eq!(
        db.route_history(&json!({"until":t})).unwrap()["rows"],
        json!([])
    );
    assert!(db.route_history(&json!({"since":t,"until":t})).is_err());
    assert!(db.route_history(&json!({"limit":"x"})).is_err());
    for (delta, expected) in [
        (DAY_MS - 1, 4),
        (DAY_MS, 3),
        (7 * DAY_MS - 1, 3),
        (7 * DAY_MS, 0),
    ] {
        history::expire(&db.conn.lock().unwrap(), t + delta).unwrap();
        assert_eq!(
            db.route_history(&json!({})).unwrap()["rows"]
                .as_array()
                .unwrap()
                .len(),
            expected
        );
    }
    drop(db);
    std::fs::remove_file(path).unwrap();
}

#[test]
fn history_updates_waiting_socket_after_ui_expiry_and_keeps_ids_private() {
    let db = database();
    db.set_route_history_enabled(true).unwrap();
    let t = chrono::Utc::now().timestamp_millis();
    let snapshot = |dn| {
        json!({"connections":[{
            "id":"private-socket","upload":10,"download":dn,"metadata":{"type":"Tun","network":"udp",
            "destinationIP":"203.0.113.4","destinationPort":"53",
            "process":"com.example.Reader","uid":10123},"chains":["DIRECT"]
        }]})
    };
    for (offset, dn) in [(0, 0), (3100, 0), (305000, 0), (306000, 5)] {
        db.record_snapshot(&snapshot(dn), t + offset).unwrap();
    }
    let q = db
        .route_history(&json!({"until":t+400000,"issuesOnly":true}))
        .unwrap();
    assert_eq!(q["rows"].as_array().unwrap().len(), 1);
    assert_eq!(q["rows"][0]["host"], "203.0.113.4");
    assert_eq!(q["rows"][0]["port"], 53);
    assert_eq!(q["rows"][0]["phase"], "waiting");
    assert_eq!(q["rows"][0]["package"], "com.example.Reader");
    assert_eq!(q["rows"][0]["uid"], 10123);
    assert_eq!(q["rows"][0]["waitMs"], 305000);
    assert_eq!(q["rows"][0]["replied"], true);
    assert!(!q.to_string().contains("private-socket"));
}

#[test]
fn history_migrates_existing_rows_and_preserves_opt_in() {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(
        "CREATE TABLE route_history_config (id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL) STRICT;
         INSERT INTO route_history_config VALUES(1,1);
         CREATE TABLE route_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL,
            expires INTEGER NOT NULL, issue INTEGER NOT NULL,
            host TEXT NOT NULL, network TEXT NOT NULL, rule TEXT NOT NULL,
            payload TEXT NOT NULL, policy TEXT NOT NULL, node TEXT NOT NULL,
            lookup INTEGER NOT NULL, dial INTEGER NOT NULL, attempts INTEGER NOT NULL,
            error TEXT NOT NULL, wait_ms INTEGER NOT NULL, replied INTEGER NOT NULL, port INTEGER NOT NULL
         ) STRICT;",
    ).unwrap();
    let t = chrono::Utc::now().timestamp_millis();
    conn.execute(
        "INSERT INTO route_history VALUES (42,?,?,1,'old.example','tcp','Match','','Proxy','SG',
            0,0,1,'waiting',4000,0,443)",
        [t, t + DAY_MS],
    )
    .unwrap();
    for _ in 0..2 {
        assert!(history::open(&conn).unwrap().is_some());
    }
    let db = TrafficDb {
        conn: Mutex::new(conn),
        recorder: Mutex::default(),
    };
    let q = db.route_history(&json!({"package":""})).unwrap();
    let row = &q["rows"][0];
    assert_eq!(row["id"], 42);
    assert_eq!(row["host"], "old.example");
    assert_eq!(row["phase"], "waiting");
    assert_eq!(row["package"], "");
    assert_eq!(row["uid"], 0);
    assert_eq!(row["tcpMeasured"], false);
}

#[test]
fn history_filters_exact_package_and_keeps_transport_separate_from_setup() {
    let db = database();
    db.set_route_history_enabled(true).unwrap();
    let t = chrono::Utc::now().timestamp_millis();
    let mut e = route_event(t, "demo.example", "");
    e["Package"] = json!("/data/private/secret");
    db.record_route(&e.to_string(), t);
    let unknown = db.route_history(&json!({"package":""})).unwrap();
    assert_eq!(unknown["rows"][0]["phase"], "setup");
    assert!(!unknown.to_string().contains("secret"));
    e["Package"] = json!("com.example.Reader_2");
    e["Uid"] = json!(10202);
    e["Phase"] = json!("transport");
    e["BytesOut"] = json!(1234);
    e["BytesIn"] = json!(5678);
    e["TcpMeasured"] = json!(true);
    for error in ["", "reset", "no_reply", "retransmit"] {
        e["Error"] = json!(error);
        e["Retransmits"] = json!(if error == "retransmit" { 3 } else { 0 });
        db.record_route(&e.to_string(), t);
    }
    let filters = json!({"package":"com.example.Reader_2","host":"demo.example","issuesOnly":true});
    let issues = db.route_history(&filters).unwrap();
    assert_eq!(issues["rows"].as_array().unwrap().len(), 3);
    let row = &issues["rows"][0];
    assert_eq!(row["uid"], 10202);
    assert_eq!(row["package"], "com.example.Reader_2");
    assert_eq!(row["phase"], "transport");
    assert_eq!(row["retransmits"], 3);
    assert_eq!(row["bytesOut"], 1234);
    assert_eq!(row["bytesIn"], 5678);
    assert_eq!(row["tcpMeasured"], true);
    assert_eq!(db.recent_routes(t).as_array().unwrap().len(), 1);
    assert_eq!(
        db.route_history(&json!({"package":"com.example.reader_2"}))
            .unwrap()["rows"],
        json!([])
    );
    let q = json!({"package":"com.example.Reader_2"});
    assert_eq!(
        db.route_history(&q).unwrap()["rows"]
            .as_array()
            .unwrap()
            .len(),
        4
    );
    history::expire(&db.conn.lock().unwrap(), t + DAY_MS).unwrap();
    assert_eq!(db.route_history(&q).unwrap()["rows"], issues["rows"]);
}

#[test]
fn history_preserves_shared_socket_measurements_without_naming_an_app() {
    let db = database();
    db.set_route_history_enabled(true).unwrap();
    let t = chrono::Utc::now().timestamp_millis();
    let mut e = route_event(t, "", "retransmit");
    e["Phase"] = json!("proxy");
    e["TcpMeasured"] = json!(true);
    e["Retransmits"] = json!(2);
    e["Group"] = json!("");
    e["Rule"] = json!("");
    db.record_route(&e.to_string(), t);
    e["Package"] = json!("com.example.unrelated");
    db.record_route(&e.to_string(), t);
    let page = db.route_history(&json!({"issuesOnly":true})).unwrap();
    assert_eq!(page["rows"].as_array().unwrap().len(), 1);
    let row = &page["rows"][0];
    assert_eq!(row["phase"], "proxy");
    assert_eq!(row["node"], "SG");
    assert_eq!(row["package"], "");
    assert_eq!(row["retransmits"], 2);
    assert!(db.recent_routes(t).as_array().unwrap().is_empty());
}

#[test]
fn history_keeps_unattributed_udp_drops_distinct_from_tcp_retransmits() {
    let db = database();
    db.set_route_history_enabled(true).unwrap();
    let t = chrono::Utc::now().timestamp_millis();
    let mut e = route_event(t, "192.0.2.3", "udp_drop");
    e["Network"] = json!("udp");
    e["Phase"] = json!("transport");
    e["DroppedPackets"] = json!(2);
    db.record_route(&e.to_string(), t);
    let page = db
        .route_history(&json!({"package":"", "issuesOnly":true}))
        .unwrap();
    let row = &page["rows"][0];
    assert_eq!(row["error"], "udp_drop");
    assert_eq!(row["droppedPackets"], 2);
    assert_eq!(row["retransmits"], 0);
    assert_eq!(row["tcpMeasured"], false);
    assert_eq!(row["uid"], 0);
}
