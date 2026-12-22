import type { ThemeId } from "../types/vayli";

export interface ThemeSpec {
  id: ThemeId;
  name: string;
  tagline: string;
  isLight: boolean;
  swatch: string;
  swatchAccent: string;
  shellBg: string;
  shellBorder: string;
  shellShadow: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentSoft: string;
  activeBg: string;
  activeText: string;
  activeBorder: string;
  inputBg: string;
  earFill: string;
  extraClass?: string;
}

export const THEMES: Record<ThemeId, ThemeSpec> = {
  "pure-black": {
    id: "pure-black",
    name: "Pure Black",
    tagline: "OLED midnight obsidian",
    isLight: false,
    swatch: "#000000",
    swatchAccent: "#ffffff",
    shellBg: "#000000",
    shellBorder: "rgba(255,255,255,0.09)",
    shellShadow: "0 20px 50px rgba(0,0,0,0.92)",
    cardBg: "#0e0e0e",
    cardBorder: "rgba(255,255,255,0.015)",
    textPrimary: "#ffffff",
    textSecondary: "#a1a1a1",
    accent: "#e4e4e7",
    accentSoft: "rgba(255,255,255,0.10)",
    activeBg: "rgba(255,255,255,0.13)",
    activeText: "#ffffff",
    activeBorder: "rgba(255,255,255,0.18)",
    inputBg: "#111114",
    earFill: "#000000",
  },
  "ember-dark": {
    id: "ember-dark",
    name: "Ember Dark",
    tagline: "Warm charcoal & glowing amber",
    isLight: false,
    swatch: "#160e0a",
    swatchAccent: "#f97316",
    shellBg: "linear-gradient(180deg, #100907 0%, #19100b 100%)",
    shellBorder: "rgba(249,115,22,0.26)",
    shellShadow: "0 18px 46px rgba(0,0,0,0.84), 0 0 26px rgba(249,115,22,0.12)",
    cardBg: "rgba(249,115,22,0.07)",
    cardBorder: "rgba(249,115,22,0.18)",
    textPrimary: "#fff7ed",
    textSecondary: "#fdba74",
    accent: "#fb923c",
    accentSoft: "rgba(249,115,22,0.18)",
    activeBg: "rgba(249,115,22,0.26)",
    activeText: "#fff7ed",
    activeBorder: "rgba(251,146,60,0.55)",
    inputBg: "#1a110c",
    earFill: "#100907",
  },
  vivid: {
    id: "vivid",
    name: "Vivid",
    tagline: "Electric indigo & neon aura",
    isLight: false,
    swatch: "#150e2e",
    swatchAccent: "#a855f7",
    shellBg:
      "linear-gradient(155deg, #0d0a1f 0%, #181036 52%, #0e1830 100%)",
    shellBorder: "rgba(168,85,247,0.34)",
    shellShadow:
      "0 20px 50px rgba(8,4,24,0.85), 0 0 28px rgba(168,85,247,0.18)",
    cardBg: "rgba(168,85,247,0.09)",
    cardBorder: "rgba(192,132,252,0.22)",
    textPrimary: "#faf5ff",
    textSecondary: "#c4b5fd",
    accent: "#c084fc",
    accentSoft: "rgba(192,132,252,0.20)",
    activeBg: "rgba(168,85,247,0.30)",
    activeText: "#ffffff",
    activeBorder: "rgba(192,132,252,0.55)",
    inputBg: "#15102c",
    earFill: "#0d0a1f",
  },
  silver: {
    id: "silver",
    name: "Silver",
    tagline: "Brushed titanium light finish",
    isLight: true,
    swatch: "#dde1e8",
    swatchAccent: "#0f172a",
    shellBg: "linear-gradient(180deg, #eef0f4 0%, #d8dde6 100%)",
    shellBorder: "rgba(15,23,42,0.16)",
    shellShadow: "0 16px 40px rgba(15,23,42,0.26)",
    cardBg: "rgba(255,255,255,0.68)",
    cardBorder: "rgba(15,23,42,0.10)",
    textPrimary: "#0f172a",
    textSecondary: "#475569",
    accent: "#2563eb",
    accentSoft: "rgba(37,99,235,0.13)",
    activeBg: "#0f172a",
    activeText: "#ffffff",
    activeBorder: "#0f172a",
    inputBg: "#ffffff",
    earFill: "#eef0f4",
  },
  modern: {
    id: "modern",
    name: "Modern",
    tagline: "Refined graphite & cobalt",
    isLight: false,
    swatch: "#151923",
    swatchAccent: "#3b82f6",
    shellBg: "linear-gradient(180deg, #111520 0%, #171d2b 100%)",
    shellBorder: "rgba(148,163,184,0.18)",
    shellShadow: "0 18px 46px rgba(2,6,23,0.80)",
    cardBg: "rgba(255,255,255,0.05)",
    cardBorder: "rgba(148,163,184,0.13)",
    textPrimary: "#f1f5f9",
    textSecondary: "#94a3b8",
    accent: "#60a5fa",
    accentSoft: "rgba(59,130,246,0.18)",
    activeBg: "rgba(59,130,246,0.28)",
    activeText: "#ffffff",
    activeBorder: "rgba(96,165,250,0.50)",
    inputBg: "#121622",
    earFill: "#111520",
  },
  bento: {
    id: "bento",
    name: "Bento",
    tagline: "Structured tiles & mint highlight",
    isLight: false,
    swatch: "#121514",
    swatchAccent: "#10b981",
    shellBg: "#0f1113",
    shellBorder: "rgba(255,255,255,0.11)",
    shellShadow: "0 18px 44px rgba(0,0,0,0.80)",
    cardBg: "#171a1d",
    cardBorder: "rgba(255,255,255,0.085)",
    textPrimary: "#f4f7f5",
    textSecondary: "#9ca8a2",
    accent: "#34d399",
    accentSoft: "rgba(16,185,129,0.18)",
    activeBg: "rgba(16,185,129,0.24)",
    activeText: "#ecfdf5",
    activeBorder: "rgba(52,211,153,0.50)",
    inputBg: "#131619",
    earFill: "#0f1113",
  },
  "liquid-glass": {
    id: "liquid-glass",
    name: "Liquid Glass",
    tagline: "Obsidian glass & specular rim",
    isLight: false,
    swatch: "rgba(12,15,22,0.92)",
    swatchAccent: "#38bdf8",
    shellBg:
      "linear-gradient(165deg, rgba(16,20,29,0.94) 0%, rgba(7,9,14,0.96) 100%)",
    shellBorder: "rgba(255,255,255,0.18)",
    shellShadow:
      "0 14px 34px rgba(0,0,0,0.75), inset 0 -1px 0 rgba(255,255,255,0.12)",
    cardBg: "rgba(255,255,255,0.065)",
    cardBorder: "rgba(255,255,255,0.13)",
    textPrimary: "#f8fafc",
    textSecondary: "#cbd5e1",
    accent: "#38bdf8",
    accentSoft: "rgba(56,189,248,0.18)",
    activeBg: "rgba(56,189,248,0.22)",
    activeText: "#e0f2fe",
    activeBorder: "rgba(56,189,248,0.48)",
    inputBg: "rgba(12,15,22,0.85)",
    earFill: "rgba(14,18,26,0.95)",
    extraClass: "vayli-liquid-glass",
  },
};

export const THEME_LIST: ThemeSpec[] = Object.values(THEMES);
