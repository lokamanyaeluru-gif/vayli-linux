import type { HomeWidgetId, ToolId } from "../types/vayli";

export interface ToolMeta {
  id: ToolId;
  name: string;
  shortName: string;
  headerSubtitle: string;
  description: string;
  category: "media" | "productivity" | "utilities" | "system" | "business";
}

export const TOOLS_REGISTRY: ToolMeta[] = [
  {
    id: "system-monitor",
    name: "System",
    shortName: "System",
    headerSubtitle: "Power · Network · Audio",
    description: "Battery, Wi-Fi, CPU/GPU/RAM/Disk & audio output",
    category: "system",
  },
  {
    id: "timers",
    name: "Timers",
    shortName: "Timers",
    headerSubtitle: "Focus & intervals",
    description: "Pomodoro ring, water tracker, countdowns & stopwatch",
    category: "productivity",
  },
  {
    id: "music",
    name: "Music",
    shortName: "Music",
    headerSubtitle: "Now Playing · Lyrics",
    description: "MPRIS2 playback, album art & synced LRC lyrics",
    category: "media",
  },
  {
    id: "clipboard",
    name: "Clipboard",
    shortName: "Clipboard",
    headerSubtitle: "History · Safe Mode",
    description: "Wayland history with images, pin & password exclusion",
    category: "productivity",
  },
  {
    id: "file-shelf",
    name: "File Shelf",
    shortName: "Shelf",
    headerSubtitle: "Parked files",
    description: "Temporary drag-and-drop Desk parking zone",
    category: "productivity",
  },
  {
    id: "vayli-drop",
    name: "Vayli Drop",
    shortName: "Drop",
    headerSubtitle: "LAN Wi-Fi Transfer",
    description: "Local HTTP/WebSocket transfer with QR code",
    category: "utilities",
  },
  {
    id: "screen-time",
    name: "Screen Time",
    shortName: "Screen",
    headerSubtitle: "Apps · Daily Goal",
    description: "Active window tracker & daily app breakdown",
    category: "system",
  },
  {
    id: "unit-converter",
    name: "Units",
    shortName: "Units",
    headerSubtitle: "Conversion",
    description: "Length, weight, temp, data & live currency",
    category: "utilities",
  },
  {
    id: "links",
    name: "Links",
    shortName: "Links",
    headerSubtitle: "Quick Bookmarks",
    description: "Quick-launch URL vault with favicons",
    category: "utilities",
  },
  {
    id: "clock",
    name: "Clock",
    shortName: "Clock",
    headerSubtitle: "Local Time & Date",
    description: "World clocks, time zones & quick alarms",
    category: "utilities",
  },
  {
    id: "notes",
    name: "Notes",
    shortName: "Notes",
    headerSubtitle: "Scratchpad & Tasks",
    description: "Instant scratchpad with markdown & checklists",
    category: "productivity",
  },
  {
    id: "calendar",
    name: "Calendar",
    shortName: "Calendar",
    headerSubtitle: "Agenda & Holidays",
    description: "Reminders, agenda & regional public holidays",
    category: "productivity",
  },
  {
    id: "file-converter",
    name: "File Converter",
    shortName: "Convert",
    headerSubtitle: "Local Media & Docs",
    description: "ImageMagick, ffmpeg & document converter",
    category: "utilities",
  },
  {
    id: "weather",
    name: "Weather",
    shortName: "Weather",
    headerSubtitle: "Open-Meteo Forecast",
    description: "Current conditions, hourly & 5-day forecast",
    category: "utilities",
  },
  {
    id: "message",
    name: "Message",
    shortName: "Message",
    headerSubtitle: "Notch Marquee & Banner",
    description: "Custom pinned marquee & live banners",
    category: "media",
  },
  {
    id: "analytics",
    name: "Analytics",
    shortName: "Analytics",
    headerSubtitle: "Plausible · DataFast",
    description: "Live visitors, pageviews & trend charts",
    category: "business",
  },
  {
    id: "revenue",
    name: "Revenue",
    shortName: "Revenue",
    headerSubtitle: "Stripe · Gumroad",
    description: "Daily/monthly revenue & recent sales",
    category: "business",
  },
  {
    id: "ai-coding",
    name: "AI Coding",
    shortName: "AI Code",
    headerSubtitle: "Agents & Tokens",
    description: "Local coding agent & 24h token tracker",
    category: "system",
  },
];

export const DEFAULT_DOCK_TOOLS: ToolId[] = [
  "system-monitor", "clipboard", "notes", "timers", "file-shelf", "vayli-drop",
  "weather", "clock", "unit-converter", "links", "message", "screen-time",
];

export const LEGACY_DOCK_TOOLS: ToolId[] = [
  "system-monitor",
  "timers",
  "screen-time",
  "music",
  "clipboard",
  "file-shelf",
  "vayli-drop",
  "unit-converter",
  "links",
  "clock",
];

export const DEFAULT_ENABLED_TOOLS: Record<ToolId, boolean> = TOOLS_REGISTRY.reduce(
  (acc, t) => {
    acc[t.id] = true;
    return acc;
  },
  {} as Record<ToolId, boolean>
);

export const HOME_WIDGET_REGISTRY: { id: HomeWidgetId; label: string }[] = [
  { id: "screenTime", label: "Screen Time" },
  { id: "system", label: "System" },
  { id: "focus", label: "Focus" },
  { id: "weather", label: "Weather" },
  { id: "clipboard", label: "Clipboard" },
  { id: "notes", label: "Notes" },
  { id: "clock", label: "Clock" },
  { id: "calendar", label: "Calendar" },
  { id: "nowPlaying", label: "Now Playing" },
  { id: "fileConverter", label: "File Converter" },
  { id: "message", label: "Message" },
  { id: "water", label: "Water" },
  { id: "stopwatch", label: "Stopwatch" },
  { id: "analytics", label: "Analytics" },
  { id: "revenue", label: "Revenue" },
  { id: "aiCoding", label: "AI Coding" },
];

export const DEFAULT_HOME_WIDGETS: Record<HomeWidgetId, boolean> = {
  screenTime: true,
  system: true,
  focus: true,
  weather: false,
  clipboard: false,
  notes: false,
  clock: false,
  calendar: false,
  nowPlaying: false,
  fileConverter: false,
  message: false,
  water: false,
  stopwatch: false,
  analytics: false,
  revenue: false,
  aiCoding: false,
};
