use crate::platform::windows_helpers::format_windows_run_command;
use crate::platform::AutostartBackend;
use windows::core::{w, PCWSTR};
use windows::Win32::System::Registry::{
    RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
    HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_SZ,
};

const RUN_SUBKEY: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
const VALUE_NAME: PCWSTR = w!("Vayli");

pub struct WindowsRegistryAutostartBackend;

impl WindowsRegistryAutostartBackend {
    pub fn new() -> Self {
        Self
    }
}

impl AutostartBackend for WindowsRegistryAutostartBackend {
    fn is_enabled(&self) -> bool {
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(HKEY_CURRENT_USER, RUN_SUBKEY, 0, KEY_READ, &mut hkey).is_err() {
                return false;
            }
            let exists = RegQueryValueExW(hkey, VALUE_NAME, None, None, None, None).is_ok();
            let _ = RegCloseKey(hkey);
            exists
        }
    }

    fn set_enabled(&self, enabled: bool) -> Result<(), String> {
        unsafe {
            let mut hkey = HKEY::default();
            RegOpenKeyExW(HKEY_CURRENT_USER, RUN_SUBKEY, 0, KEY_WRITE, &mut hkey)
                .ok()
                .map_err(|e| format!("Failed to open HKCU Run key: {}", e))?;

            let res = if enabled {
                let exe = std::env::current_exe()
                    .map(|p| p.to_string_lossy().to_string())
                    .map_err(|e| e.to_string())?;
                let cmd = format_windows_run_command(&exe);
                let mut wide: Vec<u16> = cmd.encode_utf16().collect();
                wide.push(0);
                let bytes = std::slice::from_raw_parts(
                    wide.as_ptr() as *const u8,
                    wide.len() * std::mem::size_of::<u16>(),
                );
                RegSetValueExW(hkey, VALUE_NAME, 0, REG_SZ, Some(bytes))
                    .ok()
                    .map_err(|e| format!("Failed to write Run registry value: {}", e))
            } else {
                let _ = RegDeleteValueW(hkey, VALUE_NAME);
                Ok(())
            };
            let _ = RegCloseKey(hkey);
            res
        }
    }
}
