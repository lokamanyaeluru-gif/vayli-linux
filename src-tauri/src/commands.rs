use crate::platform::{
    ActiveWindowInfo, CursorPos, MediaState, MonitorInfo, PlatformBackend, VolumeState, WindowRect,
};
use crate::services::{
    clipboard_service::{ClipboardItem, ClipboardService},
    converter::{self, ConvertResult},
    integrations::{self, AiCodingScan, AnalyticsData, LyricsResult, RevenueData},
    lan_drop::{DropStatus, LanDropService},
    screen_time::{ScreenTimeService, ScreenTimeSummary},
    storage::{self, BackupCheckResult, StorageStats},
    system_monitor::{AudioSink, SystemMonitorService, SystemStats},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::Path;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

static SETTINGS_WINDOW_LOCK: once_cell::sync::Lazy<Mutex<()>> =
    once_cell::sync::Lazy::new(|| Mutex::new(()));

pub struct AppState {
    pub platform: Arc<PlatformBackend>,
    pub clipboard: Arc<ClipboardService>,
    pub system_monitor: Arc<SystemMonitorService>,
    pub screen_time: Arc<ScreenTimeService>,
    pub lan_drop: Arc<LanDropService>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: String,
    pub backend: String,
    pub autostart_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileMeta {
    pub path: String,
    pub name: String,
    pub ext: String,
    pub size_bytes: u64,
    pub is_dir: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeLightConfig {
    pub enabled: bool,
    pub color: String,
    pub intensity: f32,
    pub thickness: u32,
    pub monitor_name: Option<String>,
}

#[tauri::command]
pub fn get_platform_info(state: State<'_, AppState>) -> PlatformInfo {
    PlatformInfo {
        os: std::env::consts::OS.to_string(),
        backend: state.platform.os_name.to_string(),
        autostart_enabled: state.platform.autostart.is_enabled(),
    }
}

#[tauri::command]
pub fn set_autostart(state: State<'_, AppState>, enabled: bool) -> Result<bool, String> {
    state.platform.autostart.set_enabled(enabled)?;
    Ok(state.platform.autostart.is_enabled())
}

#[tauri::command]
pub fn list_monitors(state: State<'_, AppState>) -> Vec<MonitorInfo> {
    state.platform.window_overlay.list_monitors()
}

#[tauri::command]
pub fn get_cursor_pos(state: State<'_, AppState>) -> Option<CursorPos> {
    state.platform.window_overlay.get_cursor_position()
}

#[tauri::command]
pub fn get_active_window(state: State<'_, AppState>) -> ActiveWindowInfo {
    state.platform.active_window.get_active_window()
}

#[tauri::command]
pub async fn position_notch(
    app: AppHandle,
    state: State<'_, AppState>,
    monitor_name: Option<String>,
    width: u32,
    height: u32,
    top_offset: i32,
) -> Result<WindowRect, String> {
    let platform = Arc::clone(&state.platform);
    tokio::task::spawn_blocking(move || {
        platform.window_overlay.position_top_center(
            &app,
            "main",
            monitor_name.as_deref(),
            width,
            height,
            top_offset,
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn configure_edge_light(
    app: AppHandle,
    state: State<'_, AppState>,
    config: EdgeLightConfig,
) -> Result<(), String> {
    let Some(win) = app.get_webview_window("edge-light") else {
        return Ok(());
    };
    if config.enabled {
        let _ = win.show();
        let _ = state.platform.window_overlay.position_fullscreen_overlay(
            &app,
            "edge-light",
            config.monitor_name.as_deref(),
        );
        // Only set click-through after the GTK window is shown/realized (avoids tao None unwrap on Linux)
        let _ = state
            .platform
            .window_overlay
            .set_click_through(&app, "edge-light", true);
    } else {
        let _ = win.hide();
    }
    let _ = app.emit("edge-light-config", &config);
    Ok(())
}

// --- Media & Synced Lyrics ---

#[tauri::command]
pub async fn get_media_state(
    state: State<'_, AppState>,
    player: Option<String>,
) -> Result<MediaState, String> {
    let platform = Arc::clone(&state.platform);
    tokio::task::spawn_blocking(move || platform.media.get_state(player.as_deref()))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn media_play_pause(state: State<'_, AppState>, player: Option<String>) -> Result<(), String> {
    state.platform.media.play_pause(player.as_deref())
}

#[tauri::command]
pub fn media_next(state: State<'_, AppState>, player: Option<String>) -> Result<(), String> {
    state.platform.media.next(player.as_deref())
}

#[tauri::command]
pub fn media_previous(state: State<'_, AppState>, player: Option<String>) -> Result<(), String> {
    state.platform.media.previous(player.as_deref())
}

#[tauri::command]
pub fn media_seek(
    state: State<'_, AppState>,
    position_secs: f64,
    player: Option<String>,
) -> Result<(), String> {
    state.platform.media.seek(position_secs, player.as_deref())
}

#[tauri::command]
pub async fn fetch_lyrics(title: String, artist: String) -> LyricsResult {
    integrations::fetch_synced_lyrics(&title, &artist).await
}

// --- Volume ---

#[tauri::command]
pub fn get_volume(state: State<'_, AppState>) -> VolumeState {
    state.platform.volume.get_volume()
}

#[tauri::command]
pub fn set_volume(state: State<'_, AppState>, percent: u8) -> Result<VolumeState, String> {
    state.platform.volume.set_volume(percent)?;
    Ok(state.platform.volume.get_volume())
}

#[tauri::command]
pub fn toggle_mute(state: State<'_, AppState>) -> Result<VolumeState, String> {
    state.platform.volume.toggle_mute()?;
    Ok(state.platform.volume.get_volume())
}

// --- Clipboard History ---

#[tauri::command]
pub fn list_clipboard(state: State<'_, AppState>) -> Vec<ClipboardItem> {
    state.clipboard.list()
}

#[tauri::command]
pub fn copy_clipboard_item(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.clipboard.copy_item(&id, &state.platform)
}

#[tauri::command]
pub fn copy_text(state: State<'_, AppState>, text: String) -> Result<(), String> {
    state.platform.clipboard.write_text(&text)
}

#[tauri::command]
pub fn toggle_pin_clipboard(state: State<'_, AppState>, id: String) -> Vec<ClipboardItem> {
    state.clipboard.toggle_pin(&id)
}

#[tauri::command]
pub fn delete_clipboard_item(state: State<'_, AppState>, id: String) -> Vec<ClipboardItem> {
    state.clipboard.delete_item(&id)
}

#[tauri::command]
pub fn clear_clipboard_unpinned(state: State<'_, AppState>) -> Vec<ClipboardItem> {
    state.clipboard.clear_unpinned()
}

#[tauri::command]
pub fn set_clipboard_paused(state: State<'_, AppState>, paused: bool) -> bool {
    state.clipboard.set_paused(paused);
    state.clipboard.is_paused()
}

// --- System Monitor & Screen Time ---

#[tauri::command]
pub async fn get_system_stats(state: State<'_, AppState>) -> Result<SystemStats, String> {
    let monitor = Arc::clone(&state.system_monitor);
    let platform = Arc::clone(&state.platform);
    tokio::task::spawn_blocking(move || monitor.sample(&platform))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_screen_time(state: State<'_, AppState>) -> ScreenTimeSummary {
    state.screen_time.summary()
}

#[tauri::command]
pub fn screen_time_icons(state: State<'_, AppState>) -> std::collections::HashMap<String, String> {
    #[cfg(target_os = "linux")]
    {
        use base64::{engine::general_purpose::STANDARD, Engine};
        use gtk::{
            gio, gio::prelude::AppInfoExt, prelude::IconThemeExt, IconLookupFlags, IconTheme,
        };

        // Resolve only installed desktop entries for apps already tracked today.
        // Window classes are lookup keys, never paths or icon filenames.
        let mut icons = std::collections::HashMap::new();
        let Some(theme) = IconTheme::default() else {
            return icons;
        };
        let apps = state.screen_time.summary().today.apps;
        for entry in gio::AppInfo::all() {
            let Some(id) = entry.id() else { continue };
            let key = id.trim_end_matches(".desktop");
            let Some(name) = apps.keys().find(|name| name.eq_ignore_ascii_case(key)) else {
                continue;
            };
            let Some(icon) = entry.icon() else { continue };
            let Some(info) = theme.lookup_by_gicon(&icon, 32, IconLookupFlags::FORCE_SIZE) else {
                continue;
            };
            if let Ok(png) = info
                .load_icon()
                .and_then(|image| image.save_to_bufferv("png", &[]))
            {
                icons.insert(
                    name.clone(),
                    format!("data:image/png;base64,{}", STANDARD.encode(png)),
                );
            }
        }
        icons
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = state;
        std::collections::HashMap::new()
    }
}

#[tauri::command]
pub fn reset_screen_time_today(state: State<'_, AppState>) -> ScreenTimeSummary {
    state.screen_time.reset_today();
    state.screen_time.summary()
}

// --- File Shelf & Converter ---

#[tauri::command]
pub fn inspect_file(path: String) -> Result<FileMeta, String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err(format!("Path does not exist: {}", path));
    }
    let meta = fs::metadata(p).map_err(|e| e.to_string())?;
    let name = p
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or(&path)
        .to_string();
    let ext = p
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    Ok(FileMeta {
        path,
        name,
        ext,
        size_bytes: meta.len(),
        is_dir: meta.is_dir(),
    })
}

#[tauri::command]
pub fn open_path(path: String) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        let _ = path;
        Ok(())
    }
}

#[tauri::command]
pub fn reveal_in_folder(path: String) -> Result<(), String> {
    let p = Path::new(&path);
    let target = if p.is_dir() {
        path
    } else {
        p.parent()
            .map(|parent| parent.to_string_lossy().to_string())
            .unwrap_or(path)
    };
    open_path(target)
}

#[tauri::command]
pub async fn convert_file(
    input_path: String,
    target_format: String,
) -> Result<ConvertResult, String> {
    tokio::task::spawn_blocking(move || converter::convert_file(&input_path, &target_format))
        .await
        .map_err(|e| e.to_string())?
}

// --- Vayli Drop (LAN Transfer) ---

#[tauri::command]
pub async fn start_drop_server(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DropStatus, String> {
    state.lan_drop.start(app).await
}

#[tauri::command]
pub fn stop_drop_server(state: State<'_, AppState>) -> DropStatus {
    state.lan_drop.stop()
}

#[tauri::command]
pub fn get_drop_status(state: State<'_, AppState>) -> DropStatus {
    state.lan_drop.status()
}

#[tauri::command]
pub fn share_file_to_drop(
    state: State<'_, AppState>,
    file_path: String,
) -> Result<DropStatus, String> {
    state.lan_drop.share_file(&file_path)
}

#[tauri::command]
pub fn remove_drop_shared_file(state: State<'_, AppState>, id: String) -> DropStatus {
    state.lan_drop.remove_shared_file(&id)
}

#[tauri::command]
pub fn send_drop_note(state: State<'_, AppState>, text: String) -> Result<DropStatus, String> {
    state.lan_drop.send_desktop_note(&text)
}

// --- Analytics, Revenue & AI Coding ---

#[tauri::command]
pub async fn fetch_analytics(
    provider: String,
    api_key: String,
    site_id: String,
    period: String,
) -> Result<AnalyticsData, String> {
    integrations::fetch_analytics(&provider, &api_key, &site_id, &period).await
}

#[tauri::command]
pub async fn fetch_revenue(provider: String, api_key: String) -> Result<RevenueData, String> {
    integrations::fetch_revenue(&provider, &api_key).await
}

#[tauri::command]
pub async fn scan_ai_coding() -> Result<AiCodingScan, String> {
    tokio::task::spawn_blocking(integrations::scan_ai_coding)
        .await
        .map_err(|e| e.to_string())
}

// --- Persistent JSON Store & Settings Window ---

#[tauri::command]
pub fn store_load(key: String) -> Result<Option<Value>, String> {
    storage::read_store(&key)
}

#[tauri::command]
pub fn store_save(app: AppHandle, key: String, value: Value) -> Result<(), String> {
    storage::write_store(&key, &value)?;
    if key == "settings" {
        let _ = app.emit("settings-updated", &value);
    } else if key == "pinned_message" {
        let _ = app.emit("pinned-message-updated", &value);
    }
    Ok(())
}

#[tauri::command]
pub fn open_settings_window(app: AppHandle, section: Option<String>) -> Result<(), String> {
    let _guard = SETTINGS_WINDOW_LOCK.lock().ok();
    let (mut width, mut height) = (1156, 866);
    if let Some(monitor) = app
        .get_webview_window("main")
        .and_then(|w| w.current_monitor().ok().flatten())
    {
        let size = monitor.size().to_logical::<i32>(monitor.scale_factor());
        width = width.min((size.width - 48).max(820));
        height = height.min((size.height - 80).max(560));
    }
    let win = if let Some(existing) = app.get_webview_window("settings") {
        let _ = existing.show();
        let _ = existing.unminimize();
        let _ = existing.set_focus();
        existing
    } else {
        // The first navigation can precede the webview's event listener.
        let url = format!(
            "index.html?mode=settings&section={}",
            urlencoding::encode(section.as_deref().unwrap_or("general"))
        );
        let created = WebviewWindowBuilder::new(&app, "settings", WebviewUrl::App(url.into()))
            .title("Vayli Settings")
            .inner_size(width as f64, height as f64)
            .min_inner_size(820.0, 560.0)
            .center()
            .resizable(true)
            .decorations(false)
            .visible(true)
            .focused(true)
            .build()
            .map_err(|e| format!("Failed to create settings window: {}", e))?;

        let sw = created.clone();
        created.on_window_event(move |event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = sw.hide();
            }
        });
        created
    };

    let _ = win.show();
    let _ = win.set_focus();

    // Ensure Hyprland floats (if tiled), centers, focuses, and raises Vayli Settings
    #[cfg(target_os = "linux")]
    {
        tauri::async_runtime::spawn(async move {
            for delay_ms in [180u64, 420u64] {
                tokio::time::sleep(std::time::Duration::from_millis(delay_ms)).await;
                let found = tokio::task::spawn_blocking(move || {
                    let out = std::process::Command::new("hyprctl")
                        .args(["clients", "-j"])
                        .output()
                        .ok()?;
                    let list: Vec<serde_json::Value> = serde_json::from_slice(&out.stdout).ok()?;
                    let item = list.into_iter().find(|c| {
                        c.get("title").and_then(|v| v.as_str()) == Some("Vayli Settings")
                    })?;
                    let addr = item.get("address")?.as_str()?.to_string();
                    let is_floating = item
                        .get("floating")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    if !is_floating {
                        let fl = format!(
                            "hl.dsp.window.float({{ window = \"address:{}\", action = \"set\" }})",
                            addr
                        );
                        let _ = std::process::Command::new("hyprctl")
                            .args(["dispatch", &fl])
                            .output();
                    }
                    let lua = format!(
                        "function() hl.dispatch(hl.dsp.window.resize({{ window = \"address:{}\", exact = true, x = {width}, y = {height} }})); hl.dispatch(hl.dsp.window.center({{ window = \"address:{}\" }})); hl.dispatch(hl.dsp.window.alter_zorder({{ mode = \"top\", window = \"address:{}\" }})); hl.dispatch(hl.dsp.focus({{ window = \"address:{}\" }})) end",
                        addr, addr, addr, addr
                    );
                    let _ = std::process::Command::new("hyprctl")
                        .args(["dispatch", &lua])
                        .output();
                    Some(())
                })
                .await
                .ok()
                .flatten();
                if found.is_some() {
                    break;
                }
            }
        });
    }

    if let Some(sec) = section {
        let _ = app.emit("settings-navigate", sec);
    }
    Ok(())
}

#[tauri::command]
pub fn close_settings_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
pub fn list_audio_sinks() -> Vec<AudioSink> {
    SystemMonitorService::list_audio_sinks()
}

#[tauri::command]
pub fn set_default_audio_sink(name: String) -> Result<(), String> {
    SystemMonitorService::set_default_audio_sink(&name)
}

#[tauri::command]
pub fn get_storage_stats() -> StorageStats {
    storage::get_storage_stats()
}

#[tauri::command]
pub fn clear_store_key(state: State<'_, AppState>, key: String) -> Result<StorageStats, String> {
    if key == "clipboard" {
        state.clipboard.clear_unpinned();
    } else if key == "screentime" {
        state.screen_time.reset_today();
        let _ = storage::delete_store("screentime");
    } else {
        let _ = storage::delete_store(&key);
    }
    Ok(storage::get_storage_stats())
}

#[tauri::command]
pub fn export_diagnostics() -> Result<String, String> {
    storage::export_diagnostics_file()
}

#[tauri::command]
pub fn open_network_settings() -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        for (bin, args) in [
            ("omarchy-launch-wifi", &[][..]),
            ("nm-connection-editor", &[][..]),
            ("xdg-terminal-exec", &["-e", "nmtui"][..]),
        ] {
            if std::process::Command::new(bin).args(args).spawn().is_ok() {
                return Ok(());
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", "ms-settings:network-wifi"])
            .spawn();
    }
    Ok(())
}

#[tauri::command]
pub fn send_os_notification(title: String, body: String) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("notify-send")
            .args([&title, &body])
            .spawn();
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (title, body);
    }
    Ok(())
}

#[tauri::command]
pub fn get_wallpaper_tint() -> Option<String> {
    storage::detect_wallpaper_tint()
}

#[tauri::command]
pub fn run_auto_weekly_backup(force: Option<bool>) -> Result<BackupCheckResult, String> {
    storage::run_auto_weekly_backup(force.unwrap_or(false))
}
