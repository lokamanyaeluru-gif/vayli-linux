use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageStats {
    pub data_dir: String,
    pub clipboard_bytes: u64,
    pub notes_bytes: u64,
    pub screentime_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupCheckResult {
    pub created: bool,
    pub backup_path: Option<String>,
    pub backup_count: usize,
    pub last_backup_ts: Option<i64>,
}

pub fn data_dir() -> PathBuf {
    let dir = dirs::data_local_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("vayli-linux");
    let _ = fs::create_dir_all(&dir);
    set_private_dir_perms(&dir);
    dir
}

#[cfg(unix)]
fn set_private_dir_perms(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o700));
}

#[cfg(not(unix))]
fn set_private_dir_perms(_path: &Path) {}

#[cfg(unix)]
fn set_private_file_perms(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
fn set_private_file_perms(_path: &Path) {}

pub fn atomic_write_private(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let file_name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("store");
    let tmp = path.with_file_name(format!(
        ".{}.tmp-{}-{}",
        file_name,
        std::process::id(),
        uuid::Uuid::new_v4()
    ));
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    set_private_file_perms(&tmp);
    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })?;
    Ok(())
}

/// Runs a short-lived subprocess with a bounded wall-clock timeout so stalled
/// Wayland/GPU/audio utilities never wedge worker threads.
pub fn run_cmd_timeout(
    program: &str,
    args: &[&str],
    timeout_ms: u64,
) -> Option<std::process::Output> {
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    let mut child = Command::new(program)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .ok()?;
    let deadline = Instant::now() + Duration::from_millis(timeout_ms);
    loop {
        match child.try_wait() {
            Ok(Some(_)) => return child.wait_with_output().ok(),
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return None;
                }
                std::thread::sleep(Duration::from_millis(12));
            }
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    }
}

pub fn downloads_subdir(name: &str) -> PathBuf {
    let dir = dirs::download_dir()
        .unwrap_or_else(data_dir)
        .join(name);
    let _ = fs::create_dir_all(&dir);
    dir
}

fn sanitize_key(key: &str) -> String {
    key.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect()
}

pub fn read_store_in_dir(base_dir: &Path, key: &str) -> Result<Option<Value>, String> {
    let safe = sanitize_key(key);
    if safe.is_empty() {
        return Err("Invalid storage key".to_string());
    }
    let path = base_dir.join(format!("{}.json", safe));
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    match serde_json::from_str::<Value>(&raw) {
        Ok(val) => Ok(Some(val)),
        Err(err) => {
            // Preserve corrupted file instead of silently losing user configuration
            let ts = chrono::Utc::now().timestamp();
            let corrupt = base_dir.join(format!("{}.json.corrupt-{}", safe, ts));
            let _ = fs::copy(&path, &corrupt);
            set_private_file_perms(&corrupt);
            Err(format!(
                "Corrupt JSON in {}.json (preserved at {}): {}",
                safe,
                corrupt.display(),
                err
            ))
        }
    }
}

pub fn read_store(key: &str) -> Result<Option<Value>, String> {
    read_store_in_dir(&data_dir(), key)
}

pub fn write_store(key: &str, value: &Value) -> Result<(), String> {
    let safe = sanitize_key(key);
    if safe.is_empty() {
        return Err("Invalid storage key".to_string());
    }
    let path = data_dir().join(format!("{}.json", safe));
    let pretty = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    atomic_write_private(&path, pretty.as_bytes())
}

pub fn delete_store(key: &str) -> Result<(), String> {
    let safe = sanitize_key(key);
    if safe.is_empty() {
        return Err("Invalid storage key".to_string());
    }
    let path = data_dir().join(format!("{}.json", safe));
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn file_len(name: &str) -> u64 {
    fs::metadata(data_dir().join(name))
        .map(|m| m.len())
        .unwrap_or(0)
}

pub fn get_storage_stats() -> StorageStats {
    let dir = data_dir();
    let clipboard_bytes = file_len("clipboard_history.json");
    let notes_bytes = file_len("notes.json");
    let screentime_bytes = file_len("screentime.json");
    let mut total_bytes = 0u64;
    if let Ok(entries) = fs::read_dir(&dir) {
        for e in entries.flatten() {
            if let Ok(m) = e.metadata() {
                total_bytes += m.len();
            }
        }
    }
    StorageStats {
        data_dir: dir.to_string_lossy().to_string(),
        clipboard_bytes,
        notes_bytes,
        screentime_bytes,
        total_bytes,
    }
}

pub fn export_diagnostics_file() -> Result<String, String> {
    let out = downloads_subdir("VayliDiagnostics").join(format!(
        "vayli-diagnostics-{}.json",
        chrono::Local::now().format("%Y%m%d-%H%M%S")
    ));
    let stats = get_storage_stats();
    let report = serde_json::json!({
        "app": "Vayli Linux",
        "version": "1.1.101-linux",
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "storage": stats,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    });
    fs::write(
        &out,
        serde_json::to_string_pretty(&report).unwrap_or_default(),
    )
    .map_err(|e| e.to_string())?;
    Ok(out.to_string_lossy().to_string())
}

const WEEKLY_BACKUP_INTERVAL_SECS: i64 = 7 * 24 * 60 * 60;
const MAX_KEPT_BACKUPS: usize = 4;

fn list_backup_files(backups_dir: &Path) -> Vec<(i64, PathBuf)> {
    let mut items = Vec::new();
    let Ok(entries) = fs::read_dir(backups_dir) else {
        return items;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !name.starts_with("vayli-backup-") || !name.ends_with(".json") {
            continue;
        }
        // Prefer timestamp stored inside JSON payload, fallback to file mtime
        let ts = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .and_then(|v| v.get("createdAtSecs").and_then(|t| t.as_i64()))
            .or_else(|| {
                entry
                    .metadata()
                    .ok()
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs() as i64)
            })
            .unwrap_or(0);
        items.push((ts, path));
    }
    items.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| b.1.cmp(&a.1)));
    items
}

pub fn run_auto_weekly_backup_in_dir(
    base_dir: &Path,
    now_secs: i64,
    force: bool,
) -> Result<BackupCheckResult, String> {
    let backups_dir = base_dir.join("backups");
    fs::create_dir_all(&backups_dir).map_err(|e| e.to_string())?;
    set_private_dir_perms(&backups_dir);

    let existing = list_backup_files(&backups_dir);
    let latest_ts = existing.first().map(|(ts, _)| *ts);

    if !force {
        if let Some(ts) = latest_ts {
            if now_secs - ts < WEEKLY_BACKUP_INTERVAL_SECS {
                return Ok(BackupCheckResult {
                    created: false,
                    backup_path: existing
                        .first()
                        .map(|(_, p)| p.to_string_lossy().to_string()),
                    backup_count: existing.len(),
                    last_backup_ts: Some(ts),
                });
            }
        }
    }

    let keys = [
        "settings",
        "notes",
        "links",
        "links_vault",
        "timers",
        "pinned_message",
        "water_tracker",
        "weather_city",
        "screentime",
        "calendar_reminders",
        "world_clocks",
        "file_shelf",
        "file_shelf_recent",
        "fx_rates_cache",
    ];
    let mut bundle = serde_json::Map::new();
    for key in keys {
        let p = base_dir.join(format!("{}.json", key));
        if let Ok(raw) = fs::read_to_string(&p) {
            if let Ok(val) = serde_json::from_str::<Value>(&raw) {
                bundle.insert(key.to_string(), val);
            }
        }
    }

    // Include privacy-safe clipboard metadata (strip raw content & base64 thumbnails)
    let clip_path = base_dir.join("clipboard_history.json");
    if let Ok(raw) = fs::read_to_string(&clip_path) {
        if let Ok(Value::Array(arr)) = serde_json::from_str::<Value>(&raw) {
            let meta: Vec<Value> = arr
                .into_iter()
                .take(100)
                .map(|mut item| {
                    if let Some(obj) = item.as_object_mut() {
                        obj.remove("imageDataUrl");
                        obj.remove("content");
                    }
                    item
                })
                .collect();
            bundle.insert("clipboard_metadata".to_string(), Value::Array(meta));
        }
    }

    let dt = chrono::DateTime::<chrono::Utc>::from_timestamp(now_secs, 0)
        .unwrap_or_else(chrono::Utc::now);
    let stamp = dt.format("%Y%m%d-%H%M%S");
    let mut out_path = backups_dir.join(format!("vayli-backup-{}.json", stamp));
    if out_path.exists() {
        out_path = backups_dir.join(format!("vayli-backup-{}-{}.json", stamp, now_secs % 1000));
    }

    let payload = serde_json::json!({
        "app": "Vayli Linux",
        "version": "1.1.101-linux",
        "createdAtSecs": now_secs,
        "createdAtIso": dt.to_rfc3339(),
        "data": Value::Object(bundle),
    });
    let payload_bytes = serde_json::to_string_pretty(&payload).map_err(|e| e.to_string())?;
    atomic_write_private(&out_path, payload_bytes.as_bytes())?;

    // Rotate backups so at most MAX_KEPT_BACKUPS (4) remain
    let updated = list_backup_files(&backups_dir);
    for (_, old_path) in updated.iter().skip(MAX_KEPT_BACKUPS) {
        let _ = fs::remove_file(old_path);
    }
    let kept = list_backup_files(&backups_dir);

    Ok(BackupCheckResult {
        created: true,
        backup_path: Some(out_path.to_string_lossy().to_string()),
        backup_count: kept.len(),
        last_backup_ts: Some(now_secs),
    })
}

pub fn run_auto_weekly_backup(force: bool) -> Result<BackupCheckResult, String> {
    let now_secs = chrono::Utc::now().timestamp();
    run_auto_weekly_backup_in_dir(&data_dir(), now_secs, force)
}

pub fn normalize_hex_color(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_matches('"').trim_matches('\'');
    let hex = trimmed.strip_prefix('#').unwrap_or(trimmed);
    let six: String = hex.chars().take(6).collect();
    if six.len() == 6 && six.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Some(format!("#{}", six.to_ascii_lowercase()));
    }
    None
}

pub fn parse_omarchy_accent_color(toml_str: &str) -> Option<String> {
    for target_key in ["accent", "bright_blue", "blue", "cyan"] {
        for line in toml_str.lines() {
            let line = line.trim();
            if line.starts_with('#') || line.is_empty() {
                continue;
            }
            if let Some((k, v)) = line.split_once('=') {
                if k.trim() == target_key {
                    let val = v.split('#').next().unwrap_or(v);
                    // Re-extract quoted string cleanly if '#' was inside hex literal
                    let candidate = if let Some(start) = v.find('"') {
                        v[start + 1..].split('"').next().unwrap_or("")
                    } else if let Some(start) = v.find('\'') {
                        v[start + 1..].split('\'').next().unwrap_or("")
                    } else {
                        val.trim()
                    };
                    if let Some(hex) = normalize_hex_color(candidate) {
                        return Some(hex);
                    }
                }
            }
        }
    }
    None
}

pub fn detect_wallpaper_tint() -> Option<String> {
    #[cfg(target_os = "windows")]
    {
        use windows::core::w;
        use windows::Win32::System::Registry::{
            RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
            REG_VALUE_TYPE,
        };
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                w!("Software\\Microsoft\\Windows\\DWM"),
                0,
                KEY_READ,
                &mut hkey,
            )
            .is_ok()
            {
                let mut val: u32 = 0;
                let mut val_size = std::mem::size_of::<u32>() as u32;
                let mut kind = REG_VALUE_TYPE::default();
                let ok = RegQueryValueExW(
                    hkey,
                    w!("AccentColor"),
                    None,
                    Some(&mut kind),
                    Some(&mut val as *mut u32 as *mut u8),
                    Some(&mut val_size),
                )
                .is_ok();
                let _ = RegCloseKey(hkey);
                if ok && val != 0 {
                    return Some(crate::platform::windows_helpers::dwm_abgr_to_hex(val));
                }
            }
        }
        return None;
    }

    #[cfg(not(target_os = "windows"))]
    {
        let home = dirs::home_dir()?;
        let candidates = [
            home.join(".local/state/omarchy/current/theme/colors.toml"),
            home.join(".config/omarchy/current/theme/colors.toml"),
            home.join(".config/omarchy/themed/colors.toml"),
        ];
        for p in &candidates {
            if let Ok(content) = fs::read_to_string(p) {
                if let Some(hex) = parse_omarchy_accent_color(&content) {
                    return Some(hex);
                }
            }
        }

        // Fallback: sample dominant pixel color from active wallpaper via ImageMagick
        let bg_paths = [
            home.join(".local/state/omarchy/current/background"),
            home.join(".config/omarchy/current/background"),
        ];
        for bg in &bg_paths {
            if bg.exists() {
                if let Ok(out) = std::process::Command::new("magick")
                    .args([
                        bg.to_string_lossy().as_ref(),
                        "-resize",
                        "1x1!",
                        "-format",
                        "%[hex:u.p{0,0}]",
                        "info:",
                    ])
                    .output()
                {
                    if out.status.success() {
                        let s = String::from_utf8_lossy(&out.stdout);
                        if let Some(hex) = normalize_hex_color(&s) {
                            return Some(hex);
                        }
                    }
                }
            }
        }
        None
    }
}

pub fn parse_fx_rates_json(raw: &str) -> Result<HashMap<String, f64>, String> {
    let val: Value = serde_json::from_str(raw).map_err(|e| e.to_string())?;
    let rates_obj = val
        .get("rates")
        .and_then(|v| v.as_object())
        .ok_or_else(|| "Missing 'rates' object in FX JSON".to_string())?;
    let mut out = HashMap::new();
    out.insert("USD".to_string(), 1.0);
    for (k, v) in rates_obj {
        if let Some(n) = v.as_f64() {
            if n.is_finite() && n > 0.0 {
                out.insert(k.to_uppercase(), n);
            }
        }
    }
    if out.len() <= 1 {
        return Err("No valid exchange rates parsed".to_string());
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_storage_keys() {
        assert_eq!(sanitize_key("settings"), "settings");
        assert_eq!(sanitize_key("../etc/passwd"), "etcpasswd");
        assert_eq!(sanitize_key("my-key_01!@#"), "my-key_01");
    }

    #[test]
    fn weekly_backup_respects_interval_and_rotates_to_4() {
        let tmp = std::env::temp_dir().join(format!(
            "vayli-backup-test-{}",
            uuid::Uuid::new_v4()
        ));
        fs::create_dir_all(&tmp).unwrap();
        fs::write(tmp.join("settings.json"), r#"{"theme":"pure-black"}"#).unwrap();
        fs::write(
            tmp.join("clipboard_history.json"),
            r#"[{"id":"1","kind":"image","content":"img","imageDataUrl":"data:image/png;base64,AAA"}]"#,
        )
        .unwrap();

        let t0 = 1_760_000_000i64;
        // 1. Initial backup created
        let r1 = run_auto_weekly_backup_in_dir(&tmp, t0, false).unwrap();
        assert!(r1.created);
        assert_eq!(r1.backup_count, 1);

        // Verify base64 thumbnail stripped from backup
        let b1_raw = fs::read_to_string(r1.backup_path.as_ref().unwrap()).unwrap();
        assert!(!b1_raw.contains("imageDataUrl"));
        assert!(b1_raw.contains("pure-black"));

        // 2. 3 days later -> skipped
        let r2 = run_auto_weekly_backup_in_dir(&tmp, t0 + 3 * 86400, false).unwrap();
        assert!(!r2.created);
        assert_eq!(r2.backup_count, 1);

        // 3. 7+ days later -> creates backups & caps at MAX_KEPT_BACKUPS (4)
        for i in 1..=5 {
            let ri =
                run_auto_weekly_backup_in_dir(&tmp, t0 + i * 8 * 86400, false).unwrap();
            assert!(ri.created);
            assert!(ri.backup_count <= MAX_KEPT_BACKUPS);
        }
        let final_list = list_backup_files(&tmp.join("backups"));
        assert_eq!(final_list.len(), 4);

        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn parses_omarchy_accent_color_from_toml() {
        let toml = r##"
mode = "dark"
accent = "#E68E0D"
background = "#121212"
"##;
        assert_eq!(
            parse_omarchy_accent_color(toml).as_deref(),
            Some("#e68e0d")
        );
        assert_eq!(parse_omarchy_accent_color("mode = \"dark\""), None);
    }

    #[test]
    fn parses_open_er_and_frankfurter_fx_json() {
        let open_er = r#"{"result":"success","base_code":"USD","rates":{"EUR":0.92,"INR":85.1,"BAD":-5,"ZERO":0}}"#;
        let parsed = parse_fx_rates_json(open_er).unwrap();
        assert_eq!(parsed.get("USD"), Some(&1.0));
        assert_eq!(parsed.get("EUR"), Some(&0.92));
        assert_eq!(parsed.get("INR"), Some(&85.1));
        assert!(!parsed.contains_key("BAD"));
        assert!(!parsed.contains_key("ZERO"));

        let frankfurter = r#"{"amount":1.0,"base":"USD","date":"2026-12-21","rates":{"GBP":0.79,"JPY":154.2}}"#;
        let parsed2 = parse_fx_rates_json(frankfurter).unwrap();
        assert_eq!(parsed2.get("GBP"), Some(&0.79));
        assert_eq!(parsed2.get("JPY"), Some(&154.2));
    }

    #[test]
    fn normalize_hex_handles_multibyte_utf8_without_panic() {
        assert_eq!(normalize_hex_color("#E68E0D"), Some("#e68e0d".to_string()));
        assert_eq!(normalize_hex_color("日本語カラー"), None);
        assert_eq!(normalize_hex_color("#🔥12345"), None);
        assert_eq!(normalize_hex_color("#12345"), None);
    }

    #[test]
    fn corrupt_store_is_preserved_before_returning_error() {
        let tmp = std::env::temp_dir().join(format!(
            "vayli-corrupt-test-{}",
            uuid::Uuid::new_v4()
        ));
        fs::create_dir_all(&tmp).unwrap();
        fs::write(tmp.join("settings.json"), "{broken json").unwrap();
        assert!(read_store_in_dir(&tmp, "settings").is_err());
        let has_backup = fs::read_dir(&tmp)
            .unwrap()
            .flatten()
            .any(|e| e.file_name().to_string_lossy().starts_with("settings.json.corrupt-"));
        assert!(has_backup);
        let _ = fs::remove_dir_all(&tmp);
    }
}
