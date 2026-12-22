import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Copy, RefreshCw } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import { ThemedSelect } from "../components/ui";

type Category = "length" | "weight" | "temperature" | "data" | "currency";

const LINEAR_FACTORS: Record<
  Exclude<Category, "temperature" | "currency">,
  Record<string, { factor: number; label: string }>
> = {
  length: {
    m: { factor: 1, label: "Meters" },
    km: { factor: 1000, label: "Kilometers" },
    cm: { factor: 0.01, label: "Centimeters" },
    mm: { factor: 0.001, label: "Millimeters" },
    in: { factor: 0.0254, label: "Inches" },
    ft: { factor: 0.3048, label: "Feet" },
    yd: { factor: 0.9144, label: "Yards" },
    mi: { factor: 1609.344, label: "Miles" },
  },
  weight: {
    kg: { factor: 1, label: "Kilograms" },
    g: { factor: 0.001, label: "Grams" },
    lb: { factor: 0.45359237, label: "Pounds" },
    oz: { factor: 0.0283495231, label: "Ounces" },
    t: { factor: 1000, label: "Tons" },
  },
  data: {
    B: { factor: 1, label: "Bytes" },
    KB: { factor: 1024, label: "Kilobytes" },
    MB: { factor: 1024 ** 2, label: "Megabytes" },
    GB: { factor: 1024 ** 3, label: "Gigabytes" },
    TB: { factor: 1024 ** 4, label: "Terabytes" },
  },
};

const COMMON_TARGETS: Record<Category, string[]> = {
  length: ["in", "cm", "yd"],
  weight: ["g", "lb", "oz"],
  temperature: ["C", "F", "K"],
  data: ["KB", "MB", "GB"],
  currency: ["USD", "EUR", "INR"],
};

const FALLBACK_FX: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  INR: 84.5,
  JPY: 154,
  CAD: 1.4,
  AUD: 1.54,
};

interface FxCache {
  rates: Record<string, number>;
  updatedAt: number;
  source: string;
}

const FX_CACHE_TTL_MS = 15 * 60 * 1000;

export const UnitConverterTool: React.FC = () => {
  const { themeSpec, pushToast } = useVayli();
  const [cat, setCat] = useState<Category>("length");
  const [value, setValue] = useState("1");
  const [fromUnit, setFromUnit] = useState("m");
  const [toUnit, setToUnit] = useState("ft");
  const [fxRates, setFxRates] = useState<Record<string, number>>(FALLBACK_FX);
  const [fxStatus, setFxStatus] = useState<"live" | "cached" | "offline">(
    "offline"
  );
  const [fxUpdatedAt, setFxUpdatedAt] = useState<number | null>(null);
  const [fxLoading, setFxLoading] = useState(false);

  const fetchLiveFx = useCallback(async () => {
    setFxLoading(true);
    const providers = [
      {
        url: "https://api.frankfurter.dev/v1/latest?base=USD",
        name: "frankfurter.dev",
        extract: (d: any) => d?.rates,
      },
      {
        url: "https://open.er-api.com/v6/latest/USD",
        name: "open.er-api",
        extract: (d: any) => d?.rates,
      },
      {
        url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
        name: "jsdelivr-fx",
        extract: (d: any) => d?.usd,
      },
    ];
    for (const p of providers) {
      try {
        const r = await fetch(p.url);
        if (!r.ok) continue;
        const d = await r.json();
        const rawRates = p.extract(d);
        if (rawRates && typeof rawRates === "object") {
          const merged: Record<string, number> = { USD: 1 };
          for (const [k, v] of Object.entries(rawRates)) {
            if (typeof v === "number" && Number.isFinite(v) && v > 0) {
              merged[k.toUpperCase()] = v;
            }
          }
          if (Object.keys(merged).length > 5) {
            const now = Date.now();
            setFxRates(merged);
            setFxUpdatedAt(now);
            setFxStatus("live");
            api.storeSave<FxCache>("fx_rates_cache", {
              rates: merged,
              updatedAt: now,
              source: p.name,
            });
            setFxLoading(false);
            return;
          }
        }
      } catch {
        // try next provider
      }
    }
    setFxLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .storeLoad<FxCache | null>("fx_rates_cache", null)
      .then((cached) => {
        if (!active) return;
        if (cached?.rates && Object.keys(cached.rates).length > 3) {
          setFxRates({ USD: 1, ...cached.rates });
          setFxUpdatedAt(cached.updatedAt);
          const fresh = Date.now() - cached.updatedAt < FX_CACHE_TTL_MS;
          setFxStatus(fresh ? "live" : "cached");
          if (!fresh) fetchLiveFx();
        } else {
          fetchLiveFx();
        }
      });
    return () => {
      active = false;
    };
  }, [fetchLiveFx]);

  const fxTimeLabel = useMemo(() => {
    if (!fxUpdatedAt) return "Offline rates";
    const hhmm = new Date(fxUpdatedAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return fxStatus === "live"
      ? `Live · updated ${hhmm}`
      : `Cached · ${hhmm}`;
  }, [fxUpdatedAt, fxStatus]);

  const units = useMemo(() => {
    if (cat === "temperature") return ["C", "F", "K"];
    if (cat === "currency") return Object.keys(fxRates).slice(0, 12);
    return Object.keys(LINEAR_FACTORS[cat]);
  }, [cat, fxRates]);

  const convertVal = (num: number, from: string, to: string): string => {
    if (isNaN(num)) return "—";
    if (cat === "temperature") {
      let c = num;
      if (from === "F") c = ((num - 32) * 5) / 9;
      if (from === "K") c = num - 273.15;
      let out = c;
      if (to === "F") out = (c * 9) / 5 + 32;
      if (to === "K") out = c + 273.15;
      return Number(out.toFixed(2)).toString();
    }
    if (cat === "currency") {
      const out = (num / (fxRates[from] || 1)) * (fxRates[to] || 1);
      return out.toFixed(2);
    }
    const f = LINEAR_FACTORS[cat];
    const base = num * (f[from]?.factor || 1);
    const out = base / (f[to]?.factor || 1);
    return Number(out.toPrecision(6)).toString();
  };

  const labelOf = (u: string) => {
    if (cat === "temperature")
      return u === "C" ? "Celsius" : u === "F" ? "Fahrenheit" : "Kelvin";
    if (cat === "currency") return u;
    return LINEAR_FACTORS[cat][u]?.label || u;
  };

  const switchCategory = (next: Category) => {
    setCat(next);
    if (next === "length") {
      setFromUnit("m");
      setToUnit("ft");
    } else if (next === "weight") {
      setFromUnit("kg");
      setToUnit("lb");
    } else if (next === "temperature") {
      setFromUnit("C");
      setToUnit("F");
    } else if (next === "data") {
      setFromUnit("GB");
      setToUnit("MB");
    } else {
      setFromUnit("USD");
      setToUnit("INR");
    }
  };

  const num = parseFloat(value);
  const mainResult = convertVal(num, fromUnit, toUnit);

  // Exact Real Vayli frame_006: Flat pure-black split by hairline divider!
  return (
    <div className="grid grid-cols-[62%_1fr] gap-5 h-full min-h-[190px]">
      {/* Left: Category + Light Numeric Rows + Swap */}
      <div className="relative flex flex-col gap-4 pr-10">
        <div className="flex items-center justify-between gap-2">
          <ThemedSelect
            value={cat}
            onChange={(v) => switchCategory(v as Category)}
            options={[
              { value: "length", label: "Length" },
              { value: "weight", label: "Weight" },
              { value: "temperature", label: "Temperature" },
              { value: "data", label: "Data" },
              { value: "currency", label: "Currency" },
            ]}
            className="w-[118px] [&>button]:!text-sm [&>button]:!rounded-full"
          />
          <div className="flex items-center gap-1.5">
            {cat === "currency" && (
              <button
                onClick={fetchLiveFx}
                disabled={fxLoading}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] hover:bg-white/10 transition-colors cursor-pointer"
                style={{
                  color:
                    fxStatus === "live" ? "#4ade80" : themeSpec.textSecondary,
                }}
                title="Refresh live exchange rates"
              >
                <RefreshCw
                  className={`w-2.5 h-2.5 ${fxLoading ? "animate-spin" : ""}`}
                />
                {fxTimeLabel}
              </button>
            )}
            <button
              onClick={() => {
                setFromUnit(toUnit);
                setToUnit(fromUnit);
              }}
              className="absolute right-0 top-[84px] size-[34px] rounded-full grid place-items-center bg-current/10 hover:bg-current/20 transition-colors cursor-pointer"
              style={{ color: themeSpec.textSecondary }}
              title="Swap units"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-1.5 h-12 items-center">
          <input
            type="number"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="col-span-6 min-w-0 bg-transparent [&::-webkit-inner-spin-button]:appearance-none text-[29px] tracking-tight font-semibold tabular-nums outline-none"
            style={{ color: themeSpec.textPrimary }}
          />
          <ThemedSelect
            variant="ghost"
            value={fromUnit}
            onChange={setFromUnit}
            options={units.map((u) => ({
              value: u,
              label: `${labelOf(u)} ${u}`,
            }))}
            className="col-span-6 [&>button]:!text-[15px] [&>button]:!text-inherit"
          />
        </div>

        <div className="grid grid-cols-12 gap-1.5 h-12 items-center border-t border-current/10">
          <div
            onClick={() => {
              api.copyText(`${mainResult} ${toUnit}`);
              pushToast({
                kind: "clipboard",
                title: "Copied",
                subtitle: `${mainResult} ${toUnit}`,
              });
            }}
            className="col-span-6 flex items-center gap-1 cursor-pointer group"
            title="Click to copy"
          >
            <span className="text-[29px] tracking-tight font-semibold tabular-nums truncate">
              {mainResult}
            </span>
            <Copy className="w-3.5 h-3.5 opacity-50 group-hover:opacity-75 shrink-0 transition-opacity" />
          </div>
          <ThemedSelect
            variant="ghost"
            value={toUnit}
            onChange={setToUnit}
            options={units.map((u) => ({
              value: u,
              label: `${labelOf(u)} ${u}`,
            }))}
            className="col-span-6 [&>button]:!text-[15px] [&>button]:!text-inherit"
          />
        </div>
      </div>

      {/* Right: COMMON + RECENT (Matches frame_006) */}
      <div className="flex flex-col gap-4 min-w-0">
        <div>
          <div
            className="text-xs font-medium uppercase mb-1.5"
            style={{ color: themeSpec.textSecondary }}
          >
            COMMON
          </div>
          <div className="space-y-1">
            {COMMON_TARGETS[cat].map((u) => {
              const out = convertVal(num, fromUnit, u);
              return (
                <div
                  key={u}
                  onClick={() => api.copyText(`${out} ${u}`)}
                  className="flex items-center justify-between text-[15px] gap-1 border-t border-current/5 pt-1 cursor-pointer hover:opacity-100 opacity-90"
                  title="Click to copy"
                >
                  <span style={{ color: themeSpec.textSecondary }}>
                    {labelOf(u)}
                  </span>
                  <span className="font-medium tabular-nums truncate">
                    {out}{" "}
                    <span className="text-[13px] opacity-60">{u}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-0.5">
          <div
            className="text-xs font-medium uppercase mb-0.5"
            style={{ color: themeSpec.textSecondary }}
          >
            RECENT
          </div>
          <div
            className="text-sm mt-2 tabular-nums truncate"
            style={{ color: themeSpec.textSecondary }}
          >
            {value || "0"} {fromUnit} → {mainResult} {toUnit}
          </div>
        </div>
      </div>
    </div>
  );
};
