use crate::platform::{CursorPos, MonitorInfo, WindowOverlayBackend, WindowRect};
use std::ffi::c_void;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, Position, Size};
use windows::Win32::Foundation::{BOOL, HWND, LPARAM, POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFOEXW,
};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, HWND_TOPMOST,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW, WS_EX_LAYERED,
    WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
};

pub struct WindowsOverlayBackend;

impl WindowsOverlayBackend {
    pub fn new() -> Self {
        Self
    }

    fn hwnd_for(app: &AppHandle, label: &str) -> Result<HWND, String> {
        let win = app
            .get_webview_window(label)
            .ok_or_else(|| format!("Window '{}' not found", label))?;
        let raw = win.hwnd().map_err(|e| e.to_string())?;
        Ok(HWND(raw.0 as *mut c_void))
    }

    fn apply_toolwindow_topmost(hwnd: HWND) {
        unsafe {
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let next = (ex as u32) | WS_EX_TOOLWINDOW.0;
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next as isize);
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    }
}

unsafe extern "system" fn enum_monitor_cb(
    hmon: HMONITOR,
    _hdc: HDC,
    _rect: *mut RECT,
    lparam: LPARAM,
) -> BOOL {
    let list = &mut *(lparam.0 as *mut Vec<MonitorInfo>);
    let mut info = MONITORINFOEXW::default();
    info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
    if GetMonitorInfoW(hmon, &mut info.monitorInfo as *mut _ as *mut _).as_bool() {
        let rc = info.monitorInfo.rcMonitor;
        let name_len = info
            .szDevice
            .iter()
            .position(|&c| c == 0)
            .unwrap_or(info.szDevice.len());
        let name = String::from_utf16_lossy(&info.szDevice[..name_len]);
        let mut dpi_x: u32 = 96;
        let mut dpi_y: u32 = 96;
        let _ = GetDpiForMonitor(hmon, MDT_EFFECTIVE_DPI, &mut dpi_x, &mut dpi_y);
        let scale = (dpi_x as f64 / 96.0).max(1.0);
        let is_primary = (info.monitorInfo.dwFlags & 1) != 0;
        let id = list.len() as i64;
        list.push(MonitorInfo {
            id,
            name: if name.is_empty() {
                format!("DISPLAY{}", id + 1)
            } else {
                name
            },
            width: rc.right - rc.left,
            height: rc.bottom - rc.top,
            x: rc.left,
            y: rc.top,
            scale,
            refresh_rate: 60.0,
            focused: is_primary,
        });
    }
    BOOL(1)
}

impl WindowOverlayBackend for WindowsOverlayBackend {
    fn list_monitors(&self) -> Vec<MonitorInfo> {
        let mut monitors: Vec<MonitorInfo> = Vec::new();
        unsafe {
            let ptr = &mut monitors as *mut Vec<MonitorInfo> as isize;
            let _ = EnumDisplayMonitors(HDC::default(), None, Some(enum_monitor_cb), LPARAM(ptr));
        }
        if monitors.is_empty() {
            monitors.push(MonitorInfo {
                id: 0,
                name: "DISPLAY1".to_string(),
                width: 1920,
                height: 1080,
                x: 0,
                y: 0,
                scale: 1.0,
                refresh_rate: 60.0,
                focused: true,
            });
        }
        monitors
    }

    fn get_cursor_position(&self) -> Option<CursorPos> {
        unsafe {
            let mut pt = POINT::default();
            if GetCursorPos(&mut pt).is_ok() {
                Some(CursorPos {
                    x: pt.x as f64,
                    y: pt.y as f64,
                })
            } else {
                None
            }
        }
    }

    fn position_top_center(
        &self,
        app: &AppHandle,
        label: &str,
        monitor_name: Option<&str>,
        width: u32,
        height: u32,
        top_offset: i32,
    ) -> Result<WindowRect, String> {
        let monitors = self.list_monitors();
        let target = monitor_name
            .and_then(|name| monitors.iter().find(|m| m.name == name))
            .or_else(|| monitors.iter().find(|m| m.focused))
            .or_else(|| monitors.first())
            .cloned()
            .ok_or_else(|| "No active monitor detected".to_string())?;

        let scale = target.scale.max(1.0);
        let phys_w = (width as f64 * scale).round() as i32;
        let phys_h = (height as f64 * scale).round() as i32;
        let x = target.x + ((target.width - phys_w) / 2);
        let y = target.y + (top_offset as f64 * scale).round() as i32;

        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_always_on_top(true);
            let _ = win.set_size(Size::Physical(PhysicalSize::new(
                phys_w.max(1) as u32,
                phys_h.max(1) as u32,
            )));
            let _ = win.set_position(Position::Physical(PhysicalPosition::new(x, y)));
        }

        if let Ok(hwnd) = Self::hwnd_for(app, label) {
            Self::apply_toolwindow_topmost(hwnd);
            unsafe {
                let _ = SetWindowPos(
                    hwnd,
                    HWND_TOPMOST,
                    x,
                    y,
                    phys_w.max(1),
                    phys_h.max(1),
                    SWP_NOACTIVATE | SWP_SHOWWINDOW,
                );
            }
        }

        Ok(WindowRect {
            x,
            y,
            width,
            height,
        })
    }

    fn position_fullscreen_overlay(
        &self,
        app: &AppHandle,
        label: &str,
        monitor_name: Option<&str>,
    ) -> Result<(), String> {
        let monitors = self.list_monitors();
        let target = monitor_name
            .and_then(|name| monitors.iter().find(|m| m.name == name))
            .or_else(|| monitors.iter().find(|m| m.focused))
            .or_else(|| monitors.first())
            .cloned()
            .ok_or_else(|| "No active monitor detected".to_string())?;

        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_always_on_top(true);
            let _ = win.set_size(Size::Physical(PhysicalSize::new(
                target.width.max(1) as u32,
                target.height.max(1) as u32,
            )));
            let _ = win.set_position(Position::Physical(PhysicalPosition::new(
                target.x, target.y,
            )));
        }

        if let Ok(hwnd) = Self::hwnd_for(app, label) {
            Self::apply_toolwindow_topmost(hwnd);
            unsafe {
                let _ = SetWindowPos(
                    hwnd,
                    HWND_TOPMOST,
                    target.x,
                    target.y,
                    target.width.max(1),
                    target.height.max(1),
                    SWP_NOACTIVATE | SWP_SHOWWINDOW,
                );
            }
        }
        Ok(())
    }

    fn set_click_through(&self, app: &AppHandle, label: &str, ignore: bool) -> Result<(), String> {
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_ignore_cursor_events(ignore);
        }
        if let Ok(hwnd) = Self::hwnd_for(app, label) {
            unsafe {
                let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
                let updated = if ignore {
                    ex | WS_EX_LAYERED.0 | WS_EX_TRANSPARENT.0
                } else {
                    ex & !WS_EX_TRANSPARENT.0
                };
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, updated as isize);
                let _ = SetWindowPos(
                    hwnd,
                    HWND::default(),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
        }
        Ok(())
    }
}
