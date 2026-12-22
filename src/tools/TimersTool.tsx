import React, { useEffect, useState } from "react";
import {
  Droplet,
  Flag,
  Hourglass,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Settings,
  Timer as TimerIcon,
  Trash2,
  AlarmClock,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import { PillButton, ThemedInput } from "../components/ui";

function fmt(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0)
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// Minimalist glass-cup SVG matching Real Vayli frame_004
const WaterGlassGlyph: React.FC<{ filled: boolean; emptyStroke: string }> = ({
  filled,
  emptyStroke,
}) => (
  <svg width="24" height="30" viewBox="0 0 18 22" className="shrink-0">
    <path
      d="M2.5 2.5H15.5L13.8 19.2C13.7 20 13 20.5 12.2 20.5H5.8C5 20.5 4.3 20 4.2 19.2L2.5 2.5Z"
      fill={filled ? "rgba(56,189,248,0.28)" : "none"}
      stroke={filled ? "#38bdf8" : emptyStroke}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    {filled && (
      <path
        d="M4.2 10H13.8L13 18.8C12.95 19.2 12.6 19.5 12.2 19.5H5.8C5.4 19.5 5.05 19.2 5 18.8L4.2 10Z"
        fill="#38bdf8"
        fillOpacity="0.6"
      />
    )}
  </svg>
);

export const TimersTool: React.FC = () => {
  const {
    timers,
    setTimers,
    pomodoroCycle,
    pomodoroCompletedToday,
    water,
    addWaterGlass,
    setWaterGlasses,
    themeSpec,
  } = useVayli();

  const [mode, setMode] = useState<"focus" | "timers" | "stopwatch" | "water">(
    "focus"
  );
  const [newLabel, setNewLabel] = useState("");
  const [newMins, setNewMins] = useState("10");

  // Stopwatch state
  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);

  useEffect(() => {
    if (!swRunning) return;
    const start = Date.now() - swMs;
    const id = window.setInterval(() => setSwMs(Date.now() - start), 50);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const pomo = timers.find((t) => t.kind === "pomodoro") || timers[0];

  const toggleTimer = (id: string) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id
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

  const resetTimer = (id: string) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, running: false, remainingSecs: t.totalSecs } : t
      )
    );
  };

  const switchFocusBreak = (id: string) => {
    setTimers((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nextIsBreak = t.label === "Focus";
        const secs = nextIsBreak ? 5 * 60 : 25 * 60;
        return {
          ...t,
          label: nextIsBreak ? "Break" : "Focus",
          totalSecs: secs,
          remainingSecs: secs,
          running: false,
        };
      })
    );
  };

  const addCountdown = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(1, Number(newMins) || 5);
    setTimers((prev) => [
      ...prev,
      {
        id: `cd-${Date.now()}`,
        label: newLabel.trim() || `${mins}m Timer`,
        totalSecs: mins * 60,
        remainingSecs: mins * 60,
        running: true,
        kind: "countdown",
      },
    ]);
    setNewLabel("");
  };

  const pct = pomo
    ? ((pomo.totalSecs - pomo.remainingSecs) / Math.max(1, pomo.totalSecs)) *
      100
    : 0;
  const isBreakPhase = pomo?.label.toLowerCase().includes("break") ?? false;
  const pomoPhaseTitle = isBreakPhase ? "Break" : "Focus";
  const ringSize = 164;
  const r = 78;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (pct / 100) * c;

  const waterPct = Math.min(
    100,
    (water.glasses / Math.max(1, water.goal)) * 100
  );
  const waterDashOffset = c - (waterPct / 100) * c;

  const swSec = Math.floor(swMs / 1000);
  const swCs = Math.floor((swMs % 1000) / 10);

  // Keep active controls high-contrast on both dark and light (Silver) themes.
  const ringPrimary = themeSpec.isLight ? themeSpec.accent : "#ffffff";
  const ringTrack = themeSpec.isLight
    ? "rgba(15,23,42,0.12)"
    : "rgba(255,255,255,0.12)";
  const glassEmptyStroke = themeSpec.isLight
    ? "rgba(15,23,42,0.42)"
    : "rgba(255,255,255,0.42)";

  // Exact Real Vayli frame_004 & frame_033: Left vertical 4-icon rail + prominent rings & controls
  return (
    <div className="flex items-stretch min-h-[190px] h-full gap-4">
      {/* Left Vertical 4-Icon Sub-Mode Rail */}
      <div className="flex flex-col items-center justify-center gap-[9px] pr-3.5 border-r border-current/10 shrink-0">
        {(
          [
            ["focus", "Pomodoro Focus", TimerIcon],
            ["timers", "Countdowns", Hourglass],
            ["stopwatch", "Stopwatch", AlarmClock],
            ["water", "Water Tracker", Droplet],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = mode === id;
          return (
            <button
              key={id}
              onClick={() => setMode(id)}
              title={label}
              className="size-[34px] rounded-xl flex items-center justify-center transition-all cursor-pointer hover:bg-white/10"
              style={{
                backgroundColor: active
                  ? themeSpec.isLight
                    ? "#0f172a"
                    : "rgba(255,255,255,0.14)"
                  : "transparent",
                color: active ? "#ffffff" : themeSpec.textSecondary,
              }}
            >
              <Icon className="size-5 stroke-[1.7]" />
            </button>
          );
        })}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex items-center">
        {/* Focus Mode (Matches Real Vayli frame_033) */}
        {mode === "focus" && pomo && (
          <div className="w-full flex items-center justify-center gap-5">
            <div
              className="relative shrink-0 flex items-center justify-center"
              style={{ width: ringSize, height: ringSize }}
            >
              <svg width={ringSize} height={ringSize} className="-rotate-90">
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={r}
                  fill="none"
                  stroke={ringTrack}
                  strokeWidth="6"
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={r}
                  fill="none"
                  stroke={ringPrimary}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={dashOffset}
                  opacity={pct > 0 ? 1 : 0}
                  style={{
                    transition:
                      "stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[30px] font-semibold tracking-tight tabular-nums leading-none">
                  {fmt(pomo.remainingSecs)}
                </span>
                <span
                  className="text-[14px] mt-1.5"
                  style={{ color: themeSpec.textSecondary }}
                >
                  {pomoPhaseTitle}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <div className="text-[16px] font-medium leading-tight">
                  {pomoPhaseTitle} {pomodoroCycle} of 4
                </div>
                {/* 4 Cycle Dots matching frame_033 */}
                <div className="flex items-center gap-2.5 mt-1.5">
                  {[1, 2, 3, 4].map((n) => (
                    <span
                      key={n}
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor:
                          n === pomodoroCycle
                            ? ringPrimary
                            : themeSpec.isLight
                              ? "rgba(15,23,42,0.22)"
                              : "rgba(255,255,255,0.22)",
                      }}
                    />
                  ))}
                </div>
                <div
                  className="text-[14px] mt-1.5"
                  style={{ color: themeSpec.textSecondary }}
                >
                  {!isBreakPhase
                    ? "Break 05:00 next"
                    : "Focus 25:00 next"}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => resetTimer(pomo.id)}
                  className="size-[34px] rounded-full flex items-center justify-center hover:opacity-85 cursor-pointer"
                  style={{
                    backgroundColor: themeSpec.isLight
                      ? "rgba(15,23,42,0.08)"
                      : "#161618",
                    color: themeSpec.textSecondary,
                  }}
                  title="Reset"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => toggleTimer(pomo.id)}
                  className="size-12 rounded-full flex items-center justify-center transition-transform hover:scale-[1.06] cursor-pointer shadow"
                  style={{
                    backgroundColor: themeSpec.isLight ? "#0f172a" : "#ffffff",
                    color: themeSpec.isLight ? "#ffffff" : "#000000",
                  }}
                  title={pomo.running ? "Pause" : "Start"}
                >
                  {pomo.running ? (
                    <Pause className="w-5 h-5" />
                  ) : (
                    <Play className="w-5 h-5 ml-0.5" />
                  )}
                </button>
                <button
                  onClick={() => switchFocusBreak(pomo.id)}
                  className="size-[34px] rounded-full flex items-center justify-center hover:opacity-85 cursor-pointer"
                  style={{
                    backgroundColor: themeSpec.isLight
                      ? "rgba(15,23,42,0.08)"
                      : "#161618",
                    color: themeSpec.textSecondary,
                  }}
                  title="Skip to Break / Focus"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  onClick={() => api.openSettingsWindow("live-activities")}
                  title="Timer activity settings"
                  className="size-[34px] rounded-full grid place-items-center bg-current/10 hover:bg-current/20 cursor-pointer"
                >
                  <Settings className="size-5 stroke-[1.5]" />
                </button>
              </div>

              <div
                className="text-[14px] tabular-nums"
                style={{ color: themeSpec.textSecondary }}
              >
                {pomodoroCompletedToday} completed today
              </div>
            </div>
          </div>
        )}

        {/* Water Mode (Matches Real Vayli frame_004) */}
        {mode === "water" && (
          <div className="w-full flex items-center justify-center gap-5">
            <div
              className="relative shrink-0 flex items-center justify-center"
              style={{ width: ringSize, height: ringSize }}
            >
              <svg width={ringSize} height={ringSize} className="-rotate-90">
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={r}
                  fill="none"
                  stroke={ringTrack}
                  strokeWidth="6"
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={r}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={waterDashOffset}
                  style={{
                    transition:
                      "stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[30px] font-bold tracking-tight tabular-nums leading-none">
                  {water.glasses} / {water.goal}
                </span>
                <span
                  className="text-[14px] mt-1.5"
                  style={{ color: themeSpec.textSecondary }}
                >
                  glasses today
                </span>
              </div>
            </div>

            <div className="w-[292px] min-w-0 space-y-2.5">
              {/* 8 glass-cup icons inside dark tiles in ONE horizontal row */}
              <div className="flex items-center justify-between gap-1">
                {Array.from({ length: water.goal }).map((_, idx) => {
                  const filled = idx < water.glasses;
                  return (
                    <button
                      key={idx}
                      onClick={() =>
                        setWaterGlasses(
                          filled && idx + 1 === water.glasses ? idx : idx + 1
                        )
                      }
                      className="flex-1 min-w-0 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer hover:scale-[1.06]"
                      style={{
                        backgroundColor: filled
                          ? "rgba(56,189,248,0.16)"
                          : themeSpec.isLight
                            ? "rgba(15,23,42,0.06)"
                            : "#121215",
                        borderColor: filled
                          ? "rgba(56,189,248,0.55)"
                          : themeSpec.isLight
                            ? "rgba(15,23,42,0.12)"
                            : "rgba(255,255,255,0.08)",
                      }}
                      title={`Glass ${idx + 1}`}
                    >
                      <WaterGlassGlyph
                        filled={filled}
                        emptyStroke={glassEmptyStroke}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setWaterGlasses(Math.max(0, water.glasses - 1))}
                  className="w-8 h-8 rounded-full flex items-center justify-center border hover:opacity-85 cursor-pointer"
                  style={{
                    backgroundColor: themeSpec.isLight
                      ? "rgba(15,23,42,0.08)"
                      : "#18181b",
                    borderColor: themeSpec.isLight
                      ? "rgba(15,23,42,0.12)"
                      : "rgba(255,255,255,0.10)",
                    color: themeSpec.textSecondary,
                  }}
                  title="Remove 1 glass"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={addWaterGlass}
                  className="size-12 rounded-full flex items-center justify-center transition-transform hover:scale-[1.08] cursor-pointer shadow"
                  style={{
                    backgroundColor: themeSpec.isLight ? "#0f172a" : "#ffffff",
                    color: themeSpec.isLight ? "#ffffff" : "#000000",
                  }}
                  title="Add 1 glass"
                >
                  <Plus className="w-5 h-5" />
                </button>
                <button
                  onClick={() => api.openSettingsWindow("live-activities")}
                  title="Water reminder settings"
                  className="size-[34px] rounded-full grid place-items-center bg-current/10 hover:bg-current/20 cursor-pointer"
                >
                  <Settings className="size-5 stroke-[1.5]" />
                </button>
                <span
                  className="text-[14px] tabular-nums ml-1"
                  style={{ color: themeSpec.textSecondary }}
                >
                  Next in {water.nextReminderMins} min
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Multi-Countdowns */}
        {mode === "timers" && (
          <div className="w-full h-full flex flex-col gap-2.5">
            <form onSubmit={addCountdown} className="flex items-center gap-2">
              <ThemedInput
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Timer label..."
                className="flex-1 py-1.5 text-xs"
              />
              <ThemedInput
                type="number"
                min={1}
                max={600}
                value={newMins}
                onChange={(e) => setNewMins(e.target.value)}
                className="w-18 py-1.5 text-xs"
              />
              <span className="text-xs opacity-60">min</span>
              <PillButton active type="submit" className="py-1.5 text-xs">
                <Plus className="w-3.5 h-3.5" /> Add
              </PillButton>
            </form>

            <div className="flex-1 overflow-y-auto vayli-scroll grid grid-cols-2 gap-2">
              {timers.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: themeSpec.cardBg,
                    borderColor: themeSpec.cardBorder,
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] opacity-70 truncate">
                      {t.label}
                    </div>
                    <div className="text-base font-mono font-semibold tabular-nums">
                      {fmt(t.remainingSecs)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => toggleTimer(t.id)}
                      className="w-7 h-7 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 cursor-pointer"
                    >
                      {t.running ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {t.kind !== "pomodoro" && (
                      <button
                        onClick={() =>
                          setTimers((prev) => prev.filter((x) => x.id !== t.id))
                        }
                        className="p-1 text-rose-400 hover:bg-rose-500/20 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stopwatch */}
        {mode === "stopwatch" && (
          <div className="w-full h-full grid grid-cols-12 gap-4 items-center">
            <div className="col-span-7 flex flex-col items-center gap-3">
              <div className="text-4xl font-mono font-semibold tabular-nums leading-none">
                {fmt(swSec)}
                <span className="text-base opacity-50">
                  .{String(swCs).padStart(2, "0")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <PillButton
                  active
                  onClick={() => setSwRunning(!swRunning)}
                  className="py-1.5 text-xs"
                >
                  {swRunning ? "Pause" : "Start"}
                </PillButton>
                <PillButton
                  disabled={!swRunning}
                  onClick={() => setLaps((prev) => [swMs, ...prev])}
                  className="py-1.5 text-xs"
                >
                  <Flag className="w-3.5 h-3.5" /> Lap
                </PillButton>
                <PillButton
                  onClick={() => {
                    setSwRunning(false);
                    setSwMs(0);
                    setLaps([]);
                  }}
                  className="py-1.5 text-xs"
                >
                  Reset
                </PillButton>
              </div>
            </div>

            <div className="col-span-5 h-full border-l border-white/[0.08] pl-3.5 overflow-y-auto vayli-scroll space-y-1.5 text-xs font-mono tabular-nums">
              <div className="text-[10px] uppercase tracking-wider opacity-50 mb-1">
                Laps
              </div>
              {laps.length === 0 ? (
                <div className="opacity-45 text-xs">No laps yet</div>
              ) : (
                laps.map((l, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span className="opacity-50">#{laps.length - idx}</span>
                    <span>
                      {fmt(Math.floor(l / 1000))}.
                      {String(Math.floor((l % 1000) / 10)).padStart(2, "0")}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
