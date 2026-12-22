use crate::platform::{VolumeBackend, VolumeState};
use crate::services::system_monitor::AudioSink;
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::System::Com::STGM_READ;

pub struct WindowsWasapiVolumeBackend;

impl WindowsWasapiVolumeBackend {
    pub fn new() -> Self {
        Self
    }

    fn with_endpoint<T, F>(f: F) -> Result<T, String>
    where
        F: FnOnce(&IAudioEndpointVolume) -> Result<T, String>,
    {
        unsafe {
            let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
            let should_uninit = hr.is_ok();
            let result = (|| {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                        .map_err(|e| e.to_string())?;
                let device = enumerator
                    .GetDefaultAudioEndpoint(eRender, eConsole)
                    .map_err(|e| e.to_string())?;
                let endpoint: IAudioEndpointVolume = device
                    .Activate(CLSCTX_ALL, None)
                    .map_err(|e| e.to_string())?;
                f(&endpoint)
            })();
            if should_uninit {
                CoUninitialize();
            }
            result
        }
    }

    pub fn list_audio_sinks() -> Vec<AudioSink> {
        unsafe {
            let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
            let should_uninit = hr.is_ok();
            let sinks = (|| -> Result<Vec<AudioSink>, String> {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                        .map_err(|e| e.to_string())?;
                let default_id = enumerator
                    .GetDefaultAudioEndpoint(eRender, eConsole)
                    .ok()
                    .and_then(|dev| dev.GetId().ok())
                    .and_then(|pw| pw.to_string().ok())
                    .unwrap_or_default();

                let collection = enumerator
                    .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)
                    .map_err(|e| e.to_string())?;
                let count = collection.GetCount().unwrap_or(0);
                let mut out = Vec::new();
                for idx in 0..count {
                    let Ok(device) = collection.Item(idx) else {
                        continue;
                    };
                    let id = device
                        .GetId()
                        .ok()
                        .and_then(|pw| pw.to_string().ok())
                        .unwrap_or_else(|| format!("endpoint-{}", idx));
                    let friendly = device
                        .OpenPropertyStore(STGM_READ)
                        .ok()
                        .and_then(|store| {
                            let key: PROPERTYKEY = PKEY_Device_FriendlyName;
                            store.GetValue(&key).ok()
                        })
                        .map(|val| val.to_string())
                        .filter(|s| !s.trim().is_empty())
                        .unwrap_or_else(|| id.clone());
                    out.push(AudioSink {
                        is_default: !default_id.is_empty() && id == default_id,
                        name: id,
                        description: friendly,
                    });
                }
                Ok(out)
            })()
            .unwrap_or_default();
            if should_uninit {
                CoUninitialize();
            }
            sinks
        }
    }
}

impl VolumeBackend for WindowsWasapiVolumeBackend {
    fn get_volume(&self) -> VolumeState {
        Self::with_endpoint(|endpoint| unsafe {
            let scalar = endpoint
                .GetMasterVolumeLevelScalar()
                .map_err(|e| e.to_string())?;
            let muted = endpoint.GetMute().map_err(|e| e.to_string())?.as_bool();
            Ok(VolumeState {
                percent: (scalar * 100.0).round().clamp(0.0, 100.0) as u8,
                muted,
            })
        })
        .unwrap_or(VolumeState {
            percent: 50,
            muted: false,
        })
    }

    fn set_volume(&self, percent: u8) -> Result<(), String> {
        let clamped = percent.min(100) as f32 / 100.0;
        Self::with_endpoint(|endpoint| unsafe {
            endpoint
                .SetMasterVolumeLevelScalar(clamped, std::ptr::null())
                .map_err(|e| e.to_string())
        })
    }

    fn toggle_mute(&self) -> Result<(), String> {
        Self::with_endpoint(|endpoint| unsafe {
            let currently_muted = endpoint.GetMute().map_err(|e| e.to_string())?.as_bool();
            endpoint
                .SetMute(!currently_muted, std::ptr::null())
                .map_err(|e| e.to_string())
        })
    }
}
