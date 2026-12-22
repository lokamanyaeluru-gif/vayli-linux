import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import QRCode from "qrcode";
import {
  Copy,
  FolderOpen,
  Power,
  Send,
  Settings2,
  Share2,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api, safeListen } from "../lib/tauri";
import type { DropStatus } from "../types/vayli";
import { Card, formatBytes, PillButton, ThemedInput } from "../components/ui";

export const VayliDropTool: React.FC = () => {
  const {
    themeSpec,
    systemStats,
    pushToast,
    setSuppressAutoCollapse,
    pendingDropSharePath,
    setPendingDropSharePath,
  } = useVayli();

  const [status, setStatus] = useState<DropStatus | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [note, setNote] = useState("");

  const isConnected = systemStats?.network?.connected ?? true;

  const refresh = async () => {
    try {
      const s = await api.getDropStatus();
      setStatus(s);
      if (s.running && s.url) {
        QRCode.toDataURL(s.url, {
          width: 112,
          margin: 1,
          color: { dark: "#000000", light: "#ffffff" },
        })
          .then(setQrDataUrl)
          .catch(() => {});
      }
    } catch {
      // keep previous status if the backend is momentarily unavailable
    }
  };

  useEffect(() => {
    refresh();
    const u1 = safeListen("vayli-drop-received", () => refresh());
    const u2 = safeListen("vayli-drop-note", () => refresh());
    return () => {
      u1.then((fn) => fn());
      u2.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (!pendingDropSharePath) return;
    const path = pendingDropSharePath;
    (async () => {
      try {
        let s = await api.getDropStatus();
        if (!s.running) s = await api.startDropServer();
        s = await api.shareFileToDrop(path);
        setStatus(s);
        await refresh();
      } catch (e) {
        pushToast({
          kind: "banner",
          title: "Could not share file",
          subtitle: String(e),
        });
      } finally {
        setPendingDropSharePath(null);
      }
    })();
  }, [pendingDropSharePath, setPendingDropSharePath, pushToast]);

  const toggleServer = async () => {
    try {
      if (status?.running) {
        setStatus(await api.stopDropServer());
      } else {
        const s = await api.startDropServer();
        setStatus(s);
        if (s.url) {
          QRCode.toDataURL(s.url, { width: 112, margin: 1 })
            .then(setQrDataUrl)
            .catch(() => {});
        }
      }
    } catch (e) {
      pushToast({
        kind: "banner",
        title: "Vayli Drop server error",
        subtitle: String(e),
      });
    }
  };

  const shareFromDesktop = async () => {
    setSuppressAutoCollapse(true);
    try {
      const selected = await open({ multiple: false });
      if (typeof selected === "string") {
        try {
          if (!status?.running) await api.startDropServer();
          setStatus(await api.shareFileToDrop(selected));
          await refresh();
        } catch (e) {
          pushToast({
            kind: "banner",
            title: "Could not share file",
            subtitle: String(e),
          });
        }
      }
    } finally {
      setSuppressAutoCollapse(false);
    }
  };

  const sendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    try {
      if (!status?.running) await api.startDropServer();
      setStatus(await api.sendDropNote(note));
      setNote("");
    } catch (e) {
      pushToast({
        kind: "banner",
        title: "Could not send note",
        subtitle: String(e),
      });
    }
  };

  if (!isConnected) {
    return (
      <Card className="h-[196px] px-5 flex flex-col items-center justify-center text-center gap-2.5">
        <WifiOff className="w-5 h-5 text-zinc-400" />
        <div className="text-xs font-semibold">
          Connect to Wi-Fi or Ethernet
        </div>
        <PillButton
          active
          onClick={() => api.openNetworkSettings()}
          className="px-3 py-1 text-[11px]"
        >
          <Settings2 className="w-3 h-3" /> Open network settings
        </PillButton>
        <div
          className="text-[9.5px] flex items-center gap-1.5"
          style={{ color: themeSpec.textSecondary }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 animate-pulse" />
          Checking again automatically
        </div>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-3 py-1 h-[196px]">
      {/* Left: QR / Server Control */}
      <Card className="col-span-5 p-2.5 flex flex-col items-center justify-between text-center">
        {status?.running && qrDataUrl ? (
          <>
            <img
              src={qrDataUrl}
              alt="Vayli Drop QR"
              className="w-[82px] h-[82px] rounded-lg p-1 bg-white"
            />
            <button
              onClick={() => {
                api.copyText(status.url);
                pushToast({
                  kind: "clipboard",
                  title: "Copied LAN URL",
                  subtitle: status.url,
                });
              }}
              className="flex items-center gap-1 text-[9.5px] font-mono px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 cursor-pointer max-w-full truncate tabular-nums"
            >
              <span className="truncate">{status.url}</span>
              <Copy className="w-2.5 h-2.5 shrink-0" />
            </button>
            <div className="flex items-center gap-1 w-full">
              <PillButton
                onClick={toggleServer}
                className="flex-1 py-0.5 text-[10px]"
              >
                Stop
              </PillButton>
              <PillButton
                onClick={() => api.openPath(status.inboxDir)}
                className="p-1"
                title="Open Inbox"
              >
                <FolderOpen className="w-3 h-3" />
              </PillButton>
            </div>
          </>
        ) : (
          <div className="my-auto flex flex-col items-center gap-1.5">
            <Wifi className="w-5 h-5 opacity-80" />
            <div className="text-[11.5px] font-semibold truncate max-w-[140px]">
              {systemStats?.network?.ssid || "LAN Ready"}
            </div>
            <div
              className="text-[9.5px]"
              style={{ color: themeSpec.textSecondary }}
            >
              Phone transfer over Wi-Fi
            </div>
            <PillButton
              active
              onClick={toggleServer}
              className="mt-0.5 px-3 py-1 text-[10.5px]"
            >
              <Power className="w-3 h-3" /> Start Drop
            </PillButton>
          </div>
        )}
      </Card>

      {/* Right: Share & Transfer Feed */}
      <Card className="col-span-7 p-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <PillButton
            onClick={shareFromDesktop}
            className="px-2 py-0.5 text-[10px]"
          >
            <Share2 className="w-3 h-3" /> Share file
          </PillButton>
          <button
            onClick={() => api.openNetworkSettings()}
            className="text-[9.5px] opacity-60 hover:opacity-100 cursor-pointer"
          >
            Network settings
          </button>
        </div>

        <form onSubmit={sendNote} className="flex gap-1">
          <ThemedInput
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Send link or text to phone..."
            className="py-1 text-[11px]"
          />
          <PillButton active type="submit" className="px-2 py-1">
            <Send className="w-3 h-3" />
          </PillButton>
        </form>

        <div className="flex-1 overflow-y-auto vayli-scroll space-y-1 text-[10.5px]">
          {status?.receivedFiles.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between px-2 py-1 rounded-lg bg-emerald-500/10"
            >
              <span className="truncate">
                ↓ {f.name}{" "}
                <span className="opacity-55 tabular-nums">
                  ({formatBytes(f.sizeBytes)})
                </span>
              </span>
              <button
                onClick={() => api.revealInFolder(f.path)}
                className="p-0.5 hover:bg-white/10 rounded cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" />
              </button>
            </div>
          ))}
          {status?.sharedFiles.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between px-2 py-1 rounded-lg bg-white/5"
            >
              <span className="truncate">↑ {f.name}</span>
              <button
                onClick={async () =>
                  setStatus(await api.removeDropSharedFile(f.id))
                }
                className="text-rose-400 p-0.5 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
          {status?.notes.map((n) => (
            <div
              key={n.id}
              onClick={() => api.copyText(n.text)}
              className="px-2 py-1 rounded-lg bg-white/5 cursor-pointer truncate"
            >
              <b className="uppercase text-[9px] opacity-60 mr-1">{n.from}:</b>
              {n.text}
            </div>
          ))}
          {!status?.receivedFiles.length &&
            !status?.sharedFiles.length &&
            !status?.notes.length && (
              <div
                className="text-center py-4 text-[10px] opacity-55"
                style={{ color: themeSpec.textSecondary }}
              >
                Ready for LAN files & links
              </div>
            )}
        </div>
      </Card>
    </div>
  );
};
