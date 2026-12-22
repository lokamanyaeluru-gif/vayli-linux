use crate::platform::{ActiveWindowInfo, ClipboardBackend, ClipboardSnapshot};
use crate::services::storage::run_cmd_timeout;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use sha2::{Digest, Sha256};
use std::io::Write;
use std::process::{Command, Stdio};

const EXCLUDED_PASSWORD_MANAGERS: &[&str] = &[
    "1password",
    "bitwarden",
    "keepassxc",
    "keepass",
    "enpass",
    "proton-pass",
    "protonpass",
    "dashlane",
    "lastpass",
    "nordpass",
    "gnome-keyring",
    "seahorse",
    "polkit",
    "vaultwarden",
    "buttercup",
    "pass",
];

pub struct LinuxClipboardBackend;

impl LinuxClipboardBackend {
    pub fn new() -> Self {
        Self
    }

    fn hash_bytes(bytes: &[u8]) -> String {
        let mut hasher = Sha256::new();
        hasher.update(bytes);
        hex::encode(hasher.finalize())
    }
}

impl ClipboardBackend for LinuxClipboardBackend {
    fn read_snapshot(&self) -> Option<ClipboardSnapshot> {
        let types_out = run_cmd_timeout("wl-paste", &["--list-types"], 900)?;
        if !types_out.status.success() {
            return None;
        }
        let types_str = String::from_utf8_lossy(&types_out.stdout);
        let types: Vec<&str> = types_str.lines().map(|s| s.trim()).collect();

        // Respect Wayland/KDE/1Password secret clipboard hint
        if types.iter().any(|t| {
            let low = t.to_ascii_lowercase();
            low.contains("passwordmanager") || low.contains("x-kde-password") || low.contains("secret")
        }) {
            return None;
        }

        // Prefer image/png if clipboard holds an image (and no plain text or image-first)
        let has_image = types.iter().any(|t| *t == "image/png" || *t == "image/jpeg" || *t == "image/webp");
        let has_text = types
            .iter()
            .any(|t| *t == "text/plain;charset=utf-8" || *t == "text/plain" || *t == "UTF8_STRING");

        if has_image && !has_text {
            let mime = if types.contains(&"image/png") {
                "image/png"
            } else if types.contains(&"image/webp") {
                "image/webp"
            } else {
                "image/jpeg"
            };
            let img_out = run_cmd_timeout("wl-paste", &["--no-newline", "--type", mime], 1200)?;
            if img_out.status.success() && !img_out.stdout.is_empty() && img_out.stdout.len() < 4 * 1024 * 1024 {
                let hash = Self::hash_bytes(&img_out.stdout);
                let data_url = format!("data:{};base64,{}", mime, BASE64.encode(&img_out.stdout));
                let kb = (img_out.stdout.len() as f64 / 1024.0).round() as usize;
                return Some(ClipboardSnapshot {
                    kind: "image".to_string(),
                    content: format!("Image ({} KB)", kb),
                    image_data_url: Some(data_url),
                    mime: mime.to_string(),
                    hash,
                });
            }
        }

        if has_text {
            let text_out = run_cmd_timeout("wl-paste", &["--no-newline"], 900)?;
            if text_out.status.success() {
                let text = String::from_utf8_lossy(&text_out.stdout).to_string();
                let trimmed = text.trim();
                if trimmed.is_empty() || text.len() > 256 * 1024 {
                    return None;
                }
                let kind = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
                    "link"
                } else {
                    "text"
                };
                let hash = Self::hash_bytes(text.as_bytes());
                return Some(ClipboardSnapshot {
                    kind: kind.to_string(),
                    content: text,
                    image_data_url: None,
                    mime: "text/plain".to_string(),
                    hash,
                });
            }
        }

        None
    }

    fn write_text(&self, text: &str) -> Result<(), String> {
        let mut child = Command::new("wl-copy")
            .stdin(Stdio::piped())
            .spawn()
            .map_err(|e| format!("Failed to spawn wl-copy: {}", e))?;
        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(text.as_bytes())
                .map_err(|e| format!("Failed writing to wl-copy: {}", e))?;
        }
        let status = child
            .wait()
            .map_err(|e| format!("wl-copy wait failed: {}", e))?;
        if status.success() {
            Ok(())
        } else {
            Err("wl-copy exited with non-zero status".to_string())
        }
    }

    fn write_image_png(&self, png_bytes: &[u8]) -> Result<(), String> {
        let mut child = Command::new("wl-copy")
            .args(["--type", "image/png"])
            .stdin(Stdio::piped())
            .spawn()
            .map_err(|e| format!("Failed to spawn wl-copy for image: {}", e))?;
        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(png_bytes)
                .map_err(|e| format!("Failed writing image to wl-copy: {}", e))?;
        }
        let status = child
            .wait()
            .map_err(|e| format!("wl-copy image wait failed: {}", e))?;
        if status.success() {
            Ok(())
        } else {
            Err("wl-copy image exited with non-zero status".to_string())
        }
    }

    fn is_password_manager_active(&self, active_window: &ActiveWindowInfo) -> bool {
        let cls = active_window.app_class.to_ascii_lowercase();
        let title = active_window.title.to_ascii_lowercase();
        EXCLUDED_PASSWORD_MANAGERS
            .iter()
            .any(|pm| cls.contains(pm) || title.contains(pm))
    }
}
