pub mod commands;
pub mod platform;
pub mod services;

use commands::AppState;
use platform::PlatformBackend;
use services::{
    clipboard_service::ClipboardService,
    ipc_socket,
    lan_drop::LanDropService,
    screen_time::ScreenTimeService,
    system_monitor::SystemMonitorService,
};
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::init();

    let platform = PlatformBackend::current();
    let clipboard = ClipboardService::new();
    let system_monitor = Arc::new(SystemMonitorService::new());
    let screen_time = ScreenTimeService::new();
    let lan_drop = LanDropService::new();

    let platform_for_setup = Arc::clone(&platform);
    let clipboard_for_setup = Arc::clone(&clipboard);
    let screen_time_for_setup = Arc::clone(&screen_time);

    let app_state = AppState {
        platform,
        clipboard,
        system_monitor,
        screen_time,
        lan_drop,
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(app_state)
        .setup(move |app| {
            let handle = app.handle().clone();

            // Start background watchers (NotchShell positions itself cleanly on mount
            // so initial positioning never races with Hyprland's window rule)
            clipboard_for_setup.start_watcher(Arc::clone(&platform_for_setup), handle.clone());
            screen_time_for_setup.start_tracker(Arc::clone(&platform_for_setup), handle.clone());
            ipc_socket::start_ipc_listener(handle.clone());

            // Volume HUD watcher (emits event only when volume/mute changes)
            let vol_platform = Arc::clone(&platform_for_setup);
            let vol_app = handle.clone();
            tauri::async_runtime::spawn(async move {
                let mut last = vol_platform.volume.get_volume();
                loop {
                    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
                    let vp = Arc::clone(&vol_platform);
                    let current = tokio::task::spawn_blocking(move || vp.volume.get_volume())
                        .await
                        .unwrap_or(last);
                    if current != last {
                        last = current;
                        let _ = vol_app.emit("volume-changed", current);
                    }
                }
            });

            // System Tray menu for quick control
            if let (Ok(toggle_i), Ok(settings_i), Ok(hud_i), Ok(quit_i)) = (
                MenuItem::with_id(app, "toggle", "Toggle Vayli Notch", true, None::<&str>),
                MenuItem::with_id(app, "settings", "Vayli Settings...", true, None::<&str>),
                MenuItem::with_id(app, "hud", "Toggle Game HUD", true, None::<&str>),
                MenuItem::with_id(app, "quit", "Quit Vayli", true, None::<&str>),
            ) {
                if let Ok(menu) = Menu::with_items(app, &[&toggle_i, &settings_i, &hud_i, &quit_i]) {
                    let mut tray = TrayIconBuilder::new().menu(&menu).tooltip("Vayli Notch");
                    if let Some(icon) = app.default_window_icon().cloned() {
                        tray = tray.icon(icon);
                    }
                    let _ = tray
                        .on_menu_event(|app, event| match event.id.as_ref() {
                            "toggle" => {
                                let _ = app.emit("vayli-ipc-command", "toggle");
                            }
                            "settings" => {
                                let _ = commands::open_settings_window(app.clone(), None);
                            }
                            "hud" => {
                                let _ = app.emit("vayli-ipc-command", "hud");
                            }
                            "quit" => {
                                app.exit(0);
                            }
                            _ => {}
                        })
                        .build(app);
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_platform_info,
            commands::set_autostart,
            commands::list_monitors,
            commands::get_cursor_pos,
            commands::get_active_window,
            commands::position_notch,
            commands::configure_edge_light,
            commands::get_media_state,
            commands::media_play_pause,
            commands::media_next,
            commands::media_previous,
            commands::media_seek,
            commands::fetch_lyrics,
            commands::get_volume,
            commands::set_volume,
            commands::toggle_mute,
            commands::list_clipboard,
            commands::copy_clipboard_item,
            commands::copy_text,
            commands::toggle_pin_clipboard,
            commands::delete_clipboard_item,
            commands::clear_clipboard_unpinned,
            commands::set_clipboard_paused,
            commands::get_system_stats,
            commands::get_screen_time,
            commands::screen_time_icons,
            commands::reset_screen_time_today,
            commands::inspect_file,
            commands::open_path,
            commands::reveal_in_folder,
            commands::convert_file,
            commands::start_drop_server,
            commands::stop_drop_server,
            commands::get_drop_status,
            commands::share_file_to_drop,
            commands::remove_drop_shared_file,
            commands::send_drop_note,
            commands::fetch_analytics,
            commands::fetch_revenue,
            commands::scan_ai_coding,
            commands::store_load,
            commands::store_save,
            commands::open_settings_window,
            commands::close_settings_window,
            commands::list_audio_sinks,
            commands::set_default_audio_sink,
            commands::get_storage_stats,
            commands::clear_store_key,
            commands::export_diagnostics,
            commands::open_network_settings,
            commands::send_os_notification,
            commands::get_wallpaper_tint,
            commands::run_auto_weekly_backup,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Vayli Linux")
        .run(|_app_handle, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                ipc_socket::cleanup_ipc_socket();
            }
        });
}
