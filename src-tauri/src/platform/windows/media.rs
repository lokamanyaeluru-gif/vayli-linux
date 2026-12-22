use crate::platform::{MediaBackend, MediaState};
use base64::Engine;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession, GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};

pub struct WindowsSmtcMediaBackend;

impl WindowsSmtcMediaBackend {
    pub fn new() -> Self {
        Self
    }

    fn get_manager() -> Option<GlobalSystemMediaTransportControlsSessionManager> {
        GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .ok()?
            .get()
            .ok()
    }

    fn pick_session(
        manager: &GlobalSystemMediaTransportControlsSessionManager,
        preferred: Option<&str>,
    ) -> Option<GlobalSystemMediaTransportControlsSession> {
        if let Some(pref) = preferred.filter(|p| !p.trim().is_empty()) {
            if let Ok(sessions) = manager.GetSessions() {
                if let Ok(count) = sessions.Size() {
                    for i in 0..count {
                        if let Ok(session) = sessions.GetAt(i) {
                            let id = session
                                .SourceAppUserModelId()
                                .map(|s| s.to_string())
                                .unwrap_or_default();
                            if id.eq_ignore_ascii_case(pref)
                                || id.to_ascii_lowercase().contains(&pref.to_ascii_lowercase())
                            {
                                return Some(session);
                            }
                        }
                    }
                }
            }
        }
        manager.GetCurrentSession().ok()
    }

    fn read_thumbnail_data_uri(thumb: &IRandomAccessStreamReference) -> String {
        let Ok(op) = thumb.OpenReadAsync() else {
            return String::new();
        };
        let Ok(stream) = op.get() else {
            return String::new();
        };
        let Ok(size) = stream.Size() else {
            return String::new();
        };
        if size == 0 || size > 4 * 1024 * 1024 {
            return String::new();
        }
        let Ok(reader) = DataReader::CreateDataReader(&stream) else {
            return String::new();
        };
        let Ok(load_op) = reader.LoadAsync(size as u32) else {
            return String::new();
        };
        if load_op.get().is_err() {
            return String::new();
        }
        let mut buf = vec![0u8; size as usize];
        if reader.ReadBytes(&mut buf).is_err() {
            return String::new();
        }
        let mime = if buf.starts_with(&[0x89, 0x50, 0x4e, 0x47]) {
            "image/png"
        } else {
            "image/jpeg"
        };
        let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
        format!("data:{};base64,{}", mime, b64)
    }
}

impl MediaBackend for WindowsSmtcMediaBackend {
    fn get_state(&self, preferred_player: Option<&str>) -> MediaState {
        let Some(manager) = Self::get_manager() else {
            return MediaState {
                status: "None".to_string(),
                ..Default::default()
            };
        };

        let mut available_players = Vec::new();
        if let Ok(sessions) = manager.GetSessions() {
            if let Ok(count) = sessions.Size() {
                for i in 0..count {
                    if let Ok(s) = sessions.GetAt(i) {
                        if let Ok(id) = s.SourceAppUserModelId() {
                            let name = id.to_string();
                            if !name.is_empty() && !available_players.contains(&name) {
                                available_players.push(name);
                            }
                        }
                    }
                }
            }
        }

        let Some(session) = Self::pick_session(&manager, preferred_player) else {
            return MediaState {
                status: "None".to_string(),
                available_players,
                ..Default::default()
            };
        };

        let player_name = session
            .SourceAppUserModelId()
            .map(|s| s.to_string())
            .unwrap_or_default();

        let status = session
            .GetPlaybackInfo()
            .ok()
            .and_then(|info| info.PlaybackStatus().ok())
            .map(|st| match st {
                GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing => "Playing",
                GlobalSystemMediaTransportControlsSessionPlaybackStatus::Paused => "Paused",
                GlobalSystemMediaTransportControlsSessionPlaybackStatus::Stopped => "Stopped",
                _ => "None",
            })
            .unwrap_or("None")
            .to_string();

        let (title, artist, album, art_url) = session
            .TryGetMediaPropertiesAsync()
            .ok()
            .and_then(|op| op.get().ok())
            .map(|props| {
                let t = props.Title().map(|s| s.to_string()).unwrap_or_default();
                let a = props.Artist().map(|s| s.to_string()).unwrap_or_default();
                let alb = props
                    .AlbumTitle()
                    .map(|s| s.to_string())
                    .unwrap_or_default();
                let art = props
                    .Thumbnail()
                    .ok()
                    .map(|tr| Self::read_thumbnail_data_uri(&tr))
                    .unwrap_or_default();
                (t, a, alb, art)
            })
            .unwrap_or_default();

        let (position_secs, length_secs) = session
            .GetTimelineProperties()
            .ok()
            .map(|tl| {
                // TimeSpan Duration is in 100-nanosecond ticks
                let pos = tl
                    .Position()
                    .map(|d| (d.Duration as f64 / 10_000_000.0).max(0.0))
                    .unwrap_or(0.0);
                let end = tl
                    .EndTime()
                    .map(|d| (d.Duration as f64 / 10_000_000.0).max(0.0))
                    .unwrap_or(0.0);
                (pos, end)
            })
            .unwrap_or((0.0, 0.0));

        MediaState {
            status,
            title,
            artist,
            album,
            art_url,
            position_secs,
            length_secs,
            player_name,
            available_players,
        }
    }

    fn play_pause(&self, player: Option<&str>) -> Result<(), String> {
        let manager = Self::get_manager().ok_or_else(|| "SMTC unavailable".to_string())?;
        let session =
            Self::pick_session(&manager, player).ok_or_else(|| "No active media session".to_string())?;
        session
            .TryTogglePlayPauseAsync()
            .map_err(|e| e.to_string())?
            .get()
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    fn next(&self, player: Option<&str>) -> Result<(), String> {
        let manager = Self::get_manager().ok_or_else(|| "SMTC unavailable".to_string())?;
        let session =
            Self::pick_session(&manager, player).ok_or_else(|| "No active media session".to_string())?;
        session
            .TrySkipNextAsync()
            .map_err(|e| e.to_string())?
            .get()
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    fn previous(&self, player: Option<&str>) -> Result<(), String> {
        let manager = Self::get_manager().ok_or_else(|| "SMTC unavailable".to_string())?;
        let session =
            Self::pick_session(&manager, player).ok_or_else(|| "No active media session".to_string())?;
        session
            .TrySkipPreviousAsync()
            .map_err(|e| e.to_string())?
            .get()
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    fn seek(&self, position_secs: f64, player: Option<&str>) -> Result<(), String> {
        let manager = Self::get_manager().ok_or_else(|| "SMTC unavailable".to_string())?;
        let session =
            Self::pick_session(&manager, player).ok_or_else(|| "No active media session".to_string())?;
        let ticks = (position_secs.max(0.0) * 10_000_000.0).round() as i64;
        session
            .TryChangePlaybackPositionAsync(ticks)
            .map_err(|e| e.to_string())?
            .get()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}
