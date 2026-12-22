//! Pure, OS-independent helper functions used by the Windows platform backend
//! and border animation config validation. Always compiled on all targets so
//! `cargo test` exercises them on Linux as well as Windows.

use crate::services::system_monitor::{BatteryInfo, NetworkInfo};

/// Returns true when a foreground window rectangle covers (or exceeds) the full
/// monitor bounds within a small tolerance (2 px for border/DPI rounding).
pub fn is_rect_covering_monitor(
    win_left: i32,
    win_top: i32,
    win_right: i32,
    win_bottom: i32,
    mon_left: i32,
    mon_top: i32,
    mon_right: i32,
    mon_bottom: i32,
) -> bool {
    let win_w = win_right - win_left;
    let win_h = win_bottom - win_top;
    let mon_w = mon_right - mon_left;
    let mon_h = mon_bottom - mon_top;
    if win_w <= 0 || win_h <= 0 || mon_w <= 0 || mon_h <= 0 {
        return false;
    }
    const TOL: i32 = 2;
    win_left <= mon_left + TOL
        && win_top <= mon_top + TOL
        && win_right >= mon_right - TOL
        && win_bottom >= mon_bottom - TOL
}

/// Extracts a normalized lowercase app class identifier from a Windows process
/// executable path (e.g. `C:\Program Files\Mozilla Firefox\firefox.exe` -> `firefox`).
pub fn extract_exe_app_class(full_path: &str) -> String {
    let trimmed = full_path.trim().trim_matches('"');
    let filename = trimmed
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(trimmed)
        .trim();
    let stem = filename
        .strip_suffix(".exe")
        .or_else(|| filename.strip_suffix(".EXE"))
        .unwrap_or(filename);
    stem.to_ascii_lowercase()
}

/// Formats a Windows `HKCU\...\Run` Registry command value with proper quoting.
pub fn format_windows_run_command(exe_path: &str) -> String {
    let clean = exe_path.trim().trim_matches('"');
    format!("\"{}\"", clean)
}

/// Maps Win32 `SYSTEM_POWER_STATUS` fields into Vayli's `BatteryInfo`.
/// - `ac_line_status`: `0` = offline, `1` = online, `255` = unknown
/// - `battery_flag`: bit `128` (`0x80`) = no system battery, `255` = unknown
/// - `battery_life_percent`: `0..=100`, `255` = unknown
/// - `battery_life_time_secs`: remaining seconds or `u32::MAX` (`-1`) if unknown
pub fn map_win32_battery_status(
    ac_line_status: u8,
    battery_flag: u8,
    battery_life_percent: u8,
    battery_life_time_secs: u32,
) -> BatteryInfo {
    if battery_flag == 255 || (battery_flag & 0x80) != 0 || battery_life_percent > 100 {
        return BatteryInfo::default();
    }
    let charging = ac_line_status == 1 || (battery_flag & 0x08) != 0;
    let status = if charging {
        if battery_life_percent >= 100 {
            "Full".to_string()
        } else {
            "Charging".to_string()
        }
    } else {
        "Discharging".to_string()
    };
    let time_remaining_mins = if battery_life_time_secs != u32::MAX && battery_life_time_secs > 0 {
        Some((battery_life_time_secs / 60).max(1))
    } else {
        None
    };

    BatteryInfo {
        present: true,
        percent: battery_life_percent,
        status,
        charging,
        health_pct: None,
        time_remaining_mins,
    }
}

/// Parses `netsh wlan show interfaces` stdout into Vayli's `NetworkInfo`.
pub fn parse_netsh_wifi_output(output: &str) -> NetworkInfo {
    let mut connected = false;
    let mut ssid = String::new();
    let mut signal_pct: u8 = 0;

    for raw_line in output.lines() {
        let line = raw_line.trim();
        let Some((key, val)) = line.split_once(':') else {
            continue;
        };
        let k = key.trim().to_ascii_lowercase();
        let v = val.trim();
        if k == "state" {
            connected = v.eq_ignore_ascii_case("connected");
        } else if k == "ssid" && ssid.is_empty() {
            ssid = v.to_string();
        } else if k == "signal" {
            let digits: String = v.chars().take_while(|c| c.is_ascii_digit()).collect();
            if let Ok(pct) = digits.parse::<u8>() {
                signal_pct = pct.min(100);
            }
        }
    }

    if connected && !ssid.is_empty() {
        NetworkInfo {
            connected: true,
            kind: "wifi".to_string(),
            ssid,
            signal_pct,
        }
    } else {
        NetworkInfo {
            connected: false,
            kind: "offline".to_string(),
            ssid: String::new(),
            signal_pct: 0,
        }
    }
}

/// Converts a Windows DWM `AccentColor` DWORD (`0xAABBGGRR`) into a `#rrggbb` hex string.
pub fn dwm_abgr_to_hex(abgr: u32) -> String {
    let r = (abgr & 0xff) as u8;
    let g = ((abgr >> 8) & 0xff) as u8;
    let b = ((abgr >> 16) & 0xff) as u8;
    format!("#{:02x}{:02x}{:02x}", r, g, b)
}

/// Normalizes and validates animated notch border settings (mode, speed, intensity).
pub fn normalize_border_animation_config(
    mode: &str,
    speed: &str,
    intensity: f64,
) -> (&'static str, &'static str, f64) {
    let norm_mode = match mode.trim().to_ascii_lowercase().as_str() {
        "theme" => "theme",
        "wallpaper" => "wallpaper",
        "rgb" => "rgb",
        _ => "rgb",
    };
    let norm_speed = match speed.trim().to_ascii_lowercase().as_str() {
        "slow" => "slow",
        "normal" => "normal",
        "fast" => "fast",
        _ => "normal",
    };
    let norm_intensity = if intensity.is_finite() {
        intensity.clamp(0.25, 1.0)
    } else {
        0.85
    };
    (norm_mode, norm_speed, norm_intensity)
}

/// Checks whether a Windows process class or title belongs to a known password manager.
pub fn is_windows_password_manager(app_class: &str, title: &str) -> bool {
    let cls = app_class.to_ascii_lowercase();
    let t = title.to_ascii_lowercase();
    let blocked = [
        "1password",
        "bitwarden",
        "keepass",
        "keepassxc",
        "dashlane",
        "lastpass",
        "protonpass",
        "enpass",
        "nordpass",
        "roboform",
    ];
    blocked.iter().any(|k| cls.contains(k) || t.contains(k))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_fullscreen_rect_against_monitor_bounds() {
        assert!(is_rect_covering_monitor(0, 0, 1920, 1080, 0, 0, 1920, 1080));
        assert!(is_rect_covering_monitor(1, 1, 1919, 1079, 0, 0, 1920, 1080));
        assert!(!is_rect_covering_monitor(100, 100, 1400, 900, 0, 0, 1920, 1080));
        assert!(!is_rect_covering_monitor(0, 0, 0, 0, 0, 0, 1920, 1080));
    }

    #[test]
    fn normalizes_windows_exe_paths_and_run_commands() {
        assert_eq!(
            extract_exe_app_class(r"C:\Program Files\Mozilla Firefox\Firefox.EXE"),
            "firefox"
        );
        assert_eq!(extract_exe_app_class("Valorant-Win64-Shipping.exe"), "valorant-win64-shipping");
        assert_eq!(
            format_windows_run_command(r"C:\Program Files\Vayli\vayli-linux.exe"),
            r#""C:\Program Files\Vayli\vayli-linux.exe""#
        );
    }

    #[test]
    fn maps_win32_battery_status_accurately() {
        let charging = map_win32_battery_status(1, 0x08, 76, u32::MAX);
        assert!(charging.present);
        assert!(charging.charging);
        assert_eq!(charging.percent, 76);
        assert_eq!(charging.status, "Charging");
        assert_eq!(charging.time_remaining_mins, None);

        let discharging = map_win32_battery_status(0, 0x01, 64, 7200);
        assert!(discharging.present);
        assert!(!discharging.charging);
        assert_eq!(discharging.status, "Discharging");
        assert_eq!(discharging.time_remaining_mins, Some(120));

        let desktop = map_win32_battery_status(1, 0x80, 255, u32::MAX);
        assert!(!desktop.present);
    }

    #[test]
    fn parses_netsh_wlan_interfaces_and_dwm_color() {
        let sample = "\
There is 1 interface on the system:

    Name                   : Wi-Fi
    State                  : connected
    SSID                   : Studio-5G
    BSSID                  : aa:bb:cc:dd:ee:ff
    Signal                 : 88%
";
        let net = parse_netsh_wifi_output(sample);
        assert!(net.connected);
        assert_eq!(net.kind, "wifi");
        assert_eq!(net.ssid, "Studio-5G");
        assert_eq!(net.signal_pct, 88);

        assert_eq!(dwm_abgr_to_hex(0xff_f8_bd_38), "#38bdf8");
    }

    #[test]
    fn validates_border_animation_config_bounds() {
        assert_eq!(
            normalize_border_animation_config("wallpaper", "FAST", 1.5),
            ("wallpaper", "fast", 1.0)
        );
        assert_eq!(
            normalize_border_animation_config("invalid", "unknown", f64::NAN),
            ("rgb", "normal", 0.85)
        );
        assert_eq!(
            normalize_border_animation_config("theme", "slow", 0.05),
            ("theme", "slow", 0.25)
        );
    }
}
