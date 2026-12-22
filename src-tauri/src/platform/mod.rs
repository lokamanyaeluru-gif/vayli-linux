use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::AppHandle;

#[cfg(target_os = "linux")]
pub mod linux_wayland;

#[cfg(target_os = "windows")]
pub mod windows;

// Cross-platform unit-tested helpers for the Windows backend & border config.
pub mod windows_helpers;

// Always compile windows_stub so cross-platform trait compliance is verified on Linux too.
#[allow(dead_code)]
pub mod windows_stub;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub status: String, // "Playing" | "Paused" | "Stopped" | "None"
    pub title: String,
    pub artist: String,
    pub album: String,
    pub art_url: String,
    pub position_secs: f64,
    pub length_secs: f64,
    pub player_name: String,
    pub available_players: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardSnapshot {
    pub kind: String, // "text" | "link" | "image"
    pub content: String,
    pub image_data_url: Option<String>,
    pub mime: String,
    pub hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub id: i64,
    pub name: String,
    pub width: i32,
    pub height: i32,
    pub x: i32,
    pub y: i32,
    pub scale: f64,
    pub refresh_rate: f64,
    pub focused: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CursorPos {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct WindowRect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ActiveWindowInfo {
    pub app_class: String,
    pub title: String,
    pub fullscreen: bool,
    pub monitor: String,
    pub pid: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GpuStats {
    pub name: String,
    pub vendor: String, // "NVIDIA" | "AMD" | "Intel" | "Unknown"
    pub utilization_pct: f32,
    pub mem_used_mb: f32,
    pub mem_total_mb: f32,
    pub temp_c: f32,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeState {
    pub percent: u8,
    pub muted: bool,
}

pub trait MediaBackend: Send + Sync {
    fn get_state(&self, preferred_player: Option<&str>) -> MediaState;
    fn play_pause(&self, player: Option<&str>) -> Result<(), String>;
    fn next(&self, player: Option<&str>) -> Result<(), String>;
    fn previous(&self, player: Option<&str>) -> Result<(), String>;
    fn seek(&self, position_secs: f64, player: Option<&str>) -> Result<(), String>;
}

pub trait ClipboardBackend: Send + Sync {
    fn read_snapshot(&self) -> Option<ClipboardSnapshot>;
    fn write_text(&self, text: &str) -> Result<(), String>;
    fn write_image_png(&self, png_bytes: &[u8]) -> Result<(), String>;
    fn is_password_manager_active(&self, active_window: &ActiveWindowInfo) -> bool;
}

pub trait WindowOverlayBackend: Send + Sync {
    fn list_monitors(&self) -> Vec<MonitorInfo>;
    fn get_cursor_position(&self) -> Option<CursorPos>;
    fn position_top_center(
        &self,
        app: &AppHandle,
        label: &str,
        monitor_name: Option<&str>,
        width: u32,
        height: u32,
        top_offset: i32,
    ) -> Result<WindowRect, String>;
    fn position_fullscreen_overlay(
        &self,
        app: &AppHandle,
        label: &str,
        monitor_name: Option<&str>,
    ) -> Result<(), String>;
    fn set_click_through(&self, app: &AppHandle, label: &str, ignore: bool) -> Result<(), String>;
}

pub trait ActiveWindowBackend: Send + Sync {
    fn get_active_window(&self) -> ActiveWindowInfo;
}

pub trait GpuStatsBackend: Send + Sync {
    fn get_gpu_stats(&self) -> Option<GpuStats>;
}

pub trait VolumeBackend: Send + Sync {
    fn get_volume(&self) -> VolumeState;
    fn set_volume(&self, percent: u8) -> Result<(), String>;
    fn toggle_mute(&self) -> Result<(), String>;
}

pub trait AutostartBackend: Send + Sync {
    fn is_enabled(&self) -> bool;
    fn set_enabled(&self, enabled: bool) -> Result<(), String>;
}

pub struct PlatformBackend {
    pub os_name: &'static str,
    pub media: Box<dyn MediaBackend>,
    pub clipboard: Box<dyn ClipboardBackend>,
    pub window_overlay: Box<dyn WindowOverlayBackend>,
    pub active_window: Box<dyn ActiveWindowBackend>,
    pub gpu_stats: Box<dyn GpuStatsBackend>,
    pub volume: Box<dyn VolumeBackend>,
    pub autostart: Box<dyn AutostartBackend>,
}

impl PlatformBackend {
    pub fn current() -> Arc<Self> {
        #[cfg(target_os = "linux")]
        {
            Arc::new(linux_wayland::create_backend())
        }
        #[cfg(target_os = "windows")]
        {
            Arc::new(windows::create_backend())
        }
        #[cfg(not(any(target_os = "linux", target_os = "windows")))]
        {
            Arc::new(windows_stub::create_backend())
        }
    }
}
