use crate::platform::PlatformBackend;
use crate::services::storage::{atomic_write_private, data_dir};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use chrono::Utc;
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

const MAX_HISTORY_ITEMS: usize = 80;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardItem {
    pub id: String,
    pub kind: String, // "text" | "link" | "image"
    pub content: String,
    pub image_data_url: Option<String>,
    pub mime: String,
    pub hash: String,
    pub pinned: bool,
    pub created_at: i64,
    pub source_app: String,
}

pub struct ClipboardService {
    items: RwLock<Vec<ClipboardItem>>,
    last_hash: RwLock<String>,
    paused: RwLock<bool>,
}

impl ClipboardService {
    pub fn new() -> Arc<Self> {
        let loaded = Self::load_from_disk();
        let last_hash = loaded
            .first()
            .map(|i| i.hash.clone())
            .unwrap_or_default();
        Arc::new(Self {
            items: RwLock::new(loaded),
            last_hash: RwLock::new(last_hash),
            paused: RwLock::new(false),
        })
    }

    fn store_path() -> PathBuf {
        data_dir().join("clipboard_history.json")
    }

    fn load_from_disk() -> Vec<ClipboardItem> {
        let path = Self::store_path();
        if let Ok(raw) = fs::read_to_string(path) {
            if let Ok(items) = serde_json::from_str::<Vec<ClipboardItem>>(&raw) {
                return items;
            }
        }
        vec![]
    }

    fn persist(&self) {
        let items = self.items.read().clone();
        if let Ok(json) = serde_json::to_string(&items) {
            let _ = atomic_write_private(&Self::store_path(), json.as_bytes());
        }
    }

    pub fn list(&self) -> Vec<ClipboardItem> {
        let mut items = self.items.read().clone();
        items.sort_by(|a, b| b.pinned.cmp(&a.pinned).then(b.created_at.cmp(&a.created_at)));
        items
    }

    pub fn set_paused(&self, paused: bool) {
        *self.paused.write() = paused;
    }

    pub fn is_paused(&self) -> bool {
        *self.paused.read()
    }

    pub fn toggle_pin(&self, id: &str) -> Vec<ClipboardItem> {
        {
            let mut items = self.items.write();
            if let Some(item) = items.iter_mut().find(|i| i.id == id) {
                item.pinned = !item.pinned;
            }
        }
        self.persist();
        self.list()
    }

    pub fn delete_item(&self, id: &str) -> Vec<ClipboardItem> {
        {
            let mut items = self.items.write();
            items.retain(|i| i.id != id);
        }
        self.persist();
        self.list()
    }

    pub fn clear_unpinned(&self) -> Vec<ClipboardItem> {
        {
            let mut items = self.items.write();
            items.retain(|i| i.pinned);
        }
        self.persist();
        self.list()
    }

    pub fn copy_item(&self, id: &str, platform: &PlatformBackend) -> Result<(), String> {
        let found = self.items.read().iter().find(|i| i.id == id).cloned();
        let item = found.ok_or_else(|| "Clipboard item not found".to_string())?;
        let res = if item.kind == "image" {
            if let Some(data_url) = item.image_data_url {
                if let Some(b64) = data_url.split(',').nth(1) {
                    let bytes = BASE64.decode(b64).map_err(|e| e.to_string())?;
                    platform.clipboard.write_image_png(&bytes)
                } else {
                    Err("Malformed image data URL".to_string())
                }
            } else {
                Err("Missing image data".to_string())
            }
        } else {
            platform.clipboard.write_text(&item.content)
        };
        // Only suppress watcher re-capture after the clipboard write succeeds
        if res.is_ok() {
            *self.last_hash.write() = item.hash;
        }
        res
    }

    pub fn start_watcher(
        self: &Arc<Self>,
        platform: Arc<PlatformBackend>,
        app: AppHandle,
    ) {
        let svc = Arc::clone(self);
        tauri::async_runtime::spawn(async move {
            loop {
                tokio::time::sleep(std::time::Duration::from_millis(750)).await;
                if svc.is_paused() {
                    continue;
                }
                let platform_clone = Arc::clone(&platform);
                let result = tokio::task::spawn_blocking(move || {
                    let active = platform_clone.active_window.get_active_window();
                    if platform_clone.clipboard.is_password_manager_active(&active) {
                        return None;
                    }
                    let snap = platform_clone.clipboard.read_snapshot()?;
                    Some((snap, active.app_class))
                })
                .await
                .ok()
                .flatten();

                if let Some((snap, source_app)) = result {
                    let already_latest = { *svc.last_hash.read() == snap.hash };
                    if already_latest {
                        continue;
                    }
                    *svc.last_hash.write() = snap.hash.clone();

                    let new_item = ClipboardItem {
                        id: Uuid::new_v4().to_string(),
                        kind: snap.kind,
                        content: snap.content,
                        image_data_url: snap.image_data_url,
                        mime: snap.mime,
                        hash: snap.hash.clone(),
                        pinned: false,
                        created_at: Utc::now().timestamp_millis(),
                        source_app,
                    };

                    {
                        let mut items = svc.items.write();
                        let was_pinned = items
                            .iter()
                            .find(|i| i.hash == snap.hash)
                            .map(|i| i.pinned)
                            .unwrap_or(false);
                        items.retain(|i| i.hash != snap.hash);
                        let mut item = new_item.clone();
                        item.pinned = was_pinned;
                        items.insert(0, item);

                        // Trim unpinned items beyond MAX_HISTORY_ITEMS
                        let mut unpinned_count = 0usize;
                        items.retain(|i| {
                            if i.pinned {
                                true
                            } else {
                                unpinned_count += 1;
                                unpinned_count <= MAX_HISTORY_ITEMS
                            }
                        });
                    }
                    svc.persist();
                    let _ = app.emit("clipboard-copied", &new_item);
                }
            }
        });
    }
}
