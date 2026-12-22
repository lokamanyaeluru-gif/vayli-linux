import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, safeListen } from "../lib/tauri";
import { localDateIso } from "../lib/date";
import { THEMES, type ThemeSpec } from "../lib/themes";
import {
  DEFAULT_DOCK_TOOLS,
  LEGACY_DOCK_TOOLS,
  DEFAULT_ENABLED_TOOLS,
  DEFAULT_HOME_WIDGETS,
} from "../lib/toolsRegistry";
import type {
  ActiveTab,
  ActiveWindowInfo,
  ClipboardItem,
  CountdownTimer,
  DropFileItem,
  DropNoteItem,
  HomeWidgetId,
  MediaState,
  MonitorInfo,
  PinnedMessageState,
  ScreenTimeSummary,
  SystemStats,
  ToastActivity,
  ToolId,
  VayliSettings,
  VolumeState,
  WaterState,
} from "../types/vayli";

// Comfortable default tuned to match Real Vayli Windows (520 CSS px @ 125% DPI = ~650 physical px)
// cleanly on 1920x1200 scale=1 Linux displays.
export const COMFORTABLE_WIDTH = 640;
export const COMFORTABLE_HEIGHT = 312;

export const DEFAULT_SETTINGS: VayliSettings = {
  // General
  globalHotkey: "SUPER + N",
  timeFormat: "24h",
  tempUnit: "C",
  windUnit: "kmh",
  language: "English",

  // Notch
  notchStyle: "notch",
  notchVisibility: "always",
  restingScale: 100,
  restingLayout: "corners",
  opensOn: "hover",
  hoverToExpand: true,
  hoverDelayMs: 100,
  collapseDelayMs: 280,
  monitorName: "auto",
  showNotch: true,
  hideInFullscreen: false,
  showEventsOverApps: true,
  greetings: {
    dayTime: true,
    festival: true,
    userName: "",
  },
  gameModeBehavior: "game-hud",
  gameModeFreeGpu: true,
  gameStatsOverlay: true,
  gameApps: ["steam", "lutris", "heroic", "gamescope"],
  petEnabled: false,
  eyesEnabled: false,
  eyeStyle: "classic",
  clockStyle: "digital",
  showDate: false,
  showBattery: true,
  showNowPlaying: true,
  showBluetooth: false,
  edgeLightEnabled: false,
  edgeLightColor: "#38bdf8",
  edgeLightIntensity: 0.55,
  edgeLightThickness: 14,

  // Appearance (Real Vayli default: Pure Black, Comfortable 520px)
  theme: "pure-black",
  closedOpacity: 1.0,
  expandedWidth: COMFORTABLE_WIDTH,
  expandedHeight: COMFORTABLE_HEIGHT,
  outlineEnabled: true,
  outlineWidth: 1,
  tintOutlineFromWallpaper: false,
  notchBorderAnimation: true,
  notchBorderMode: "rgb",
  notchBorderSpeed: "normal",
  notchBorderIntensity: 0.85,
  shadowLevel: "subtle",
  softEdge: "low",

  // Modules & Dock
  dockTools: [...DEFAULT_DOCK_TOOLS],
  enabledTools: { ...DEFAULT_ENABLED_TOOLS },
  homeWidgets: { ...DEFAULT_HOME_WIDGETS },
  preferredPlayer: "auto",

  // Live Activities
  liveActivities: {
    lowBattery30: true,
    lowBattery20: true,
    charged80: true,
    media: true,
    timer: true,
    volume: true,
    clipboard: true,
    waterReminders: true,
    calendarAlerts: true,
    banner: true,
    deliveryMode: "notch-only",
    eventDurationSecs: 3,
  },

  // Privacy
  privacy: {
    clipboardHistoryEnabled: true,
    clipboardRetention: "30d",
    idlePrivacyReset: true,
    weatherLocation: "Bengaluru",
    autoWeeklyBackup: false,
    showFaviconsInLinks: true,
  },
};

const DEFAULT_PINNED_MSG: PinnedMessageState = {
  enabled: false,
  text: "Deep Focus — Omarchy Linux",
  emoji: "⚡",
  marquee: true,
  accent: "#38bdf8",
};

function todayIso(): string {
  return localDateIso();
}

function mergeSettings(raw: Partial<VayliSettings> | null): VayliSettings {
  if (!raw || Object.keys(raw).length === 0) return { ...DEFAULT_SETTINGS };
  // Migrate older default dimensions to the 125%-DPI-matched Comfortable 640x312
  const patched = { ...raw };
  if (
    (patched.expandedWidth === 520 && patched.expandedHeight === 248) ||
    (patched.expandedWidth === 520 && patched.expandedHeight === 352) ||
    (patched.expandedWidth === 760 && patched.expandedHeight === 448) ||
    (patched.expandedWidth === 740 && patched.expandedHeight === 400)
  ) {
    patched.expandedWidth = COMFORTABLE_WIDTH;
    patched.expandedHeight = COMFORTABLE_HEIGHT;
    if (patched.restingScale === 90) {
      patched.restingScale = 100;
    }
  }
  // Only migrate the exact previous stock order. Keep custom pins intact.
  if (patched.dockTools?.length === LEGACY_DOCK_TOOLS.length &&
      LEGACY_DOCK_TOOLS.every((id, i) => patched.dockTools?.[i] === id)) {
    patched.dockTools = [...DEFAULT_DOCK_TOOLS];
  }
  if (!patched.theme || patched.theme === "liquid-glass") {
    // Keep user's explicit choice unless migrating from pre-v1.1.101 schema without notchVisibility
    if (!raw.notchVisibility) {
      patched.theme = "pure-black";
      patched.closedOpacity = 1.0;
    }
  }
  return {
    ...DEFAULT_SETTINGS,
    ...patched,
    greetings: {
      ...DEFAULT_SETTINGS.greetings,
      ...(patched.greetings || {}),
    },
    liveActivities: {
      ...DEFAULT_SETTINGS.liveActivities,
      ...(patched.liveActivities || {}),
    },
    privacy: {
      ...DEFAULT_SETTINGS.privacy,
      ...(patched.privacy || {}),
    },
    enabledTools: {
      ...DEFAULT_ENABLED_TOOLS,
      ...(patched.enabledTools || {}),
    },
    homeWidgets: {
      ...DEFAULT_HOME_WIDGETS,
      ...(patched.homeWidgets || {}),
    },
    dockTools:
      Array.isArray(patched.dockTools) && patched.dockTools.length > 0
        ? patched.dockTools
        : [...DEFAULT_DOCK_TOOLS],
  };
}

interface VayliContextValue {
  settings: VayliSettings;
  updateSettings: (patch: Partial<VayliSettings>) => void;
  resetExpandedSize: () => void;
  toggleTool: (tool: ToolId) => void;
  toggleDockTool: (tool: ToolId) => void;
  toggleHomeWidget: (widget: HomeWidgetId) => void;
  themeSpec: ThemeSpec;

  expanded: boolean;
  setExpanded: (v: boolean) => void;
  expandSource: "hover" | "click" | "hotkey";
  openNotch: (source: "hover" | "click" | "hotkey") => void;
  closeNotch: () => void;
  pinned: boolean;
  setPinned: (v: boolean) => void;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  manualGameHud: boolean;
  setManualGameHud: (v: boolean) => void;
  suppressAutoCollapse: boolean;
  setSuppressAutoCollapse: (v: boolean) => void;

  monitors: MonitorInfo[];
  refreshMonitors: () => Promise<void>;
  activeWindow: ActiveWindowInfo;
  isFullscreenApp: boolean;
  isGameAppActive: boolean;
  isGaming: boolean;
  gpuSavingActive: boolean;
  wallpaperTint: string | null;

  media: MediaState;
  refreshMedia: () => Promise<void>;
  systemStats: SystemStats | null;
  screenTime: ScreenTimeSummary | null;
  appIcons: Record<string, string>;
  volume: VolumeState;

  timers: CountdownTimer[];
  setTimers: React.Dispatch<React.SetStateAction<CountdownTimer[]>>;
  activeRunningTimer: CountdownTimer | null;
  pomodoroCycle: number;
  pomodoroCompletedToday: number;

  water: WaterState;
  addWaterGlass: () => void;
  setWaterGlasses: (count: number) => void;

  pinnedMessage: PinnedMessageState;
  setPinnedMessage: (msg: PinnedMessageState) => void;

  toast: ToastActivity | null;
  pushToast: (
    t: Omit<ToastActivity, "id" | "expiresAt">,
    durationMs?: number
  ) => void;
  triggerGreetingPreview: () => void;

  pendingConvertPath: string | null;
  setPendingConvertPath: (p: string | null) => void;
  pendingDropSharePath: string | null;
  setPendingDropSharePath: (p: string | null) => void;
}

const VayliContext = createContext<VayliContextValue | null>(null);

export const VayliProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [settings, setSettings] = useState<VayliSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const [expanded, setExpanded] = useState(false);
  const [expandSource, setExpandSource] = useState<"hover" | "click" | "hotkey">(
    "hover"
  );
  const [pinned, setPinned] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("home");
  const [manualGameHud, setManualGameHud] = useState(false);
  const [suppressAutoCollapse, setSuppressAutoCollapse] = useState(false);

  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [activeWindow, setActiveWindow] = useState<ActiveWindowInfo>({
    appClass: "Desktop",
    title: "",
    fullscreen: false,
    monitor: "",
    pid: 0,
  });

  const [media, setMedia] = useState<MediaState>({
    status: "None",
    title: "",
    artist: "",
    album: "",
    artUrl: "",
    positionSecs: 0,
    lengthSecs: 0,
    playerName: "",
    availablePlayers: [],
  });

  const [systemStats, setSystemStats] = useState<SystemStats | null>(null);
  const [screenTime, setScreenTime] = useState<ScreenTimeSummary | null>(null);
  const [volume, setVolume] = useState<VolumeState>({
    percent: 50,
    muted: false,
  });

  const [appIcons, setAppIcons] = useState<Record<string, string>>({});
  // The counters change every sample, the set of app IDs changes rarely.
  const appIds = JSON.stringify(Object.keys(screenTime?.today.apps ?? {}).sort());
  useEffect(() => {
    if (appIds === "[]") {
      setAppIcons({});
      return;
    }
    let active = true;
    api.screenTimeIcons().then((icons) => {
      if (active) setAppIcons(icons);
    });
    return () => { active = false; };
  }, [appIds]);

  const [timers, setTimers] = useState<CountdownTimer[]>([
    {
      id: "pomodoro-default",
      label: "Focus",
      totalSecs: 25 * 60,
      remainingSecs: 25 * 60,
      running: false,
      kind: "pomodoro",
    },
  ]);
  const [pomodoroCycle, setPomodoroCycle] = useState(1);
  const [pomodoroCompletedToday, setPomodoroCompletedToday] = useState(0);

  const [water, setWater] = useState<WaterState>({
    date: todayIso(),
    glasses: 0,
    goal: 8,
    nextReminderMins: 45,
  });

  const [pinnedMessage, setPinnedMessageState] =
    useState<PinnedMessageState>(DEFAULT_PINNED_MSG);

  const [toast, setToast] = useState<ToastActivity | null>(null);
  const [wallpaperTint, setWallpaperTint] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fromRemoteEventRef = useRef(false);
  const lastBatteryAlertRef = useRef<string>("");

  const [pendingConvertPath, setPendingConvertPath] = useState<string | null>(
    null
  );
  const [pendingDropSharePath, setPendingDropSharePath] = useState<
    string | null
  >(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const openNotch = useCallback((source: "hover" | "click" | "hotkey") => {
    setExpandSource(source);
    setExpanded(true);
  }, []);

  const closeNotch = useCallback(() => {
    setExpanded(false);
  }, []);

  const pushToast = useCallback(
    (t: Omit<ToastActivity, "id" | "expiresAt">, durationMs?: number) => {
      const ms =
        durationMs ?? settingsRef.current.liveActivities.eventDurationSecs * 1000;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToast({ ...t, id, expiresAt: Date.now() + ms });
      if (settingsRef.current.liveActivities.deliveryMode === "notch-and-os") {
        api.sendOsNotification(t.title, t.subtitle || "");
      }
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, ms);
    },
    []
  );

  const triggerGreetingPreview = useCallback(() => {
    const hr = new Date().getHours();
    const base =
      hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    const name = settingsRef.current.greetings.userName.trim();
    pushToast(
      {
        kind: "greeting",
        title: name ? `${base}, ${name}` : base,
        subtitle: new Date().toLocaleDateString([], {
          weekday: "long",
          month: "short",
          day: "numeric",
        }),
      },
      3500
    );
  }, [pushToast]);

  // Initial load from persistent Rust store
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [savedSettings, savedMsg, savedTimers, savedWater, mons, vol, aw, st] =
        await Promise.all([
          api.storeLoad<Partial<VayliSettings>>("settings", {}),
          api.storeLoad<PinnedMessageState>("pinned_message", DEFAULT_PINNED_MSG),
          api.storeLoad<CountdownTimer[]>("timers", []),
          api.storeLoad<WaterState>("water_tracker", {
            date: todayIso(),
            glasses: 0,
            goal: 8,
            nextReminderMins: 45,
          }),
          api.listMonitors(),
          api.getVolume(),
          api.getActiveWindow(),
          api.getScreenTime(),
        ]);
      if (!mounted) return;
      const merged = mergeSettings(savedSettings);
      setSettings(merged);
      setPinnedMessageState(savedMsg);
      if (savedTimers.length > 0) {
        setTimers(savedTimers.map((t) => ({ ...t, running: false })));
      }
      if (savedWater.date === todayIso()) {
        setWater(savedWater);
      }
      setMonitors(mons);
      setVolume(vol);
      setActiveWindow(aw);
      setScreenTime(st);
      setSettingsLoaded(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Cross-window settings sync (Settings window <-> Main Notch window)
  useEffect(() => {
    const u1 = safeListen<Partial<VayliSettings>>("settings-updated", (next) => {
      fromRemoteEventRef.current = true;
      setSettings(mergeSettings(next));
      window.setTimeout(() => {
        fromRemoteEventRef.current = false;
      }, 50);
    });
    const u2 = safeListen<PinnedMessageState>("pinned-message-updated", (m) => {
      setPinnedMessageState(m);
    });
    return () => {
      u1.then((fn) => fn());
      u2.then((fn) => fn());
    };
  }, []);

  // Compute Game Mode state from fullscreen OR active window matching settings.gameApps
  const isFullscreenApp = activeWindow.fullscreen;
  const isGameAppActive = useMemo(() => {
    const cls = (activeWindow.appClass || "").toLowerCase();
    const title = (activeWindow.title || "").toLowerCase();
    if (!cls && !title) return false;
    return settings.gameApps.some((raw) => {
      const needle = raw.trim().toLowerCase().replace(/\.exe$/, "");
      if (!needle) return false;
      return cls.includes(needle) || title.includes(needle);
    });
  }, [activeWindow.appClass, activeWindow.title, settings.gameApps]);
  const isGaming = isFullscreenApp || isGameAppActive;
  const gpuSavingActive = isGaming && settings.gameModeFreeGpu;

  // Toggle CSS GPU-saving attribute on document root while gaming
  useEffect(() => {
    if (gpuSavingActive) {
      document.documentElement.dataset.vayliGpuSave = "true";
    } else {
      delete document.documentElement.dataset.vayliGpuSave;
    }
  }, [gpuSavingActive]);

  // Dynamic Omarchy/Hyprland wallpaper outline tint
  const needsWallpaperTint =
    settings.tintOutlineFromWallpaper ||
    (settings.notchBorderAnimation && settings.notchBorderMode === "wallpaper");
  useEffect(() => {
    if (!needsWallpaperTint) {
      setWallpaperTint(null);
      return;
    }
    let active = true;
    const sample = () => {
      api.getWallpaperTint().then((hex) => {
        if (active) setWallpaperTint(hex);
      });
    };
    sample();
    const id = window.setInterval(sample, 20_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [needsWallpaperTint]);

  // Automatic weekly JSON backup to ~/.local/share/vayli-linux/backups/ (keeps last 4)
  useEffect(() => {
    if (!settingsLoaded || !settings.privacy.autoWeeklyBackup) return;
    const runCheck = () => {
      api
        .runAutoWeeklyBackup(false)
        .then((res) => {
          if (res.created) {
            pushToast({
              kind: "banner",
              title: "Weekly Backup Saved",
              subtitle: `${res.backupCount} snapshot${res.backupCount === 1 ? "" : "s"} in local backups`,
            });
          }
        })
        .catch(() => {});
    };
    runCheck();
    const id = window.setInterval(runCheck, 24 * 60 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [settingsLoaded, settings.privacy.autoWeeklyBackup, pushToast]);

  // Persist settings on local change (and sync Edge Light + clipboard pause)
  useEffect(() => {
    if (!settingsLoaded) return;
    if (!fromRemoteEventRef.current) {
      api.storeSave("settings", settings);
    }
    api.setClipboardPaused(!settings.privacy.clipboardHistoryEnabled);
    api.configureEdgeLight({
      enabled: settings.edgeLightEnabled && !gpuSavingActive,
      color: settings.edgeLightColor,
      intensity: settings.edgeLightIntensity,
      thickness: settings.edgeLightThickness,
      monitorName: settings.monitorName === "auto" ? null : settings.monitorName,
    });
  }, [settings, settingsLoaded, gpuSavingActive]);

  const setPinnedMessage = useCallback((msg: PinnedMessageState) => {
    setPinnedMessageState(msg);
    api.storeSave("pinned_message", msg);
  }, []);

  const updateSettings = useCallback((patch: Partial<VayliSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      // Keep hoverToExpand aligned with opensOn
      if (patch.opensOn !== undefined) {
        next.hoverToExpand = patch.opensOn === "hover";
      } else if (patch.hoverToExpand !== undefined) {
        next.opensOn = patch.hoverToExpand ? "hover" : "click";
      }
      return next;
    });
  }, []);

  const resetExpandedSize = useCallback(() => {
    updateSettings({
      expandedWidth: COMFORTABLE_WIDTH,
      expandedHeight: COMFORTABLE_HEIGHT,
    });
  }, [updateSettings]);

  const toggleTool = useCallback((tool: ToolId) => {
    setSettings((prev) => ({
      ...prev,
      enabledTools: {
        ...prev.enabledTools,
        [tool]: !prev.enabledTools[tool],
      },
    }));
  }, []);

  const toggleDockTool = useCallback((tool: ToolId) => {
    setSettings((prev) => {
      const exists = prev.dockTools.includes(tool);
      const next = exists
        ? prev.dockTools.filter((t) => t !== tool)
        : [...prev.dockTools, tool];
      return { ...prev, dockTools: next };
    });
  }, []);

  const toggleHomeWidget = useCallback((widget: HomeWidgetId) => {
    setSettings((prev) => ({
      ...prev,
      homeWidgets: {
        ...prev.homeWidgets,
        [widget]: !prev.homeWidgets[widget],
      },
    }));
  }, []);

  const addWaterGlass = useCallback(() => {
    setWater((prev) => {
      const next: WaterState = {
        date: todayIso(),
        glasses: Math.min(prev.goal + 4, prev.glasses + 1),
        goal: prev.goal,
        nextReminderMins: 45,
      };
      api.storeSave("water_tracker", next);
      return next;
    });
  }, []);

  const setWaterGlasses = useCallback((count: number) => {
    setWater((prev) => {
      const next: WaterState = {
        ...prev,
        date: todayIso(),
        glasses: Math.max(0, count),
      };
      api.storeSave("water_tracker", next);
      return next;
    });
  }, []);

  // Water reminder countdown (1 min tick)
  useEffect(() => {
    const id = window.setInterval(() => {
      setWater((prev) => {
        if (prev.nextReminderMins <= 1) {
          if (settingsRef.current.liveActivities.waterReminders) {
            pushToast({
              kind: "alarm",
              title: "Hydration Reminder",
              subtitle: `${prev.glasses}/${prev.goal} glasses today`,
            });
          }
          return { ...prev, nextReminderMins: 45 };
        }
        return { ...prev, nextReminderMins: prev.nextReminderMins - 1 };
      });
    }, 60_000);
    return () => window.clearInterval(id);
  }, [pushToast]);

  const refreshMonitors = useCallback(async () => {
    setMonitors(await api.listMonitors());
  }, []);

  const refreshMedia = useCallback(async () => {
    setMedia(await api.getMediaState(settingsRef.current.preferredPlayer));
  }, []);

  // Media polling + smooth 250ms interpolation (throttled while gpuSavingActive)
  useEffect(() => {
    refreshMedia();
    const id = window.setInterval(
      refreshMedia,
      gpuSavingActive ? 6000 : 1200
    );
    return () => window.clearInterval(id);
  }, [refreshMedia, gpuSavingActive]);

  useEffect(() => {
    if (media.status !== "Playing" || gpuSavingActive) return;
    const id = window.setInterval(() => {
      setMedia((prev) => {
        if (prev.status !== "Playing" || prev.lengthSecs <= 0) return prev;
        return {
          ...prev,
          positionSecs: Math.min(prev.lengthSecs, prev.positionSecs + 0.25),
        };
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [media.status, gpuSavingActive]);

  // System stats + Screen Time polling + Battery Live Activity alerts
  const inGameHud =
    manualGameHud ||
    (isGaming &&
      settings.gameStatsOverlay &&
      settings.gameModeBehavior === "game-hud");

  useEffect(() => {
    let active = true;
    const sample = async () => {
      const [s, st] = await Promise.all([
        api.getSystemStats(),
        api.getScreenTime(),
      ]);
      if (!active) return;
      setSystemStats(s);
      setScreenTime(st);

      // Battery Live Activity triggers
      if (s.battery.present) {
        const la = settingsRef.current.liveActivities;
        if (!s.battery.charging && s.battery.percent <= 20 && la.lowBattery20) {
          if (lastBatteryAlertRef.current !== "low20") {
            lastBatteryAlertRef.current = "low20";
            pushToast({
              kind: "battery",
              title: `Battery Low (${s.battery.percent}%)`,
              subtitle: "Connect charger soon",
            });
          }
        } else if (
          !s.battery.charging &&
          s.battery.percent <= 30 &&
          la.lowBattery30
        ) {
          if (lastBatteryAlertRef.current !== "low30") {
            lastBatteryAlertRef.current = "low30";
            pushToast({
              kind: "battery",
              title: `Battery at ${s.battery.percent}%`,
              subtitle: "Power saver recommended",
            });
          }
        } else if (
          s.battery.charging &&
          s.battery.percent >= 80 &&
          la.charged80
        ) {
          if (lastBatteryAlertRef.current !== "chg80") {
            lastBatteryAlertRef.current = "chg80";
            pushToast({
              kind: "battery",
              title: `Charged to ${s.battery.percent}%`,
              subtitle: "Battery health sweet spot reached",
            });
          }
        }
      }
    };
    sample();
    const intervalMs = expanded || inGameHud ? 1800 : 5000;
    const id = window.setInterval(sample, intervalMs);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [expanded, inGameHud, pushToast]);

  // Idle privacy reset: return to Home after notch stays collapsed for 90s
  useEffect(() => {
    if (expanded || !settings.privacy.idlePrivacyReset || activeTab === "home") {
      return;
    }
    const id = window.setTimeout(() => {
      setActiveTab("home");
    }, 90_000);
    return () => window.clearTimeout(id);
  }, [expanded, settings.privacy.idlePrivacyReset, activeTab]);

  // Global timer tick (1s)
  useEffect(() => {
    const id = window.setInterval(() => {
      setTimers((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (!t.running) return t;
          changed = true;
          if (t.remainingSecs <= 1) {
            if (t.kind === "pomodoro") {
              setPomodoroCompletedToday((c) => c + 1);
              setPomodoroCycle((c) => (c >= 4 ? 1 : c + 1));
            }
            pushToast(
              {
                kind: "alarm",
                title: `${t.label} Complete!`,
                subtitle: "Time for a quick break",
              },
              4500
            );
            return { ...t, remainingSecs: 0, running: false };
          }
          return { ...t, remainingSecs: t.remainingSecs - 1 };
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pushToast]);

  useEffect(() => {
    if (!settingsLoaded) return;
    api.storeSave("timers", timers);
  }, [timers, settingsLoaded]);

  // Tauri native events
  useEffect(() => {
    const unlisteners: Promise<() => void>[] = [];

    unlisteners.push(
      safeListen<VolumeState>("volume-changed", (v) => {
        setVolume(v);
        if (settingsRef.current.liveActivities.volume) {
          pushToast(
            {
              kind: "volume",
              title: v.muted ? "Muted" : `Volume ${v.percent}%`,
              percent: v.percent,
              muted: v.muted,
            },
            2000
          );
        }
      })
    );

    unlisteners.push(
      safeListen<ClipboardItem>("clipboard-copied", (item) => {
        if (settingsRef.current.liveActivities.clipboard) {
          const preview =
            item.kind === "image"
              ? item.content
              : item.content.replace(/\s+/g, " ").slice(0, 44);
          pushToast({
            kind: "clipboard",
            title: item.kind === "image" ? "Image Copied" : "Copied",
            subtitle: preview,
          });
        }
      })
    );

    unlisteners.push(
      safeListen<ActiveWindowInfo>("active-window-changed", (win) => {
        setActiveWindow(win);
      })
    );

    unlisteners.push(
      safeListen<DropFileItem>("vayli-drop-received", (item) => {
        pushToast(
          {
            kind: "drop",
            title: "Vayli Drop Received",
            subtitle: item.name,
          },
          3600
        );
      })
    );

    unlisteners.push(
      safeListen<DropNoteItem>("vayli-drop-note", (note) => {
        pushToast(
          {
            kind: "drop",
            title: "Drop Note from Phone",
            subtitle: note.text.slice(0, 48),
          },
          3600
        );
      })
    );

    unlisteners.push(
      safeListen<string>("vayli-ipc-command", (cmd) => {
        if (cmd === "toggle") {
          setExpanded((prev) => {
            if (!prev) setExpandSource("hotkey");
            return !prev;
          });
        } else if (cmd === "expand") {
          setExpandSource("hotkey");
          setExpanded(true);
        } else if (cmd === "collapse") {
          setExpanded(false);
        } else if (cmd === "pin") {
          setPinned((prev) => !prev);
        } else if (cmd === "hud") {
          setManualGameHud((prev) => !prev);
        } else if (cmd === "settings") {
          api.openSettingsWindow();
        } else if (cmd.startsWith("tab:")) {
          const tabId = cmd.slice("tab:".length).trim() as ActiveTab;
          if (tabId) {
            setActiveTab(tabId);
            setExpandSource("hotkey");
            setExpanded(true);
          }
        } else if (cmd.startsWith("banner:")) {
          const text = cmd.slice("banner:".length).trim();
          if (text && settingsRef.current.liveActivities.banner) {
            pushToast({ kind: "banner", title: text }, 4200);
          }
        }
      })
    );

    return () => {
      unlisteners.forEach((p) => p.then((fn) => fn()));
    };
  }, [pushToast]);

  const activeRunningTimer = useMemo(
    () => timers.find((t) => t.running) || null,
    [timers]
  );

  const themeSpec: ThemeSpec = THEMES[settings.theme] || THEMES["pure-black"];

  const value: VayliContextValue = {
    settings,
    updateSettings,
    resetExpandedSize,
    toggleTool,
    toggleDockTool,
    toggleHomeWidget,
    themeSpec,
    expanded,
    setExpanded,
    expandSource,
    openNotch,
    closeNotch,
    pinned,
    setPinned,
    activeTab,
    setActiveTab,
    manualGameHud,
    setManualGameHud,
    suppressAutoCollapse,
    setSuppressAutoCollapse,
    monitors,
    refreshMonitors,
    activeWindow,
    isFullscreenApp,
    isGameAppActive,
    isGaming,
    gpuSavingActive,
    wallpaperTint,
    media,
    refreshMedia,
    systemStats,
    screenTime,
    appIcons,
    volume,
    timers,
    setTimers,
    activeRunningTimer,
    pomodoroCycle,
    pomodoroCompletedToday,
    water,
    addWaterGlass,
    setWaterGlasses,
    pinnedMessage,
    setPinnedMessage,
    toast,
    pushToast,
    triggerGreetingPreview,
    pendingConvertPath,
    setPendingConvertPath,
    pendingDropSharePath,
    setPendingDropSharePath,
  };

  return (
    <VayliContext.Provider value={value}>{children}</VayliContext.Provider>
  );
};

export const useVayli = () => {
  const ctx = useContext(VayliContext);
  if (!ctx) throw new Error("useVayli must be used inside VayliProvider");
  return ctx;
};
