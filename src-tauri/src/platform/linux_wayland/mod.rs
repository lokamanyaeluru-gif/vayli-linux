pub mod active_window;
pub mod autostart;
pub mod clipboard;
pub mod gpu_stats;
pub mod media;
pub mod volume;
pub mod window_overlay;

use super::PlatformBackend;

pub fn create_backend() -> PlatformBackend {
    PlatformBackend {
        os_name: "linux-wayland-hyprland",
        media: Box::new(media::LinuxMediaBackend::new()),
        clipboard: Box::new(clipboard::LinuxClipboardBackend::new()),
        window_overlay: Box::new(window_overlay::LinuxWindowOverlayBackend::new()),
        active_window: Box::new(active_window::LinuxActiveWindowBackend::new()),
        gpu_stats: Box::new(gpu_stats::LinuxGpuStatsBackend::new()),
        volume: Box::new(volume::LinuxVolumeBackend::new()),
        autostart: Box::new(autostart::LinuxAutostartBackend::new()),
    }
}
