import React, { useEffect, useMemo, useState } from "react";
import { Calendar as CalIcon, ChevronLeft, ChevronRight, Globe, Plus, Trash2 } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import { localDateIso } from "../lib/date";
import { Card, PillButton, SectionHeader, ThemedInput, ThemedSelect } from "../components/ui";

interface Reminder {
  id: string;
  date: string; // YYYY-MM-DD
  time: string;
  title: string;
}

interface Holiday {
  date: string;
  localName: string;
  name: string;
}

const COUNTRIES = ["US", "IN", "GB", "DE", "CA", "JP", "AU", "FR"];

export const CalendarTool: React.FC = () => {
  const { themeSpec } = useVayli();
  const today = new Date();
  const todayStr = localDateIso(today);

  const [viewDate, setViewDate] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("10:00");
  const [country, setCountry] = useState("US");
  const [holidays, setHolidays] = useState<Holiday[]>([]);

  useEffect(() => {
    api.storeLoad<Reminder[]>("calendar_reminders", []).then(setReminders);
    api.storeLoad<string>("calendar_country", "US").then(setCountry);
  }, []);

  useEffect(() => {
    const year = viewDate.getFullYear();
    fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((arr: Holiday[]) => setHolidays(Array.isArray(arr) ? arr : []))
      .catch(() => setHolidays([]));
  }, [country, viewDate.getFullYear()]);

  const saveReminders = (next: Reminder[]) => {
    setReminders(next);
    api.storeSave("calendar_reminders", next);
  };

  const addReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: Reminder = {
      id: `rem-${Date.now()}`,
      date: selectedDate,
      time,
      title: title.trim(),
    };
    saveReminders(
      [...reminders, item].sort((a, b) =>
        `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
      )
    );
    setTitle("");
  };

  const monthDays = useMemo(() => {
    const y = viewDate.getFullYear();
    const m = viewDate.getMonth();
    const firstDow = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells: (string | null)[] = Array(firstDow).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(
        `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`
      );
    }
    return cells;
  }, [viewDate]);

  const holidayMap = useMemo(() => {
    const m = new Map<string, Holiday>();
    holidays.forEach((h) => m.set(h.date, h));
    return m;
  }, [holidays]);

  const upcomingHolidays = useMemo(
    () => holidays.filter((h) => h.date >= todayStr).slice(0, 4),
    [holidays, todayStr]
  );

  const dayReminders = reminders.filter((r) => r.date === selectedDate);
  const upcomingReminders = reminders.filter((r) => r.date >= todayStr).slice(0, 6);

  return (
    <div className="space-y-2">
      <SectionHeader
        title="Calendar & Agenda"
        subtitle="Local reminders & live regional holidays"
        right={
          <div className="flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 opacity-65" />
            <ThemedSelect
              value={country}
              onChange={(v) => {
                setCountry(v);
                api.storeSave("calendar_country", v);
              }}
              options={COUNTRIES.map((c) => ({
                value: c,
                label: `${c} Holidays`,
              }))}
              className="w-28"
            />
          </div>
        }
      />

      <div className="grid grid-cols-12 gap-2.5">
        {/* Mini Month Grid */}
        <Card className="col-span-5">
          <div className="flex items-center justify-between mb-2">
            <button
              onClick={() =>
                setViewDate(
                  new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1)
                )
              }
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-semibold">
              {viewDate.toLocaleDateString([], {
                month: "long",
                year: "numeric",
              })}
            </span>
            <button
              onClick={() =>
                setViewDate(
                  new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1)
                )
              }
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[9.5px] opacity-60 mb-1">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {monthDays.map((iso, i) => {
              if (!iso) return <span key={i} />;
              const isToday = iso === todayStr;
              const isSel = iso === selectedDate;
              const hasRem = reminders.some((r) => r.date === iso);
              const hasHol = holidayMap.has(iso);
              return (
                <button
                  key={iso}
                  onClick={() => setSelectedDate(iso)}
                  className="relative h-6 rounded-lg text-[10.5px] font-medium flex items-center justify-center cursor-pointer transition-colors"
                  style={{
                    background: isSel
                      ? themeSpec.activeBg
                      : isToday
                        ? themeSpec.accentSoft
                        : "transparent",
                    color: isSel
                      ? themeSpec.activeText
                      : themeSpec.textPrimary,
                  }}
                  title={holidayMap.get(iso)?.name}
                >
                  {Number(iso.slice(-2))}
                  {(hasRem || hasHol) && (
                    <span
                      className="absolute bottom-0.5 w-1 h-1 rounded-full"
                      style={{
                        background: hasHol ? "#f59e0b" : themeSpec.accent,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Agenda & Add Reminder */}
        <Card className="col-span-7 flex flex-col justify-between gap-2 h-[230px]">
          <form onSubmit={addReminder} className="flex items-center gap-1.5">
            <ThemedInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`Add reminder on ${selectedDate}...`}
              className="flex-1"
            />
            <ThemedInput
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-24"
            />
            <PillButton active type="submit">
              <Plus className="w-3.5 h-3.5" />
            </PillButton>
          </form>

          <div className="flex-1 overflow-y-auto vayli-scroll space-y-1.5 pr-1">
            {holidayMap.get(selectedDate) && (
              <div className="text-[11px] px-2.5 py-1.5 rounded-xl bg-amber-500/15 text-amber-300 font-medium">
                Holiday: {holidayMap.get(selectedDate)?.name}
              </div>
            )}

            {(dayReminders.length > 0 ? dayReminders : upcomingReminders).map(
              (r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-xl"
                  style={{
                    backgroundColor: themeSpec.isLight
                      ? "rgba(15,23,42,0.05)"
                      : "rgba(255,255,255,0.05)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CalIcon
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: themeSpec.accent }}
                    />
                    <div className="min-w-0">
                      <div className="font-medium truncate">{r.title}</div>
                      <div
                        className="text-[10px]"
                        style={{ color: themeSpec.textSecondary }}
                      >
                        {r.date} • {r.time}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      saveReminders(reminders.filter((x) => x.id !== r.id))
                    }
                    className="text-rose-400 hover:bg-rose-500/20 p-1 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )
            )}

            {upcomingHolidays.length > 0 && (
              <div className="pt-1 border-t border-white/10">
                <div
                  className="text-[10px] uppercase tracking-wider font-semibold mb-1"
                  style={{ color: themeSpec.textSecondary }}
                >
                  Upcoming Holidays ({country})
                </div>
                {upcomingHolidays.map((h) => (
                  <div
                    key={h.date + h.name}
                    className="flex justify-between text-[11px] py-0.5"
                  >
                    <span className="truncate">{h.name}</span>
                    <span
                      className="font-mono text-[10px] shrink-0"
                      style={{ color: themeSpec.textSecondary }}
                    >
                      {h.date}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
