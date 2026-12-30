mod agent_control;
#[cfg(target_os = "android")]
mod android_updates;
#[cfg(target_os = "android")]
mod android_vpn;
mod config;
mod ipc;
mod mihomo;
#[cfg(any(test, target_os = "android"))]
mod mobile_control;
mod paths;
mod profiles;
mod traffic;

use std::sync::Arc;

#[cfg(desktop)]
use serde_json::json;
use tauri::Manager;
#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, WindowEvent,
};

use crate::ipc::AppState;
use crate::mihomo::MihomoManager;
use crate::paths::AppPaths;
use crate::traffic::TrafficDb;

fn open_state(paths: AppPaths) -> Result<AppState, String> {
    paths.ensure_dirs()?;
    paths.ensure_geo_files();
    let traffic_db = Arc::new(TrafficDb::open(&paths.traffic_db_path())?);
    let mihomo = Arc::new(MihomoManager::new(paths.clone(), traffic_db.clone()));
    mihomo.apply_traffic_config(&config::get_app_config(&paths))?;
    Ok(AppState {
        paths,
        mihomo,
        traffic_db,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let resource_dir = app.path().resource_dir().ok();
            let app_data_dir = app.path().app_data_dir().ok();
            let paths = AppPaths::resolve(resource_dir, app_data_dir);
            #[cfg(target_os = "android")]
            let state = android_vpn::shared_state(paths)?.clone();
            #[cfg(not(target_os = "android"))]
            let state = open_state(paths)?;
            let paths = state.paths.clone();
            let mihomo = state.mihomo.clone();
            app.manage(state);

            // Build system tray (desktop only)
            #[cfg(desktop)]
            {
                let show_item =
                    MenuItem::with_id(app, "show", "Show Clash Neo", true, None::<&str>)?;
                let reload_item =
                    MenuItem::with_id(app, "reload", "Reload Core", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&show_item, &reload_item, &quit_item])?;

                let mut tray_builder = TrayIconBuilder::new()
                    .menu(&menu)
                    .tooltip("Clash Neo")
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => {
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "reload" => {
                            let app_handle = app.clone();
                            let state = app.state::<AppState>();
                            let m = state.mihomo.clone();
                            tauri::async_runtime::spawn(async move {
                                let _ = m.hot_reload(&app_handle).await;
                            });
                        }
                        "quit" => {
                            let app_handle = app.clone();
                            let state = app.state::<AppState>();
                            let m = state.mihomo.clone();
                            tauri::async_runtime::spawn(async move {
                                m.stop().await;
                                app_handle.exit(0);
                            });
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    });

                if let Some(icon) = app.default_window_icon().cloned() {
                    tray_builder = tray_builder.icon(icon);
                }
                let _ = tray_builder.build(app);
            }

            #[cfg(target_os = "android")]
            let _ = android_vpn::APP.set(app.handle().clone());

            // Start Mihomo + WS streams + agent control in background so window opens immediately
            let app_handle = app.handle().clone();
            let paths_bg = paths.clone();
            let mihomo_bg = mihomo.clone();
            tauri::async_runtime::spawn(async move {
                let _ = agent_control::start_agent_control(
                    app_handle.clone(),
                    paths_bg,
                    mihomo_bg.clone(),
                )
                .await;
                #[cfg(target_os = "android")]
                {
                    // A cold quick-settings start may already have attached a live tunnel.
                    let _lock = mihomo_bg.lifecycle.lock().await;
                    if android_vpn::fd().is_none() {
                        let _ = mihomo_bg.start_locked(Some(&app_handle)).await;
                    }
                }
                #[cfg(not(target_os = "android"))]
                let _ = mihomo_bg.start(app_handle).await;
            });

            Ok(())
        });

    #[cfg(desktop)]
    let builder = builder.on_window_event(|window, event| match event {
        WindowEvent::Focused(true) => {
            let _ = window.app_handle().emit("windowFocused", json!(null));
        }
        WindowEvent::Resized(_) => {
            let is_max = window.is_maximized().unwrap_or(false);
            let _ = window
                .app_handle()
                .emit("windowMaximizedState", json!(is_max));
        }
        _ => {}
    });

    builder
        .invoke_handler(tauri::generate_handler![
            ipc::ipc_invoke,
            ipc::ipc_send,
            ipc::geo_site_data
        ])
        .build(tauri::generate_context!())
        .expect("error while building Clash Neo Tauri application")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                let state = app_handle.state::<AppState>();
                tauri::async_runtime::block_on(state.mihomo.stop());
            }
        });
}
