import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BatteryMedium,
  Gauge,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import type { AudioSink } from "../types/vayli";
import { ThemedSelect } from "../components/ui";

function fmtNet(kbps: number): string {
  if (kbps >= 1024) return `${(kbps / 1024).toFixed(1)} MB/s`;
  if (kbps < 1) return `${Math.round(kbps * 1024)} B/s`;
  return `${kbps.toFixed(0)} KB/s`;
}

function fmtMins(mins?: number | null): string {
  if (!mins || mins <= 0) return "Plugged in";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

const MiniSparkline: React.FC<{
  points: number[];
  color?: string;
  track?: string;
  idKey?: string;
}> = ({
  points,
  color = "#e4e4e7",
  track = "rgba(255,255,255,0.12)",
  idKey = "sp",
}) => {
  const w = 78;
  const h = 22;
  const list = points.length >= 2 ? points : [points[0] ?? 0, points[0] ?? 0];
  const max = Math.max(100, ...list);
  const pts = list.map((v, i) => {
    const x = (i / Math.max(1, list.length - 1)) * w;
    const y = h - 2.5 - (Math.max(0, v) / max) * (h - 5);
    return [x, y] as const;
  });
  const coords = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `0,${h - 1.5} ${coords} ${w},${h - 1.5}`;
  const gradId = `spark-${idKey}`;
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <line
        x1="0"
        y1={h - 1.5}
        x2={w}
        y2={h - 1.5}
        stroke={track}
        strokeWidth="1"
      />
      <polygon points={area} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
};

export const SystemMonitorTool: React.FC = () => {
  const { systemStats, volume, themeSpec } = useVayli();
  const [sinks, setSinks] = useState<AudioSink[]>([]);
  const [cpuHist, setCpuHist] = useState<number[]>([]);
  const [ramHist, setRamHist] = useState<number[]>([]);
  const [diskHist, setDiskHist] = useState<number[]>([]);

  useEffect(() => {
    api.listAudioSinks().then(setSinks);
  }, []);

  useEffect(() => {
    if (!systemStats) return;
    setCpuHist((p) => [...p.slice(-17), systemStats.cpuUsagePct]);
    setRamHist((p) => [...p.slice(-17), systemStats.ramPct]);
    setDiskHist((p) => [...p.slice(-17), systemStats.diskPct]);
  }, [systemStats]);

  if (!systemStats) {
    return (
      <div className="h-[196px] flex items-center justify-center text-sm opacity-60">
        Sampling Linux hardware telemetry...
      </div>
    );
  }

  const bat = systemStats.battery;
  const net = systemStats.network;
  const activeSink =
    sinks.find((s) => s.isDefault)?.name || sinks[0]?.name || "";
  const volPct = volume.muted ? 0 : volume.percent;
  const primaryInk = themeSpec.isLight ? themeSpec.accent : "#ffffff";
  const trackInk = themeSpec.isLight
    ? "rgba(15,23,42,0.13)"
    : "rgba(255,255,255,0.12)";

  // Exact Real Vayli frame_003: Flat pure-black 2x2 grid separated ONLY by hairline dividers
  return (
    <div className="h-full min-h-[198px] grid grid-rows-2">
      {/* Top Row: Battery | Network */}
      <div className="grid grid-cols-2 border-b border-current/5">
        {/* Battery */}
        <div className="space-y-2.5 pr-4 border-r border-current/5">
          <div
            className="flex items-center justify-between text-[14px] font-medium"
            style={{ color: themeSpec.textSecondary }}
          >
            <span className="inline-flex items-center gap-1.5">
              <BatteryMedium className="w-3.5 h-3.5 opacity-75" /> Battery
            </span>
            {bat.healthPct && (
              <span className="tabular-nums">Health {bat.healthPct}%</span>
            )}
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-[30px] font-semibold tracking-tight tabular-nums leading-none">
              {bat.present ? `${bat.percent}%` : "AC"}
            </span>
            <span
              className="text-[15px] tabular-nums"
              style={{ color: themeSpec.textSecondary }}
            >
              {bat.present ? fmtMins(bat.timeRemainingMins) : "Connected"}
            </span>
          </div>
          {/* Prominent white rounded battery bar matching frame_003 */}
          <div
            className="h-2 rounded-full overflow-hidden"
            style={{ backgroundColor: trackInk }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${bat.present ? Math.max(4, bat.percent) : 100}%`,
                backgroundColor:
                  bat.present && bat.percent <= 20 ? "#f87171" : primaryInk,
              }}
            />
          </div>
        </div>

        {/* Network */}
        <div className="space-y-2 pl-4 min-w-0">
          <div
            className="flex items-center justify-between text-[14px] font-medium"
            style={{ color: themeSpec.textSecondary }}
          >
            <span className="inline-flex items-center gap-1.5">
              {net.connected ? (
                <Wifi className="w-3.5 h-3.5 opacity-75" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-rose-400" />
              )}
              Network
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[28px] font-semibold truncate leading-tight tracking-tight">
              {net.connected ? net.ssid || net.kind : "Disconnected"}
            </span>
            {net.connected && (
              <span className="text-sm shrink-0" style={{ color: themeSpec.textSecondary }}>
                {net.kind.toLowerCase() === "wifi" ? "Wi-Fi" : net.kind} · {net.signalPct}%
              </span>
            )}
          </div>
          <div
            className="grid grid-cols-2 gap-3 text-[14px] tabular-nums"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-0.5 shrink-0">
                <ArrowDown className="w-4 h-4" />
                {fmtNet(systemStats.netDownKbps)}
              </span>
              <span
                className="h-[1.5px] flex-1 rounded-full self-end mb-1"
                style={{ backgroundColor: primaryInk }}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-0.5 shrink-0">
                <ArrowUp className="w-4 h-4" />
                {fmtNet(systemStats.netUpKbps)}
              </span>
              <span
                className="h-[1.5px] flex-1 rounded-full self-end mb-1"
                style={{ backgroundColor: primaryInk }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Performance | Volume */}
      <div className="grid grid-cols-2 pt-1">
        {/* Performance */}
        <div className="space-y-2.5 pr-4 border-r border-current/5">
          <div
            className="flex items-center justify-between text-[14px] font-medium"
            style={{ color: themeSpec.textSecondary }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 opacity-75" /> Performance
            </span>
            {systemStats.gpu && (
              <span className="tabular-nums">
                GPU {Math.round(systemStats.gpu.utilizationPct)}%
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              {
                label: "CPU",
                val: Math.round(systemStats.cpuUsagePct),
                hist: cpuHist,
              },
              {
                label: "RAM",
                val: Math.round(systemStats.ramPct),
                hist: ramHist,
              },
              {
                label: "Disk",
                val: Math.round(systemStats.diskPct),
                hist: diskHist,
              },
            ].map((m) => (
              <div key={m.label} className="space-y-1 min-w-0">
                <div className="flex items-baseline gap-1 tabular-nums leading-none">
                  <span className="text-[19px] font-semibold">{m.val}%</span>
                  <span
                    className="text-[14px]"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {m.label}
                  </span>
                </div>
                <MiniSparkline
                  idKey={m.label}
                  points={m.hist}
                  color={themeSpec.isLight ? themeSpec.accent : "#ffffff"}
                  track={
                    themeSpec.isLight
                      ? "rgba(15,23,42,0.12)"
                      : "rgba(255,255,255,0.12)"
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* Volume */}
        <div className="space-y-2 pl-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 text-[14px] shrink-0"
              style={{ color: themeSpec.textSecondary }}
            >
              <Volume2 className="w-3.5 h-3.5 opacity-75" /> Volume
            </span>
            <ThemedSelect
              variant="ghost"
              value={activeSink}
              onChange={async (val) => {
                if (!val) return;
                try {
                  await api.setDefaultAudioSink(val);
                } finally {
                  setSinks(await api.listAudioSinks());
                }
              }}
              options={
                sinks.length > 0
                  ? sinks.map((s) => ({ value: s.name, label: s.description }))
                  : [{ value: "", label: "PipeWire Default" }]
              }
              className="flex-1 min-w-0"
            />
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[19px] font-semibold tabular-nums w-11 shrink-0">
              {volPct}%
            </span>
            {/* Custom crisp white slider bar with circular thumb matching frame_003 */}
            <div className="relative flex-1 h-5 flex items-center">
              <div
                className="w-full h-2 rounded-full overflow-hidden pointer-events-none"
                style={{ backgroundColor: trackInk }}
              >
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{
                    width: `${volPct}%`,
                    backgroundColor: primaryInk,
                  }}
                />
              </div>
              <div
                className="absolute w-[21px] h-[21px] rounded-full shadow pointer-events-none transition-all duration-100"
                style={{
                  left: `calc(${Math.min(100, volPct)}% - 10.5px)`,
                  backgroundColor: primaryInk,
                }}
              />
              <input
                type="range"
                min={0}
                max={100}
                value={volPct}
                onChange={(e) => api.setVolume(Number(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                aria-label="Volume"
              />
            </div>
            <button
              onClick={() => api.toggleMute()}
              className="w-8 h-8 rounded-full flex items-center justify-center bg-white/[0.06] hover:bg-white/12 cursor-pointer shrink-0"
              title="Toggle mute"
            >
              {volume.muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-5 h-5 opacity-80" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
