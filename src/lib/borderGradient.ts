import type { ThemeSpec } from "./themes";
import type { NotchBorderMode, NotchBorderSpeed } from "../types/vayli";

export interface BorderPalette {
  stops: [string, string, string, string, string];
  glowColor: string;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace(/^#/, "").trim();
  if (clean.length < 6) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return null;
  return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function shiftColor(hex: string, factor: number, mixWhite = 0): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const [r, g, b] = rgb.map((ch) => ch * factor + 255 * mixWhite);
  return rgbToHex(r, g, b);
}

export function getBorderDurationSecs(speed: NotchBorderSpeed): number {
  if (speed === "slow") return 8.5;
  if (speed === "fast") return 2.4;
  return 4.6;
}

export function getAnimatedBorderPalette(
  mode: NotchBorderMode,
  themeSpec: ThemeSpec,
  wallpaperTint: string | null
): BorderPalette {
  if (mode === "rgb") {
    return {
      stops: ["#38bdf8", "#a855f7", "#ec4899", "#f59e0b", "#38bdf8"],
      glowColor: "#a855f7",
    };
  }

  if (mode === "wallpaper" && wallpaperTint) {
    const bright = shiftColor(wallpaperTint, 1.0, 0.32);
    const deep = shiftColor(wallpaperTint, 0.55, 0.02);
    return {
      stops: [wallpaperTint, bright, "#ffffff", deep, wallpaperTint],
      glowColor: wallpaperTint,
    };
  }

  // "theme" mode (or wallpaper fallback if tint unavailable)
  const base =
    themeSpec.id === "pure-black"
      ? "#38bdf8"
      : themeSpec.accent.startsWith("#")
        ? themeSpec.accent
        : "#38bdf8";

  if (themeSpec.id === "pure-black") {
    return {
      stops: ["#38bdf8", "#818cf8", "#e4e4e7", "#6366f1", "#38bdf8"],
      glowColor: "#60a5fa",
    };
  }

  const bright = shiftColor(base, 1.0, 0.35);
  const deep = shiftColor(base, 0.6, 0.04);
  return {
    stops: [base, bright, "#ffffff", deep, base],
    glowColor: base,
  };
}
