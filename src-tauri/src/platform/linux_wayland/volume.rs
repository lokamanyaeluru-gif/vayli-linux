use crate::platform::{VolumeBackend, VolumeState};
use crate::services::storage::run_cmd_timeout;

pub struct LinuxVolumeBackend;

impl LinuxVolumeBackend {
    pub fn new() -> Self {
        Self
    }
}

impl VolumeBackend for LinuxVolumeBackend {
    fn get_volume(&self) -> VolumeState {
        // PipeWire wpctl primary (bounded timeout)
        if let Some(out) = run_cmd_timeout("wpctl", &["get-volume", "@DEFAULT_AUDIO_SINK@"], 1200) {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                // Format: "Volume: 0.50" or "Volume: 0.50 [MUTED]"
                let muted = text.contains("MUTED");
                let num = text
                    .split_whitespace()
                    .nth(1)
                    .and_then(|s| s.parse::<f64>().ok())
                    .unwrap_or(0.5);
                return VolumeState {
                    percent: (num * 100.0).round().clamp(0.0, 100.0) as u8,
                    muted,
                };
            }
        }

        // PulseAudio pactl fallback
        if let Some(out) = run_cmd_timeout("pactl", &["get-sink-volume", "@DEFAULT_SINK@"], 1200) {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                let pct = text
                    .split('/')
                    .nth(1)
                    .map(|s| s.trim().trim_end_matches('%'))
                    .and_then(|s| s.parse::<u8>().ok())
                    .unwrap_or(50)
                    .min(100);
                let muted = run_cmd_timeout("pactl", &["get-sink-mute", "@DEFAULT_SINK@"], 1200)
                    .filter(|o| o.status.success())
                    .map(|o| String::from_utf8_lossy(&o.stdout).contains("yes"))
                    .unwrap_or(false);
                return VolumeState { percent: pct, muted };
            }
        }

        VolumeState {
            percent: 50,
            muted: false,
        }
    }

    fn set_volume(&self, percent: u8) -> Result<(), String> {
        let clamped = percent.min(100);
        let arg = format!("{}%", clamped);
        if run_cmd_timeout("wpctl", &["set-volume", "@DEFAULT_AUDIO_SINK@", &arg], 1200)
            .map(|o| o.status.success())
            .unwrap_or(false)
        {
            return Ok(());
        }
        let out = run_cmd_timeout("pactl", &["set-sink-volume", "@DEFAULT_SINK@", &arg], 1200)
            .ok_or_else(|| "pactl set-sink-volume failed or timed out".to_string())?;
        if out.status.success() {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }

    fn toggle_mute(&self) -> Result<(), String> {
        if run_cmd_timeout("wpctl", &["set-mute", "@DEFAULT_AUDIO_SINK@", "toggle"], 1200)
            .map(|o| o.status.success())
            .unwrap_or(false)
        {
            return Ok(());
        }
        let out = run_cmd_timeout("pactl", &["set-sink-mute", "@DEFAULT_SINK@", "toggle"], 1200)
            .ok_or_else(|| "pactl set-sink-mute failed or timed out".to_string())?;
        if out.status.success() {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }
}
