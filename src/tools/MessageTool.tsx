import React, { useState } from "react";
import { Megaphone, Sparkles } from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { Card, PillButton, SectionHeader, ThemedInput } from "../components/ui";

const EMOJI_PRESETS = ["⚡", "🔥", "🎯", "🎧", "🚀", "☕", "💻", "🌙"];

export const MessageTool: React.FC = () => {
  const { pinnedMessage, setPinnedMessage, pushToast, themeSpec } = useVayli();
  const [bannerText, setBannerText] = useState("");

  const sendBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerText.trim()) return;
    pushToast(
      {
        kind: "banner",
        title: bannerText.trim(),
        subtitle: "Custom Live Activity Banner",
      },
      4500
    );
    setBannerText("");
  };

  return (
    <div className="space-y-3">
      <SectionHeader
        title="Notch Message & Banners"
        subtitle="Pin a scrolling marquee in your resting notch or push live alerts"
      />

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" style={{ color: themeSpec.accent }} />
            Pinned Resting Notch Status
          </div>
          <div className="flex items-center gap-1.5">
            <PillButton
              active={pinnedMessage.marquee}
              onClick={() =>
                setPinnedMessage({
                  ...pinnedMessage,
                  marquee: !pinnedMessage.marquee,
                })
              }
            >
              {pinnedMessage.marquee ? "Marquee Scroll" : "Static"}
            </PillButton>
            <PillButton
              active={pinnedMessage.enabled}
              onClick={() =>
                setPinnedMessage({
                  ...pinnedMessage,
                  enabled: !pinnedMessage.enabled,
                })
              }
            >
              {pinnedMessage.enabled ? "Visible in Notch" : "Hidden"}
            </PillButton>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {EMOJI_PRESETS.map((em) => (
            <button
              key={em}
              onClick={() => setPinnedMessage({ ...pinnedMessage, emoji: em })}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-sm cursor-pointer border"
              style={{
                background:
                  pinnedMessage.emoji === em
                    ? themeSpec.accentSoft
                    : "transparent",
                borderColor:
                  pinnedMessage.emoji === em
                    ? themeSpec.accent
                    : themeSpec.cardBorder,
              }}
            >
              {em}
            </button>
          ))}
        </div>

        <ThemedInput
          value={pinnedMessage.text}
          onChange={(e) =>
            setPinnedMessage({ ...pinnedMessage, text: e.target.value })
          }
          placeholder="Type your pinned focus mantra or status..."
        />
      </Card>

      <Card className="space-y-2">
        <div className="text-xs font-semibold flex items-center gap-1.5">
          <Megaphone className="w-3.5 h-3.5" style={{ color: themeSpec.accent }} />
          Trigger Temporary Live Activity Banner
        </div>
        <form onSubmit={sendBanner} className="flex gap-2">
          <ThemedInput
            value={bannerText}
            onChange={(e) => setBannerText(e.target.value)}
            placeholder="e.g. Standup in 5 minutes!"
          />
          <PillButton active type="submit">
            Send Pill Alert
          </PillButton>
        </form>
      </Card>
    </div>
  );
};
