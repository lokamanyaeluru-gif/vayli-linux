use crate::platform::AutostartBackend;
use std::fs;
use std::path::PathBuf;

pub struct LinuxAutostartBackend;

impl LinuxAutostartBackend {
    pub fn new() -> Self {
        Self
    }

    fn desktop_file_path() -> PathBuf {
        dirs::config_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("autostart")
            .join("vayli-linux.desktop")
    }
}

impl AutostartBackend for LinuxAutostartBackend {
    fn is_enabled(&self) -> bool {
        Self::desktop_file_path().exists()
    }

    fn set_enabled(&self, enabled: bool) -> Result<(), String> {
        let path = Self::desktop_file_path();
        if enabled {
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let exe = std::env::current_exe()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_else(|_| "vayli-linux".to_string());
            let quoted_exe = exe.replace('\\', "\\\\").replace('"', "\\\"");
            let content = format!(
                "[Desktop Entry]\nType=Application\nName=Vayli\nComment=Dynamic Island–style notch desktop app\nExec=\"{}\"\nTerminal=false\nCategories=Utility;\nX-GNOME-Autostart-enabled=true\n",
                quoted_exe
            );
            fs::write(&path, content).map_err(|e| e.to_string())?;
        } else if path.exists() {
            fs::remove_file(&path).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}
