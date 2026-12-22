pub mod active_window;
pub mod autostart;
pub mod clipboard;
pub mod gpu_stats;
pub mod media;
pub mod volume;
pub mod window_overlay;

use crate::platform::PlatformBackend;
use std::sync::OnceLock;
use windows::core::w;
use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS, HANDLE};
use windows::Win32::System::Threading::CreateMutexW;

struct MutexGuardHandle(isize);
static SINGLE_INSTANCE_MUTEX: OnceLock<MutexGuardHandle> = OnceLock::new();

/// Acquires a global named Win32 mutex so only one Vayli instance runs at a time.
/// Returns `true` if this process owns the primary instance, or `false` if another
/// instance already holds the mutex.
pub fn acquire_single_instance_mutex() -> bool {
    unsafe {
        let Ok(handle): Result<HANDLE, _> =
            CreateMutexW(None, false, w!("Global\\VayliDesktopSingleInstanceMutex"))
        else {
            return true;
        };
        if GetLastError() == ERROR_ALREADY_EXISTS {
            let _ = windows::Win32::Foundation::CloseHandle(handle);
            return false;
        }
        let _ = SINGLE_INSTANCE_MUTEX.set(MutexGuardHandle(handle.0 as isize));
        true
    }
}

pub fn create_backend() -> PlatformBackend {
    PlatformBackend {
        os_name: "windows-win32",
        media: Box::new(media::WindowsSmtcMediaBackend::new()),
        clipboard: Box::new(clipboard::WindowsClipboardBackend::new()),
        window_overlay: Box::new(window_overlay::WindowsOverlayBackend::new()),
        active_window: Box::new(active_window::WindowsActiveWindowBackend::new()),
        gpu_stats: Box::new(gpu_stats::WindowsGpuStatsBackend::new()),
        volume: Box::new(volume::WindowsWasapiVolumeBackend::new()),
        autostart: Box::new(autostart::WindowsRegistryAutostartBackend::new()),
    }
}
