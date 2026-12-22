import React, { useEffect, useState } from "react";
import { Bot, Cpu, Plus, RefreshCw, Sparkles } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import type { AiCodingScan } from "../types/vayli";
import { Card, PillButton, SectionHeader, ThemedInput } from "../components/ui";

interface ManualLog {
  id: string;
  agent: string;
  tokens: number;
  note: string;
  createdAt: number;
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export const AiCodingTool: React.FC = () => {
  const { themeSpec } = useVayli();
  const [scan, setScan] = useState<AiCodingScan | null>(null);
  const [logs, setLogs] = useState<ManualLog[]>([]);
  const [agentName, setAgentName] = useState("Claude Code");
  const [tokensInput, setTokensInput] = useState("25000");
  const [loading, setLoading] = useState(false);

  const runScan = async () => {
    setLoading(true);
    try {
      setScan(await api.scanAiCoding());
    } catch {
      // leave previous scan results visible on transient failure
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runScan();
    api.storeLoad<ManualLog[]>("ai_coding_logs", []).then(setLogs);
  }, []);

  const addLog = (e: React.FormEvent) => {
    e.preventDefault();
    const tokens = Math.max(0, Number(tokensInput) || 0);
    if (!tokens) return;
    const next: ManualLog[] = [
      {
        id: `ai-${Date.now()}`,
        agent: agentName.trim() || "Agent",
        tokens,
        note: "Manual session",
        createdAt: Date.now(),
      },
      ...logs.slice(0, 19),
    ];
    setLogs(next);
    api.storeSave("ai_coding_logs", next);
  };

  const manualTotal = logs.reduce((acc, l) => acc + l.tokens, 0);
  const totalTokens = (scan?.estimatedTokens24h ?? 0) + manualTotal;
  const totalCost = (totalTokens / 1_000_000) * 4.5;

  return (
    <div className="space-y-2.5">
      <SectionHeader
        title="AI Coding Tracker"
        subtitle="Detects running local coding agents & 24h session transcripts"
        right={
          <PillButton onClick={runScan}>
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Rescan
          </PillButton>
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <Card>
          <div
            className="text-[10.5px] flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            <Bot className="w-3 h-3" style={{ color: themeSpec.accent }} />
            Active Agents
          </div>
          <div className="text-2xl font-bold font-mono mt-0.5">
            {scan?.activeAgents.length ?? 0}
          </div>
        </Card>
        <Card>
          <div
            className="text-[10.5px] flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            <Sparkles className="w-3 h-3 text-violet-400" />
            Est. Tokens (24h)
          </div>
          <div
            className="text-2xl font-bold font-mono mt-0.5"
            style={{ color: themeSpec.accent }}
          >
            {fmtTokens(totalTokens)}
          </div>
        </Card>
        <Card>
          <div
            className="text-[10.5px]"
            style={{ color: themeSpec.textSecondary }}
          >
            Est. API Value
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-0.5">
            ${totalCost.toFixed(2)}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-12 gap-2.5">
        <Card className="col-span-6 space-y-1.5 h-[145px] overflow-y-auto vayli-scroll">
          <div
            className="text-[10.5px] font-semibold uppercase tracking-wider flex items-center gap-1"
            style={{ color: themeSpec.textSecondary }}
          >
            <Cpu className="w-3 h-3" /> Detected Processes & Logs
          </div>
          {scan?.activeAgents.map((a) => (
            <div
              key={a.pid}
              className="flex justify-between text-xs py-0.5 px-2 rounded-lg bg-emerald-500/10"
            >
              <span className="font-medium">{a.name}</span>
              <span className="font-mono text-[10.5px] opacity-80">
                PID {a.pid} • {Math.round(a.memMb)} MB
              </span>
            </div>
          ))}
          {scan &&
            Object.entries(scan.breakdownByTool).map(([tool, toks]) => (
              <div
                key={tool}
                className="flex justify-between text-xs py-0.5 px-2 rounded-lg bg-white/5"
              >
                <span>{tool} (24h logs)</span>
                <span className="font-mono font-semibold">
                  {fmtTokens(toks)}
                </span>
              </div>
            ))}
          {!scan?.activeAgents.length &&
            !Object.keys(scan?.breakdownByTool || {}).length && (
              <div
                className="text-xs opacity-60 py-4 text-center"
                style={{ color: themeSpec.textSecondary }}
              >
                No local coding agents currently active.
              </div>
            )}
        </Card>

        <Card className="col-span-6 space-y-2 h-[145px] flex flex-col">
          <div
            className="text-[10.5px] font-semibold uppercase tracking-wider"
            style={{ color: themeSpec.textSecondary }}
          >
            Log Custom Session
          </div>
          <form onSubmit={addLog} className="flex gap-1.5">
            <ThemedInput
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
              placeholder="Agent"
              className="flex-1"
            />
            <ThemedInput
              type="number"
              value={tokensInput}
              onChange={(e) => setTokensInput(e.target.value)}
              placeholder="Tokens"
              className="w-24"
            />
            <PillButton active type="submit">
              <Plus className="w-3.5 h-3.5" />
            </PillButton>
          </form>
          <div className="flex-1 overflow-y-auto vayli-scroll space-y-1 text-[11px]">
            {logs.map((l) => (
              <div key={l.id} className="flex justify-between px-1">
                <span>{l.agent}</span>
                <span className="font-mono">{fmtTokens(l.tokens)} tok</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
