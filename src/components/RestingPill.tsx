import React, { useEffect, useState } from "react";
import {
  BatteryCharging,
  Bell,
  Bluetooth,
  ClipboardCheck,
  Disc3,
  Sparkles,
  Timer as TimerIcon,
  UploadCloud,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import {
  getAnimatedBorderPalette,
  getBorderDurationSecs,
} from "../lib/borderGradient";
import type {
  CountdownTimer,
  MediaState,
  PinnedMessageState,
  ToastActivity,
  VayliSettings,
} from "../types/vayli";
import { NotchEyes } from "./NotchEyes";

function formatClockSecs(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatTimeBySetting(
  d: Date,
  fmt: VayliSettings["timeFormat"]
): string {
  if (fmt === "12h") {
    return d.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }
  if (fmt === "24h") {
    return d.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatShortDate(d: Date): string {
  const dow = d.toLocaleDateString([], { weekday: "short" });
  const day = d.getDate();
  const mon = d.toLocaleDateString([], { month: "short" });
  return `${dow}, ${day} ${mon}`;
}

export function formatLongDate(d: Date): string {
  const dow = d.toLocaleDateString([], { weekday: "long" });
  const day = d.getDate();
  const mon = d.toLocaleDateString([], { month: "short" });
  return `${dow}, ${day} ${mon}`;
}

export function getRestingWindowSize(
  settings: VayliSettings,
  media: MediaState,
  activeRunningTimer: CountdownTimer | null,
  toast: ToastActivity | null,
  pinnedMessage: PinnedMessageState,
  hovered: boolean
): { width: number; height: number } {
  if (!settings.showNotch || settings.notchVisibility === "hidden") {
    return { width: 150, height: 8 };
  }

  const scale = Math.max(0.75, Math.min(1.2, settings.restingScale / 100));
  const isPlaying =
    settings.showNowPlaying &&
    settings.liveActivities.media &&
    (media.status === "Playing" ||
      (media.status === "Paused" && media.title.length > 0));
  const showTimer = settings.liveActivities.timer && activeRunningTimer !== null;

  if (settings.notchStyle === "line") {
    const lineExpanded = hovered || Boolean(toast);
    return lineExpanded ? { width: 376, height: 34 } : { width: 224, height: 12 };
  }

  let baseW = settings.showDate ? 270 : 200;
  if (settings.eyesEnabled || settings.petEnabled) baseW += 42;
  if (toast) baseW = 320;
  else if (isPlaying && showTimer) baseW = 350;
  else if (isPlaying || showTimer) baseW = 300;
  else if (pinnedMessage.enabled && pinnedMessage.text.trim()) baseW = 304;

  const pillWidth = Math.round(baseW * scale);
  const pillHeight = Math.round(34 * scale);

  if (settings.notchStyle === "island") {
    return { width: pillWidth + 20, height: pillHeight + 14 };
  }
  // 11px concave ear on each side + 4px safe margin
  return { width: pillWidth + 30, height: pillHeight + 6 };
}

const MiniAnalogClock: React.FC<{ now: Date; color: string }> = ({
  now,
  color,
}) => {
  const h = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;
  const m = now.getMinutes() * 6;
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" className="shrink-0">
      <circle
        cx="8"
        cy="8"
        r="6.5"
        fill="none"
        stroke={color}
        strokeWidth="1.2"
        opacity="0.7"
      />
      <line
        x1="8"
        y1="8"
        x2={8 + Math.sin((h * Math.PI) / 180) * 3.4}
        y2={8 - Math.cos((h * Math.PI) / 180) * 3.4}
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <line
        x1="8"
        y1="8"
        x2={8 + Math.sin((m * Math.PI) / 180) * 4.8}
        y2={8 - Math.cos((m * Math.PI) / 180) * 4.8}
        stroke={color}
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const MiniBatteryGlyph: React.FC<{
  percent: number;
  charging: boolean;
  showPercent?: boolean;
  reverse?: boolean;
}> = ({ percent, charging, showPercent = true, reverse = false }) => {
  const { themeSpec } = useVayli();
  const fillColor = charging
    ? "#4ade80"
    : percent <= 15
      ? "#f87171"
      : percent <= 25
        ? "#fbbf24"
        : themeSpec.textPrimary;
  const clamped = Math.max(0, Math.min(100, percent));

  const iconEl = charging ? (
    <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
  ) : (
    <svg width="24" height="13" viewBox="0 0 22 12" className="shrink-0">
      <rect
        x="0.7"
        y="1"
        width="17.8"
        height="10"
        rx="2.6"
        fill="currentColor" fillOpacity="0.16"
        stroke="currentColor" strokeOpacity="0.45"
        strokeWidth="1"
      />
      <rect
        x="1.5"
        y="1.8"
        width={Math.max(2.5, (clamped / 100) * 16.2)}
        height="8.4"
        rx="1.9"
        fill={fillColor}
      />
      <rect
        x="19.6"
        y="3.8"
        width="1.7"
        height="4.4"
        rx="0.85"
        fill="currentColor" fillOpacity="0.75"
      />
    </svg>
  );

  const labelEl = (
    <span className="text-[13px] font-medium tabular-nums">
      {showPercent ? `${percent}%` : percent}
    </span>
  );

  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      {reverse ? (
        <>
          {labelEl}
          {iconEl}
        </>
      ) : (
        <>
          {iconEl}
          {labelEl}
        </>
      )}
    </span>
  );
};

interface RestingPillProps {
  hovered: boolean;
  onPillMouseEnter: () => void;
  onPillMouseLeave: () => void;
  onClick: () => void;
}

export const RestingPill: React.FC<RestingPillProps> = ({
  hovered,
  onPillMouseEnter,
  onPillMouseLeave,
  onClick,
}) => {
  const {
    settings,
    themeSpec,
    media,
    systemStats,
    activeRunningTimer,
    toast,
    pinnedMessage,
    monitors,
    wallpaperTint,
    gpuSavingActive,
  } = useVayli();

  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 5000);
    return () => window.clearInterval(id);
  }, []);

  if (!settings.showNotch || settings.notchVisibility === "hidden") {
    return (
      <div
        onMouseEnter={onPillMouseEnter}
        onMouseLeave={onPillMouseLeave}
        onClick={onClick}
        className="w-24 h-1.5 rounded-b-full bg-white/15 hover:bg-white/45 transition-all cursor-pointer"
        title="Vayli hidden — click to open"
      />
    );
  }

  const activeMon =
    monitors.find((m) => m.name === settings.monitorName) ||
    monitors.find((m) => m.focused) ||
    monitors[0];

  const scale = Math.max(0.75, Math.min(1.2, settings.restingScale / 100));
  const isPlaying =
    settings.showNowPlaying &&
    settings.liveActivities.media &&
    (media.status === "Playing" ||
      (media.status === "Paused" && media.title.length > 0));
  const showTimer = settings.liveActivities.timer && activeRunningTimer !== null;

  const batteryPct = systemStats?.battery?.present
    ? systemStats.battery.percent
    : null;
  const batteryCharging = systemStats?.battery?.charging ?? false;

  const effectiveRimColor =
    settings.tintOutlineFromWallpaper && wallpaperTint
      ? `${wallpaperTint}cc`
      : themeSpec.shellBorder;
  const borderStyle = settings.outlineEnabled
    ? `${settings.outlineWidth}px solid ${effectiveRimColor}`
    : "none";
  const restingSoftEdge =
    gpuSavingActive || settings.softEdge === "none"
      ? undefined
      : settings.softEdge === "high"
        ? `drop-shadow(0 8px 16px ${settings.tintOutlineFromWallpaper && wallpaperTint ? `${wallpaperTint}44` : "rgba(0,0,0,0.85)"})`
        : settings.softEdge === "medium"
          ? `drop-shadow(0 5px 10px ${settings.tintOutlineFromWallpaper && wallpaperTint ? `${wallpaperTint}33` : "rgba(0,0,0,0.70)"})`
          : `drop-shadow(0 2px 6px rgba(0,0,0,0.52))`;

  const borderIntensity = Math.max(
    0.25,
    Math.min(1, settings.notchBorderIntensity ?? 0.85)
  );
  const borderPalette = getAnimatedBorderPalette(
    settings.notchBorderMode,
    themeSpec,
    wallpaperTint
  );
  const borderDurSecs = getBorderDurationSecs(settings.notchBorderSpeed);
  const showAnimatedBorder = Boolean(settings.notchBorderAnimation);

  // Line Style
  if (settings.notchStyle === "line") {
    const lineExpanded = hovered || Boolean(toast);
    return (
      <div
        onMouseEnter={onPillMouseEnter}
        onMouseLeave={onPillMouseLeave}
        onClick={onClick}
        className={`vayli-morph cursor-pointer flex items-center justify-between px-3 overflow-hidden ${themeSpec.extraClass || ""}`}
        style={{
          width: lineExpanded ? 360 : 210,
          height: lineExpanded ? 28 : 7,
          borderRadius: lineExpanded ? "0 0 12px 12px" : "0 0 999px 999px",
          background: themeSpec.shellBg,
          border: showAnimatedBorder
            ? `${Math.max(1, settings.outlineWidth)}px solid ${borderPalette.stops[0]}`
            : borderStyle,
          borderTop: "none",
          boxShadow:
            showAnimatedBorder && !gpuSavingActive
              ? `0 2px 10px ${borderPalette.glowColor}55`
              : undefined,
          opacity: settings.closedOpacity,
          color: themeSpec.textPrimary,
        }}
      >
        {lineExpanded ? (
          <div className="w-full flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold tabular-nums">
              {formatTimeBySetting(now, settings.timeFormat)}
            </span>
            <span className="truncate opacity-75">
              {toast
                ? toast.title
                : isPlaying
                  ? media.title
                  : formatShortDate(now)}
            </span>
            {settings.showBattery && batteryPct !== null && (
              <MiniBatteryGlyph
                percent={batteryPct}
                charging={batteryCharging}
              />
            )}
          </div>
        ) : (
          <div className="w-full flex items-center justify-center gap-1.5">
            <span
              className="h-[2.5px] w-14 rounded-full opacity-90"
              style={{
                background: showAnimatedBorder
                  ? `linear-gradient(90deg, ${borderPalette.stops[0]}, ${borderPalette.stops[1]}, ${borderPalette.stops[2]})`
                  : themeSpec.accent,
              }}
            />
          </div>
        )}
      </div>
    );
  }

  let baseW = settings.showDate ? 270 : 200;
  if (settings.eyesEnabled || settings.petEnabled) baseW += 42;
  if (toast) baseW = 320;
  else if (isPlaying && showTimer) baseW = 350;
  else if (isPlaying || showTimer) baseW = 300;
  else if (pinnedMessage.enabled && pinnedMessage.text.trim()) baseW = 304;

  const pillWidth = Math.round(baseW * scale);
  const pillHeight = Math.round(34 * scale);
  const isNotch = settings.notchStyle === "notch";
  const earR = 11;
  const botR = Math.round(pillHeight * 0.47);
  const totalNotchW = pillWidth + earR * 2;
  // Single unified continuous SVG silhouette path (zero vertical seam between ears & body)
  const right = totalNotchW - earR;
  const bottom = pillHeight - botR;
  const notchFillPath = `M0 0 A${earR} ${earR} 0 0 1 ${earR} ${earR}
    V${bottom} A${botR} ${botR} 0 0 0 ${earR + botR} ${pillHeight}
    H${right - botR} A${botR} ${botR} 0 0 0 ${right} ${bottom}
    V${earR} A${earR} ${earR} 0 0 1 ${totalNotchW} 0 Z`;
  const rimR = botR - 0.5;
  const notchRimPath = `M${earR + 0.5} ${bottom}
    a${rimR} ${rimR} 0 0 0 ${rimR} ${rimR} H${right - botR}
    a${rimR} ${rimR} 0 0 0 ${rimR} ${-rimR}`;
  // Mathematically exact open-top continuous outline path (concave ears + sides + bottom corners, open along y=0)
  const inset = 0.75;
  const outlineBotR = Math.max(2, botR - inset);
  const notchOutlinePath = `M${inset} ${inset} A${earR} ${earR} 0 0 1 ${earR + inset} ${earR + inset}
    V${bottom} A${outlineBotR} ${outlineBotR} 0 0 0 ${earR + botR} ${pillHeight - inset}
    H${right - botR} A${outlineBotR} ${outlineBotR} 0 0 0 ${right - inset} ${bottom}
    V${earR + inset} A${earR} ${earR} 0 0 1 ${totalNotchW - inset} ${inset}`;
  const progressPct =
    media.lengthSecs > 0
      ? Math.min(100, (media.positionSecs / media.lengthSecs) * 100)
      : 0;

  return (
    <div
      onMouseEnter={onPillMouseEnter}
      onMouseLeave={onPillMouseLeave}
      onClick={onClick}
      className="relative flex items-start justify-center cursor-pointer"
      style={{
        marginTop: isNotch ? 0 : 6,
        width: isNotch ? totalNotchW : pillWidth,
        height: pillHeight,
        opacity: settings.closedOpacity,
      }}
    >
      {/* Unified continuous MacBook/Vayli notch silhouette (pure black, seamless ears, crisp animated or static rim) */}
      {isNotch && (
        <svg
          width={totalNotchW}
          height={pillHeight}
          viewBox={`0 0 ${totalNotchW} ${pillHeight}`}
          className="absolute inset-0 pointer-events-none"
          style={{ filter: restingSoftEdge }}
        >
          <defs>
            <linearGradient id="vayliBottomRim" x1="0" y1="0" x2="1" y2="0">
              <stop
                offset="0%"
                stopColor={
                  settings.tintOutlineFromWallpaper && wallpaperTint
                    ? `${wallpaperTint}cc`
                    : "rgba(255,255,255,0.82)"
                }
              />
              <stop
                offset="50%"
                stopColor={
                  settings.tintOutlineFromWallpaper && wallpaperTint
                    ? `${wallpaperTint}88`
                    : "rgba(255,255,255,0.58)"
                }
              />
              <stop
                offset="100%"
                stopColor={
                  settings.tintOutlineFromWallpaper && wallpaperTint
                    ? `${wallpaperTint}cc`
                    : "rgba(255,255,255,0.82)"
                }
              />
            </linearGradient>
            {showAnimatedBorder && (
              <linearGradient
                id="vayliRestingAnimBorder"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
                gradientUnits="objectBoundingBox"
              >
                <stop offset="0%" stopColor={borderPalette.stops[0]} />
                <stop offset="25%" stopColor={borderPalette.stops[1]} />
                <stop offset="50%" stopColor={borderPalette.stops[2]} />
                <stop offset="75%" stopColor={borderPalette.stops[3]} />
                <stop offset="100%" stopColor={borderPalette.stops[4]} />
                {!gpuSavingActive && (
                  <animateTransform
                    attributeName="gradientTransform"
                    type="rotate"
                    from="0 0.5 0.5"
                    to="360 0.5 0.5"
                    dur={`${borderDurSecs}s`}
                    repeatCount="indefinite"
                  />
                )}
              </linearGradient>
            )}
          </defs>
          <path d={notchFillPath} fill={themeSpec.earFill} />
          {showAnimatedBorder ? (
            <>
              <path
                d={notchOutlinePath}
                fill="none"
                stroke="url(#vayliRestingAnimBorder)"
                strokeWidth={Math.max(1.2, settings.outlineWidth) + 2.2}
                strokeOpacity={borderIntensity * 0.28}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={notchOutlinePath}
                fill="none"
                stroke="url(#vayliRestingAnimBorder)"
                strokeWidth={Math.max(1.25, settings.outlineWidth)}
                strokeOpacity={borderIntensity}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {!gpuSavingActive && (
                <path
                  d={notchOutlinePath}
                  pathLength={1000}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={Math.max(1.2, settings.outlineWidth)}
                  strokeOpacity={borderIntensity * 0.45}
                  strokeDasharray="140 860"
                  strokeLinecap="round"
                  className="vayli-border-flow"
                  style={{ animationDuration: `${borderDurSecs}s` }}
                />
              )}
            </>
          ) : (
            settings.outlineEnabled && (
              <path
                d={notchRimPath}
                fill="none"
                stroke={
                  themeSpec.isLight ? themeSpec.shellBorder : "url(#vayliBottomRim)"
                }
                strokeWidth={Math.max(1, settings.outlineWidth)}
                strokeLinecap="round"
              />
            )
          )}
        </svg>
      )}

      {/* Animated SVG border overlay for floating Island style */}
      {!isNotch && showAnimatedBorder && (
        <svg
          width={pillWidth}
          height={pillHeight}
          viewBox={`0 0 ${pillWidth} ${pillHeight}`}
          className="absolute inset-0 pointer-events-none z-20"
        >
          <defs>
            <linearGradient
              id="vayliIslandAnimBorder"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
              gradientUnits="objectBoundingBox"
            >
              <stop offset="0%" stopColor={borderPalette.stops[0]} />
              <stop offset="25%" stopColor={borderPalette.stops[1]} />
              <stop offset="50%" stopColor={borderPalette.stops[2]} />
              <stop offset="75%" stopColor={borderPalette.stops[3]} />
              <stop offset="100%" stopColor={borderPalette.stops[4]} />
              {!gpuSavingActive && (
                <animateTransform
                  attributeName="gradientTransform"
                  type="rotate"
                  from="0 0.5 0.5"
                  to="360 0.5 0.5"
                  dur={`${borderDurSecs}s`}
                  repeatCount="indefinite"
                />
              )}
            </linearGradient>
          </defs>
          <rect
            x={0.75}
            y={0.75}
            width={pillWidth - 1.5}
            height={pillHeight - 1.5}
            rx={(pillHeight - 1.5) / 2}
            fill="none"
            stroke="url(#vayliIslandAnimBorder)"
            strokeWidth={Math.max(1.25, settings.outlineWidth)}
            strokeOpacity={borderIntensity}
          />
        </svg>
      )}

      <div
        className={`vayli-morph relative z-10 flex items-center justify-between px-[18px] overflow-hidden ${!isNotch ? themeSpec.extraClass || "" : ""}`}
        style={
          isNotch
            ? {
                width: pillWidth,
                height: pillHeight,
                color: themeSpec.textPrimary,
              }
            : {
                width: pillWidth,
                height: pillHeight,
                borderRadius: "999px",
                background: themeSpec.shellBg,
                border: showAnimatedBorder ? "none" : borderStyle,
                boxShadow:
                  settings.shadowLevel === "none"
                    ? "none"
                    : themeSpec.shellShadow,
                color: themeSpec.textPrimary,
              }
        }
      >
        {/* 1. Temporary Live Activity Toast */}
        {toast ? (
          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {toast.kind === "volume" ? (
                toast.muted ? (
                  <VolumeX className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                ) : (
                  <Volume2
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: themeSpec.accent }}
                  />
                )
              ) : toast.kind === "clipboard" ? (
                <ClipboardCheck
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: themeSpec.accent }}
                />
              ) : toast.kind === "drop" ? (
                <UploadCloud className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              ) : toast.kind === "greeting" ? (
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              ) : (
                <Bell
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: themeSpec.accent }}
                />
              )}
              <div className="min-w-0 leading-tight">
                <div className="text-[11px] font-semibold truncate">
                  {toast.title}
                </div>
                {toast.subtitle && (
                  <div
                    className="text-[9.5px] truncate"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {toast.subtitle}
                  </div>
                )}
              </div>
            </div>
            {toast.kind === "volume" && typeof toast.percent === "number" && (
              <div className="w-18 h-1.5 rounded-full bg-white/15 overflow-hidden shrink-0">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${toast.muted ? 0 : Math.min(100, toast.percent)}%`,
                    background: toast.muted ? "#f43f5e" : themeSpec.accent,
                  }}
                />
              </div>
            )}
          </div>
        ) : isPlaying ? (
          /* 2. Now Playing Live Activity */
          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {media.artUrl ? (
                <img
                  src={media.artUrl}
                  alt=""
                  className="w-5 h-5 rounded-md object-cover shrink-0"
                />
              ) : (
                <Disc3
                  className="w-4 h-4 shrink-0"
                  style={{ color: themeSpec.accent }}
                />
              )}
              <div className="min-w-0 leading-tight">
                <div className="text-[11px] font-semibold truncate max-w-[140px]">
                  {media.title || "Now Playing"}
                </div>
                <div
                  className="text-[9px] truncate max-w-[140px]"
                  style={{ color: themeSpec.textSecondary }}
                >
                  {media.artist || media.playerName}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {showTimer && activeRunningTimer && (
                <span className="text-[10px] font-mono font-semibold text-amber-300">
                  {formatClockSecs(activeRunningTimer.remainingSecs)}
                </span>
              )}
              <div className="flex items-end gap-[2px] h-3">
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className={
                      media.status === "Playing"
                        ? "vayli-eq-bar w-[2px] h-full rounded-full"
                        : "w-[2px] h-1 rounded-full opacity-50"
                    }
                    style={{
                      background: themeSpec.accent,
                      animationDelay: `${bar * 140}ms`,
                    }}
                  />
                ))}
              </div>
            </div>
            {media.lengthSecs > 0 && (
              <div className="absolute bottom-0 left-3 right-3 h-[2px] bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${progressPct}%`,
                    background: themeSpec.accent,
                  }}
                />
              </div>
            )}
          </div>
        ) : showTimer && activeRunningTimer ? (
          /* 3. Active Timer Live Activity */
          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <TimerIcon
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: themeSpec.accent }}
              />
              <span className="text-[11px] font-medium truncate">
                {activeRunningTimer.label}
              </span>
            </div>
            <span className="text-[11.5px] font-mono font-bold tabular-nums text-amber-300">
              {formatClockSecs(activeRunningTimer.remainingSecs)}
            </span>
          </div>
        ) : pinnedMessage.enabled && pinnedMessage.text.trim() ? (
          /* 4. Custom Pinned Message */
          <div className="w-full flex items-center gap-2 overflow-hidden">
            <span className="text-xs shrink-0">{pinnedMessage.emoji}</span>
            {pinnedMessage.marquee ? (
              <div className="overflow-hidden flex-1">
                <div className="vayli-marquee-track text-[11px] font-medium gap-8">
                  <span>{pinnedMessage.text}</span>
                  <span>{pinnedMessage.text}</span>
                </div>
              </div>
            ) : (
              <span className="text-[11px] font-medium truncate">
                {pinnedMessage.text}
              </span>
            )}
          </div>
        ) : (
          /* 5. Real Vayli v1.1.101 Resting Bar: Left Time+Date, Optional Center Eyes/Pet, Right Battery */
          <div
            className={`w-full flex items-center gap-2 ${
              settings.restingLayout === "center"
                ? "justify-center"
                : "justify-between"
            }`}
          >
            {/* Left: Time + Optional Date */}
            <div className="flex items-center gap-2 min-w-0">
              {settings.clockStyle === "analog" ? (
                <MiniAnalogClock now={now} color={themeSpec.textPrimary} />
              ) : (
                <span className="text-[13px] font-semibold tabular-nums">
                  {formatTimeBySetting(now, settings.timeFormat)}
                </span>
              )}
              {settings.showDate && settings.notchVisibility !== "minimal" && (
                <span
                  className="text-[11.5px] truncate"
                  style={{ color: themeSpec.textSecondary }}
                >
                  {formatShortDate(now)}
                </span>
              )}
            </div>

            {/* Optional Center Eyes / Pet */}
            {settings.eyesEnabled && (
              <div className="scale-[0.82] shrink-0">
                <NotchEyes
                  style={settings.eyeStyle}
                  accent={themeSpec.accent}
                  isLight={themeSpec.isLight}
                  monitor={activeMon}
                  hovered={hovered}
                />
              </div>
            )}
            {!settings.eyesEnabled && settings.petEnabled && (
              <span className="text-xs select-none" title="Vayli Pet">
                {hovered ? "😺" : "🐱"}
              </span>
            )}

            {/* Right: Optional Bluetooth + Battery */}
            <div className="flex items-center gap-1.5 shrink-0">
              {settings.showBluetooth && (
                <Bluetooth
                  className="w-3 h-3 opacity-65"
                  style={{ color: themeSpec.accent }}
                />
              )}
              {settings.showBattery && batteryPct !== null && (
                <MiniBatteryGlyph
                  percent={batteryPct}
                  charging={batteryCharging}
                  showPercent={false}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
