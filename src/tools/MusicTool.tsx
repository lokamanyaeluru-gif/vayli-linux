import React, { useEffect, useRef, useState } from "react";
import {
  Disc3,
  Mic2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import type { LyricsResult } from "../types/vayli";
import { Card, ThemedSelect } from "../components/ui";

function fmtTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const MusicTool: React.FC = () => {
  const { media, refreshMedia, settings, updateSettings, themeSpec, volume } =
    useVayli();
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const lastTrackKey = useRef("");
  const activeLineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const key = `${media.title}::${media.artist}`;
    if (!media.title || key === lastTrackKey.current) return;
    lastTrackKey.current = key;
    setLoadingLyrics(true);
    api
      .fetchLyrics(media.title, media.artist)
      .then((res) => setLyrics(res))
      .finally(() => setLoadingLyrics(false));
  }, [media.title, media.artist]);

  const activeLineIdx = lyrics?.synced
    ? lyrics.lines.reduce(
        (acc, line, idx) =>
          line.timeSecs <= media.positionSecs + 0.35 ? idx : acc,
        0
      )
    : -1;

  useEffect(() => {
    activeLineRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [activeLineIdx]);

  const playerOptions = [
    { value: "auto", label: "Auto Player" },
    ...media.availablePlayers.map((p) => ({ value: p, label: p })),
  ];

  return (
    <div className="grid grid-cols-12 gap-3 py-1 h-[196px]">
      {/* Left: Artwork + Scrub + High-Contrast Transport */}
      <Card className="col-span-6 p-2.5 flex flex-col justify-between gap-1.5">
        <div className="flex items-center gap-2 min-w-0">
          {media.artUrl ? (
            <img
              src={media.artUrl}
              alt="Album Art"
              className="w-10 h-10 rounded-lg object-cover shrink-0"
            />
          ) : (
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: "rgba(255,255,255,0.04)",
                borderColor: themeSpec.cardBorder,
              }}
            >
              <Disc3 className="w-5 h-5 opacity-70" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[11.5px] font-semibold truncate">
              {media.title || "Nothing Playing"}
            </div>
            <div
              className="text-[10px] truncate"
              style={{ color: themeSpec.textSecondary }}
            >
              {media.artist || media.playerName || "MPRIS2 ready"}
            </div>
          </div>
        </div>

        {/* Scrub bar */}
        <div className="space-y-0.5">
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.floor(media.lengthSecs))}
            value={Math.floor(media.positionSecs)}
            onChange={(e) =>
              api
                .mediaSeek(Number(e.target.value), settings.preferredPlayer)
                .then(refreshMedia)
            }
            className="w-full h-1 cursor-pointer"
            style={{
              accentColor: themeSpec.isLight ? themeSpec.accent : "#ffffff",
            }}
          />
          <div
            className="flex justify-between text-[9px] font-mono tabular-nums"
            style={{ color: themeSpec.textSecondary }}
          >
            <span>{fmtTime(media.positionSecs)}</span>
            <span>{fmtTime(media.lengthSecs)}</span>
          </div>
        </div>

        {/* Transport + Volume */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <button
              onClick={() =>
                api.mediaPrevious(settings.preferredPlayer).then(refreshMedia)
              }
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() =>
                api.mediaPlayPause(settings.preferredPlayer).then(refreshMedia)
              }
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-[1.06]"
              style={{
                backgroundColor: themeSpec.isLight ? "#0f172a" : "#ffffff",
                color: themeSpec.isLight ? "#ffffff" : "#000000",
              }}
              title="Play / Pause"
            >
              {media.status === "Playing" ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 ml-0.5" />
              )}
            </button>
            <button
              onClick={() =>
                api.mediaNext(settings.preferredPlayer).then(refreshMedia)
              }
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1 w-16">
            <Volume2 className="w-3 h-3 shrink-0 opacity-60" />
            <input
              type="range"
              min={0}
              max={100}
              value={volume.muted ? 0 : volume.percent}
              onChange={(e) => api.setVolume(Number(e.target.value))}
              className="w-full h-1 cursor-pointer"
              style={{
                accentColor: themeSpec.isLight ? themeSpec.accent : "#ffffff",
              }}
            />
          </div>
        </div>
      </Card>

      {/* Right: Player Switcher + Synced LRC Lyrics */}
      <Card className="col-span-6 p-2.5 flex flex-col gap-1.5 min-w-0">
        <div className="flex items-center justify-between gap-1.5 shrink-0">
          <span className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 opacity-70 truncate">
            <Mic2 className="w-3 h-3 shrink-0" />
            {loadingLyrics ? "Loading" : lyrics?.synced ? "Synced" : "Lyrics"}
          </span>
          {media.availablePlayers.length > 0 && (
            <ThemedSelect
              value={settings.preferredPlayer}
              onChange={(v) => updateSettings({ preferredPlayer: v })}
              options={playerOptions}
              className="w-28 shrink-0"
            />
          )}
        </div>

        <div className="flex-1 overflow-y-auto vayli-scroll space-y-1 pr-0.5">
          {lyrics?.found && lyrics.lines.length > 0 ? (
            lyrics.lines.map((line, i) => {
              const isCurr = lyrics.synced && i === activeLineIdx;
              return (
                <div
                  key={i}
                  ref={isCurr ? activeLineRef : null}
                  onClick={() => {
                    if (lyrics.synced) {
                      api
                        .mediaSeek(line.timeSecs, settings.preferredPlayer)
                        .then(refreshMedia);
                    }
                  }}
                  className={`text-[10.5px] transition-all rounded px-1.5 py-0.5 ${lyrics.synced ? "cursor-pointer hover:bg-white/5" : ""}`}
                  style={{
                    color: isCurr
                      ? themeSpec.textPrimary
                      : themeSpec.textSecondary,
                    fontWeight: isCurr ? 600 : 400,
                  }}
                >
                  {line.text || "♪"}
                </div>
              );
            })
          ) : (
            <div
              className="h-full flex flex-col items-center justify-center text-center text-[10px] opacity-55 px-2"
              style={{ color: themeSpec.textSecondary }}
            >
              {media.title
                ? "No synced lyrics found."
                : "Play audio to load synced lyrics."}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};
