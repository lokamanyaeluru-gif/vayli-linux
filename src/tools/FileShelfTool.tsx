import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  Copy,
  ExternalLink,
  File as FileIcon,
  FolderOpen,
  History,
  RefreshCw,
  Trash2,
  UploadCloud,
  Wifi,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api, isTauriEnv } from "../lib/tauri";
import type { FileMeta } from "../types/vayli";
import { Card, formatBytes, PillButton } from "../components/ui";

export const FileShelfTool: React.FC = () => {
  const {
    themeSpec,
    pushToast,
    setSuppressAutoCollapse,
    setActiveTab,
    setPendingConvertPath,
    setPendingDropSharePath,
  } = useVayli();

  const [files, setFiles] = useState<FileMeta[]>([]);
  const [recent, setRecent] = useState<FileMeta[]>([]);
  const [showRecent, setShowRecent] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);

  useEffect(() => {
    api.storeLoad<FileMeta[]>("file_shelf", []).then(setFiles);
    api.storeLoad<FileMeta[]>("file_shelf_recent", []).then(setRecent);
  }, []);

  const persist = (next: FileMeta[]) => {
    setFiles(next);
    api.storeSave("file_shelf", next);
  };

  const addPaths = async (paths: string[]) => {
    const metas: FileMeta[] = [];
    for (const p of paths) {
      const cleaned = p.trim().replace(/^file:\/\//, "");
      if (!cleaned) continue;
      try {
        metas.push(await api.inspectFile(cleaned));
      } catch {
        // ignore invalid paths
      }
    }
    if (metas.length > 0) {
      setFiles((prev) => {
        const map = new Map(prev.map((f) => [f.path, f]));
        metas.forEach((m) => map.set(m.path, m));
        const next = Array.from(map.values());
        api.storeSave("file_shelf", next);
        return next;
      });
      setRecent((prev) => {
        const map = new Map(prev.map((f) => [f.path, f]));
        metas.forEach((m) => map.set(m.path, m));
        const next = Array.from(map.values()).slice(0, 12);
        api.storeSave("file_shelf_recent", next);
        return next;
      });
      pushToast({
        kind: "banner",
        title: `Parked ${metas.length} file${metas.length > 1 ? "s" : ""} on Desk`,
        subtitle: metas[0].name,
      });
    }
  };

  useEffect(() => {
    if (!isTauriEnv()) return;
    let unlisten: (() => void) | undefined;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "over") setDraggingOver(true);
        else if (event.payload.type === "leave") setDraggingOver(false);
        else if (event.payload.type === "drop") {
          setDraggingOver(false);
          addPaths(event.payload.paths);
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => unlisten?.();
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text/plain") || "";
      if (text.startsWith("/") || text.startsWith("file://")) {
        addPaths(text.split(/\r?\n/));
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const pickFiles = async () => {
    setSuppressAutoCollapse(true);
    try {
      const selected = await open({ multiple: true });
      if (Array.isArray(selected)) await addPaths(selected);
      else if (typeof selected === "string") await addPaths([selected]);
    } finally {
      setSuppressAutoCollapse(false);
    }
  };

  return (
    <div className="space-y-2 relative h-full min-h-[190px]">
      {/* Slim Header: Desk + Empty + Recent */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[19px] font-semibold">Desk</span>
          <span
            className="text-[15px]"
            style={{ color: themeSpec.textSecondary }}
          >
            {files.length ? `${files.length} ${files.length === 1 ? "file" : "files"}` : "Empty"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {files.length > 0 && (
            <PillButton
              onClick={() => persist([])}
              className="px-2 !py-1 !text-[14px] !bg-transparent !border-transparent"
            >
              Empty
            </PillButton>
          )}
          <div className="relative">
            <PillButton
              onClick={() => setShowRecent(!showRecent)}
              className="px-2 !py-1 !text-[14px] !bg-transparent !border-transparent"
            >
              <History className="w-3 h-3" /> Recent
            </PillButton>
            {showRecent && (
              <div
                className="absolute right-0 top-7 z-30 w-52 max-h-36 overflow-y-auto vayli-scroll rounded-xl border p-1.5 shadow-xl space-y-0.5"
                style={{
                  backgroundColor: themeSpec.isLight ? "#f8fafc" : "#111114",
                  borderColor: themeSpec.shellBorder,
                }}
              >
                {recent.length === 0 ? (
                  <div className="text-[10px] opacity-60 p-1">
                    No recent files yet
                  </div>
                ) : (
                  recent.map((r) => (
                    <button
                      key={r.path}
                      onClick={() => {
                        addPaths([r.path]);
                        setShowRecent(false);
                      }}
                      className="w-full text-left text-[10.5px] truncate px-2 py-1 rounded-lg hover:bg-white/10 cursor-pointer"
                    >
                      {r.name}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Drop Zone matching Real Vayli v1.1.101 */}
      {files.length === 0 ? (
        <div
          onClick={pickFiles}
          className="rounded-xl border border-dashed px-4 h-[calc(100%-39px)] flex items-center justify-center gap-3 cursor-pointer transition-all"
          style={{
            borderColor: draggingOver
              ? "rgba(255,255,255,0.45)"
              : themeSpec.isLight ? themeSpec.shellBorder : "rgba(255,255,255,0.20)",
            backgroundColor: draggingOver
              ? "rgba(255,255,255,0.06)"
              : "transparent",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <UploadCloud
              className="w-4 h-4 shrink-0 opacity-65"
              style={{ color: themeSpec.textPrimary }}
            />
            <span
              className="text-[14px] truncate"
              style={{ color: themeSpec.textSecondary }}
            >
              Nothing on Desk yet - drop files or paste with Ctrl+V
            </span>
          </div>
          <PillButton
            active
            onClick={(e) => {
              e.stopPropagation();
              pickFiles();
            }}
            className="px-2.5 py-1 !text-[15px] !bg-transparent !border-transparent !text-inherit shrink-0"
          >
            Choose files
          </PillButton>
        </div>
      ) : (
        <div className="space-y-1.5 max-h-[122px] overflow-y-auto vayli-scroll pr-0.5">
          {files.map((f) => (
            <Card
              key={f.path}
              className="p-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 uppercase text-[8.5px] font-bold"
                  style={{
                    backgroundColor: themeSpec.activeBg,
                    color: themeSpec.activeText,
                  }}
                >
                  {f.ext ? f.ext.slice(0, 4) : <FileIcon className="w-3 h-3" />}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium truncate">
                    {f.name}
                  </div>
                  <div
                    className="text-[9.5px]"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {formatBytes(f.sizeBytes)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={() => api.openPath(f.path)}
                  className="p-1 rounded hover:bg-white/10 cursor-pointer"
                  title="Open"
                >
                  <ExternalLink className="w-3 h-3" />
                </button>
                <button
                  onClick={() => api.revealInFolder(f.path)}
                  className="p-1 rounded hover:bg-white/10 cursor-pointer"
                  title="Reveal folder"
                >
                  <FolderOpen className="w-3 h-3" />
                </button>
                <button
                  onClick={() => api.copyText(f.path)}
                  className="p-1 rounded hover:bg-white/10 cursor-pointer"
                  title="Copy path"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  onClick={() => {
                    setPendingConvertPath(f.path);
                    setActiveTab("file-converter");
                  }}
                  className="p-1 rounded hover:bg-white/10 cursor-pointer"
                  title="Convert"
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
                <button
                  onClick={() => {
                    setPendingDropSharePath(f.path);
                    setActiveTab("vayli-drop");
                  }}
                  className="p-1 rounded hover:bg-white/10 cursor-pointer"
                  title="Share via Vayli Drop"
                >
                  <Wifi className="w-3 h-3" />
                </button>
                <button
                  onClick={() => persist(files.filter((x) => x.path !== f.path))}
                  className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                  title="Remove"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </Card>
          ))}
          <button
            onClick={pickFiles}
            className="w-full py-1 rounded-xl border border-dashed text-[10.5px] opacity-65 hover:opacity-100 cursor-pointer"
            style={{ borderColor: themeSpec.cardBorder }}
          >
            + Add more files
          </button>
        </div>
      )}
    </div>
  );
};
