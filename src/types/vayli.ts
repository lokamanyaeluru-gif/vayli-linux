export type NotchStyle = "notch" | "island" | "line";

export type ThemeId =
  | "pure-black"
  | "ember-dark"
  | "vivid"
  | "silver"
  | "modern"
  | "bento"
  | "liquid-glass";

export type EyeStyle = "classic" | "cute" | "cyber" | "cat";
export type GameModeBehavior = "auto-hide" | "game-hud" | "normal";
export type NotchVisibility = "always" | "smart" | "minimal" | "hidden";
export type RestingLayout = "corners" | "center";
export type OpensOn = "hover" | "click";
export type TimeFormat = "system" | "12h" | "24h";
export type TempUnit = "C" | "F";
export type WindUnit = "kmh" | "mph";
export type ClockStyle = "digital" | "analog";
export type ShadowLevel = "none" | "subtle" | "medium" | "deep";
export type SoftEdgeLevel = "none" | "low" | "medium" | "high";
export type NotchBorderMode = "theme" | "wallpaper" | "rgb";
export type NotchBorderSpeed = "slow" | "normal" | "fast";
export type EventDeliveryMode = "notch-only" | "notch-and-os";
export type ClipboardRetention = "7d" | "30d" | "forever";

export type ToolId =
  | "music"
  | "clipboard"
  | "file-shelf"
  | "file-converter"
  | "notes"
  | "timers"
  | "calendar"
  | "clock"
  | "links"
  | "unit-converter"
  | "message"
  | "screen-time"
  | "vayli-drop"
  | "weather"
  | "system-monitor"
  | "analytics"
  | "revenue"
  | "ai-coding";

export type ActiveTab = "home" | ToolId;

export type HomeWidgetId =
  | "system"
  | "focus"
  | "screenTime"
  | "weather"
  | "clipboard"
  | "notes"
  | "clock"
  | "calendar"
  | "nowPlaying"
  | "fileConverter"
  | "message"
  | "water"
  | "stopwatch"
  | "analytics"
  | "revenue"
  | "aiCoding";

export interface VayliSettings {
  // General
  globalHotkey: string;
  timeFormat: TimeFormat;
  tempUnit: TempUnit;
  windUnit: WindUnit;
  language: string;

  // Notch
  notchStyle: NotchStyle;
  notchVisibility: NotchVisibility;
  restingScale: number; // 70..120 (default 90)
  restingLayout: RestingLayout;
  opensOn: OpensOn;
  hoverToExpand: boolean;
  hoverDelayMs: number;
  collapseDelayMs: number;
  monitorName: string; // "auto" or monitor name
  showNotch: boolean;
  hideInFullscreen: boolean;
  showEventsOverApps: boolean;
  greetings: {
    dayTime: boolean;
    festival: boolean;
    userName: string;
  };
  gameModeBehavior: GameModeBehavior;
  gameModeFreeGpu: boolean;
  gameStatsOverlay: boolean;
  gameApps: string[];
  petEnabled: boolean;
  eyesEnabled: boolean;
  eyeStyle: EyeStyle;
  clockStyle: ClockStyle;
  showDate: boolean;
  showBattery: boolean;
  showNowPlaying: boolean;
  showBluetooth: boolean;
  edgeLightEnabled: boolean;
  edgeLightColor: string;
  edgeLightIntensity: number;
  edgeLightThickness: number;

  // Appearance
  theme: ThemeId;
  closedOpacity: number; // 0.35..1.0
  expandedWidth: number; // default 520 ("Comfortable")
  expandedHeight: number; // default 348
  outlineEnabled: boolean;
  outlineWidth: 1 | 2 | 3;
  tintOutlineFromWallpaper: boolean;
  notchBorderAnimation: boolean;
  notchBorderMode: NotchBorderMode;
  notchBorderSpeed: NotchBorderSpeed;
  notchBorderIntensity: number; // 0.25..1.0
  shadowLevel: ShadowLevel;
  softEdge: SoftEdgeLevel;

  // Modules & Dock
  dockTools: ToolId[];
  enabledTools: Record<ToolId, boolean>;
  homeWidgets: Record<HomeWidgetId, boolean>;
  preferredPlayer: string;

  // Live Activities
  liveActivities: {
    lowBattery30: boolean;
    lowBattery20: boolean;
    charged80: boolean;
    media: boolean;
    timer: boolean;
    volume: boolean;
    clipboard: boolean;
    waterReminders: boolean;
    calendarAlerts: boolean;
    banner: boolean;
    deliveryMode: EventDeliveryMode;
    eventDurationSecs: 2 | 3 | 5;
  };

  // Privacy
  privacy: {
    clipboardHistoryEnabled: boolean;
    clipboardRetention: ClipboardRetention;
    idlePrivacyReset: boolean;
    weatherLocation: string;
    autoWeeklyBackup: boolean;
    showFaviconsInLinks: boolean;
  };
}

export interface PinnedMessageState {
  enabled: boolean;
  text: string;
  emoji: string;
  marquee: boolean;
  accent: string;
}

export interface WaterState {
  date: string;
  glasses: number;
  goal: number;
  nextReminderMins: number;
}

export interface MediaState {
  status: "Playing" | "Paused" | "Stopped" | "None" | string;
  title: string;
  artist: string;
  album: string;
  artUrl: string;
  positionSecs: number;
  lengthSecs: number;
  playerName: string;
  availablePlayers: string[];
}

export interface LyricLine {
  timeSecs: number;
  text: string;
}

export interface LyricsResult {
  found: boolean;
  synced: boolean;
  lines: LyricLine[];
  plain: string;
}

export interface ClipboardItem {
  id: string;
  kind: "text" | "link" | "image" | string;
  content: string;
  imageDataUrl?: string | null;
  mime: string;
  hash: string;
  pinned: boolean;
  createdAt: number;
  sourceApp: string;
}

export interface MonitorInfo {
  id: number;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  scale: number;
  refreshRate: number;
  focused: boolean;
}

export interface ActiveWindowInfo {
  appClass: string;
  title: string;
  fullscreen: boolean;
  monitor: string;
  pid: number;
}

export interface GpuStats {
  name: string;
  vendor: string;
  utilizationPct: number;
  memUsedMb: number;
  memTotalMb: number;
  tempC: number;
}

export interface BatteryInfo {
  present: boolean;
  percent: number;
  status: string;
  charging: boolean;
  healthPct?: number | null;
  timeRemainingMins?: number | null;
}

export interface NetworkInfo {
  connected: boolean;
  kind: string;
  ssid: string;
  signalPct: number;
}

export interface AudioSink {
  name: string;
  description: string;
  isDefault: boolean;
}

export interface StorageStats {
  dataDir: string;
  clipboardBytes: number;
  notesBytes: number;
  screentimeBytes: number;
  totalBytes: number;
}

export interface SystemStats {
  cpuUsagePct: number;
  cpuCores: number[];
  cpuBrand: string;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPct: number;
  diskUsedGb: number;
  diskTotalGb: number;
  diskPct: number;
  netDownKbps: number;
  netUpKbps: number;
  gpu: GpuStats | null;
  battery: BatteryInfo;
  network: NetworkInfo;
  uptimeSecs: number;
  loadAvg1m: number;
}

export interface VolumeState {
  percent: number;
  muted: boolean;
}

export interface DayScreenTime {
  date: string;
  totalSecs: number;
  apps: Record<string, number>;
  hourlySecs: number[];
}

export interface ScreenTimeSummary {
  today: DayScreenTime;
  history: DayScreenTime[];
  activeWindow: ActiveWindowInfo;
}

export interface FileMeta {
  path: string;
  name: string;
  ext: string;
  sizeBytes: number;
  isDir: boolean;
}

export interface ConvertResult {
  inputPath: string;
  outputPath: string;
  outputSizeBytes: number;
  toolUsed: string;
}

export interface DropFileItem {
  id: string;
  name: string;
  path: string;
  sizeBytes: number;
  direction: "received" | "shared" | string;
  createdAt: number;
}

export interface DropNoteItem {
  id: string;
  text: string;
  from: "phone" | "desktop" | string;
  createdAt: number;
}

export interface DropStatus {
  running: boolean;
  url: string;
  ip: string;
  port: number;
  inboxDir: string;
  sharedFiles: DropFileItem[];
  receivedFiles: DropFileItem[];
  notes: DropNoteItem[];
}

export interface AnalyticsData {
  provider: string;
  liveVisitors: number;
  pageviews: number;
  visitors: number;
  bounceRate: number;
  avgDurationSecs: number;
  series: [string, number][];
  isLive: boolean;
  note?: string | null;
}

export interface SaleItem {
  id: string;
  customer: string;
  product: string;
  amountUsd: number;
  createdAt: number;
}

export interface RevenueData {
  provider: string;
  todayUsd: number;
  monthUsd: number;
  mrrEstimateUsd: number;
  recentSales: SaleItem[];
  isLive: boolean;
}

export interface AiAgentProcess {
  name: string;
  pid: number;
  memMb: number;
}

export interface AiCodingScan {
  activeAgents: AiAgentProcess[];
  detectedSessions24h: number;
  estimatedTokens24h: number;
  estimatedCostUsd: number;
  breakdownByTool: Record<string, number>;
}

export interface CountdownTimer {
  id: string;
  label: string;
  totalSecs: number;
  remainingSecs: number;
  running: boolean;
  kind: "pomodoro" | "countdown";
}

export interface ToastActivity {
  id: string;
  kind: "volume" | "clipboard" | "banner" | "drop" | "alarm" | "battery" | "greeting";
  title: string;
  subtitle?: string;
  percent?: number;
  muted?: boolean;
  expiresAt: number;
}
