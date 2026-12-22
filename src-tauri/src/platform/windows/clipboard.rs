use crate::platform::windows_helpers::is_windows_password_manager;
use crate::platform::{ActiveWindowInfo, ClipboardBackend, ClipboardSnapshot};
use sha2::{Digest, Sha256};
use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
    SetClipboardData,
};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::System::Ole::CF_UNICODETEXT;

pub struct WindowsClipboardBackend;

impl WindowsClipboardBackend {
    pub fn new() -> Self {
        Self
    }

    fn sha256_hex(bytes: &[u8]) -> String {
        let mut h = Sha256::new();
        h.update(bytes);
        hex::encode(h.finalize())
    }
}

impl ClipboardBackend for WindowsClipboardBackend {
    fn read_snapshot(&self) -> Option<ClipboardSnapshot> {
        unsafe {
            if IsClipboardFormatAvailable(CF_UNICODETEXT.0 as u32).is_err() {
                return None;
            }
            if OpenClipboard(HWND::default()).is_err() {
                return None;
            }
            let text_opt = (|| {
                let handle = GetClipboardData(CF_UNICODETEXT.0 as u32).ok()?;
                let hglobal = HGLOBAL(handle.0);
                let ptr = GlobalLock(hglobal) as *const u16;
                if ptr.is_null() {
                    return None;
                }
                let mut len = 0usize;
                while *ptr.add(len) != 0 && len < 256 * 1024 {
                    len += 1;
                }
                let slice = std::slice::from_raw_parts(ptr, len);
                let text = String::from_utf16_lossy(slice);
                let _ = GlobalUnlock(hglobal);
                Some(text)
            })();
            let _ = CloseClipboard();

            let content = text_opt?;
            if content.trim().is_empty() {
                return None;
            }
            let trimmed = content.trim();
            let kind = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
                "link"
            } else {
                "text"
            };
            let hash = Self::sha256_hex(content.as_bytes());
            Some(ClipboardSnapshot {
                kind: kind.to_string(),
                content,
                image_data_url: None,
                mime: "text/plain".to_string(),
                hash,
            })
        }
    }

    fn write_text(&self, text: &str) -> Result<(), String> {
        let mut utf16: Vec<u16> = text.encode_utf16().collect();
        utf16.push(0);
        let byte_len = utf16.len() * std::mem::size_of::<u16>();

        unsafe {
            OpenClipboard(HWND::default()).map_err(|e| e.to_string())?;
            let result = (|| -> Result<(), String> {
                EmptyClipboard().map_err(|e| e.to_string())?;
                let hmem = GlobalAlloc(GMEM_MOVEABLE, byte_len).map_err(|e| e.to_string())?;
                let dst = GlobalLock(hmem) as *mut u16;
                if dst.is_null() {
                    return Err("GlobalLock returned null".to_string());
                }
                std::ptr::copy_nonoverlapping(utf16.as_ptr(), dst, utf16.len());
                let _ = GlobalUnlock(hmem);
                SetClipboardData(CF_UNICODETEXT.0 as u32, HANDLE(hmem.0))
                    .map_err(|e| e.to_string())?;
                Ok(())
            })();
            let _ = CloseClipboard();
            result
        }
    }

    fn write_image_png(&self, _png_bytes: &[u8]) -> Result<(), String> {
        Err("Image clipboard copy on Windows requires DIB conversion (text copy is supported)".to_string())
    }

    fn is_password_manager_active(&self, active_window: &ActiveWindowInfo) -> bool {
        is_windows_password_manager(&active_window.app_class, &active_window.title)
    }
}
