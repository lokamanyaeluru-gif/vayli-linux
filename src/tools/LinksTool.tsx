import React, { useEffect, useState } from "react";
import { ExternalLink, Globe, Plus, Search, Trash2 } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import { ThemedInput } from "../components/ui";

interface BookmarkItem {
  id: string;
  title: string;
  url: string;
}

const PRESET_CHIPS: { title: string; url: string }[] = [
  { title: "Google", url: "https://google.com" },
  { title: "YouTube", url: "https://youtube.com" },
  { title: "GitHub", url: "https://github.com" },
  { title: "Stack Overflow", url: "https://stackoverflow.com" },
  { title: "ChatGPT", url: "https://chatgpt.com" },
];

const DEFAULT_LINKS: BookmarkItem[] = [
  { id: "l1", title: "GitHub", url: "https://github.com" },
  { id: "l2", title: "Omarchy", url: "https://omarchy.org" },
];

function getFaviconUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=64`;
  } catch {
    return "";
  }
}

export const LinksTool: React.FC = () => {
  const { settings, themeSpec } = useVayli();
  const [links, setLinks] = useState<BookmarkItem[]>(DEFAULT_LINKS);
  const [input, setInput] = useState("");

  useEffect(() => {
    api.storeLoad<BookmarkItem[]>("links_vault", DEFAULT_LINKS).then(setLinks);
  }, []);

  const save = (next: BookmarkItem[]) => {
    setLinks(next);
    api.storeSave("links_vault", next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = input.trim();
    if (!raw) return;
    if (raw.includes(".") && !raw.includes(" ")) {
      const normalized = raw.startsWith("http") ? raw : `https://${raw}`;
      let host = normalized;
      try {
        host = new URL(normalized).hostname.replace(/^www\./, "");
      } catch {
        // ignore
      }
      save([
        { id: `lnk-${Date.now()}`, title: host, url: normalized },
        ...links.filter((l) => l.url !== normalized),
      ]);
      setInput("");
    } else {
      api.openPath(`https://www.google.com/search?q=${encodeURIComponent(raw)}`);
      setInput("");
    }
  };

  const filtered = links.filter(
    (l) =>
      !input.trim() ||
      l.title.toLowerCase().includes(input.toLowerCase()) ||
      l.url.toLowerCase().includes(input.toLowerCase())
  );

  // Exact Real Vayli frame_007 layout
  return (
    <div className="space-y-2.5 h-full min-h-[190px] flex flex-col">
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 shrink-0">
        <ThemedInput
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search or paste a link"
          className="flex-1 h-[34px] !rounded-full !text-[14px] !px-7"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-4 h-[34px] rounded-full text-[14px] font-medium shrink-0 cursor-pointer transition-transform hover:scale-[1.03]"
          style={{
            backgroundColor: themeSpec.isLight ? "#0f172a" : "#ffffff",
            color: themeSpec.isLight ? "#ffffff" : "#000000",
          }}
        >
          <Search className="w-4 h-4" /> Search
        </button>
      </form>

      {/* Quick Preset Chips (Google, YouTube, GitHub, Stack Overflow, ChatGPT) */}
      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
        {PRESET_CHIPS.map((p) => (
          <button
            key={p.title}
            onClick={() => api.openPath(p.url)}
            className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full text-[13px] font-medium border hover:bg-white/10 transition-colors cursor-pointer"
            style={{
              backgroundColor: themeSpec.cardBg,
              borderColor: themeSpec.cardBorder,
            }}
          >
            {settings.privacy.showFaviconsInLinks && (
              <img
                src={getFaviconUrl(p.url)}
                alt=""
                className="w-4 h-4 rounded-xs grayscale"
              />
            )}
            <span>{p.title}</span>
          </button>
        ))}
      </div>

      {/* SAVED LINKS Header + Flat Rows */}
      <div className="flex items-center justify-between text-xs font-medium uppercase pt-0.5 shrink-0">
        <span style={{ color: themeSpec.textSecondary }}>SAVED LINKS</span>
        <span
          className="inline-flex items-center gap-1.5 font-normal normal-case tracking-normal text-sm"
          style={{ color: themeSpec.textSecondary }}
        >
          <span className="tabular-nums">{links.length} links</span>
          <button
            onClick={handleSubmit}
            className="grid place-items-center size-[30px] rounded-full bg-current/10 hover:opacity-70 cursor-pointer"
            title="Paste URL above and click + to save"
          >
            <Plus className="w-4 h-4" />
          </button>
        </span>
      </div>

      <div className="flex-1 overflow-y-auto vayli-scroll space-y-1 pr-0.5">
        {filtered.length === 0 ? (
          <div
            className="text-[14px]"
            style={{ color: themeSpec.textSecondary }}
          >
            No saved links yet. Paste a URL above to save it.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => api.openPath(item.url)}
              className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-white/[0.06] cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                {settings.privacy.showFaviconsInLinks ? (
                  <img
                    src={getFaviconUrl(item.url)}
                    alt=""
                    className="w-3.5 h-3.5 rounded-xs shrink-0"
                  />
                ) : (
                  <Globe className="w-4 h-4 opacity-60 shrink-0" />
                )}
                <span className="text-[14px] font-medium truncate">
                  {item.title}
                </span>
                <span
                  className="text-[12px] truncate opacity-65"
                  style={{ color: themeSpec.textSecondary }}
                >
                  {item.url.replace(/^https?:\/\//, "")}
                </span>
              </div>
              <div
                className="flex items-center gap-1 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => api.openPath(item.url)}
                  className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>
                <button
                  onClick={() => save(links.filter((x) => x.id !== item.id))}
                  className="p-0.5 text-rose-400 opacity-65 hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
