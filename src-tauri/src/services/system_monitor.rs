use crate::platform::{GpuStats, PlatformBackend};
use crate::services::storage::run_cmd_timeout;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::time::Instant;
use sysinfo::{CpuRefreshKind, Disks, MemoryRefreshKind, Networks, RefreshKind, System};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BatteryInfo {
    pub present: bool,
    pub percent: u8,
    pub status: String, // "Charging" | "Discharging" | "Full" | "Not charging"
    pub charging: bool,
    pub health_pct: Option<u8>,
    pub time_remaining_mins: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInfo {
    pub connected: bool,
    pub kind: String, // "wifi" | "ethernet" | "offline"
    pub ssid: String,
    pub signal_pct: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioSink {
    pub name: String,
    pub description: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemStats {
    pub cpu_usage_pct: f32,
    pub cpu_cores: Vec<f32>,
    pub cpu_brand: String,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub ram_pct: f32,
    pub disk_used_gb: f64,
    pub disk_total_gb: f64,
    pub disk_pct: f32,
    pub net_down_kbps: f64,
    pub net_up_kbps: f64,
    pub gpu: Option<GpuStats>,
    pub battery: BatteryInfo,
    pub network: NetworkInfo,
    pub uptime_secs: u64,
    pub load_avg_1m: f64,
}

pub struct SystemMonitorService {
    inner: Mutex<MonitorInner>,
}

struct MonitorInner {
    sys: System,
    disks: Disks,
    networks: Networks,
    last_sample: Instant,
    last_rx: u64,
    last_tx: u64,
    last_net_probe: Instant,
    cached_network: NetworkInfo,
}

impl SystemMonitorService {
    pub fn new() -> Self {
        // Refresh ONLY CPU + memory (never processes!) so sysinfo never leaks /proc/<pid>/stat FDs.
        let mut sys = System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::everything())
                .with_memory(MemoryRefreshKind::everything()),
        );
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let disks = Disks::new_with_refreshed_list();
        let networks = Networks::new_with_refreshed_list();
        let (rx, tx) = Self::sum_net(&networks);
        let cached_network = Self::probe_network();
        Self {
            inner: Mutex::new(MonitorInner {
                sys,
                disks,
                networks,
                last_sample: Instant::now(),
                last_rx: rx,
                last_tx: tx,
                last_net_probe: Instant::now(),
                cached_network,
            }),
        }
    }

    fn sum_net(networks: &Networks) -> (u64, u64) {
        let mut rx = 0u64;
        let mut tx = 0u64;
        for (name, data) in networks.iter() {
            if name == "lo" {
                continue;
            }
            rx = rx.saturating_add(data.total_received());
            tx = tx.saturating_add(data.total_transmitted());
        }
        (rx, tx)
    }

    fn read_u64_file(path: &Path) -> Option<u64> {
        fs::read_to_string(path).ok()?.trim().parse::<u64>().ok()
    }

    pub fn probe_battery() -> BatteryInfo {
        #[cfg(target_os = "windows")]
        {
            use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
            unsafe {
                let mut status = SYSTEM_POWER_STATUS::default();
                if GetSystemPowerStatus(&mut status).is_ok() {
                    return crate::platform::windows_helpers::map_win32_battery_status(
                        status.ACLineStatus,
                        status.BatteryFlag,
                        status.BatteryLifePercent,
                        status.BatteryLifeTime,
                    );
                }
            }
            return BatteryInfo::default();
        }

        #[cfg(not(target_os = "windows"))]
        {
            let ps_dir = Path::new("/sys/class/power_supply");
        let Ok(entries) = fs::read_dir(ps_dir) else {
            return BatteryInfo::default();
        };

        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if !name.starts_with("BAT") {
                continue;
            }
            let dir = entry.path();
            let percent = Self::read_u64_file(&dir.join("capacity"))
                .unwrap_or(100)
                .min(100) as u8;
            let status = fs::read_to_string(dir.join("status"))
                .unwrap_or_else(|_| "Unknown".to_string())
                .trim()
                .to_string();
            let charging = status.eq_ignore_ascii_case("charging");

            let full = Self::read_u64_file(&dir.join("energy_full"))
                .or_else(|| Self::read_u64_file(&dir.join("charge_full")));
            let design = Self::read_u64_file(&dir.join("energy_full_design"))
                .or_else(|| Self::read_u64_file(&dir.join("charge_full_design")));
            let now = Self::read_u64_file(&dir.join("energy_now"))
                .or_else(|| Self::read_u64_file(&dir.join("charge_now")));
            let rate = Self::read_u64_file(&dir.join("power_now"))
                .or_else(|| Self::read_u64_file(&dir.join("current_now")));

            let health_pct = match (full, design) {
                (Some(f), Some(d)) if d > 0 => Some(((f as f64 / d as f64) * 100.0).round().clamp(1.0, 100.0) as u8),
                _ => None,
            };

            let time_remaining_mins = match (now, full, rate) {
                (Some(n), Some(f), Some(r)) if r > 0 => {
                    if charging && f > n {
                        Some((((f - n) as f64 / r as f64) * 60.0).round() as u32)
                    } else if status.eq_ignore_ascii_case("discharging") {
                        Some(((n as f64 / r as f64) * 60.0).round() as u32)
                    } else {
                        None
                    }
                }
                _ => None,
            };

            return BatteryInfo {
                present: true,
                percent,
                status,
                charging,
                health_pct,
                time_remaining_mins,
            };
        }

        BatteryInfo::default()
        }
    }

    pub fn probe_network() -> NetworkInfo {
        #[cfg(target_os = "windows")]
        {
            if let Some(out) = run_cmd_timeout("netsh", &["wlan", "show", "interfaces"], 1500) {
                if out.status.success() {
                    let text = String::from_utf8_lossy(&out.stdout);
                    let parsed = crate::platform::windows_helpers::parse_netsh_wifi_output(&text);
                    if parsed.connected {
                        return parsed;
                    }
                }
            }
            return NetworkInfo {
                connected: false,
                kind: "offline".to_string(),
                ssid: String::new(),
                signal_pct: 0,
            };
        }

        #[cfg(not(target_os = "windows"))]
        {
            // Check active Wi-Fi via nmcli (bounded timeout)
        if let Some(out) = run_cmd_timeout("nmcli", &["-t", "-f", "ACTIVE,SSID,SIGNAL", "dev", "wifi"], 1500) {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                for line in text.lines() {
                    if let Some(rest) = line.strip_prefix("yes:") {
                        let mut parts = rest.rsplitn(2, ':');
                        let sig = parts
                            .next()
                            .and_then(|s| s.parse::<u8>().ok())
                            .unwrap_or(0);
                        let ssid = parts.next().unwrap_or("Wi-Fi").to_string();
                        return NetworkInfo {
                            connected: true,
                            kind: "wifi".to_string(),
                            ssid,
                            signal_pct: sig,
                        };
                    }
                }
            }
        }

        // Fallback: check ethernet or any connected nmcli device
        if let Some(out) = run_cmd_timeout("nmcli", &["-t", "-f", "TYPE,STATE,CONNECTION", "dev"], 1500) {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                for line in text.lines() {
                    let parts: Vec<&str> = line.split(':').collect();
                    if parts.len() >= 3 && parts[1] == "connected" && parts[0] != "loopback" {
                        return NetworkInfo {
                            connected: true,
                            kind: parts[0].to_string(),
                            ssid: parts[2].to_string(),
                            signal_pct: 100,
                        };
                    }
                }
            }
        }

        NetworkInfo {
            connected: false,
            kind: "offline".to_string(),
            ssid: String::new(),
            signal_pct: 0,
        }
        }
    }

    pub fn list_audio_sinks() -> Vec<AudioSink> {
        #[cfg(target_os = "windows")]
        {
            return crate::platform::windows::volume::WindowsWasapiVolumeBackend::list_audio_sinks();
        }

        #[cfg(not(target_os = "windows"))]
        {
            let default_sink = run_cmd_timeout("pactl", &["get-default-sink"], 1500)
            .filter(|o| o.status.success())
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
            .unwrap_or_default();

        let Some(out) = run_cmd_timeout("pactl", &["list", "sinks"], 1500) else {
            return vec![];
        };
        if !out.status.success() {
            return vec![];
        }

        let text = String::from_utf8_lossy(&out.stdout);
        let mut sinks = Vec::new();
        let mut cur_name = String::new();
        let mut cur_desc = String::new();

        for line in text.lines() {
            let t = line.trim();
            if t.starts_with("Sink #") {
                if !cur_name.is_empty() {
                    sinks.push(AudioSink {
                        is_default: cur_name == default_sink,
                        description: if cur_desc.is_empty() {
                            cur_name.clone()
                        } else {
                            cur_desc.clone()
                        },
                        name: cur_name.clone(),
                    });
                }
                cur_name.clear();
                cur_desc.clear();
            } else if let Some(n) = t.strip_prefix("Name:") {
                cur_name = n.trim().to_string();
            } else if let Some(d) = t.strip_prefix("Description:") {
                cur_desc = d.trim().to_string();
            }
        }
        if !cur_name.is_empty() {
            sinks.push(AudioSink {
                is_default: cur_name == default_sink,
                description: if cur_desc.is_empty() {
                    cur_name.clone()
                } else {
                    cur_desc
                },
                name: cur_name,
            });
        }
        sinks
        }
    }

    pub fn set_default_audio_sink(name: &str) -> Result<(), String> {
        #[cfg(target_os = "windows")]
        {
            let _ = name;
            return Err("Switch default Windows audio device in Windows Sound Settings".to_string());
        }
        #[cfg(not(target_os = "windows"))]
        {
            let out = run_cmd_timeout("pactl", &["set-default-sink", name], 1500)
                .ok_or_else(|| "pactl set-default-sink timed out".to_string())?;
            if out.status.success() {
                Ok(())
            } else {
                Err("pactl set-default-sink failed".to_string())
            }
        }
    }

    pub fn sample(&self, platform: &PlatformBackend) -> SystemStats {
        let mut guard = self.inner.lock();
        guard.sys.refresh_cpu_usage();
        guard.sys.refresh_memory();
        guard.disks.refresh(false);
        guard.networks.refresh(false);

        let now = Instant::now();
        let dt = now.duration_since(guard.last_sample).as_secs_f64().max(0.1);
        let (rx, tx) = Self::sum_net(&guard.networks);
        let rx_diff = rx.saturating_sub(guard.last_rx);
        let tx_diff = tx.saturating_sub(guard.last_tx);
        guard.last_rx = rx;
        guard.last_tx = tx;
        guard.last_sample = now;

        // Refresh Wi-Fi SSID/signal at most every 6s so nmcli stays lightweight
        if now.duration_since(guard.last_net_probe).as_secs() >= 6 {
            guard.cached_network = Self::probe_network();
            guard.last_net_probe = now;
        }
        let network = guard.cached_network.clone();

        let cpu_usage_pct = guard.sys.global_cpu_usage();
        let cpu_cores: Vec<f32> = guard.sys.cpus().iter().map(|c| c.cpu_usage()).collect();
        let cpu_brand = guard
            .sys
            .cpus()
            .first()
            .map(|c| c.brand().trim().to_string())
            .unwrap_or_else(|| "CPU".to_string());

        let ram_total_gb = guard.sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
        let ram_used_gb = guard.sys.used_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
        let ram_pct = if ram_total_gb > 0.0 {
            ((ram_used_gb / ram_total_gb) * 100.0) as f32
        } else {
            0.0
        };

        let mut disk_total = 0u64;
        let mut disk_avail = 0u64;
        if let Some(root) = guard
            .disks
            .iter()
            .find(|d| d.mount_point().to_string_lossy() == "/")
        {
            disk_total = root.total_space();
            disk_avail = root.available_space();
        } else if let Some(first) = guard.disks.iter().next() {
            disk_total = first.total_space();
            disk_avail = first.available_space();
        }
        let disk_total_gb = disk_total as f64 / (1024.0 * 1024.0 * 1024.0);
        let disk_used_gb =
            disk_total.saturating_sub(disk_avail) as f64 / (1024.0 * 1024.0 * 1024.0);
        let disk_pct = if disk_total_gb > 0.0 {
            ((disk_used_gb / disk_total_gb) * 100.0) as f32
        } else {
            0.0
        };

        let net_down_kbps = (rx_diff as f64 / 1024.0) / dt;
        let net_up_kbps = (tx_diff as f64 / 1024.0) / dt;
        let uptime_secs = System::uptime();
        let load_avg_1m = System::load_average().one;

        drop(guard);
        let gpu = platform.gpu_stats.get_gpu_stats();
        let battery = Self::probe_battery();

        SystemStats {
            cpu_usage_pct,
            cpu_cores,
            cpu_brand,
            ram_used_gb,
            ram_total_gb,
            ram_pct,
            disk_used_gb,
            disk_total_gb,
            disk_pct,
            net_down_kbps,
            net_up_kbps,
            gpu,
            battery,
            network,
            uptime_secs,
            load_avg_1m,
        }
    }
}
