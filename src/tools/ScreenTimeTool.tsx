import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { AppBadge, appLabel } from "../components/AppBadge";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import { localDateIso } from "../lib/date";
import type { ScreenTimeSummary } from "../types/vayli";

const DAILY_LIMIT_SECS = 7 * 3600;

function fmtDur(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return secs > 0 ? "<1m" : "0m";
}

export const ScreenTimeTool: React.FC = () => {
  const { themeSpec, screenTime } = useVayli();
  const [data, setData] = useState<ScreenTimeSummary | null>(screenTime);
  const [tab, setTab] = useState<"apps" | "week">("apps");

  useEffect(() => {
    if (screenTime) setData(screenTime);
  }, [screenTime]);

  const day = data?.today;
  const totalSecs = day?.totalSecs ?? 0;
  const sortedApps = day
    ? Object.entries(day.apps).sort((a, b) => b[1] - a[1])
    : [];
  const limitPct = Math.min(100, (totalSecs / DAILY_LIMIT_SECS) * 100);
  const leftSecs = Math.max(0, DAILY_LIMIT_SECS - totalSecs);
  const weekDays = (data?.history || []).slice(0, 7).reverse();
  const maxWeekSecs = Math.max(...weekDays.map((d) => d.totalSecs), 1);

  const ringSize = 36;
  const ringR = 15;
  const ringC = 2 * Math.PI * ringR;
  const ringDash = (limitPct / 100) * ringC;
  const primaryInk = themeSpec.isLight ? themeSpec.accent : "#ffffff";
  const trackInk = themeSpec.isLight
    ? "rgba(15,23,42,0.12)"
    : "rgba(255,255,255,0.16)";
  const railBg = themeSpec.isLight ? "rgba(15,23,42,0.06)" : "#101010";
  const railBorder = themeSpec.isLight
    ? themeSpec.cardBorder
    : "rgba(255,255,255,0.06)";

  // Exact Real Vayli frame_010 / frame_035: Flat pure-black 2-column layout
  return (
    <div className="grid grid-cols-[39%_1fr] gap-3 h-full min-h-[190px]">
      {/* Left Summary Column (open airy layout matching ref-screentime) */}
      <div className="flex flex-col justify-between pr-2 pb-8">
        <div>
          <div className="text-[30px] font-semibold tracking-tight tabular-nums leading-none">
            {fmtDur(totalSecs)}
          </div>
          <div
            className="text-[15px] mt-1"
            style={{ color: themeSpec.textSecondary }}
          >
            Screen time
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <svg
            width={ringSize}
            height={ringSize}
            className="-rotate-90 shrink-0"
          >
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={ringR}
              fill="none"
              stroke={trackInk}
              strokeWidth="3"
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={ringR}
              fill="none"
              stroke={primaryInk}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={ringC}
              strokeDashoffset={ringDash}
              opacity={leftSecs > 0 ? 1 : 0}
            />
          </svg>
          <div className="leading-tight">
            <div className="text-[19px] font-semibold tabular-nums">
              {fmtDur(leftSecs)}{" "}
              <span
                className="font-normal text-[14px]"
                style={{ color: themeSpec.textSecondary }}
              >
                left
              </span>
            </div>
            <div
              className="text-[15px] mt-1"
              style={{ color: themeSpec.textSecondary }}
            >
              of 7h limit
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[15px]">
          <span style={{ color: themeSpec.textSecondary }}>
            <b className="text-[19px] mr-1" style={{ color: themeSpec.textPrimary }}>{sortedApps.length}</b>{" "}
            Apps used
          </span>
        </div>
      </div>

      {/* Right Column: Apps | Week Pill Toggle + Crisp App Rows */}
      <div className="flex flex-col min-h-0 min-w-0">
        <div className="flex items-center justify-between mb-2.5 shrink-0">
          <div
            className="inline-flex items-center p-0.5 rounded-full border"
            style={{ backgroundColor: railBg, borderColor: railBorder }}
          >
            {(["apps", "week"] as const).map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className="px-4 h-[26px] rounded-full text-[14px] font-medium transition-all cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? themeSpec.isLight
                        ? "#0f172a"
                        : "rgba(255,255,255,0.14)"
                      : "transparent",
                    color: active ? "#ffffff" : themeSpec.textSecondary,
                  }}
                >
                  {t === "apps" ? "Apps" : "Week"}
                </button>
              );
            })}
          </div>
          <button
            onClick={async () => {
              try {
                setData(await api.resetScreenTimeToday());
              } catch {
                // ignore transient IPC errors
              }
            }}
            className="opacity-65 hover:opacity-100 cursor-pointer p-1"
            title="Reset today"
          >
            <RotateCcw className="size-4" />
          </button>
        </div>

        {tab === "apps" ? (
          <div className="flex-1 max-h-[136px] overflow-y-auto vayli-no-scrollbar space-y-0.5 snap-y snap-mandatory">
            {sortedApps.length === 0 ? (
              <div
                className="h-full flex items-center justify-center text-xs opacity-55"
                style={{ color: themeSpec.textSecondary }}
              >
                Switch between apps to track usage.
              </div>
            ) : (
              sortedApps.map(([app, secs], idx) => {
                const pct =
                  totalSecs > 0 ? Math.round((secs / totalSecs) * 100) : 0;
                const cleanName = appLabel(app);
                return (
                  <div
                    key={app}
                    className="flex items-center gap-3 pl-2 pr-3 h-11 snap-start rounded-xl hover:bg-current/5"
                    style={{ backgroundColor: idx === 0 ? themeSpec.accentSoft : undefined }}
                  >
                    <AppBadge app={app} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium truncate">{cleanName}</div>
                      <div className="h-1 mt-1 rounded-full overflow-hidden" style={{ backgroundColor: trackInk }}>
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${(secs / Math.max(1, sortedApps[0][1])) * 100}%`,
                            backgroundColor: primaryInk,
                          }}
                        />
                      </div>
                    </div>
                    <div className="text-right leading-tight min-w-[52px] shrink-0 tabular-nums">
                      <div className="text-[15px] font-semibold">{fmtDur(secs)}</div>
                      <div className="text-[12px]" style={{ color: themeSpec.textSecondary }}>
                        {pct}%
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-end gap-3 pt-2">
            {(weekDays.length > 0
              ? weekDays
              : [{ date: localDateIso(), totalSecs }]
            ).map((d) => {
              const hPct = Math.max(12, (d.totalSecs / maxWeekSecs) * 100);
              return (
                <div
                  key={d.date}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                >
                  <span className="text-[10px] font-mono opacity-70 tabular-nums">
                    {fmtDur(d.totalSecs)}
                  </span>
                  <div
                    className="w-full max-w-[28px] rounded-t-md"
                    style={{
                      height: `${hPct * 0.65}%`,
                      backgroundColor: primaryInk,
                    }}
                  />
                  <span
                    className="text-[10px]"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {d.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
