import { getCurrentWindow } from "@tauri-apps/api/window";
import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Download,
  Info,
  KeyRound,
  Minus,
  RectangleHorizontal,
  Contrast,
  Plus,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  Hand,
  Sparkles,
  Trash2,
  LayoutGrid,
  X,
} from "lucide-react";
import { COMFORTABLE_WIDTH, useVayli } from "../context/VayliContext";
import { tr } from "../lib/i18n";
import { api, safeListen } from "../lib/tauri";
import { THEME_LIST } from "../lib/themes";
import { HOME_WIDGET_REGISTRY, TOOLS_REGISTRY } from "../lib/toolsRegistry";
import type {
  ClipboardRetention,
  ClockStyle,
  EyeStyle,
  NotchBorderMode,
  NotchBorderSpeed,
  NotchStyle,
  NotchVisibility,
  ShadowLevel,
  SoftEdgeLevel,
  StorageStats,
  TimeFormat,
} from "../types/vayli";
import { formatBytes, ThemedSelect } from "./ui";

type SectionId =
  | "general"
  | "notch"
  | "appearance"
  | "modules"
  | "live-activities"
  | "privacy"
  | "license"
  | "about";

const NAV_ITEMS: {
  id: SectionId;
  label: string;
  icon: React.FC<{ className?: string }>;
  badgeBg: string;
  keywords: string;
}[] = [
  {
    id: "general",
    label: "General",
    icon: SettingsIcon,
    badgeBg: "#52525b",
    keywords: "startup login hotkey time 12h 24h temperature wind language",
  },
  {
    id: "notch",
    label: "Notch",
    icon: RectangleHorizontal,
    badgeBg: "#71717a",
    keywords:
      "preview visibility always smart minimal hidden size scale layout corners center hover click display fullscreen greetings game mode pet eyes clock analog digital battery bluetooth edge light",
  },
  {
    id: "appearance",
    label: "Appearance",
    icon: Contrast,
    badgeBg: "#6051d8",
    keywords:
      "theme pure black ember vivid silver modern bento liquid glass opacity reset size 640 520 outline shadow soft edge",
  },
  {
    id: "modules",
    label: "Modules",
    icon: LayoutGrid,
    badgeBg: "#3b82f6",
    keywords:
      "tools clipboard notes shelf drop units links message converter screen time analytics revenue ai coding home widgets",
  },
  {
    id: "live-activities",
    label: "Live Activities",
    icon: Bell,
    badgeBg: "#ef4444",
    keywords:
      "battery 30 20 80 volume hud clipboard toast timers water reminders calendar alerts duration notch os",
  },
  {
    id: "privacy",
    label: "Privacy",
    icon: Hand,
    badgeBg: "#36add8",
    keywords:
      "clipboard retention storage clear idle reset weather location backup favicons",
  },
  {
    id: "license",
    label: "License & Updates",
    icon: KeyRound,
    badgeBg: "#22c55e",
    keywords: "license updates open source mit release version",
  },
  {
    id: "about",
    label: "About",
    icon: Info,
    badgeBg: "#0ea5e9",
    keywords: "about diagnostics tour open-meteo geonames openstreetmap",
  },
];

// Real Vayli crisp white-pill toggle (white track + black knob when ON, dark track when OFF)
const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className={`w-[52px] h-[29px] rounded-full transition-colors p-[2.5px] cursor-pointer shrink-0 ${
      checked ? "bg-white" : "bg-[#242424]"
    }`}
  >
    <div
      className={`size-6 rounded-full shadow transition-transform ${
        checked ? "translate-x-[23px] bg-black" : "translate-x-0 bg-zinc-400"
      }`}
    />
  </button>
);

const Row: React.FC<{
  title: string;
  desc?: string;
  right: React.ReactNode;
}> = ({ title, desc, right }) => (
  <div className="settings-row flex items-center justify-between gap-6 py-4">
    <div className="min-w-0">
      <div className="text-[17px] font-semibold text-zinc-100">{title}</div>
      {desc && (
        <div className="text-[15px] text-zinc-400 mt-0.5 leading-6">
          {desc}
        </div>
      )}
    </div>
    <div className="shrink-0 flex items-center gap-2">{right}</div>
  </div>
);

const Segmented: React.FC<{
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}> = ({ options, value, onChange }) => (
  <div className="inline-flex p-1 rounded-[10px] bg-[#161616]">
    {options.map((opt) => (
      <button
        key={opt.value}
        type="button"
        onClick={() => onChange(opt.value)}
        className={`px-[15px] py-2 rounded-md text-[15px] font-medium transition-all cursor-pointer ${
          value === opt.value
            ? "bg-[#393939] text-white border border-transparent"
            : "text-zinc-400 hover:text-zinc-200 border border-transparent"
        }`}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

const Panel: React.FC<{ title?: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div className="py-1.5 space-y-0.5">
    {title && (
      <div className="text-[13px] font-semibold uppercase tracking-wider text-zinc-400 mb-2 mt-3">
        {title}
      </div>
    )}
    {children}
  </div>
);

export const SettingsWindow: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetExpandedSize,
    toggleTool,
    toggleHomeWidget,
    monitors,
    refreshMonitors,
    triggerGreetingPreview,
  } = useVayli();

  const [section, setSection] = useState<SectionId>(() => {
    const initial = new URLSearchParams(window.location.search).get("section");
    return NAV_ITEMS.find((item) => item.id === initial)?.id ?? "general";
  });
  const [search, setSearch] = useState("");
  const [previewMode, setPreviewMode] = useState<"resting" | "hover">("resting");
  const [newGameApp, setNewGameApp] = useState("");
  const [platformInfo, setPlatformInfo] = useState({
    os: "linux",
    backend: "linux-wayland-hyprland",
    autostartEnabled: false,
  });
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [diagStatus, setDiagStatus] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.getPlatformInfo().then(setPlatformInfo);
    api.getStorageStats().then(setStorageStats);
    refreshMonitors();
    const unlisten = safeListen<string>("settings-navigate", (sec) => {
      if (NAV_ITEMS.some((n) => n.id === sec)) {
        setSection(sec as SectionId);
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unlisten.then((fn) => fn());
      window.removeEventListener("keydown", onKey);
    };
  }, [refreshMonitors]);

  const filteredNav = NAV_ITEMS.filter(
    (item) =>
      !search.trim() ||
      item.label.toLowerCase().includes(search.toLowerCase()) ||
      item.keywords.includes(search.toLowerCase())
  );

  // Auto-jump to matching section on search
  useEffect(() => {
    if (
      search.trim() &&
      filteredNav.length > 0 &&
      !filteredNav.some((n) => n.id === section)
    ) {
      setSection(filteredNav[0].id);
    }
  }, [search, filteredNav, section]);

  const toggleAutostart = async (val: boolean) => {
    const next = await api.setAutostart(val);
    setPlatformInfo((p) => ({ ...p, autostartEnabled: next }));
  };

  const addGameApp = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newGameApp.trim().toLowerCase();
    if (!clean || settings.gameApps.includes(clean)) return;
    updateSettings({ gameApps: [...settings.gameApps, clean] });
    setNewGameApp("");
  };

  return (
    <div className="w-screen h-screen bg-black text-zinc-100 flex overflow-hidden select-none">
      {/* Settings sidebar */}
      <aside className="w-[26%] max-w-[298px] min-w-[215px] shrink-0 bg-[#0e0e0e] border-r border-white/[0.04] flex flex-col px-[19px] pt-[25px] pb-5 gap-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Iconic Vayli white mascot face logo */}
            <div className="size-[45px] rounded-[10px] bg-white flex justify-center shrink-0">
              <div className="w-[29px] h-[25px] rounded-b-[8px] bg-black flex justify-center items-end gap-2 pb-[3px]">
                <span className="w-[3px] h-[7px] rounded-full bg-white" />
                <span className="w-[3px] h-[7px] rounded-full bg-white" />
              </div>
            </div>
            <div>
              <div className="text-[18px] font-bold leading-none">Vayli</div>
              <div className="text-[14px] text-zinc-400 mt-1">
                v1.1.101 • Linux
              </div>
            </div>
          </div>
        </div>

        {/* Search (Ctrl K) */}
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr(settings.language, "settings.search", "Search")}
            className="w-full bg-[#171717] border border-transparent rounded-[10px] pl-10 pr-16 h-11 text-[16px] text-white placeholder:text-zinc-400 outline-none focus:border-white/30"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sm px-2 py-1 rounded bg-white/5 text-zinc-400">
            Ctrl K
          </span>
        </div>

        {/* 8 Exact Sidebar Sections with Real Vayli Colored Icon Badges */}
        <nav className="flex-1 space-y-1 overflow-y-auto vayli-scroll">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                data-section={item.id}
                onClick={() => setSection(item.id)}
                className={`settings-nav w-full flex items-center gap-3.5 px-2.5 h-11 rounded-[10px] text-[clamp(13px,1.5vw,17px)] font-medium transition-all cursor-pointer ${
                  active
                    ? "bg-white/10 text-white"
                    : "text-zinc-100 hover:bg-white/[0.04]"
                }`}
              >
                <span
                  className="size-[29px] rounded-[7px] grid place-items-center shrink-0 text-white"
                  style={{ backgroundColor: item.badgeBg }}
                >
                  <Icon className="size-4 stroke-[2.5]" />
                </span>
                <span>
                  {tr(
                    settings.language,
                    item.id === "live-activities"
                      ? "settings.liveActivities"
                      : `settings.${item.id}`,
                    item.label
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="text-[13px] text-zinc-400 text-center">
          Omarchy Linux • {platformInfo.backend}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div data-tauri-drag-region className="h-10 shrink-0 flex justify-end pr-1">
          <button aria-label="Minimize" onClick={() => getCurrentWindow().minimize()} className="w-14 grid place-items-center hover:bg-white/10">
            <Minus className="size-4" />
          </button>
          <button aria-label="Close" onClick={() => api.closeSettingsWindow()} className="w-14 grid place-items-center hover:bg-red-600">
            <X className="size-4" />
          </button>
        </div>
        <main key={section} data-section={section} className="settings-main flex-1 overflow-y-auto vayli-scroll space-y-5">
        {/* 1. GENERAL */}
        {section === "general" && (
          <>
            <div>
              <h1 className="text-[32px] font-bold tracking-tight">
                {tr(settings.language, "settings.general", "General")}
              </h1>
              <p className="text-[17px] text-zinc-400 mt-0.5">
                {tr(
                  settings.language,
                  "settings.generalDesc",
                  "Startup, keyboard shortcuts, units, and regional formats."
                )}
              </p>
            </div>
            <Panel>
              <Row
                title={tr(settings.language, "settings.startOnLogin", "Start on login")}
                desc="Create a desktop startup entry in ~/.config/autostart. If Hyprland already starts Vayli, leave this off to avoid launching it twice. This switch leaves your Hyprland configuration unchanged."
                right={
                  <Toggle
                    checked={platformInfo.autostartEnabled}
                    onChange={toggleAutostart}
                  />
                }
              />
              <Row
                title={tr(settings.language, "settings.globalHotkey", "Global hotkey")}
                desc="Open or collapse the notch (configured in Hyprland bindings.lua)"
                right={
                  <span className="px-5 py-2 rounded-lg bg-[#161616] min-w-44 text-zinc-300 text-[15px]">
                    {settings.globalHotkey}
                  </span>
                }
              />

              <Row
                title={tr(settings.language, "settings.timeFormat", "Time format")}
                desc="Used by the notch, Home and Clock"
                right={
                  <Segmented
                    value={settings.timeFormat}
                    onChange={(v) =>
                      updateSettings({ timeFormat: v as TimeFormat })
                    }
                    options={[
                      { value: "system", label: "System" },
                      { value: "12h", label: "12-hour" },
                      { value: "24h", label: "24-hour" },
                    ]}
                  />
                }
              />
              <Row
                title={tr(settings.language, "settings.temperature", "Temperature")}
                desc="Weather, Home and the notch"
                right={
                  <Segmented
                    value={settings.tempUnit}
                    onChange={(v) =>
                      updateSettings({ tempUnit: v as "C" | "F" })
                    }
                    options={[
                      { value: "C", label: "°C" },
                      { value: "F", label: "°F" },
                    ]}
                  />
                }
              />
              <Row
                title={tr(settings.language, "settings.windSpeed", "Wind speed")}
                desc="Used by Weather and Home"
                right={
                  <Segmented
                    value={settings.windUnit}
                    onChange={(v) =>
                      updateSettings({ windUnit: v as "kmh" | "mph" })
                    }
                    options={[
                      { value: "kmh", label: "km/h" },
                      { value: "mph", label: "mph" },
                    ]}
                  />
                }
              />
              <Row
                title={tr(settings.language, "settings.language", "Language")}
                desc="Choose a display language for Vayli"
                right={
                  <ThemedSelect
                    darkOnly
                    value={settings.language}
                    onChange={(v) => updateSettings({ language: v })}
                    options={[
                      { value: "English", label: "English" },
                      { value: "Deutsch", label: "Deutsch" },
                      { value: "Español", label: "Español" },
                      { value: "Français", label: "Français" },
                      { value: "日本語", label: "日本語" },
                    ]}
                    className="w-[min(25vw,286px)]"
                  />
                }
              />
            </Panel>
          </>
        )}

        {/* 2. NOTCH */}
        {section === "notch" && (
          <>
            <div>
              <h1 className="text-[32px] font-bold tracking-tight">Notch</h1>
              <p className="text-xs text-slate-400">
                Behavior, layout, greetings, Game Mode, eyes, and ambient edge light.
              </p>
            </div>

            {/* Live Preview (Resting / Hover toggle) */}
            <Panel>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold">Live preview</span>
                <Segmented
                  value={previewMode}
                  onChange={(v) => setPreviewMode(v as "resting" | "hover")}
                  options={[
                    { value: "resting", label: "Resting" },
                    { value: "hover", label: "Hover" },
                  ]}
                />
              </div>
              <div className="rounded-xl bg-gradient-to-br from-slate-800/70 via-slate-900 to-black border border-white/10 h-32 flex flex-col items-center justify-start overflow-hidden relative">
                {previewMode === "resting" ? (
                  <div
                    className="bg-black border border-white/15 border-t-0 rounded-b-2xl px-3.5 h-8 flex items-center justify-between gap-4 text-[11px] text-white shadow-xl"
                    style={{
                      width: Math.round(250 * (settings.restingScale / 100)),
                      opacity: settings.closedOpacity,
                    }}
                  >
                    <span className="font-semibold tabular-nums">
                      21:42{" "}
                      {settings.showDate && (
                        <span className="text-slate-400 font-normal ml-1">
                          Mon, 21 Dec
                        </span>
                      )}
                    </span>
                    {settings.eyesEnabled && <span>👀</span>}
                    {settings.showBattery && (
                      <span className="text-emerald-400 font-medium">91%</span>
                    )}
                  </div>
                ) : (
                  <div className="bg-black border border-white/15 border-t-0 rounded-b-2xl w-[360px] h-28 p-2.5 flex flex-col justify-between shadow-2xl">
                    <div className="flex justify-between text-[10px] text-slate-300">
                      <span className="font-semibold">Home • Mon, 21 Dec</span>
                      <span className="text-emerald-400">91%</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div className="h-11 rounded-lg bg-white/[0.06] p-1.5 text-[9px] text-slate-400">
                        Screen Time
                      </div>
                      <div className="h-11 rounded-lg bg-white/[0.06] p-1.5 text-[9px] text-slate-400">
                        System
                      </div>
                      <div className="h-11 rounded-lg bg-white/[0.06] p-1.5 text-[9px] text-slate-400">
                        Focus 25:00
                      </div>
                    </div>
                    <div className="mx-auto px-3 py-0.5 rounded-full bg-white/[0.08] text-[9px] text-slate-300">
                      ● ● ● ● ● ● +
                    </div>
                  </div>
                )}
              </div>
            </Panel>

            {/* Visibility Cards */}
            <Panel title="Visibility & Shape">
              <div className="grid grid-cols-2 gap-3 py-2">
                {(
                  [
                    ["always", "Always", "Always visible on top edge"],
                    ["smart", "Smart", "Hides on fullscreen apps"],
                    ["minimal", "Minimal", "Compact time & battery"],
                    ["hidden", "Hidden", "Show only on hotkey"],
                  ] as [NotchVisibility, string, string][]
                ).map(([id, title, desc]) => (
                  <button
                    key={id}
                    onClick={() => updateSettings({ notchVisibility: id })}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      settings.notchVisibility === id
                        ? "bg-sky-500/15 border-sky-400 text-white"
                        : "bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="text-xs font-semibold">{title}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {desc}
                    </div>
                  </button>
                ))}
              </div>

              <Row
                title="Notch style"
                right={
                  <Segmented
                    value={settings.notchStyle}
                    onChange={(v) =>
                      updateSettings({ notchStyle: v as NotchStyle })
                    }
                    options={[
                      { value: "notch", label: "Notch" },
                      { value: "island", label: "Island" },
                      { value: "line", label: "Line" },
                    ]}
                  />
                }
              />
              <Row
                title="Size"
                desc={`Resting bar scale (${settings.restingScale}%)`}
                right={
                  <div className="flex items-center gap-2 w-40">
                    <input
                      type="range"
                      min={75}
                      max={120}
                      value={settings.restingScale}
                      onChange={(e) =>
                        updateSettings({ restingScale: Number(e.target.value) })
                      }
                      className="w-full accent-sky-400"
                    />
                    <span className="text-xs font-mono w-9 text-right">
                      {settings.restingScale}%
                    </span>
                  </div>
                }
              />
              <Row
                title="Resting layout"
                right={
                  <Segmented
                    value={settings.restingLayout}
                    onChange={(v) =>
                      updateSettings({
                        restingLayout: v as "corners" | "center",
                      })
                    }
                    options={[
                      { value: "corners", label: "Corners" },
                      { value: "center", label: "Center" },
                    ]}
                  />
                }
              />
              <Row
                title="Opens on"
                right={
                  <Segmented
                    value={settings.opensOn}
                    onChange={(v) =>
                      updateSettings({ opensOn: v as "hover" | "click" })
                    }
                    options={[
                      { value: "hover", label: "Hover" },
                      { value: "click", label: "Click" },
                    ]}
                  />
                }
              />
              <Row
                title="Display"
                right={
                  <ThemedSelect
                    darkOnly
                    value={settings.monitorName}
                    onChange={(v) => updateSettings({ monitorName: v })}
                    options={[
                      { value: "auto", label: "Primary display (Active)" },
                      ...monitors.map((m) => ({
                        value: m.name,
                        label: `${m.name} (${m.width}×${m.height})`,
                      })),
                    ]}
                    className="w-48"
                  />
                }
              />
              <Row
                title="Show notch"
                right={
                  <Toggle
                    checked={settings.showNotch}
                    onChange={(v) => updateSettings({ showNotch: v })}
                  />
                }
              />
              <Row
                title="Hide in fullscreen"
                right={
                  <Toggle
                    checked={settings.hideInFullscreen}
                    onChange={(v) => updateSettings({ hideInFullscreen: v })}
                  />
                }
              />
              <Row
                title="Show events over apps"
                right={
                  <Toggle
                    checked={settings.showEventsOverApps}
                    onChange={(v) => updateSettings({ showEventsOverApps: v })}
                  />
                }
              />
            </Panel>

            {/* Greetings */}
            <Panel title="Greetings">
              <Row
                title="Day & time greetings"
                right={
                  <Toggle
                    checked={settings.greetings.dayTime}
                    onChange={(v) =>
                      updateSettings({
                        greetings: { ...settings.greetings, dayTime: v },
                      })
                    }
                  />
                }
              />
              <Row
                title="Festival greetings"
                right={
                  <Toggle
                    checked={settings.greetings.festival}
                    onChange={(v) =>
                      updateSettings({
                        greetings: { ...settings.greetings, festival: v },
                      })
                    }
                  />
                }
              />
              <Row
                title="Your name (optional)"
                right={
                  <div className="flex items-center gap-2">
                    <input
                      value={settings.greetings.userName}
                      onChange={(e) =>
                        updateSettings({
                          greetings: {
                            ...settings.greetings,
                            userName: e.target.value,
                          },
                        })
                      }
                      placeholder="Your name..."
                      className="w-36 rounded-lg px-2.5 py-1 text-xs bg-white/10 border border-white/10 outline-none"
                    />
                    <button
                      onClick={triggerGreetingPreview}
                      className="px-2.5 py-1 rounded-lg bg-white/12 border border-white/15 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
                    >
                      Preview
                    </button>
                  </div>
                }
              />
            </Panel>

            {/* Game Mode */}
            <Panel title="Game Mode">
              <Row
                title="Auto-hide & free GPU memory"
                desc="Pause heavy notch effects when a fullscreen game is active"
                right={
                  <Toggle
                    checked={settings.gameModeFreeGpu}
                    onChange={(v) =>
                      updateSettings({
                        gameModeFreeGpu: v,
                        gameModeBehavior: v ? "game-hud" : "normal",
                      })
                    }
                  />
                }
              />
              <Row
                title="Game stats bar overlay"
                desc="Minimal FPS/Hz · CPU · GPU · RAM · Net + Clock HUD"
                right={
                  <Toggle
                    checked={settings.gameStatsOverlay}
                    onChange={(v) =>
                      updateSettings({
                        gameStatsOverlay: v,
                        gameModeBehavior: v ? "game-hud" : "auto-hide",
                      })
                    }
                  />
                }
              />
              <div className="pt-2 space-y-2">
                <div className="text-xs font-medium">Game apps list</div>
                <form onSubmit={addGameApp} className="flex gap-2">
                  <input
                    value={newGameApp}
                    onChange={(e) => setNewGameApp(e.target.value)}
                    placeholder="Add Hyprland window class (e.g. cs2, dota2)..."
                    className="flex-1 rounded-lg px-2.5 py-1.5 text-xs bg-white/10 border border-white/10 outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/40 hover:bg-sky-500/30 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>
                <div className="flex flex-wrap gap-1.5">
                  {settings.gameApps.map((app) => (
                    <span
                      key={app}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[11px]"
                    >
                      {app}
                      <button
                        onClick={() =>
                          updateSettings({
                            gameApps: settings.gameApps.filter((a) => a !== app),
                          })
                        }
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </Panel>

            {/* Ambient, Eyes & Indicators */}
            <Panel title="Indicators, Eyes & Edge Light">
              <Row
                title="Vayli Pet (Beta)"
                desc="Playful companion inside the resting notch"
                right={
                  <Toggle
                    checked={settings.petEnabled}
                    onChange={(v) => updateSettings({ petEnabled: v })}
                  />
                }
              />
              <Row
                title="Eyes"
                desc="2 animated eyes that follow your cursor globally"
                right={
                  <div className="flex items-center gap-2">
                    {settings.eyesEnabled && (
                      <Segmented
                        value={settings.eyeStyle}
                        onChange={(v) =>
                          updateSettings({ eyeStyle: v as EyeStyle })
                        }
                        options={[
                          { value: "classic", label: "Classic" },
                          { value: "cute", label: "Cute" },
                          { value: "cyber", label: "Cyber" },
                          { value: "cat", label: "Cat" },
                        ]}
                      />
                    )}
                    <Toggle
                      checked={settings.eyesEnabled}
                      onChange={(v) => updateSettings({ eyesEnabled: v })}
                    />
                  </div>
                }
              />
              <Row
                title="Clock style"
                right={
                  <Segmented
                    value={settings.clockStyle}
                    onChange={(v) =>
                      updateSettings({ clockStyle: v as ClockStyle })
                    }
                    options={[
                      { value: "digital", label: "Digital" },
                      { value: "analog", label: "Analog" },
                    ]}
                  />
                }
              />
              <Row
                title="Date"
                right={
                  <Toggle
                    checked={settings.showDate}
                    onChange={(v) => updateSettings({ showDate: v })}
                  />
                }
              />
              <Row
                title="Battery"
                right={
                  <Toggle
                    checked={settings.showBattery}
                    onChange={(v) => updateSettings({ showBattery: v })}
                  />
                }
              />
              <Row
                title="Now playing"
                right={
                  <Toggle
                    checked={settings.showNowPlaying}
                    onChange={(v) => updateSettings({ showNowPlaying: v })}
                  />
                }
              />
              <Row
                title="Bluetooth"
                right={
                  <Toggle
                    checked={settings.showBluetooth}
                    onChange={(v) => updateSettings({ showBluetooth: v })}
                  />
                }
              />
              <Row
                title="Edge light"
                desc="Click-through screen-edge ambient glow overlay"
                right={
                  <div className="flex items-center gap-2">
                    {settings.edgeLightEnabled && (
                      <div className="flex items-center gap-1">
                        {["#38bdf8", "#a855f7", "#f97316", "#10b981", "#f43f5e"].map(
                          (col) => (
                            <button
                              key={col}
                              onClick={() =>
                                updateSettings({ edgeLightColor: col })
                              }
                              className="w-4 h-4 rounded-full border cursor-pointer"
                              style={{
                                background: col,
                                borderColor:
                                  settings.edgeLightColor === col
                                    ? "#fff"
                                    : "transparent",
                              }}
                            />
                          )
                        )}
                      </div>
                    )}
                    <Toggle
                      checked={settings.edgeLightEnabled}
                      onChange={(v) => updateSettings({ edgeLightEnabled: v })}
                    />
                  </div>
                }
              />
            </Panel>
          </>
        )}

        {/* 3. APPEARANCE */}
        {section === "appearance" && (
          <>
            <div>
              <h1 className="text-[32px] font-bold tracking-tight">Appearance</h1>
              <p className="text-xs text-slate-400">
                Themes, opacity, Comfortable ({COMFORTABLE_WIDTH} px) sizing, outline, shadow, and soft edges.
              </p>
            </div>

            <Panel title="Themes (7)">
              <div className="grid grid-cols-3 gap-3 pt-1">
                {THEME_LIST.map((t) => {
                  const active = settings.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => updateSettings({ theme: t.id })}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                        active
                          ? "border-sky-400 bg-sky-500/12"
                          : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
                      }`}
                    >
                      {/* Live mini-preview */}
                      <div
                        className="h-12 rounded-lg border p-1.5 flex flex-col justify-between"
                        style={{
                          background: t.shellBg,
                          borderColor: t.shellBorder,
                        }}
                      >
                        <div className="flex justify-between items-center">
                          <span
                            className="w-6 h-1.5 rounded-full"
                            style={{ background: t.accent }}
                          />
                          <span
                            className="w-2 h-2 rounded-full opacity-70"
                            style={{ background: t.textSecondary }}
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {[0, 1, 2].map((i) => (
                            <span
                              key={i}
                              className="h-3.5 rounded-sm"
                              style={{ background: t.cardBg }}
                            />
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-semibold flex items-center gap-1.5">
                          <span>{t.name}</span>
                          {t.id === "liquid-glass" && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-sky-500/20 text-sky-300">
                              Beta
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {t.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel title="Opacity & Size">
              <Row
                title="Closed notch opacity"
                right={
                  <div className="flex items-center gap-2 w-44">
                    <input
                      type="range"
                      min={35}
                      max={100}
                      value={Math.round(settings.closedOpacity * 100)}
                      onChange={(e) =>
                        updateSettings({
                          closedOpacity: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-sky-400"
                    />
                    <span className="text-xs font-mono w-10 text-right">
                      {Math.round(settings.closedOpacity * 100)}%
                    </span>
                  </div>
                }
              />
              <Row
                title="Reset size"
                desc={`Current: ${settings.expandedWidth} × ${settings.expandedHeight} px — Back to Comfortable (${COMFORTABLE_WIDTH} px wide)`}
                right={
                  <button
                    onClick={resetExpandedSize}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset size
                  </button>
                }
              />
            </Panel>

            <Panel title="Surface">
              <Row
                title="Animated color border"
                desc="Smooth glowing gradient stroke around the notch silhouette (pauses during Game Mode GPU save)"
                right={
                  <Toggle
                    checked={settings.notchBorderAnimation}
                    onChange={(v) => updateSettings({ notchBorderAnimation: v })}
                  />
                }
              />
              {settings.notchBorderAnimation && (
                <>
                  <Row
                    title="Border color mode"
                    right={
                      <Segmented
                        value={settings.notchBorderMode}
                        onChange={(v) =>
                          updateSettings({
                            notchBorderMode: v as NotchBorderMode,
                          })
                        }
                        options={[
                          { value: "theme", label: "Theme" },
                          { value: "wallpaper", label: "Wallpaper" },
                          { value: "rgb", label: "RGB" },
                        ]}
                      />
                    }
                  />
                  <Row
                    title="Animation speed"
                    right={
                      <Segmented
                        value={settings.notchBorderSpeed}
                        onChange={(v) =>
                          updateSettings({
                            notchBorderSpeed: v as NotchBorderSpeed,
                          })
                        }
                        options={[
                          { value: "slow", label: "Slow" },
                          { value: "normal", label: "Normal" },
                          { value: "fast", label: "Fast" },
                        ]}
                      />
                    }
                  />
                  <Row
                    title="Border intensity"
                    right={
                      <div className="flex items-center gap-2 w-44">
                        <input
                          type="range"
                          min={25}
                          max={100}
                          value={Math.round(
                            (settings.notchBorderIntensity ?? 0.85) * 100
                          )}
                          onChange={(e) =>
                            updateSettings({
                              notchBorderIntensity:
                                Number(e.target.value) / 100,
                            })
                          }
                          className="w-full accent-sky-400"
                        />
                        <span className="text-xs font-mono tabular-nums w-10 text-right">
                          {Math.round(
                            (settings.notchBorderIntensity ?? 0.85) * 100
                          )}
                          %
                        </span>
                      </div>
                    }
                  />
                </>
              )}
              <Row
                title="Outline"
                right={
                  <Toggle
                    checked={settings.outlineEnabled}
                    onChange={(v) => updateSettings({ outlineEnabled: v })}
                  />
                }
              />
              <Row
                title="Outline width"
                right={
                  <Segmented
                    value={String(settings.outlineWidth)}
                    onChange={(v) =>
                      updateSettings({ outlineWidth: Number(v) as 1 | 2 | 3 })
                    }
                    options={[
                      { value: "1", label: "1 px" },
                      { value: "2", label: "2 px" },
                      { value: "3", label: "3 px" },
                    ]}
                  />
                }
              />
              <Row
                title="Tint outline from wallpaper"
                right={
                  <Toggle
                    checked={settings.tintOutlineFromWallpaper}
                    onChange={(v) =>
                      updateSettings({ tintOutlineFromWallpaper: v })
                    }
                  />
                }
              />
              <Row
                title="Shadow"
                right={
                  <Segmented
                    value={settings.shadowLevel}
                    onChange={(v) =>
                      updateSettings({ shadowLevel: v as ShadowLevel })
                    }
                    options={[
                      { value: "none", label: "None" },
                      { value: "subtle", label: "Subtle" },
                      { value: "medium", label: "Medium" },
                      { value: "deep", label: "Deep" },
                    ]}
                  />
                }
              />
              <Row
                title="Soft edge"
                right={
                  <Segmented
                    value={settings.softEdge}
                    onChange={(v) =>
                      updateSettings({ softEdge: v as SoftEdgeLevel })
                    }
                    options={[
                      { value: "none", label: "None" },
                      { value: "low", label: "Low" },
                      { value: "medium", label: "Medium" },
                      { value: "high", label: "High" },
                    ]}
                  />
                }
              />
            </Panel>
          </>
        )}

        {/* 4. MODULES */}
        {section === "modules" && (
          <>
            <div>
              <h1 className="text-[32px] font-bold tracking-tight">Modules</h1>
              <p className="text-xs text-slate-400">
                Enable or disable any of the 18 modular tools and Home widgets.
              </p>
            </div>

            <Panel title="Tools (18)">
              {TOOLS_REGISTRY.map((tool) => (
                <Row
                  key={tool.id}
                  title={tool.name}
                  desc={tool.description}
                  right={
                    <Toggle
                      checked={settings.enabledTools[tool.id]}
                      onChange={() => toggleTool(tool.id)}
                    />
                  }
                />
              ))}
            </Panel>

            <Panel title="Home Widgets">
              <div className="grid grid-cols-1">
                {HOME_WIDGET_REGISTRY.map((w) => (
                  <Row
                    key={w.id}
                    title={w.label}
                    right={
                      <Toggle
                        checked={settings.homeWidgets[w.id]}
                        onChange={() => toggleHomeWidget(w.id)}
                      />
                    }
                  />
                ))}
              </div>
            </Panel>
          </>
        )}

        {/* 5. LIVE ACTIVITIES */}
        {section === "live-activities" && (
          <>
            <div>
              <h1 className="text-[32px] font-bold tracking-tight">Live Activities</h1>
              <p className="text-xs text-slate-400">
                Compact pill alerts for battery, volume, clipboard, timers, and reminders.
              </p>
            </div>

            <Panel title="Battery Alerts">
              <Row
                title="Low battery at 30%"
                right={
                  <Toggle
                    checked={settings.liveActivities.lowBattery30}
                    onChange={(v) =>
                      updateSettings({
                        liveActivities: {
                          ...settings.liveActivities,
                          lowBattery30: v,
                        },
                      })
                    }
                  />
                }
              />
              <Row
                title="Critical battery at 20%"
                right={
                  <Toggle
                    checked={settings.liveActivities.lowBattery20}
                    onChange={(v) =>
                      updateSettings({
                        liveActivities: {
                          ...settings.liveActivities,
                          lowBattery20: v,
                        },
                      })
                    }
                  />
                }
              />
              <Row
                title="Charged to 80%"
                right={
                  <Toggle
                    checked={settings.liveActivities.charged80}
                    onChange={(v) =>
                      updateSettings({
                        liveActivities: {
                          ...settings.liveActivities,
                          charged80: v,
                        },
                      })
                    }
                  />
                }
              />
            </Panel>

            <Panel title="Activity Triggers">
              {(
                [
                  ["volume", "Volume HUD"],
                  ["clipboard", "Clipboard copied toast"],
                  ["timer", "Running timers"],
                  ["waterReminders", "Timers / Water reminders"],
                  ["calendarAlerts", "Calendar alerts"],
                ] as const
              ).map(([key, label]) => (
                <Row
                  key={key}
                  title={label}
                  right={
                    <Toggle
                      checked={settings.liveActivities[key]}
                      onChange={(v) =>
                        updateSettings({
                          liveActivities: {
                            ...settings.liveActivities,
                            [key]: v,
                          },
                        })
                      }
                    />
                  }
                />
              ))}
              <Row
                title="Delivery"
                right={
                  <Segmented
                    value={settings.liveActivities.deliveryMode}
                    onChange={(v) =>
                      updateSettings({
                        liveActivities: {
                          ...settings.liveActivities,
                          deliveryMode: v as "notch-only" | "notch-and-os",
                        },
                      })
                    }
                    options={[
                      { value: "notch-only", label: "Notch only" },
                      { value: "notch-and-os", label: "Notch + OS" },
                    ]}
                  />
                }
              />
              <Row
                title="Event duration"
                right={
                  <Segmented
                    value={String(settings.liveActivities.eventDurationSecs)}
                    onChange={(v) =>
                      updateSettings({
                        liveActivities: {
                          ...settings.liveActivities,
                          eventDurationSecs: Number(v) as 2 | 3 | 5,
                        },
                      })
                    }
                    options={[
                      { value: "2", label: "2 s" },
                      { value: "3", label: "3 s" },
                      { value: "5", label: "5 s" },
                    ]}
                  />
                }
              />
            </Panel>
          </>
        )}

        {/* 6. PRIVACY */}
        {section === "privacy" && (
          <>
            <div>
              <h1 className="text-[32px] font-bold tracking-tight">Privacy</h1>
              <p className="text-xs text-slate-400">
                Local-first storage, retention controls, backups, and icon fetching.
              </p>
            </div>

            <Panel title="Clipboard & Local Data">
              <Row
                title="Clipboard history"
                desc="Password managers are always automatically excluded"
                right={
                  <Toggle
                    checked={settings.privacy.clipboardHistoryEnabled}
                    onChange={(v) =>
                      updateSettings({
                        privacy: {
                          ...settings.privacy,
                          clipboardHistoryEnabled: v,
                        },
                      })
                    }
                  />
                }
              />
              <Row
                title="Keep history for"
                right={
                  <Segmented
                    value={settings.privacy.clipboardRetention}
                    onChange={(v) =>
                      updateSettings({
                        privacy: {
                          ...settings.privacy,
                          clipboardRetention: v as ClipboardRetention,
                        },
                      })
                    }
                    options={[
                      { value: "7d", label: "7 days" },
                      { value: "30d", label: "30 days" },
                      { value: "forever", label: "Forever" },
                    ]}
                  />
                }
              />
              <Row
                title="Storage used"
                desc={
                  storageStats
                    ? `${formatBytes(storageStats.totalBytes)} in ${storageStats.dataDir}`
                    : "Calculating..."
                }
                right={
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        ["clipboard", "Clipboard"],
                        ["notes", "Notes"],
                        ["screentime", "Screen Time"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        onClick={async () =>
                          setStorageStats(await api.clearStoreKey(key))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 text-[11px] font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Clear {label}
                      </button>
                    ))}
                  </div>
                }
              />
            </Panel>

            <Panel title="Privacy & Backup">
              <Row
                title="Idle privacy reset"
                desc="Automatically return to Home after 90s of collapsed inactivity"
                right={
                  <Toggle
                    checked={settings.privacy.idlePrivacyReset}
                    onChange={(v) =>
                      updateSettings({
                        privacy: { ...settings.privacy, idlePrivacyReset: v },
                      })
                    }
                  />
                }
              />
              <Row
                title="Weather location"
                right={
                  <input
                    value={settings.privacy.weatherLocation}
                    onChange={(e) =>
                      updateSettings({
                        privacy: {
                          ...settings.privacy,
                          weatherLocation: e.target.value,
                        },
                      })
                    }
                    className="w-40 rounded-lg px-2.5 py-1 text-xs bg-white/10 border border-white/10 outline-none"
                  />
                }
              />
              <Row
                title="Automatic weekly backup"
                desc={
                  backupStatus ||
                  "Store weekly local JSON snapshots in ~/.local/share/vayli-linux/backups/ (keeps last 4)"
                }
                right={
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.runAutoWeeklyBackup(true);
                          setBackupStatus(
                            `Saved backup (${res.backupCount}/4 kept)`
                          );
                        } catch {
                          setBackupStatus("Backup failed");
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-zinc-200 cursor-pointer"
                    >
                      {tr(settings.language, "settings.backupNow", "Back up now")}
                    </button>
                    <Toggle
                      checked={settings.privacy.autoWeeklyBackup}
                      onChange={(v) =>
                        updateSettings({
                          privacy: { ...settings.privacy, autoWeeklyBackup: v },
                        })
                      }
                    />
                  </div>
                }
              />
              <Row
                title="Show website icons in Links"
                right={
                  <Toggle
                    checked={settings.privacy.showFaviconsInLinks}
                    onChange={(v) =>
                      updateSettings({
                        privacy: {
                          ...settings.privacy,
                          showFaviconsInLinks: v,
                        },
                      })
                    }
                  />
                }
              />
            </Panel>
          </>
        )}

        {/* 7. LICENSE & UPDATES */}
        {section === "license" && (
          <>
            <div>
              <h1 className="text-[32px] font-bold tracking-tight">License & Updates</h1>
              <p className="text-xs text-zinc-400">
                Free, open-source edition built natively for Omarchy Linux & Hyprland.
              </p>
            </div>

            <Panel title="License">
              <Row
                title="Vayli Linux Open-Source Edition"
                desc="MIT License • Free forever with all 18 modules unlocked"
                right={
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold">
                    Active
                  </span>
                }
              />
              <Row
                title="Current version"
                desc="v1.1.101-linux • Standalone Tauri v2 + Rust release build"
                right={
                  <span className="text-xs font-mono text-zinc-400 tabular-nums">
                    v1.1.101
                  </span>
                }
              />
            </Panel>
          </>
        )}

        {/* 8. ABOUT */}
        {section === "about" && (
          <>
            <div>
              <h1 className="text-[32px] font-bold tracking-tight">About</h1>
              <p className="text-xs text-zinc-400">
                Diagnostics, welcome tour, and open data attributions.
              </p>
            </div>

            <Panel title="Diagnostics & Tour">
              <Row
                title="Diagnostics export"
                desc={
                  diagStatus ||
                  "Export local configuration & storage report to ~/Downloads/VayliDiagnostics"
                }
                right={
                  <button
                    onClick={async () => {
                      const p = await api.exportDiagnostics();
                      setDiagStatus(`Saved to ${p}`);
                      api.revealInFolder(p);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export
                  </button>
                }
              />
              <Row
                title="Welcome tour"
                desc="Replay the notch welcome greeting banner"
                right={
                  <button
                    onClick={triggerGreetingPreview}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 border border-white/15 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Replay tour
                  </button>
                }
              />
            </Panel>

            <Panel title="Data Sources">
              {[
                ["Open-Meteo", "Free weather forecasts & city geocoding (no API key)"],
                ["GeoNames", "Time zone & global city reference metadata"],
                ["OpenStreetMap", "Location and regional naming references"],
                ["LRCLIB", "Community synced LRC lyrics"],
                ["Frankfurter (ECB)", "Live foreign exchange currency rates"],
                ["Nager.Date", "Public regional holiday calendars"],
              ].map(([name, desc]) => (
                <Row key={name} title={name} desc={desc} right={<span />} />
              ))}
            </Panel>
          </>
        )}
        </main>
      </div>
    </div>
  );
};
