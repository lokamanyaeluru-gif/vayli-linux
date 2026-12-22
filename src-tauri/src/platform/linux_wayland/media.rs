use crate::platform::{MediaBackend, MediaState};
use crate::services::storage::run_cmd_timeout;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};

pub struct LinuxMediaBackend;

impl LinuxMediaBackend {
    pub fn new() -> Self {
        Self
    }

    fn run_playerctl(&self, player: Option<&str>, args: &[&str]) -> Option<String> {
        let mut owned_args: Vec<&str> = Vec::with_capacity(args.len() + 2);
        if let Some(p) = player {
            if !p.is_empty() && p != "auto" {
                owned_args.push("-p");
                owned_args.push(p);
            }
        }
        owned_args.extend_from_slice(args);
        let output = run_cmd_timeout("playerctl", &owned_args, 1200)?;
        if !output.status.success() {
            return None;
        }
        Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
    }

    fn resolve_art_url(raw: &str) -> String {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return String::new();
        }
        if let Some(path_str) = trimmed.strip_prefix("file://") {
            let decoded = urlencoding::decode(path_str)
                .map(|c| c.into_owned())
                .unwrap_or_else(|_| path_str.to_string());
            if let Ok(bytes) = std::fs::read(&decoded) {
                // Keep embedded data URI reasonable (< 2 MB)
                if bytes.len() < 2 * 1024 * 1024 {
                    let mime = if decoded.ends_with(".png") {
                        "image/png"
                    } else if decoded.ends_with(".webp") {
                        "image/webp"
                    } else {
                        "image/jpeg"
                    };
                    return format!("data:{};base64,{}", mime, BASE64.encode(bytes));
                }
            }
            return String::new();
        }
        trimmed.to_string()
    }
}

impl MediaBackend for LinuxMediaBackend {
    fn get_state(&self, preferred_player: Option<&str>) -> MediaState {
        let players_raw = self
            .run_playerctl(None, &["-l"])
            .unwrap_or_default();
        let available_players: Vec<String> = players_raw
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect();

        if available_players.is_empty() {
            return MediaState {
                status: "None".to_string(),
                ..Default::default()
            };
        }

        // Choose preferred player if available, else prefer a Playing player, else first
        let target_player = preferred_player
            .filter(|p| !p.is_empty() && *p != "auto" && available_players.iter().any(|a| a == p))
            .map(|s| s.to_string())
            .or_else(|| {
                available_players.iter().find(|p| {
                    self.run_playerctl(Some(p), &["status"])
                        .map(|s| s == "Playing")
                        .unwrap_or(false)
                }).cloned()
            })
            .or_else(|| available_players.first().cloned());

        let player_ref = target_player.as_deref();
        let status = self
            .run_playerctl(player_ref, &["status"])
            .unwrap_or_else(|| "Stopped".to_string());

        let fmt = "{{title}}\n{{artist}}\n{{album}}\n{{mpris:artUrl}}\n{{mpris:length}}\n{{position}}";
        let meta = self
            .run_playerctl(player_ref, &["metadata", "--format", fmt])
            .unwrap_or_default();

        let lines: Vec<&str> = meta.split('\n').collect();
        let title = lines.first().copied().unwrap_or("").trim().to_string();
        let artist = lines.get(1).copied().unwrap_or("").trim().to_string();
        let album = lines.get(2).copied().unwrap_or("").trim().to_string();
        let art_raw = lines.get(3).copied().unwrap_or("").trim();
        let length_us: f64 = lines.get(4).copied().unwrap_or("0").trim().parse().unwrap_or(0.0);
        let pos_us: f64 = lines.get(5).copied().unwrap_or("0").trim().parse().unwrap_or(0.0);

        // Fallback for position if metadata {{position}} was empty
        let position_secs = if pos_us > 0.0 {
            pos_us / 1_000_000.0
        } else {
            self.run_playerctl(player_ref, &["position"])
                .and_then(|s| s.parse::<f64>().ok())
                .unwrap_or(0.0)
        };

        MediaState {
            status,
            title,
            artist,
            album,
            art_url: Self::resolve_art_url(art_raw),
            position_secs,
            length_secs: length_us / 1_000_000.0,
            player_name: target_player.unwrap_or_default(),
            available_players,
        }
    }

    fn play_pause(&self, player: Option<&str>) -> Result<(), String> {
        self.run_playerctl(player, &["play-pause"])
            .map(|_| ())
            .ok_or_else(|| "playerctl play-pause failed".to_string())
    }

    fn next(&self, player: Option<&str>) -> Result<(), String> {
        self.run_playerctl(player, &["next"])
            .map(|_| ())
            .ok_or_else(|| "playerctl next failed".to_string())
    }

    fn previous(&self, player: Option<&str>) -> Result<(), String> {
        self.run_playerctl(player, &["previous"])
            .map(|_| ())
            .ok_or_else(|| "playerctl previous failed".to_string())
    }

    fn seek(&self, position_secs: f64, player: Option<&str>) -> Result<(), String> {
        let pos = format!("{:.2}", position_secs.max(0.0));
        self.run_playerctl(player, &["position", &pos])
            .map(|_| ())
            .ok_or_else(|| "playerctl position failed".to_string())
    }
}
