use crate::platform::{GpuStats, GpuStatsBackend};
use std::os::windows::process::CommandExt;
use std::process::Command;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub struct WindowsGpuStatsBackend;

impl WindowsGpuStatsBackend {
    pub fn new() -> Self {
        Self
    }
}

impl GpuStatsBackend for WindowsGpuStatsBackend {
    fn get_gpu_stats(&self) -> Option<GpuStats> {
        // Probe NVIDIA via nvidia-smi without flashing a console window
        let out = Command::new("nvidia-smi")
            .args([
                "--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu",
                "--format=csv,noheader,nounits",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()?;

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
            utilization_pct: parts[1].parse().unwrap_or(0.0),
            mem_used_mb: parts[2].parse().unwrap_or(0.0),
            mem_total_mb: parts[3].parse().unwrap_or(0.0),
            temp_c: parts[4].parse().unwrap_or(0.0),
        })
    }
}
