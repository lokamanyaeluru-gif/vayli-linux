import React, { useEffect, useState } from "react";
import { CloudSun, Droplets, Search, Wind } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import { Card, PillButton, SectionHeader, ThemedInput } from "../components/ui";

interface SavedCity {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

interface WeatherPayload {
  current: {
    time?: string;
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
  };
  daily: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    weather_code: number[];
  };
}

const DEFAULT_CITY: SavedCity = {
  name: "Bengaluru",
  country: "India",
  lat: 12.9716,
  lon: 77.5946,
};

function wmoLabel(code: number): string {
  if (code === 0) return "Clear Sky";
  if (code <= 3) return "Partly Cloudy";
  if (code <= 48) return "Foggy";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  return "Thunderstorm";
}

export const WeatherTool: React.FC = () => {
  const { settings, updateSettings, themeSpec } = useVayli();
  const [city, setCity] = useState<SavedCity>(DEFAULT_CITY);
  const [query, setQuery] = useState("");
  const [weather, setWeather] = useState<WeatherPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fmtTemp = (c: number) =>
    settings.tempUnit === "F" ? `${Math.round((c * 9) / 5 + 32)}°F` : `${Math.round(c)}°C`;
  const fmtWind = (kmh: number) =>
    settings.windUnit === "mph"
      ? `${Math.round(kmh * 0.621371)} mph`
      : `${Math.round(kmh)} km/h`;

  const loadWeather = async (c: SavedCity) => {
    setLoading(true);
    setError(null);
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=5&timezone=auto`;
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`Open-Meteo returned HTTP ${resp.status}`);
      setWeather(await resp.json());
    } catch {
      setError("Could not load the forecast. Check your network connection.");
    } finally {
      setLoading(false);
    }
  };

  const geocodeAndLoad = async (name: string, syncSettings: boolean) => {
    const q = name.trim();
    if (!q) return false;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1`
      );
      if (!resp.ok) throw new Error(`Geocoding returned HTTP ${resp.status}`);
      const json = await resp.json();
      const first = json?.results?.[0];
      if (!first) {
        setError(`No city found matching "${q}".`);
        setLoading(false);
        return false;
      }
      const next: SavedCity = {
        name: first.name,
        country: first.country || "",
        lat: first.latitude,
        lon: first.longitude,
      };
      setCity(next);
      api.storeSave("weather_city", next);
      if (syncSettings && settings.privacy.weatherLocation !== next.name) {
        updateSettings({
          privacy: { ...settings.privacy, weatherLocation: next.name },
        });
      }
      await loadWeather(next);
      return true;
    } catch {
      setError("City search failed. Check your network connection.");
      setLoading(false);
      return false;
    }
  };

  // Sync directly with Settings -> Privacy -> weatherLocation
  useEffect(() => {
    let cancelled = false;
    const targetLoc = settings.privacy.weatherLocation?.trim();
    api.storeLoad<SavedCity>("weather_city", DEFAULT_CITY).then((saved) => {
      if (cancelled) return;
      if (
        targetLoc &&
        targetLoc.toLowerCase() !== saved.name.toLowerCase()
      ) {
        geocodeAndLoad(targetLoc, false);
      } else {
        setCity(saved);
        loadWeather(saved);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [settings.privacy.weatherLocation]);

  const searchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await geocodeAndLoad(query, true);
    if (ok) setQuery("");
  };

  const nowHourKey = weather?.current.time?.slice(0, 13);
  const nowHourIdx = weather
    ? Math.max(
        0,
        weather.hourly.time.findIndex((t) => t.slice(0, 13) === nowHourKey)
      )
    : 0;
  const nextHours = weather
    ? weather.hourly.time
        .slice(nowHourIdx, nowHourIdx + 8)
        .map((t, i) => ({
          hour: t.slice(11, 16),
          temp: Math.round(weather.hourly.temperature_2m[nowHourIdx + i] ?? 0),
        }))
    : [];

  return (
    <div className="space-y-2.5">
      <SectionHeader
        title={`Weather — ${city.name}${city.country ? `, ${city.country}` : ""}`}
        subtitle="Powered by Open-Meteo (zero API key required)"
        right={
          <form onSubmit={searchCity} className="flex items-center gap-1.5">
            <div className="relative w-40">
              <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
              <ThemedInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Change city..."
                className="pl-7 py-1"
              />
            </div>
            <PillButton type="submit">Go</PillButton>
          </form>
        }
      />

      {error && (
        <Card className="py-2.5 text-center text-[11px] text-rose-400">
          {error}
        </Card>
      )}

      {weather ? (
        <div className="grid grid-cols-12 gap-2.5">
          <Card className="col-span-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-3xl font-bold tabular-nums">
                  {fmtTemp(weather.current.temperature_2m)}
                </div>
                <div
                  className="text-xs font-medium mt-0.5"
                  style={{ color: themeSpec.accent }}
                >
                  {wmoLabel(weather.current.weather_code)}
                </div>
              </div>
              <CloudSun
                className="w-11 h-11 opacity-85"
                style={{ color: themeSpec.accent }}
              />
            </div>

            <div
              className="grid grid-cols-3 gap-1.5 pt-2.5 mt-2 border-t border-white/10 text-[10.5px]"
              style={{ color: themeSpec.textSecondary }}
            >
              <div>
                Feels{" "}
                <b style={{ color: themeSpec.textPrimary }}>
                  {Math.round(weather.current.apparent_temperature)}°
                </b>
              </div>
              <div className="flex items-center gap-1">
                <Droplets className="w-3 h-3" />
                <b style={{ color: themeSpec.textPrimary }}>
                  {weather.current.relative_humidity_2m}%
                </b>
              </div>
              <div className="flex items-center gap-1">
                <Wind className="w-3 h-3" />
                <b style={{ color: themeSpec.textPrimary }}>
                  {fmtWind(weather.current.wind_speed_10m)}
                </b>
              </div>
            </div>
          </Card>

          <Card className="col-span-7 flex flex-col justify-between gap-2.5">
            {/* Hourly */}
            <div>
              <div
                className="text-[10px] uppercase tracking-wider font-semibold mb-1.5"
                style={{ color: themeSpec.textSecondary }}
              >
                Next Hours
              </div>
              <div className="grid grid-cols-8 gap-1 text-center">
                {nextHours.map((h) => (
                  <div
                    key={h.hour}
                    className="rounded-xl py-1.5 bg-white/5 text-[10.5px]"
                  >
                    <div
                      className="text-[9.5px]"
                      style={{ color: themeSpec.textSecondary }}
                    >
                      {h.hour.slice(0, 2)}h
                    </div>
                    <div className="font-bold mt-0.5">{h.temp}°</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 5-day forecast */}
            <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-white/10 text-center">
              {weather.daily.time.slice(0, 5).map((d, i) => (
                <div key={d} className="text-[10.5px]">
                  <div style={{ color: themeSpec.textSecondary }}>
                    {new Date(d + "T12:00:00").toLocaleDateString([], {
                      weekday: "short",
                    })}
                  </div>
                  <div className="font-semibold mt-0.5">
                    {Math.round(weather.daily.temperature_2m_max[i])}°{" "}
                    <span
                      className="font-normal"
                      style={{ color: themeSpec.textSecondary }}
                    >
                      / {Math.round(weather.daily.temperature_2m_min[i])}°
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : (
        <Card className="py-10 text-center text-xs opacity-65">
          {loading ? "Fetching Open-Meteo forecast..." : "No weather data yet."}
        </Card>
      )}
    </div>
  );
};
