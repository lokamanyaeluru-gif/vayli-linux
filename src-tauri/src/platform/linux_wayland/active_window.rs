use crate::platform::{ActiveWindowBackend, ActiveWindowInfo};
use crate::services::storage::run_cmd_timeout;
use serde_json::Value;

pub struct LinuxActiveWindowBackend;

impl LinuxActiveWindowBackend {
    pub fn new() -> Self {
        Self
    }
}

impl ActiveWindowBackend for LinuxActiveWindowBackend {
    fn get_active_window(&self) -> ActiveWindowInfo {
        let out = match run_cmd_timeout("hyprctl", &["activewindow", "-j"], 1200) {
            Some(o) if o.status.success() => o.stdout,
            _ => return ActiveWindowInfo::default(),
        };

        let val: Value = match serde_json::from_slice(&out) {
            Ok(v) => v,
            Err(_) => return ActiveWindowInfo::default(),
        };

        let app_class = val
            .get("class")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let title = val
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let fullscreen_num = val
            .get("fullscreen")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let fullscreen_client = val
            .get("fullscreenClient")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let fullscreen_bool = val
            .get("fullscreen")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        // Treat both Hyprland maximized fullscreen (1) and true borderless fullscreen (2) as fullscreen
        let fullscreen = fullscreen_bool || fullscreen_num >= 1 || fullscreen_client >= 1;
        let monitor = val
            .get("monitor")
            .map(|v| {
                if let Some(s) = v.as_str() {
                    s.to_string()
                } else if let Some(n) = v.as_i64() {
                    n.to_string()
                } else {
                    String::new()
                }
            })
            .unwrap_or_default();
        let pid = val.get("pid").and_then(|v| v.as_i64()).unwrap_or(0);

        ActiveWindowInfo {
            app_class,
            title,
            fullscreen,
            monitor,
            pid,
        }
    }
}
