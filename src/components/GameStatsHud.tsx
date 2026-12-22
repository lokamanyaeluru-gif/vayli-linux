import React, { useEffect, useState } from "react";
import { Cpu, Gauge, HardDrive, Network, X } from "lucide-react";
import { useVayli } from "../context/VayliContext";

export const GameStatsHud: React.FC = () => {
  const { systemStats, monitors, settings, setManualGameHud, openNotch } =
    useVayli();
  const [timeStr, setTimeStr] = useState("");

  useEffect(() => {
    const update = () => {
      setTimeStr(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    update();
    const id = window.setInterval(update, 5000);
    return () => window.clearInterval(id);
  }, []);

  const activeMon =
    monitors.find((m) => m.name === settings.monitorName) ||
    monitors.find((m) => m.focused) ||
    monitors[0];
  const hz = Math.round(activeMon?.refreshRate || 60);

  const cpu = Math.round(systemStats?.cpuUsagePct ?? 0);
  const gpu = Math.round(systemStats?.gpu?.utilizationPct ?? 0);
  const gpuTemp = Math.round(systemStats?.gpu?.tempC ?? 0);
  const ram = Math.round(systemStats?.ramPct ?? 0);
  const netKb = Math.round(
    (systemStats?.netDownKbps ?? 0) + (systemStats?.netUpKbps ?? 0)
  );
  const netLabel =
    netKb >= 1024 ? `${(netKb / 1024).toFixed(1)}M` : `${netKb}K`;

  return (
    <div
      className="vayli-liquid-glass flex items-center gap-3 px-3.5 py-1.5 rounded-full text-[11px] font-medium tracking-tight text-slate-100 border border-white/15 shadow-xl cursor-pointer"
      style={{ background: "rgba(8, 10, 14, 0.72)" }}
      onClick={() => openNotch("click")}
      title="Click to open Vayli"
    >
      <span className="flex items-center gap-1 text-emerald-400 font-semibold">
        <Gauge className="w-3 h-3" />
        {hz}Hz
      </span>
      <span className="w-px h-3 bg-white/15" />
      <span className="flex items-center gap-1">
        <Cpu className="w-3 h-3 text-sky-400" />
        CPU <b className="tabular-nums">{cpu}%</b>
      </span>
      <span className="flex items-center gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
        GPU <b className="tabular-nums">{gpu}%</b>
        {gpuTemp > 0 && (
          <span className="text-[10px] text-amber-300/90 tabular-nums">
            {gpuTemp}°
          </span>
        )}
      </span>
      <span className="flex items-center gap-1">
        <HardDrive className="w-3 h-3 text-cyan-300" />
        RAM <b className="tabular-nums">{ram}%</b>
      </span>
      <span className="flex items-center gap-1 text-slate-300">
        <Network className="w-3 h-3 text-pink-400" />
        <span className="tabular-nums">{netLabel}/s</span>
      </span>
      <span className="w-px h-3 bg-white/15" />
      <span className="tabular-nums font-semibold text-white">{timeStr}</span>
      <button
        className="ml-0.5 p-0.5 rounded-full hover:bg-white/15 text-slate-400 hover:text-white"
        onClick={(e) => {
          e.stopPropagation();
          setManualGameHud(false);
        }}
        title="Exit Game HUD"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
