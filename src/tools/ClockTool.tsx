import React, { useEffect, useState } from "react";
import { Plus, Settings, Trash2 } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import { formatTimeBySetting } from "../components/RestingPill";
import { PillButton, ThemedSelect } from "../components/ui";

interface WorldCity {
  label: string;
  tz: string;
}

const CITY_PRESETS: WorldCity[] = [
  { label: "New York", tz: "America/New_York" },
  { label: "London", tz: "Europe/London" },
  { label: "San Francisco", tz: "America/Los_Angeles" },
  { label: "Berlin", tz: "Europe/Berlin" },
  { label: "Dubai", tz: "Asia/Dubai" },
  { label: "Bengaluru", tz: "Asia/Kolkata" },
  { label: "Singapore", tz: "Asia/Singapore" },
  { label: "Tokyo", tz: "Asia/Tokyo" },
  { label: "Sydney", tz: "Australia/Sydney" },
];

function tzOffsetLabel(now: Date, tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      timeZoneName: "shortOffset",
    }).formatToParts(now);
    return parts.find((p) => p.type === "timeZoneName")?.value || "";
  } catch {
    return "";
  }
}

export const ClockTool: React.FC = () => {
  const { settings, themeSpec } = useVayli();
  const [now, setNow] = useState(new Date());
  const [cities, setCities] = useState<WorldCity[]>([
    CITY_PRESETS[0],
    CITY_PRESETS[1],
  ]);
  const [adding, setAdding] = useState(false);
  const [pickTz, setPickTz] = useState(CITY_PRESETS[7].tz);

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    api.storeLoad<WorldCity[]>("world_clocks", cities).then(setCities);
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const addCity = () => {
    const found = CITY_PRESETS.find((c) => c.tz === pickTz);
    if (!found || cities.some((c) => c.tz === found.tz)) {
      setAdding(false);
      return;
    }
    const next = [...cities, found];
    setCities(next);
    api.storeSave("world_clocks", next);
    setAdding(false);
  };

  // Exact Real Vayli frame_034: Flat pure-black split by hairline divider!
  return (
    <div className="grid grid-cols-[46%_1fr] gap-5 h-full min-h-[190px]">
      {/* Left: Large Digital Clock, Day/Date, Timezone */}
      <div className="relative flex flex-col justify-center">
        <button title="Time format settings" onClick={() => api.openSettingsWindow("general")}
          className="absolute top-0 right-0 size-[34px] grid place-items-center rounded-full bg-current/10 hover:bg-current/20 cursor-pointer">
          <Settings className="size-5 stroke-[1.5]" />
        </button>
        <div className="text-[30px] font-semibold tabular-nums tracking-tight leading-none">
          {formatTimeBySetting(now, settings.timeFormat)}
        </div>
        <div
          className="text-[15px] mt-2"
          style={{ color: themeSpec.textSecondary }}
        >
          {now.toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </div>
        <div
          className="text-sm tabular-nums truncate"
          style={{ color: themeSpec.textSecondary }}
        >
          {localTz} ({tzOffsetLabel(now, localTz)})
        </div>
      </div>

      {/* Right: WORLD CLOCKS + Add city */}
      <div className="flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-1.5 shrink-0">
          <span
            className="text-xs font-medium uppercase"
            style={{ color: themeSpec.textSecondary }}
          >
            WORLD CLOCKS
          </span>
          <button
            onClick={() => setAdding(!adding)}
            className="inline-flex items-center gap-0.5 text-sm hover:opacity-80 cursor-pointer"
            style={{ color: themeSpec.textSecondary }}
          >
            <Plus className="w-3 h-3" /> Add city
          </button>
        </div>

        {adding && (
          <div className="flex items-center gap-1 mb-1.5 shrink-0">
            <ThemedSelect
              value={pickTz}
              onChange={setPickTz}
              options={CITY_PRESETS.map((c) => ({
                value: c.tz,
                label: c.label,
              }))}
              className="flex-1"
            />
            <PillButton active onClick={addCity} className="px-2 py-1 text-[10px]">
              Add
            </PillButton>
          </div>
        )}

        <div className="flex-1 overflow-y-auto vayli-scroll space-y-2 pr-2">
          <div className="flex items-center justify-between py-0.5 pr-4">
            <div>
              <div className="text-[16px] font-medium leading-tight">Local</div>
              <div
                className="text-[13px] tabular-nums"
                style={{ color: themeSpec.textSecondary }}
              >
                {tzOffsetLabel(now, localTz)}
              </div>
            </div>
            <span className="text-[16px] font-medium tabular-nums">
              {formatTimeBySetting(now, settings.timeFormat)}
            </span>
          </div>

          {cities.map((c) => {
            const tStr = new Intl.DateTimeFormat([], {
              timeZone: c.tz,
              hour: "2-digit",
              minute: "2-digit",
              hour12: settings.timeFormat === "12h",
            }).format(now);
            return (
              <div
                key={c.tz}
                className="flex items-center justify-between py-0.5 group"
              >
                <div>
                  <div className="text-[16px] font-medium leading-tight">
                    {c.label}
                  </div>
                  <div
                    className="text-[13px] tabular-nums"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {tzOffsetLabel(now, c.tz)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[16px] font-medium tabular-nums">
                    {tStr}
                  </span>
                  <button
                    onClick={() => {
                      const next = cities.filter((x) => x.tz !== c.tz);
                      setCities(next);
                      api.storeSave("world_clocks", next);
                    }}
                    className="opacity-0 group-hover:opacity-100 text-rose-400 cursor-pointer transition-opacity"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
