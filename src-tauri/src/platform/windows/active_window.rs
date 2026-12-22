use crate::platform::windows_helpers::{extract_exe_app_class, is_rect_covering_monitor};
use crate::platform::{ActiveWindowBackend, ActiveWindowInfo};
use windows::core::PWSTR;
use windows::Win32::Foundation::{CloseHandle, RECT};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromWindow, MONITORINFOEXW, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowRect, GetWindowTextW, GetWindowThreadProcessId,
};

pub struct WindowsActiveWindowBackend;

impl WindowsActiveWindowBackend {
    pub fn new() -> Self {
        Self
    }
}

impl ActiveWindowBackend for WindowsActiveWindowBackend {
    fn get_active_window(&self) -> ActiveWindowInfo {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return ActiveWindowInfo::default();
            }

            let mut title_buf = [0u16; 512];
            let title_len = GetWindowTextW(hwnd, &mut title_buf) as usize;
            let title = String::from_utf16_lossy(&title_buf[..title_len.min(title_buf.len())]);

            let mut pid: u32 = 0;
            let _ = GetWindowThreadProcessId(hwnd, Some(&mut pid));

            let mut app_class = String::new();
            if pid > 0 {
                if let Ok(proc_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                    let mut path_buf = [0u16; 1024];
                    let mut size = path_buf.len() as u32;
                    if QueryFullProcessImageNameW(
                        proc_handle,
                        PROCESS_NAME_WIN32,
                        PWSTR(path_buf.as_mut_ptr()),
                        &mut size,
                    )
                    .is_ok()
                    {
                        let full = String::from_utf16_lossy(&path_buf[..size as usize]);
                        app_class = extract_exe_app_class(&full);
                    }
                    let _ = CloseHandle(proc_handle);
                }
            }

            let mut win_rect = RECT::default();
            let has_rect = GetWindowRect(hwnd, &mut win_rect).is_ok();

            let mut fullscreen = false;
            let mut monitor = String::new();
            let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            if !hmon.is_invalid() {
                let mut info = MONITORINFOEXW::default();
                info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
                if GetMonitorInfoW(hmon, &mut info.monitorInfo as *mut _ as *mut _).as_bool() {
                    let rc = info.monitorInfo.rcMonitor;
                    let name_len = info
                        .szDevice
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(info.szDevice.len());
                    monitor = String::from_utf16_lossy(&info.szDevice[..name_len]);
                    if has_rect && !app_class.is_empty() && app_class != "explorer" {
                        fullscreen = is_rect_covering_monitor(
                            win_rect.left,
                            win_rect.top,
                            win_rect.right,
                            win_rect.bottom,
                            rc.left,
                            rc.top,
                            rc.right,
                            rc.bottom,
                        );
                    }
                }
            }

            ActiveWindowInfo {
                app_class,
                title,
                fullscreen,
                monitor,
                pid: pid as i64,
            }
        }
    }
}
