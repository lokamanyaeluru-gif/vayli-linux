use crate::platform::{GpuStats, GpuStatsBackend};
use crate::services::storage::run_cmd_timeout;
use std::fs;
use std::path::Path;

pub struct LinuxGpuStatsBackend;

impl LinuxGpuStatsBackend {
    pub fn new() -> Self {
        Self
    }

    fn probe_nvidia(&self) -> Option<GpuStats> {
        let out = run_cmd_timeout(
            "nvidia-smi",
            &[
                "--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu",
                "--format=csv,noheader,nounits",
            ],
            1500,
        )?;
        if !out.status.success() {
            return None;
        }
        let line = String::from_utf8_lossy(&out.stdout)
            .lines()
            .next()?
            .trim()
            .to_string();
        let parts: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
        if parts.len() < 5 {
            return None;
        }
        Some(GpuStats {
            name: parts[0].to_string(),
            vendor: "NVIDIA".to_string(),
            utilization_pct: parts[1].parse::<f32>().unwrap_or(0.0),
            mem_used_mb: parts[2].parse::<f32>().unwrap_or(0.0),
            mem_total_mb: parts[3].parse::<f32>().unwrap_or(0.0),
            temp_c: parts[4].parse::<f32>().unwrap_or(0.0),
        })
    }

    fn probe_drm_sysfs(&self) -> Option<GpuStats> {
        let drm_dir = Path::new("/sys/class/drm");
        let entries = fs::read_dir(drm_dir).ok()?;
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if !name.starts_with("card") || name.contains('-') {
                continue;
            }
            let dev = entry.path().join("device");
            let vendor_hex = fs::read_to_string(dev.join("vendor"))
                .unwrap_or_default()
                .trim()
                .to_string();
            let (vendor, gpu_name) = match vendor_hex.as_str() {
                "0x1002" => ("AMD", "AMD Radeon GPU"),
                "0x8086" => ("Intel", "Intel Graphics"),
                _ => continue,
            };

            let busy = fs::read_to_string(dev.join("gpu_busy_percent"))
                .ok()
                .and_then(|s| s.trim().parse::<f32>().ok())
                .unwrap_or(0.0);
            let vram_used = fs::read_to_string(dev.join("mem_info_vram_used"))
                .ok()
                .and_then(|s| s.trim().parse::<f64>().ok())
                .map(|b| (b / (1024.0 * 1024.0)) as f32)
                .unwrap_or(0.0);
            let vram_total = fs::read_to_string(dev.join("mem_info_vram_total"))
                .ok()
                .and_then(|s| s.trim().parse::<f64>().ok())
                .map(|b| (b / (1024.0 * 1024.0)) as f32)
                .unwrap_or(0.0);

            let mut temp_c = 0.0f32;
            if let Ok(hwmons) = fs::read_dir(dev.join("hwmon")) {
                for hw in hwmons.flatten() {
                    if let Ok(raw) = fs::read_to_string(hw.path().join("temp1_input")) {
                        if let Ok(millideg) = raw.trim().parse::<f32>() {
                            temp_c = millideg / 1000.0;
                            break;
                        }
                    }
                }
            }

            return Some(GpuStats {
                name: gpu_name.to_string(),
                vendor: vendor.to_string(),
                utilization_pct: busy,
                mem_used_mb: vram_used,
                mem_total_mb: vram_total,
                temp_c,
            });
        }
        None
    }
}

impl GpuStatsBackend for LinuxGpuStatsBackend {
    fn get_gpu_stats(&self) -> Option<GpuStats> {
        self.probe_nvidia().or_else(|| self.probe_drm_sysfs())
    }
}
