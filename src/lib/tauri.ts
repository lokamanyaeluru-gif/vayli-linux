import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { localDateIso } from "./date";
import type {
  ActiveWindowInfo,
  AiCodingScan,
  AnalyticsData,
  AudioSink,
  ClipboardItem,
  ConvertResult,
  DropStatus,
  FileMeta,
  LyricsResult,
  MediaState,
  MonitorInfo,
  RevenueData,
  ScreenTimeSummary,
  StorageStats,
  SystemStats,
  VolumeState,
} from "../types/vayli";

export const isTauriEnv = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function safeInvoke<T>(
  cmd: string,
  args?: Record<string, unknown>,
  fallback?: T
): Promise<T> {
  if (!isTauriEnv()) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Tauri command ${cmd} unavailable outside Tauri runtime`);
  }
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    if (fallback !== undefined) return fallback;
    throw err;
  }
}

export async function safeListen<T>(
  event: string,
  handler: (payload: T) => void
): Promise<UnlistenFn> {
  if (!isTauriEnv()) {
    return () => {};
  }
  try {
    return await listen<T>(event, (e) => handler(e.payload));
  } catch {
    return () => {};
  }
}

export const api = {
  getPlatformInfo: () =>
    safeInvoke<{ os: string; backend: string; autostartEnabled: boolean }>(
      "get_platform_info",
      undefined,
      { os: "linux", backend: "web-preview", autostartEnabled: false }
    ),
  setAutostart: (enabled: boolean) =>
    safeInvoke<boolean>("set_autostart", { enabled }, enabled),
  listMonitors: () =>
    safeInvoke<MonitorInfo[]>("list_monitors", undefined, [
      {
        id: 0,
        name: "eDP-2",
        width: 1920,
        height: 1200,
        x: 0,
        y: 0,
        scale: 1,
        refreshRate: 144,
        focused: true,
      },
    ]),
  getCursorPos: () =>
    safeInvoke<{ x: number; y: number } | null>("get_cursor_pos", undefined, null),
  getActiveWindow: () =>
    safeInvoke<ActiveWindowInfo>("get_active_window", undefined, {
      appClass: "Desktop",
      title: "",
      fullscreen: false,
      monitor: "eDP-2",
      pid: 0,
    }),
  positionNotch: (
    monitorName: string | null,
    width: number,
    height: number,
    topOffset = 0
  ) =>
    safeInvoke<{ x: number; y: number; width: number; height: number }>(
      "position_notch",
      { monitorName, width, height, topOffset },
      { x: Math.round((1920 - width) / 2), y: topOffset, width, height }
    ),
  configureEdgeLight: (config: {
    enabled: boolean;
    color: string;
    intensity: number;
    thickness: number;
    monitorName: string | null;
  }) => safeInvoke<void>("configure_edge_light", { config }, undefined),

  // Settings Window & Diagnostics
  openSettingsWindow: (section?: string) =>
    safeInvoke<void>("open_settings_window", { section: section ?? null }, undefined),
  closeSettingsWindow: () =>
    safeInvoke<void>("close_settings_window", undefined, undefined),
  getStorageStats: () =>
    safeInvoke<StorageStats>("get_storage_stats", undefined, {
      dataDir: "~/.local/share/vayli-linux",
      clipboardBytes: 0,
      notesBytes: 0,
      screentimeBytes: 0,
      totalBytes: 0,
    }),
  clearStoreKey: (key: string) =>
    safeInvoke<StorageStats>("clear_store_key", { key }),
  exportDiagnostics: () => safeInvoke<string>("export_diagnostics"),
  openNetworkSettings: () =>
    safeInvoke<void>("open_network_settings", undefined, undefined),
  sendOsNotification: (title: string, body: string) =>
    safeInvoke<void>("send_os_notification", { title, body }, undefined),
  getWallpaperTint: () =>
    safeInvoke<string | null>("get_wallpaper_tint", undefined, null),
  runAutoWeeklyBackup: (force = false) =>
    safeInvoke<{
      created: boolean;
      backupPath: string | null;
      backupCount: number;
      lastBackupTs: number | null;
    }>("run_auto_weekly_backup", { force }, {
      created: false,
      backupPath: null,
      backupCount: 0,
      lastBackupTs: null,
    }),

  // Media
  getMediaState: (player?: string | null) =>
    safeInvoke<MediaState>(
      "get_media_state",
      { player: player || null },
      {
        status: "None",
        title: "",
        artist: "",
        album: "",
        artUrl: "",
        positionSecs: 0,
        lengthSecs: 0,
        playerName: "",
        availablePlayers: [],
      }
    ),
  mediaPlayPause: (player?: string | null) =>
    safeInvoke<void>("media_play_pause", { player: player || null }, undefined),
  mediaNext: (player?: string | null) =>
    safeInvoke<void>("media_next", { player: player || null }, undefined),
  mediaPrevious: (player?: string | null) =>
    safeInvoke<void>("media_previous", { player: player || null }, undefined),
  mediaSeek: (positionSecs: number, player?: string | null) =>
    safeInvoke<void>(
      "media_seek",
      { positionSecs, player: player || null },
      undefined
    ),
  fetchLyrics: (title: string, artist: string) =>
    safeInvoke<LyricsResult>(
      "fetch_lyrics",
      { title, artist },
      { found: false, synced: false, lines: [], plain: "" }
    ),

  // Volume & Audio Sinks
  getVolume: () =>
    safeInvoke<VolumeState>("get_volume", undefined, { percent: 50, muted: false }),
  setVolume: (percent: number) =>
    safeInvoke<VolumeState>("set_volume", { percent }, { percent, muted: false }),
  toggleMute: () =>
    safeInvoke<VolumeState>("toggle_mute", undefined, { percent: 50, muted: false }),
  listAudioSinks: () => safeInvoke<AudioSink[]>("list_audio_sinks", undefined, []),
  setDefaultAudioSink: (name: string) =>
    safeInvoke<void>("set_default_audio_sink", { name }, undefined),

  // Clipboard
  listClipboard: () => safeInvoke<ClipboardItem[]>("list_clipboard", undefined, []),
  copyClipboardItem: (id: string) =>
    safeInvoke<void>("copy_clipboard_item", { id }, undefined),
  copyText: (text: string) => {
    if (!isTauriEnv() && navigator.clipboard) {
      return navigator.clipboard.writeText(text);
    }
    return safeInvoke<void>("copy_text", { text }, undefined);
  },
  togglePinClipboard: (id: string) =>
    safeInvoke<ClipboardItem[]>("toggle_pin_clipboard", { id }, []),
  deleteClipboardItem: (id: string) =>
    safeInvoke<ClipboardItem[]>("delete_clipboard_item", { id }, []),
  clearClipboardUnpinned: () =>
    safeInvoke<ClipboardItem[]>("clear_clipboard_unpinned", undefined, []),
  setClipboardPaused: (paused: boolean) =>
    safeInvoke<boolean>("set_clipboard_paused", { paused }, paused),

  // System & Screen Time
  getSystemStats: () =>
    safeInvoke<SystemStats>("get_system_stats", undefined, {
      cpuUsagePct: 14,
      cpuCores: [12, 18, 9, 15, 22, 11, 14, 16],
      cpuBrand: "AMD Ryzen / Intel",
      ramUsedGb: 6.4,
      ramTotalGb: 16,
      ramPct: 40,
      diskUsedGb: 184,
      diskTotalGb: 512,
      diskPct: 36,
      netDownKbps: 24.5,
      netUpKbps: 6.2,
      gpu: {
        name: "NVIDIA GeForce RTX 4050",
        vendor: "NVIDIA",
        utilizationPct: 8,
        memUsedMb: 420,
        memTotalMb: 6144,
        tempC: 42,
      },
      battery: {
        present: true,
        percent: 88,
        status: "Discharging",
        charging: false,
        healthPct: 89,
        timeRemainingMins: 215,
      },
      network: {
        connected: true,
        kind: "wifi",
        ssid: "Wi-Fi",
        signalPct: 82,
      },
      uptimeSecs: 14200,
      loadAvg1m: 0.72,
    }),
  screenTimeIcons: () =>
    safeInvoke<Record<string, string>>("screen_time_icons", undefined, {}),
  getScreenTime: () =>
    safeInvoke<ScreenTimeSummary>("get_screen_time", undefined, {
      today: {
        date: localDateIso(),
        totalSecs: 0,
        apps: {},
        hourlySecs: new Array(24).fill(0),
      },
      history: [],
      activeWindow: {
        appClass: "Desktop",
        title: "",
        fullscreen: false,
        monitor: "eDP-2",
        pid: 0,
      },
    }),
  resetScreenTimeToday: () =>
    safeInvoke<ScreenTimeSummary>("reset_screen_time_today"),

  // Files & Converter
  inspectFile: (path: string) => safeInvoke<FileMeta>("inspect_file", { path }),
  openPath: (path: string) => safeInvoke<void>("open_path", { path }, undefined),
  revealInFolder: (path: string) =>
    safeInvoke<void>("reveal_in_folder", { path }, undefined),
  convertFile: (inputPath: string, targetFormat: string) =>
    safeInvoke<ConvertResult>("convert_file", { inputPath, targetFormat }),

  // Vayli Drop
  startDropServer: () => safeInvoke<DropStatus>("start_drop_server"),
  stopDropServer: () => safeInvoke<DropStatus>("stop_drop_server"),
  getDropStatus: () =>
    safeInvoke<DropStatus>("get_drop_status", undefined, {
      running: false,
      url: "http://127.0.0.1:47821",
      ip: "127.0.0.1",
      port: 47821,
      inboxDir: "~/Downloads/VayliDrop",
      sharedFiles: [],
      receivedFiles: [],
      notes: [],
    }),
  shareFileToDrop: (filePath: string) =>
    safeInvoke<DropStatus>("share_file_to_drop", { filePath }),
  removeDropSharedFile: (id: string) =>
    safeInvoke<DropStatus>("remove_drop_shared_file", { id }),
  sendDropNote: (text: string) =>
    safeInvoke<DropStatus>("send_drop_note", { text }),

  // Analytics / Revenue / AI
  fetchAnalytics: (
    provider: string,
    apiKey: string,
    siteId: string,
    period: string
  ) =>
    safeInvoke<AnalyticsData>("fetch_analytics", {
      provider,
      apiKey,
      siteId,
      period,
    }),
  fetchRevenue: (provider: string, apiKey: string) =>
    safeInvoke<RevenueData>("fetch_revenue", { provider, apiKey }),
  scanAiCoding: () =>
    safeInvoke<AiCodingScan>("scan_ai_coding", undefined, {
      activeAgents: [],
      detectedSessions24h: 0,
      estimatedTokens24h: 0,
      estimatedCostUsd: 0,
      breakdownByTool: {},
    }),

  // Store
  storeLoad: async <T>(key: string, fallback: T): Promise<T> => {
    if (!isTauriEnv()) {
      try {
        const raw = localStorage.getItem(`vayli_${key}`);
        return raw ? (JSON.parse(raw) as T) : fallback;
      } catch {
        return fallback;
      }
    }
    try {
      const val = await invoke<T | null>("store_load", { key });
      return val ?? fallback;
    } catch {
      return fallback;
    }
  },
  storeSave: async <T>(key: string, value: T): Promise<void> => {
    if (!isTauriEnv()) {
      try {
        localStorage.setItem(`vayli_${key}`, JSON.stringify(value));
      } catch {
        // ignore quota errors
      }
      return;
    }
    try {
      await invoke("store_save", { key, value });
    } catch {
      // ignore
    }
  },
};
