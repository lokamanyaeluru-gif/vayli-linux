use crate::platform::{CursorPos, MonitorInfo, WindowOverlayBackend, WindowRect};
use parking_lot::RwLock;
use serde_json::Value;
use std::process::Command;
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Position, Size};

pub struct LinuxWindowOverlayBackend {
    cached_main_addr: RwLock<Option<String>>,
    cached_monitors: RwLock<Vec<MonitorInfo>>,
}

impl LinuxWindowOverlayBackend {
    pub fn new() -> Self {
        Self {
            cached_main_addr: RwLock::new(None),
            cached_monitors: RwLock::new(vec![]),
        }
    }

    fn find_hypr_window_address(&self, title_match: &str, force_refresh: bool) -> Option<String> {
        if title_match == "Vayli" && !force_refresh {
            if let Some(addr) = self.cached_main_addr.read().clone() {
                return Some(addr);
            }
        }
        let out = Command::new("hyprctl").args(["clients", "-j"]).output().ok()?;
        if !out.status.success() {
            return None;
        }
        let list: Vec<Value> = serde_json::from_slice(&out.stdout).ok()?;
        for item in list {
            let title = item.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let class = item.get("class").and_then(|v| v.as_str()).unwrap_or("");
            if title == title_match
                || (title_match == "Vayli"
                    && (class.eq_ignore_ascii_case("vayli-linux")
                        || class.eq_ignore_ascii_case("vayli"))
                    && title != "Vayli Edge Light"
                    && title != "Vayli Settings")
            {
                if let Some(addr) = item.get("address").and_then(|v| v.as_str()) {
                    let s = addr.to_string();
                    if title_match == "Vayli" {
                        *self.cached_main_addr.write() = Some(s.clone());
                    }
                    return Some(s);
                }
            }
        }
        None
    }

    fn dispatch_hypr_resize_move(&self, title_match: &str, width: u32, height: u32, x: i32, y: i32) {
        let Some(mut addr) = self.find_hypr_window_address(title_match, false) else {
            return;
        };

        let run_atomic_lua = |target_addr: &str| -> bool {
            let lua_fn = format!(
                "function() hl.dispatch(hl.dsp.window.resize({{ window = \"address:{}\", exact = true, x = {}, y = {} }})); hl.dispatch(hl.dsp.window.move({{ window = \"address:{}\", exact = true, x = {}, y = {} }})) end",
                target_addr, width, height, target_addr, x, y
            );
            Command::new("hyprctl")
                .args(["dispatch", &lua_fn])
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false)
        };

        if run_atomic_lua(&addr) {
            return;
        }

        // Address may have changed or Hyprland might be classic non-Lua version
        if let Some(fresh) = self.find_hypr_window_address(title_match, true) {
            addr = fresh;
            if run_atomic_lua(&addr) {
                return;
            }
        }

        // Classic Hyprland fallback
        let batch = format!(
            "dispatch resizewindowpixel exact {} {},address:{}; dispatch movewindowpixel exact {} {},address:{}",
            width, height, addr, x, y, addr
        );
        let _ = Command::new("hyprctl").args(["--batch", &batch]).output();
    }

    fn resolve_monitor(&self, monitor_name: Option<&str>) -> MonitorInfo {
        let cached = self.cached_monitors.read().clone();
        let monitors = if cached.is_empty() {
            self.list_monitors()
        } else {
            cached
        };

        if let Some(name) = monitor_name {
            if !name.is_empty() && name != "auto" {
                if let Some(m) = monitors.iter().find(|m| m.name == name) {
                    return m.clone();
                }
            }
        }
        monitors
            .iter()
            .find(|m| m.focused)
            .cloned()
            .or_else(|| monitors.into_iter().next())
            .unwrap_or(MonitorInfo {
                id: 0,
                name: "default".to_string(),
                width: 1920,
                height: 1080,
                x: 0,
                y: 0,
                scale: 1.0,
                refresh_rate: 60.0,
                focused: true,
            })
    }
}

impl WindowOverlayBackend for LinuxWindowOverlayBackend {
    fn list_monitors(&self) -> Vec<MonitorInfo> {
        let out = match Command::new("hyprctl").args(["monitors", "-j"]).output() {
            Ok(o) if o.status.success() => o.stdout,
            _ => return vec![],
        };
        let list: Vec<Value> = serde_json::from_slice(&out).unwrap_or_default();
        let parsed: Vec<MonitorInfo> = list
            .into_iter()
            .map(|v| {
                let scale = v.get("scale").and_then(|x| x.as_f64()).unwrap_or(1.0);
                let raw_w = v.get("width").and_then(|x| x.as_i64()).unwrap_or(1920) as f64;
                let raw_h = v.get("height").and_then(|x| x.as_i64()).unwrap_or(1080) as f64;
                MonitorInfo {
                    id: v.get("id").and_then(|x| x.as_i64()).unwrap_or(0),
                    name: v
                        .get("name")
                        .and_then(|x| x.as_str())
                        .unwrap_or("eDP-1")
                        .to_string(),
                    width: (raw_w / scale).round() as i32,
                    height: (raw_h / scale).round() as i32,
                    x: v.get("x").and_then(|x| x.as_i64()).unwrap_or(0) as i32,
                    y: v.get("y").and_then(|x| x.as_i64()).unwrap_or(0) as i32,
                    scale,
                    refresh_rate: v.get("refreshRate").and_then(|x| x.as_f64()).unwrap_or(60.0),
                    focused: v.get("focused").and_then(|x| x.as_bool()).unwrap_or(false),
                }
            })
            .collect();
        if !parsed.is_empty() {
            *self.cached_monitors.write() = parsed.clone();
        }
        parsed
    }

    fn get_cursor_position(&self) -> Option<CursorPos> {
        let out = Command::new("hyprctl").arg("cursorpos").output().ok()?;
        if !out.status.success() {
            return None;
        }
        let text = String::from_utf8_lossy(&out.stdout);
        let mut parts = text.trim().split(',');
        let x = parts.next()?.trim().parse::<f64>().ok()?;
        let y = parts.next()?.trim().parse::<f64>().ok()?;
        Some(CursorPos { x, y })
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
        let mon = self.resolve_monitor(monitor_name);
        let x = mon.x + ((mon.width - width as i32) / 2);
        let y = mon.y + top_offset;

        // Resize the GTK/WebView surface first so its content matches the compositor target
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_size(Size::Logical(LogicalSize::new(width as f64, height as f64)));
            let _ = win.set_position(Position::Logical(LogicalPosition::new(x as f64, y as f64)));
        }

        let title_match = if label == "edge-light" {
            "Vayli Edge Light"
        } else {
            "Vayli"
        };
        self.dispatch_hypr_resize_move(title_match, width, height, x, y);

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
        let mon = self.resolve_monitor(monitor_name);
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.set_size(Size::Logical(LogicalSize::new(
                mon.width as f64,
                mon.height as f64,
            )));
            let _ = win.set_position(Position::Logical(LogicalPosition::new(
                mon.x as f64,
                mon.y as f64,
            )));
        }
        self.dispatch_hypr_resize_move(
            "Vayli Edge Light",
            mon.width.max(1) as u32,
            mon.height.max(1) as u32,
            mon.x,
            mon.y,
        );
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
