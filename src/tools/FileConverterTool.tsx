import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ArrowRight,
  CheckCircle2,
  FileUp,
  FolderOpen,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import type { ConvertResult } from "../types/vayli";
import { Card, formatBytes, PillButton, SectionHeader } from "../components/ui";

const FORMAT_GROUPS: Record<string, string[]> = {
  image: ["png", "jpg", "webp", "bmp", "gif", "ico", "avif"],
  video: ["mp4", "webm", "mkv", "mov", "gif", "mp3", "wav"],
  audio: ["mp3", "wav", "flac", "ogg", "m4a"],
  doc: ["html", "txt", "md", "pdf", "docx"],
};

function detectGroup(ext: string): keyof typeof FORMAT_GROUPS {
  const e = ext.toLowerCase();
  if (["png", "jpg", "jpeg", "webp", "bmp", "ico", "avif", "tiff"].includes(e))
    return "image";
  if (["mp4", "webm", "mkv", "mov", "avi", "gif"].includes(e)) return "video";
  if (["mp3", "wav", "flac", "ogg", "m4a", "aac"].includes(e)) return "audio";
  return "doc";
}

export const FileConverterTool: React.FC = () => {
  const {
    themeSpec,
    setSuppressAutoCollapse,
    pendingConvertPath,
    setPendingConvertPath,
    pushToast,
  } = useVayli();

  const [inputPath, setInputPath] = useState("");
  const [targetFormat, setTargetFormat] = useState("webp");
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<ConvertResult[]>([]);

  useEffect(() => {
    if (pendingConvertPath) {
      setInputPath(pendingConvertPath);
      const ext = pendingConvertPath.split(".").pop() || "";
      const grp = detectGroup(ext);
      const nextFmt =
        FORMAT_GROUPS[grp].find((f) => f !== ext.toLowerCase()) || "png";
      setTargetFormat(nextFmt);
      setPendingConvertPath(null);
    }
  }, [pendingConvertPath, setPendingConvertPath]);

  const pickFile = async () => {
    setSuppressAutoCollapse(true);
    try {
      const selected = await open({ multiple: false });
      if (typeof selected === "string") {
        setInputPath(selected);
        const ext = selected.split(".").pop() || "";
        const grp = detectGroup(ext);
        const nextFmt =
          FORMAT_GROUPS[grp].find((f) => f !== ext.toLowerCase()) || "png";
        setTargetFormat(nextFmt);
        setError(null);
      }
    } finally {
      setSuppressAutoCollapse(false);
    }
  };

  const runConvert = async () => {
    if (!inputPath) return;
    setConverting(true);
    setError(null);
    try {
      const res = await api.convertFile(inputPath, targetFormat);
      setHistory((prev) => [res, ...prev.slice(0, 9)]);
      pushToast({
        kind: "banner",
        title: "Conversion Complete",
        subtitle: res.outputPath.split("/").pop() || res.outputPath,
      });
    } catch (err) {
      setError(String(err));
    } finally {
      setConverting(false);
    }
  };

  const srcExt = inputPath ? inputPath.split(".").pop()?.toLowerCase() || "" : "";
  const group = srcExt ? detectGroup(srcExt) : "image";
  const targets = FORMAT_GROUPS[group];

  return (
    <div className="space-y-2.5">
      <SectionHeader
        title="File Converter"
        subtitle="100% local conversion via ImageMagick, ffmpeg & built-in doc engine"
      />

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <PillButton onClick={pickFile}>
            <FileUp className="w-3.5 h-3.5" /> Select Source File
          </PillButton>
          <div
            className="flex-1 text-xs truncate px-2.5 py-1.5 rounded-xl border"
            style={{
              borderColor: themeSpec.cardBorder,
              color: inputPath ? themeSpec.textPrimary : themeSpec.textSecondary,
            }}
          >
            {inputPath || "No file chosen yet (PNG, JPG, MP4, MP3, MD, HTML...)"}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="text-[11px] font-medium flex items-center gap-1"
              style={{ color: themeSpec.textSecondary }}
            >
              Output <ArrowRight className="w-3 h-3" />
            </span>
            {targets.map((fmt) => (
              <PillButton
                key={fmt}
                active={targetFormat === fmt}
                onClick={() => setTargetFormat(fmt)}
              >
                .{fmt.toUpperCase()}
              </PillButton>
            ))}
          </div>

          <PillButton
            active
            disabled={!inputPath || converting}
            onClick={runConvert}
          >
            {converting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {converting ? "Converting..." : "Convert Now"}
          </PillButton>
        </div>

        {error && (
          <div className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
            {error}
          </div>
        )}
      </Card>

      {history.length > 0 && (
        <div className="space-y-1.5 max-h-[135px] overflow-y-auto vayli-scroll">
          {history.map((h, i) => (
            <Card
              key={i}
              className="p-2 flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {h.outputPath.split("/").pop()}
                  </div>
                  <div
                    className="text-[10px]"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {formatBytes(h.outputSizeBytes)} • {h.toolUsed}
                  </div>
                </div>
              </div>
              <PillButton onClick={() => api.revealInFolder(h.outputPath)}>
                <FolderOpen className="w-3 h-3" /> Reveal
              </PillButton>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
