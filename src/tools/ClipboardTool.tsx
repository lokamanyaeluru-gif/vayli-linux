import React, { useEffect, useMemo, useState } from "react";
import {
  Copy,
  Image as ImageIcon,
  Link as LinkIcon,
  Pause,
  Pin,
  Play,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api, safeListen } from "../lib/tauri";
import type { ClipboardItem } from "../types/vayli";
import { Card, ThemedInput } from "../components/ui";

export const ClipboardTool: React.FC = () => {
  const { themeSpec, pushToast } = useVayli();
  const [items, setItems] = useState<ClipboardItem[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "text" | "link" | "image">("all");
  const [paused, setPaused] = useState(false);

  const load = async () => {
    setItems(await api.listClipboard());
  };

  useEffect(() => {
    load();
    const unlisten = safeListen("clipboard-copied", () => load());
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter !== "all" && item.kind !== filter) return false;
      if (
        query.trim() &&
        !item.content.toLowerCase().includes(query.toLowerCase()) &&
        !item.sourceApp.toLowerCase().includes(query.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [items, filter, query]);

  return (
    <div className="space-y-1.5 py-0.5">
      {/* Uncramped Single-Line Controls Row */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-45" />
          <ThemedInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clipboard..."
            className="pl-7 py-1 text-[10.5px]"
          />
        </div>

        <div
          className="inline-flex p-0.5 rounded-lg border shrink-0"
          style={{
            backgroundColor: themeSpec.cardBg,
            borderColor: themeSpec.cardBorder,
          }}
        >
          {(["all", "text", "link", "image"] as const).map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className="px-2 py-0.5 rounded-md text-[10px] font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: active
                    ? themeSpec.isLight
                      ? "#0f172a"
                      : "rgba(255,255,255,0.14)"
                    : "transparent",
                  color: active ? "#ffffff" : themeSpec.textSecondary,
                }}
              >
                {f[0].toUpperCase() + f.slice(1)}
              </button>
            );
          })}
        </div>

        <button
          onClick={async () => setPaused(await api.setClipboardPaused(!paused))}
          className="p-1.5 rounded-lg border hover:bg-white/10 cursor-pointer shrink-0"
          style={{
            backgroundColor: paused
              ? "rgba(245,158,11,0.16)"
              : themeSpec.cardBg,
            borderColor: paused
              ? "rgba(245,158,11,0.4)"
              : themeSpec.cardBorder,
            color: paused ? "#fbbf24" : themeSpec.textSecondary,
          }}
          title={paused ? "Resume watching" : "Pause clipboard watcher"}
        >
          {paused ? (
            <Play className="w-3 h-3" />
          ) : (
            <Pause className="w-3 h-3" />
          )}
        </button>

        <button
          onClick={async () => setItems(await api.clearClipboardUnpinned())}
          className="p-1.5 rounded-lg border hover:bg-white/10 cursor-pointer shrink-0"
          style={{
            backgroundColor: themeSpec.cardBg,
            borderColor: themeSpec.cardBorder,
            color: themeSpec.textSecondary,
          }}
          title="Clear unpinned items"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      {/* History List */}
      <div className="space-y-1 max-h-[120px] overflow-y-auto vayli-scroll pr-0.5">
        {filtered.length === 0 ? (
          <Card className="py-6 text-center text-[10.5px] opacity-60 flex flex-col items-center gap-1">
            <ShieldCheck className="w-4 h-4 text-emerald-400 opacity-80" />
            <span>Copy text, links, or images — password managers excluded.</span>
          </Card>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              onClick={async () => {
                await api.copyClipboardItem(item.id);
                pushToast({
                  kind: "clipboard",
                  title: "Copied",
                  subtitle: item.content.slice(0, 42),
                });
              }}
              className="rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-white/[0.06] transition-all"
              style={{
                backgroundColor: themeSpec.cardBg,
                borderColor: item.pinned
                  ? themeSpec.isLight
                    ? themeSpec.accent
                    : "rgba(255,255,255,0.28)"
                  : themeSpec.cardBorder,
              }}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {item.kind === "image" && item.imageDataUrl ? (
                  <img
                    src={item.imageDataUrl}
                    alt=""
                    className="w-7 h-7 rounded object-cover shrink-0 border border-white/10"
                  />
                ) : (
                  <div className="w-5 h-5 rounded flex items-center justify-center shrink-0 opacity-65">
                    {item.kind === "link" ? (
                      <LinkIcon className="w-3 h-3" />
                    ) : item.kind === "image" ? (
                      <ImageIcon className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium truncate">
                    {item.content}
                  </div>
                  <div
                    className="text-[9px] tabular-nums"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {item.sourceApp || "Wayland"} ·{" "}
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
              </div>

              <div
                className="flex items-center gap-0.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={async () =>
                    setItems(await api.togglePinClipboard(item.id))
                  }
                  className="p-1 rounded hover:bg-white/10 cursor-pointer"
                  style={{
                    color: item.pinned
                      ? themeSpec.isLight
                        ? themeSpec.accent
                        : "#ffffff"
                      : themeSpec.textSecondary,
                  }}
                  title="Pin"
                >
                  <Pin className="w-3 h-3" />
                </button>
                <button
                  onClick={async () =>
                    setItems(await api.deleteClipboardItem(item.id))
                  }
                  className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
