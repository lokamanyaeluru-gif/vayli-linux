import React, { useEffect, useState } from "react";
import { Activity, Eye, KeyRound, RefreshCw, Users } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import type { AnalyticsData } from "../types/vayli";
import { Card, PillButton, SectionHeader, Sparkline, ThemedInput } from "../components/ui";

interface AnalyticsConfig {
  provider: "plausible" | "datafast";
  apiKey: string;
  siteId: string;
  period: "day" | "7d" | "30d";
}

const DEMO_ANALYTICS: AnalyticsData = {
  provider: "plausible",
  liveVisitors: 18,
  visitors: 4280,
  pageviews: 11940,
  bounceRate: 41.2,
  avgDurationSecs: 148,
  series: [
    ["D1", 420],
    ["D2", 580],
    ["D3", 510],
    ["D4", 690],
    ["D5", 810],
    ["D6", 640],
    ["D7", 920],
  ],
  isLive: false,
  note: "Demo preview — add a Plausible or DataFast API key for live traffic.",
};

export const AnalyticsTool: React.FC = () => {
  const { themeSpec } = useVayli();
  const [cfg, setCfg] = useState<AnalyticsConfig>({
    provider: "plausible",
    apiKey: "",
    siteId: "",
    period: "7d",
  });
  const [showConfig, setShowConfig] = useState(false);
  const [data, setData] = useState<AnalyticsData>(DEMO_ANALYTICS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (c: AnalyticsConfig) => {
    if (!c.apiKey.trim()) {
      setData({ ...DEMO_ANALYTICS, provider: c.provider });
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.fetchAnalytics(
        c.provider,
        c.apiKey.trim(),
        c.siteId.trim(),
        c.period
      );
      setData(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api
      .storeLoad<AnalyticsConfig>("analytics_cfg", cfg)
      .then((saved) => {
        setCfg(saved);
        load(saved);
      })
      .catch(() => {});
  }, []);

  const saveConfig = (next: AnalyticsConfig) => {
    setCfg(next);
    api.storeSave("analytics_cfg", next);
    load(next);
  };

  return (
    <div className="space-y-2.5">
      <SectionHeader
        title="Web Analytics"
        subtitle={
          data.isLive
            ? `Live ${cfg.provider.toUpperCase()} (${cfg.siteId || "configured"})`
            : "SAMPLE DATA — Add a Plausible or DataFast API key for live traffic"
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
            {(["day", "7d", "30d"] as const).map((p) => (
              <PillButton
                key={p}
                active={cfg.period === p}
                onClick={() => saveConfig({ ...cfg, period: p })}
              >
                {p}
              </PillButton>
            ))}
            <PillButton
              active={showConfig}
              onClick={() => setShowConfig(!showConfig)}
            >
              <KeyRound className="w-3.5 h-3.5" /> API Key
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
          <div className="col-span-3 flex gap-1">
            {(["plausible", "datafast"] as const).map((p) => (
              <PillButton
                key={p}
                active={cfg.provider === p}
                onClick={() => setCfg({ ...cfg, provider: p })}
                className="flex-1"
              >
                {p === "plausible" ? "Plausible" : "DataFast"}
              </PillButton>
            ))}
          </div>
          <ThemedInput
            value={cfg.siteId}
            onChange={(e) => setCfg({ ...cfg, siteId: e.target.value })}
            placeholder="Domain (e.g. vayli.in)"
            className="col-span-3"
          />
          <ThemedInput
            type="password"
            value={cfg.apiKey}
            onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
            placeholder="API Key..."
            className="col-span-4"
          />
          <PillButton
            active
            onClick={() => {
              saveConfig(cfg);
              setShowConfig(false);
            }}
            className="col-span-2"
          >
            Connect
          </PillButton>
        </Card>
      )}

      {error && (
        <div className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-1.5">
          {error}
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        <Card>
          <div
            className="text-[10px] flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            {data.isLive && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            )}
            {data.isLive ? "Live Now" : "Sample Active"}
          </div>
          <div
            className="text-2xl font-bold font-mono mt-1"
            style={{
              color: data.isLive
                ? themeSpec.isLight
                  ? "#15803d"
                  : "#4ade80"
                : themeSpec.textSecondary,
            }}
          >
            {data.liveVisitors}
          </div>
        </Card>
        <Card>
          <div
            className="text-[10px] flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            <Users className="w-3 h-3" /> Visitors
          </div>
          <div className="text-2xl font-bold font-mono mt-1">
            {data.visitors.toLocaleString()}
          </div>
        </Card>
        <Card>
          <div
            className="text-[10px] flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            <Eye className="w-3 h-3" /> Pageviews
          </div>
          <div className="text-2xl font-bold font-mono mt-1">
            {data.pageviews.toLocaleString()}
          </div>
        </Card>
        <Card>
          <div
            className="text-[10px] flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            <Activity className="w-3 h-3" /> Bounce Rate
          </div>
          <div className="text-2xl font-bold font-mono mt-1">
            {data.bounceRate.toFixed(1)}%
          </div>
        </Card>
      </div>

      <Card>
        <div
          className="text-[10.5px] font-semibold mb-2"
          style={{ color: themeSpec.textSecondary }}
        >
          Visitor Trend ({cfg.period})
        </div>
        <Sparkline
          values={
            data.series.length > 1
              ? data.series.map((s) => s[1])
              : [10, 22, 18, 35, 29, 44, 52]
          }
          color={themeSpec.accent}
          height={56}
        />
      </Card>
    </div>
  );
};
