import React, { useEffect, useState } from "react";
import { DollarSign, KeyRound, RefreshCw, TrendingUp } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import type { RevenueData } from "../types/vayli";
import { Card, PillButton, SectionHeader, ThemedInput } from "../components/ui";

interface RevenueConfig {
  provider: "stripe" | "gumroad";
  apiKey: string;
}

const DEMO_REVENUE: RevenueData = {
  provider: "stripe",
  todayUsd: 249.0,
  monthUsd: 4820.5,
  mrrEstimateUsd: 4820.5,
  isLive: false,
  recentSales: [
    {
      id: "s1",
      customer: "alex@studio.dev",
      product: "Pro License",
      amountUsd: 49,
      createdAt: Date.now() - 18 * 60_000,
    },
    {
      id: "s2",
      customer: "maya@indie.io",
      product: "Team Pack",
      amountUsd: 149,
      createdAt: Date.now() - 95 * 60_000,
    },
    {
      id: "s3",
      customer: "kai@linux.org",
      product: "Starter Kit",
      amountUsd: 29,
      createdAt: Date.now() - 210 * 60_000,
    },
  ],
};

export const RevenueTool: React.FC = () => {
  const { themeSpec } = useVayli();
  const [cfg, setCfg] = useState<RevenueConfig>({
    provider: "stripe",
    apiKey: "",
  });
  const [showConfig, setShowConfig] = useState(false);
  const [data, setData] = useState<RevenueData>(DEMO_REVENUE);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (c: RevenueConfig) => {
    if (!c.apiKey.trim()) {
      setData({ ...DEMO_REVENUE, provider: c.provider });
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.fetchRevenue(c.provider, c.apiKey.trim());
      setData(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api
      .storeLoad<RevenueConfig>("revenue_cfg", cfg)
      .then((saved) => {
        setCfg(saved);
        load(saved);
      })
      .catch(() => {});
  }, []);

  const save = (next: RevenueConfig) => {
    setCfg(next);
    api.storeSave("revenue_cfg", next);
    load(next);
  };

  return (
    <div className="space-y-2.5">
      <SectionHeader
        title="Revenue Tracker"
        subtitle={
          data.isLive
            ? `Live • Connected to ${cfg.provider.toUpperCase()}`
            : "SAMPLE DATA — Add a read-only Stripe or Gumroad key for live sales"
        }
        right={
          <>
            {!data.isLive && (
              <span
                className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold uppercase tracking-wider border"
                style={{
                  backgroundColor: themeSpec.isLight
                    ? "rgba(217,119,6,0.12)"
                    : "rgba(251,191,36,0.14)",
                  borderColor: themeSpec.isLight
                    ? "rgba(217,119,6,0.35)"
                    : "rgba(251,191,36,0.35)",
                  color: themeSpec.isLight ? "#b45309" : "#fbbf24",
                }}
              >
                Sample
              </span>
            )}
            <PillButton
              active={showConfig}
              onClick={() => setShowConfig(!showConfig)}
            >
              <KeyRound className="w-3.5 h-3.5" /> Connect Key
            </PillButton>
            <PillButton onClick={() => load(cfg)}>
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
            </PillButton>
          </>
        }
      />

      {showConfig && (
        <Card className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-4 flex gap-1">
            {(["stripe", "gumroad"] as const).map((p) => (
              <PillButton
                key={p}
                active={cfg.provider === p}
                onClick={() => setCfg({ ...cfg, provider: p })}
                className="flex-1"
              >
                {p === "stripe" ? "Stripe" : "Gumroad"}
              </PillButton>
            ))}
          </div>
          <ThemedInput
            type="password"
            value={cfg.apiKey}
            onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
            placeholder={
              cfg.provider === "stripe"
                ? "rk_live_... (read-only key)"
                : "Gumroad access token..."
            }
            className="col-span-6"
          />
          <PillButton
            active
            onClick={() => {
              save(cfg);
              setShowConfig(false);
            }}
            className="col-span-2"
          >
            Save
          </PillButton>
        </Card>
      )}

      {error && (
        <div className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-1.5">
          {error}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Card>
          <div
            className="text-[10.5px] flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            <DollarSign
              className="w-3 h-3"
              style={{ color: themeSpec.isLight ? "#15803d" : "#4ade80" }}
            />{" "}
            {data.isLive ? "Today" : "Sample Today"}
          </div>
          <div
            className="text-2xl font-bold font-mono mt-0.5"
            style={{ color: themeSpec.isLight ? "#15803d" : "#4ade80" }}
          >
            ${data.todayUsd.toFixed(2)}
          </div>
        </Card>
        <Card>
          <div
            className="text-[10.5px] flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            <TrendingUp className="w-3 h-3" style={{ color: themeSpec.accent }} />
            Last 30 Days
          </div>
          <div className="text-2xl font-bold font-mono mt-0.5">
            ${data.monthUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
        </Card>
        <Card>
          <div
            className="text-[10.5px]"
            style={{ color: themeSpec.textSecondary }}
          >
            Monthly Run Rate
          </div>
          <div className="text-2xl font-bold font-mono mt-0.5">
            ${data.mrrEstimateUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
        </Card>
      </div>

      <Card className="space-y-1.5 max-h-[125px] overflow-y-auto vayli-scroll">
        <div
          className="text-[10.5px] font-semibold uppercase tracking-wider"
          style={{ color: themeSpec.textSecondary }}
        >
          Recent Sales
        </div>
        {data.recentSales.map((s) => (
          <div
            key={s.id}
            className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-0"
          >
            <div className="min-w-0">
              <span className="font-medium">{s.product}</span>
              <span
                className="ml-2 text-[10.5px]"
                style={{ color: themeSpec.textSecondary }}
              >
                {s.customer}
              </span>
            </div>
            <span
              className="font-mono font-bold shrink-0"
              style={{ color: themeSpec.isLight ? "#15803d" : "#4ade80" }}
            >
              +${s.amountUsd.toFixed(2)}
            </span>
          </div>
        ))}
      </Card>
    </div>
  );
};
