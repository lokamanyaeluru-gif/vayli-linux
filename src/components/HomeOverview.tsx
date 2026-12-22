import React from "react";
import { ChartNoAxesColumnDecreasing, Pause, Play, Settings, Timer } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { tr } from "../lib/i18n";
import { AppBadge, appLabel } from "./AppBadge";
import { Card } from "./ui";

function fmtDurShort(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${secs}s`;
}

function fmtClock(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const RealVayliRing: React.FC<{
  pct: number;
  label: string;
  stroke: string;
  track: string;
  size?: number;
}> = ({ pct, label, stroke, track, size = 52 }) => {
  const strokeW = 4.8;
  const r = (size - strokeW - 1) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative aspect-square" style={{ width: `min(31cqw, ${size}px)` }}>
        <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={track}
            strokeWidth={strokeW}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            opacity={clamped > 0 ? 1 : 0}
            style={{
              transition:
                "stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-[clamp(10px,8cqw,13px)] font-semibold tabular-nums">
          {Math.round(clamped)}%
        </div>
      </div>
      <span className="text-[13px] opacity-65">
        {label}
      </span>
    </div>
  );
};

export const HomeOverview: React.FC = () => {
  const {
    settings,
    themeSpec,
    systemStats,
    screenTime,
    activeRunningTimer,
    timers,
    setTimers,
    setActiveTab,
  } = useVayli();

  const todaySecs = screenTime?.today?.totalSecs ?? 0;
  const topAppEntry = screenTime?.today?.apps
    ? Object.entries(screenTime.today.apps).sort((a, b) => b[1] - a[1])[0]
    : null;

  // 7-day mini vertical bar chart (matching Real Vayli frame_002)
  const history = (screenTime?.history || [])
    .filter((day) => day.date !== screenTime?.today?.date)
    .slice(0, 6)
    .reverse();
  const barSeries: number[] = [];
  while (barSeries.length + history.length < 6) {
    barSeries.push(0);
  }
  history.forEach((d) => barSeries.push(d.totalSecs));
  barSeries.push(todaySecs);
  const maxBar = Math.max(...barSeries, 60);

  const primaryTimer = activeRunningTimer || timers[0];
  const isMono = settings.theme === "pure-black";
  const ringStroke = (col: string) => (isMono ? "#ffffff" : col);
  const ringTrack = themeSpec.isLight
    ? "rgba(15,23,42,0.12)"
    : "rgba(255,255,255,0.10)";
  const barInactive = themeSpec.isLight
    ? "rgba(15,23,42,0.14)"
    : "rgba(255,255,255,0.16)";

  const toggleFocus = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!primaryTimer) return;
    setTimers((prev) =>
      prev.map((t) =>
        t.id === primaryTimer.id
          ? {
              ...t,
              running: !t.running,
              remainingSecs:
                t.remainingSecs === 0 ? t.totalSecs : t.remainingSecs,
            }
          : t
      )
    );
  };

  const showScreenTime = settings.homeWidgets.screenTime !== false;
  const showSystem = settings.homeWidgets.system !== false;
  const showFocus = settings.homeWidgets.focus !== false;
  const visibleCount =
    (showScreenTime ? 1 : 0) + (showSystem ? 1 : 0) + (showFocus ? 1 : 0);
  const gridCols =
    visibleCount <= 1
      ? "grid-cols-1"
      : visibleCount === 2
        ? "grid-cols-2"
        : "grid-cols-3";

  if (visibleCount === 0) {
    return (
      <div className="h-[196px] flex items-center justify-center text-xs opacity-65">
        Enable Home widgets in Settings → Modules
      </div>
    );
  }

  return (
    <div className={`grid ${gridCols} gap-[10px] h-full min-h-[190px] items-stretch`}>
      {/* Card 1: SCREEN TIME (Matches Real Vayli frame_002) */}
      {showScreenTime && (
      <Card
        onClick={() => setActiveTab("screen-time")}
        className="flex flex-col justify-between !p-[14px] !rounded-[17px] h-full min-w-0 [container-type:inline-size]"
      >
        <div
          className="flex items-center gap-2.5 text-[13px] font-semibold uppercase tracking-[0.05em]"
          style={{ color: themeSpec.textSecondary }}
        >
          <ChartNoAxesColumnDecreasing className="w-4 h-4 opacity-75 stroke-[1.6]" />
          {tr(settings.language, "home.screenTime", "SCREEN TIME")}
        </div>

        <div className="my-auto pt-3">
          <div className="text-[clamp(24px,22cqw,37px)] font-bold tracking-tight tabular-nums leading-none">
            {fmtDurShort(todaySecs)}
          </div>
          <div
            className="text-[15px] truncate mt-1 flex items-center gap-1.5"
            style={{ color: themeSpec.textSecondary }}
          >
            {topAppEntry ? (
              <>
                <AppBadge app={topAppEntry[0]} small />
                <span className="truncate">
                  {appLabel(topAppEntry[0])} · {fmtDurShort(topAppEntry[1])}
                </span>
              </>
            ) : (
              tr(settings.language, "home.noActivity", "No activity yet")
            )}
          </div>
        </div>

        {/* 7-slot mini bar chart matching frame_002: flat dashes + crisp slim white bar */}
        <div className="flex items-end justify-between gap-3 h-8 mb-5">
          {barSeries.map((secs, idx) => {
            const isToday = idx === barSeries.length - 1;
            const hasVal = secs > 0 && !isToday;
            const hPx = isToday
              ? Math.max(4, Math.round((secs / maxBar) * 30))
              : hasVal
                ? Math.max(6, Math.round((secs / maxBar) * 30))
                : 3.5;
            return (
              <div
                key={idx}
                className="flex-1 flex items-end justify-center h-full"
              >
                <div
                  className="transition-all duration-500"
                  style={{
                    width: "100%",
                    maxWidth: 12,
                    height: `${hPx}px`,
                    borderRadius: isToday ? "4px" : "999px",
                    backgroundColor: isToday
                      ? isMono
                        ? "#ffffff"
                        : themeSpec.accent
                      : barInactive,
                  }}
                />
              </div>
            );
          })}
        </div>
      </Card>
      )}

      {/* Card 2: SYSTEM (Matches Real Vayli frame_002: 3 prominent rings) */}
      {showSystem && (
      <Card
        onClick={() => setActiveTab("system-monitor")}
        className="flex flex-col justify-between !p-[14px] !rounded-[17px] h-full min-w-0 [container-type:inline-size]"
      >
        <div
          className="flex items-center gap-2.5 text-[13px] font-semibold uppercase tracking-[0.05em]"
          style={{ color: themeSpec.textSecondary }}
        >
          <Settings className="w-4 h-4 opacity-75 stroke-[1.6]" />
          {tr(settings.language, "home.system", "SYSTEM")}
        </div>

        <div className="flex items-center justify-between gap-1 my-auto pt-4">
          <RealVayliRing
            pct={systemStats?.cpuUsagePct ?? 0}
            label="CPU"
            stroke={ringStroke("#38bdf8")}
            track={ringTrack}
          />
          <RealVayliRing
            pct={systemStats?.ramPct ?? 0}
            label="RAM"
            stroke={ringStroke("#a78bfa")}
            track={ringTrack}
          />
          <RealVayliRing
            pct={systemStats?.diskPct ?? 0}
            label="DISK"
            stroke={ringStroke("#34d399")}
            track={ringTrack}
          />
        </div>

        <div className="h-1" />
      </Card>
      )}

      {/* Card 3: FOCUS (Matches Real Vayli frame_002: timer and circular play button) */}
      {showFocus && (
      <Card
        onClick={() => setActiveTab("timers")}
        className="flex flex-col justify-between !p-[14px] !rounded-[17px] h-full min-w-0 [container-type:inline-size]"
      >
        <div
          className="flex items-center gap-2.5 text-[13px] font-semibold uppercase tracking-[0.05em]"
          style={{ color: themeSpec.textSecondary }}
        >
          <Timer className="w-4 h-4 opacity-75 stroke-[1.6]" />
          {tr(settings.language, "home.focus", "FOCUS")}
        </div>

        <div className="flex items-center justify-between gap-2 my-auto pt-4">
          <div>
            <div className="text-[clamp(23px,22cqw,36px)] font-semibold tracking-[-0.02em] tabular-nums leading-none">
              {primaryTimer ? fmtClock(primaryTimer.remainingSecs) : "25:00"}
            </div>
            <div
              className="text-[16px] mt-1"
              style={{
                color: primaryTimer?.running
                  ? themeSpec.isLight
                    ? "#15803d"
                    : "#4ade80"
                  : themeSpec.textSecondary,
              }}
            >
              {primaryTimer?.running
                ? tr(settings.language, "home.focusing", "Focusing")
                : tr(settings.language, "home.ready", "Ready")}
            </div>
          </div>

          <button
            onClick={toggleFocus}
            className="size-[min(32cqw,53px)] rounded-full flex items-center justify-center shrink-0 transition-all hover:scale-[1.07] cursor-pointer"
            style={{
              backgroundColor: primaryTimer?.running
                ? themeSpec.isLight
                  ? "#0f172a"
                  : "#ffffff"
                : themeSpec.isLight
                  ? "rgba(15,23,42,0.10)"
                  : "#282828",
              color: primaryTimer?.running
                ? themeSpec.isLight
                  ? "#ffffff"
                  : "#000000"
                : themeSpec.textPrimary,
            }}
            title={primaryTimer?.running ? "Pause Focus" : "Start Focus"}
          >
            {primaryTimer?.running ? (
              <Pause className="w-[18px] h-[18px] fill-current" />
            ) : (
              <Play className="w-[18px] h-[18px] ml-0.5 fill-current" />
            )}
          </button>
        </div>

        <div className="h-1" />
      </Card>
      )}
    </div>
  );
};
