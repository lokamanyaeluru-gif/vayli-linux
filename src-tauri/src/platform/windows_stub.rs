//! Windows 10/11 PlatformBackend stub.
//!
//! Designed so Windows support can be dropped in cleanly without touching UI or services:
//! - MediaBackend: WinRT GlobalSystemMediaTransportControlsSessionManager (GSMTC)
//! - ClipboardBackend: Win32 OpenClipboard / AddClipboardFormatListener + CF_DIB/CF_UNICODETEXT
//! - WindowOverlayBackend: Win32 SetWindowPos(HWND_TOPMOST), WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW, EnumDisplayMonitors, GetCursorPos
//! - ActiveWindowBackend: GetForegroundWindow + GetWindowTextW + QueryFullProcessImageNameW + SHQueryUserNotificationState
//! - GpuStatsBackend: NVML / nvidia-smi / DXGI / PDH GPU Engine counters
//! - VolumeBackend: WASAPI IAudioEndpointVolume
//! - AutostartBackend: HKCU\Software\Microsoft\Windows\CurrentVersion\Run

use crate::platform::{
    ActiveWindowBackend, ActiveWindowInfo, AutostartBackend, ClipboardBackend, ClipboardSnapshot,
    CursorPos, GpuStats, GpuStatsBackend, MediaBackend, MediaState, MonitorInfo, PlatformBackend,
    VolumeBackend, VolumeState, WindowOverlayBackend, WindowRect,
};
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Position, Size};

pub fn create_backend() -> PlatformBackend {
    PlatformBackend {
        os_name: "windows-stub",
        media: Box::new(WindowsMediaStub),
        clipboard: Box::new(WindowsClipboardStub),
        window_overlay: Box::new(WindowsOverlayStub),
        active_window: Box::new(WindowsActiveWindowStub),
        gpu_stats: Box::new(WindowsGpuStub),
        volume: Box::new(WindowsVolumeStub),
        autostart: Box::new(WindowsAutostartStub),
    }
}

struct WindowsMediaStub;
impl MediaBackend for WindowsMediaStub {
    fn get_state(&self, _preferred_player: Option<&str>) -> MediaState {
        MediaState {
            status: "None".to_string(),
            ..Default::default()
        }
    }
    fn play_pause(&self, _player: Option<&str>) -> Result<(), String> {
        Err("Windows GSMTC media backend not yet implemented".to_string())
    }
    fn next(&self, _player: Option<&str>) -> Result<(), String> {
        Err("Windows GSMTC media backend not yet implemented".to_string())
    }
    fn previous(&self, _player: Option<&str>) -> Result<(), String> {
        Err("Windows GSMTC media backend not yet implemented".to_string())
    }
    fn seek(&self, _position_secs: f64, _player: Option<&str>) -> Result<(), String> {
        Err("Windows GSMTC media backend not yet implemented".to_string())
    }
}

struct WindowsClipboardStub;
impl ClipboardBackend for WindowsClipboardStub {
    fn read_snapshot(&self) -> Option<ClipboardSnapshot> {
        None
    }
    fn write_text(&self, _text: &str) -> Result<(), String> {
        Err("Windows Win32 clipboard backend not yet implemented".to_string())
    }
    fn write_image_png(&self, _png_bytes: &[u8]) -> Result<(), String> {
        Err("Windows Win32 clipboard backend not yet implemented".to_string())
    }
    fn is_password_manager_active(&self, active_window: &ActiveWindowInfo) -> bool {
        let cls = active_window.app_class.to_ascii_lowercase();
        cls.contains("1password") || cls.contains("bitwarden") || cls.contains("keepass")
    }
}

struct WindowsOverlayStub;
impl WindowOverlayBackend for WindowsOverlayStub {
    fn list_monitors(&self) -> Vec<MonitorInfo> {
        vec![MonitorInfo {
            id: 0,
            name: "DISPLAY1".to_string(),
            width: 1920,
            height: 1080,
            x: 0,
            y: 0,
            scale: 1.0,
            refresh_rate: 60.0,
            focused: true,
        }]
    }
    fn get_cursor_position(&self) -> Option<CursorPos> {
        None
    }
    fn position_top_center(
        &self,
        app: &AppHandle,
        label: &str,
        _monitor_name: Option<&str>,
        width: u32,
        height: u32,
        top_offset: i32,
    ) -> Result<WindowRect, String> {
        let x = (1920 - width as i32) / 2;
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_size(Size::Logical(LogicalSize::new(width as f64, height as f64)));
            let _ = win.set_position(Position::Logical(LogicalPosition::new(
                x as f64,
                top_offset as f64,
            )));
        }
        Ok(WindowRect {
            x,
            y: top_offset,
            width,
            height,
        })
    }
    fn position_fullscreen_overlay(
        &self,
        app: &AppHandle,
        label: &str,
        _monitor_name: Option<&str>,
    ) -> Result<(), String> {
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_size(Size::Logical(LogicalSize::new(1920.0, 1080.0)));
            let _ = win.set_position(Position::Logical(LogicalPosition::new(0.0, 0.0)));
        }
        Ok(())
    }
    fn set_click_through(&self, app: &AppHandle, label: &str, ignore: bool) -> Result<(), String> {
        if let Some(win) = app.get_webview_window(label) {
            win.set_ignore_cursor_events(ignore)
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

struct WindowsActiveWindowStub;
impl ActiveWindowBackend for WindowsActiveWindowStub {
    fn get_active_window(&self) -> ActiveWindowInfo {
        ActiveWindowInfo::default()
    }
}

struct WindowsGpuStub;
impl GpuStatsBackend for WindowsGpuStub {
    fn get_gpu_stats(&self) -> Option<GpuStats> {
        None
    }
}

struct WindowsVolumeStub;
impl VolumeBackend for WindowsVolumeStub {
    fn get_volume(&self) -> VolumeState {
        VolumeState {
            percent: 50,
            muted: false,
        }
    }
    fn set_volume(&self, _percent: u8) -> Result<(), String> {
        Err("Windows WASAPI volume backend not yet implemented".to_string())
    }
    fn toggle_mute(&self) -> Result<(), String> {
        Err("Windows WASAPI volume backend not yet implemented".to_string())
    }
}

struct WindowsAutostartStub;
impl AutostartBackend for WindowsAutostartStub {
    fn is_enabled(&self) -> bool {
        false
    }
    fn set_enabled(&self, _enabled: bool) -> Result<(), String> {
        Err("Windows Registry autostart backend not yet implemented".to_string())
    }
}
