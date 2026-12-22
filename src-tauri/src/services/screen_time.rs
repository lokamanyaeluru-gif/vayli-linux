use crate::platform::{ActiveWindowInfo, PlatformBackend};
use crate::services::storage::{atomic_write_private, data_dir};
use chrono::{Local, Timelike};
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DayScreenTime {
    pub date: String,
    pub total_secs: u64,
    pub apps: HashMap<String, u64>,
    pub hourly_secs: [u64; 24],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenTimeSummary {
    pub today: DayScreenTime,
    pub history: Vec<DayScreenTime>,
    pub active_window: ActiveWindowInfo,
}

pub struct ScreenTimeService {
    days: RwLock<HashMap<String, DayScreenTime>>,
    current_window: RwLock<ActiveWindowInfo>,
}

impl ScreenTimeService {
    pub fn new() -> Arc<Self> {
        let loaded = Self::load_from_disk();
        Arc::new(Self {
            days: RwLock::new(loaded),
            current_window: RwLock::new(ActiveWindowInfo::default()),
        })
    }

    fn store_path() -> PathBuf {
        data_dir().join("screentime.json")
    }

    fn load_from_disk() -> HashMap<String, DayScreenTime> {
        if let Ok(raw) = fs::read_to_string(Self::store_path()) {
            if let Ok(map) = serde_json::from_str::<HashMap<String, DayScreenTime>>(&raw) {
                return map;
            }
        }
        HashMap::new()
    }

    fn persist(&self) {
        let snapshot = self.days.read().clone();
        if let Ok(json) = serde_json::to_string(&snapshot) {
            let _ = atomic_write_private(&Self::store_path(), json.as_bytes());
        }
    }

    pub fn summary(&self) -> ScreenTimeSummary {
        let today_key = Local::now().format("%Y-%m-%d").to_string();
        let days = self.days.read();
        let today = days
            .get(&today_key)
            .cloned()
            .unwrap_or_else(|| DayScreenTime {
                date: today_key.clone(),
                ..Default::default()
            });

        let mut history: Vec<DayScreenTime> = days.values().cloned().collect();
        history.sort_by(|a, b| b.date.cmp(&a.date));
        history.truncate(14);

        ScreenTimeSummary {
            today,
            history,
            active_window: self.current_window.read().clone(),
        }
    }

    pub fn reset_today(&self) {
        let today_key = Local::now().format("%Y-%m-%d").to_string();
        self.days.write().remove(&today_key);
        self.persist();
    }

    pub fn start_tracker(self: &Arc<Self>, platform: Arc<PlatformBackend>, app: AppHandle) {
        let svc = Arc::clone(self);
        tauri::async_runtime::spawn(async move {
            let mut ticks = 0u64;
            let mut last_fullscreen = false;
            let mut last_app = String::new();
            loop {
                tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                ticks += 1;
                let platform_clone = Arc::clone(&platform);
                let win = tokio::task::spawn_blocking(move || {
                    platform_clone.active_window.get_active_window()
                })
                .await
                .unwrap_or_default();

                *svc.current_window.write() = win.clone();

                let app_name = if win.app_class.is_empty() {
                    "Desktop".to_string()
                } else {
                    win.app_class.clone()
                };

                // Ignore counting Vayli itself
                if !is_ignored_app(&app_name) {
                    let now = Local::now();
                    let date_key = format_date_key(now);
                    let hour = (now.hour() as usize).min(23);
                    let mut days = svc.days.write();
                    let entry = days.entry(date_key.clone()).or_insert_with(|| DayScreenTime {
                        date: date_key,
                        ..Default::default()
                    });
                    entry.total_secs += 2;
                    entry.hourly_secs[hour] += 2;
                    *entry.apps.entry(app_name.clone()).or_insert(0) += 2;
                }

                if win.fullscreen != last_fullscreen || win.app_class != last_app {
                    last_fullscreen = win.fullscreen;
                    last_app = win.app_class.clone();
                    let _ = app.emit("active-window-changed", &win);
                }

                if ticks % 15 == 0 {
                    svc.persist();
                }
            }
        });
    }
}

pub fn is_ignored_app(app_name: &str) -> bool {
    let trimmed = app_name.trim();
    trimmed.is_empty()
        || trimmed.eq_ignore_ascii_case("vayli-linux")
        || trimmed.eq_ignore_ascii_case("vayli")
}

pub fn format_date_key<Tz: chrono::TimeZone>(dt: chrono::DateTime<Tz>) -> String
where
    Tz::Offset: std::fmt::Display,
{
    dt.format("%Y-%m-%d").to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    #[test]
    fn ignores_vayli_self_windows() {
        assert!(is_ignored_app("vayli-linux"));
        assert!(is_ignored_app("VAYLI"));
        assert!(is_ignored_app("  "));
        assert!(!is_ignored_app("T3Code"));
        assert!(!is_ignored_app("brave-browser"));
    }

    #[test]
    fn formats_iso_date_key() {
        let dt = chrono::Utc.with_ymd_and_hms(2026, 12, 21, 23, 55, 0).unwrap();
        assert_eq!(format_date_key(dt), "2026-12-21");
    }
}
