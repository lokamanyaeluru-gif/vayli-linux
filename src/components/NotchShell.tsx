import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Cpu,
  BarChart3,
  Bot,
  Calendar,
  ClipboardList,
  Clock,
  CloudSun,
  DollarSign,
  Folder,
  Home,
  ChartNoAxesColumnDecreasing,
  Link2,
  MessageSquareText,
  Music2,
  Blend,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Settings,
  StickyNote,
  Timer,
  Smartphone,
  X,
} from "lucide-react";
import { COMFORTABLE_WIDTH, useVayli } from "../context/VayliContext";
import {
  getAnimatedBorderPalette,
  getBorderDurationSecs,
} from "../lib/borderGradient";
import { api } from "../lib/tauri";
import { tr } from "../lib/i18n";
import { THEME_LIST } from "../lib/themes";
import { TOOLS_REGISTRY } from "../lib/toolsRegistry";
import type { ToolId } from "../types/vayli";
import { GameStatsHud } from "./GameStatsHud";
import {
  formatLongDate,
  formatShortDate,
  getRestingWindowSize,
  MiniBatteryGlyph,
  RestingPill,
} from "./RestingPill";

export const TOOL_ICONS: Record<
  ToolId,
  React.FC<{ className?: string; style?: React.CSSProperties }>
> = {
  music: Music2,
  clipboard: ClipboardList,
  "file-shelf": Folder,
  "file-converter": RefreshCw,
  notes: StickyNote,
  timers: Timer,
  calendar: Calendar,
  clock: Clock,
  links: Link2,
  "unit-converter": Ruler,
  message: MessageSquareText,
  "screen-time": ChartNoAxesColumnDecreasing,
  "vayli-drop": Smartphone,
  weather: CloudSun,
  "system-monitor": Cpu,
  analytics: BarChart3,
  revenue: DollarSign,
  "ai-coding": Bot,
};

interface NotchShellProps {
  renderContent: () => React.ReactNode;
}

export const NotchShell: React.FC<NotchShellProps> = ({ renderContent }) => {
  const {
    settings,
    updateSettings,
    resetExpandedSize,
    toggleDockTool,
    themeSpec,
    expanded,
    expandSource,
    openNotch,
    closeNotch,
    pinned,
    setPinned,
    activeTab,
    setActiveTab,
    manualGameHud,
    isFullscreenApp,
    isGaming,
    gpuSavingActive,
    wallpaperTint,
    suppressAutoCollapse,
    media,
    systemStats,
    activeRunningTimer,
    toast,
    pinnedMessage,
  } = useVayli();

  const [hovered, setHovered] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [showAddToDock, setShowAddToDock] = useState(false);
  const [dockSearch, setDockSearch] = useState("");

  const hoverTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const expandGraceUntilRef = useRef<number>(0);
  const collapseCooldownUntilRef = useRef<number>(0);
  const pointerEnteredExpandedRef = useRef<boolean>(false);
  const expandedRectRef = useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const restingRectRef = useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
  }>({ x: 796, y: 0, width: 328, height: 39 });
  const resizeStartRef = useRef<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const gameAutoHide =
    !manualGameHud &&
    ((isFullscreenApp && settings.hideInFullscreen) ||
      (isGaming && settings.gameModeBehavior === "auto-hide")) &&
    !expanded;

  const showGameHud =
    !expanded &&
    (manualGameHud ||
      (isGaming &&
        settings.gameStatsOverlay &&
        settings.gameModeBehavior === "game-hud"));

  const restingSize = getRestingWindowSize(
    settings,
    media,
    activeRunningTimer,
    toast,
    pinnedMessage,
    hovered
  );

  const cancelTimers = useCallback(() => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (leaveTimerRef.current) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const triggerExpand = useCallback(
    (source: "hover" | "click" | "hotkey") => {
      cancelTimers();
      expandGraceUntilRef.current = Date.now() + 480;
      pointerEnteredExpandedRef.current = source !== "hotkey";
      const mon = settings.monitorName === "auto" ? null : settings.monitorName;
      const winW = settings.expandedWidth + 40;
      const winH =
        settings.expandedHeight + (settings.notchStyle === "notch" ? 18 : 26);

      api.positionNotch(mon, winW, winH, 0).then((rect) => {
        expandedRectRef.current = rect;
      });
      openNotch(source);
    },
    [
      cancelTimers,
      openNotch,
      settings.expandedHeight,
      settings.expandedWidth,
      settings.monitorName,
      settings.notchStyle,
    ]
  );

  // Keep Hyprland/OS window bounds synced cleanly
  useEffect(() => {
    const mon = settings.monitorName === "auto" ? null : settings.monitorName;
    if (expanded) {
      expandGraceUntilRef.current = Math.max(
        expandGraceUntilRef.current,
        Date.now() + 420
      );
      if (expandSource === "hotkey") {
        pointerEnteredExpandedRef.current = false;
      }
      const winW = settings.expandedWidth + 40;
      const winH =
        settings.expandedHeight + (settings.notchStyle === "notch" ? 18 : 26);
      api.positionNotch(mon, winW, winH, 0).then((rect) => {
        expandedRectRef.current = rect;
      });
    } else if (showGameHud) {
      expandedRectRef.current = null;
      setShowAddToDock(false);
      api.positionNotch(mon, 520, 48, 4);
    } else if (gameAutoHide) {
      expandedRectRef.current = null;
      setShowAddToDock(false);
      api.positionNotch(mon, 160, 8, 0);
    } else {
      expandedRectRef.current = null;
      setShowAddToDock(false);
      const id = window.setTimeout(() => {
        api
          .positionNotch(mon, restingSize.width, restingSize.height, 0)
          .then((rect) => {
            restingRectRef.current = rect;
          });
      }, 150);
      return () => window.clearTimeout(id);
    }
  }, [
    expanded,
    expandSource,
    showGameHud,
    gameAutoHide,
    settings.expandedWidth,
    settings.expandedHeight,
    settings.monitorName,
    settings.notchStyle,
    restingSize.width,
    restingSize.height,
  ]);

  // Bulletproof Wayland/Hyprland global cursor Hover-to-Expand watcher
  // Works reliably even when Vayli is unfocused (no_initial_focus = true).
  useEffect(() => {
    if (
      expanded ||
      settings.opensOn !== "hover" ||
      showGameHud ||
      gameAutoHide ||
      !settings.showNotch ||
      settings.notchVisibility === "hidden"
    ) {
      return;
    }

    let active = true;
    const pollId = window.setInterval(async () => {
      if (!active || Date.now() < collapseCooldownUntilRef.current) return;
      const pos = await api.getCursorPos();
      if (!active || !pos) return;
      const rect = restingRectRef.current;
      const inside =
        pos.x >= rect.x - 4 &&
        pos.x <= rect.x + rect.width + 4 &&
        pos.y >= rect.y &&
        pos.y <= rect.y + rect.height + 4;

      if (inside) {
        setHovered(true);
        if (!hoverTimerRef.current) {
          hoverTimerRef.current = window.setTimeout(() => {
            hoverTimerRef.current = null;
            triggerExpand("hover");
          }, settings.hoverDelayMs);
        }
      } else {
        setHovered(false);
        if (hoverTimerRef.current) {
          window.clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
      }
    }, 85);

    return () => {
      active = false;
      window.clearInterval(pollId);
    };
  }, [
    expanded,
    settings.opensOn,
    settings.hoverDelayMs,
    settings.showNotch,
    settings.notchVisibility,
    showGameHud,
    gameAutoHide,
    triggerExpand,
  ]);

  // Reliable Wayland/Hyprland global cursor bounds auto-collapse
  useEffect(() => {
    if (
      !expanded ||
      pinned ||
      resizing ||
      suppressAutoCollapse ||
      showAddToDock
    ) {
      if (leaveTimerRef.current) {
        window.clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = null;
      }
      return;
    }

    let active = true;
    const pollId = window.setInterval(async () => {
      if (!active || Date.now() < expandGraceUntilRef.current) return;
      const rect = expandedRectRef.current;
      if (!rect) return;
      const pos = await api.getCursorPos();
      if (!active || !pos) return;

      const pad = 16;
      const inside =
        pos.x >= rect.x - pad &&
        pos.x <= rect.x + rect.width + pad &&
        pos.y >= rect.y - 8 &&
        pos.y <= rect.y + rect.height + pad;

      if (inside) {
        pointerEnteredExpandedRef.current = true;
        if (leaveTimerRef.current) {
          window.clearTimeout(leaveTimerRef.current);
          leaveTimerRef.current = null;
        }
      } else if (pointerEnteredExpandedRef.current) {
        const tag = document.activeElement?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
          return;
        }
        if (!leaveTimerRef.current) {
          leaveTimerRef.current = window.setTimeout(() => {
            leaveTimerRef.current = null;
            closeNotch();
          }, settings.collapseDelayMs);
        }
      }
    }, 140);

    return () => {
      active = false;
      window.clearInterval(pollId);
    };
  }, [
    expanded,
    pinned,
    resizing,
    suppressAutoCollapse,
    showAddToDock,
    settings.collapseDelayMs,
    closeNotch,
  ]);

  const handlePillEnter = () => {
    setHovered(true);
    if (leaveTimerRef.current) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (!expanded && settings.opensOn === "hover" && !showGameHud) {
      hoverTimerRef.current = window.setTimeout(() => {
        triggerExpand("hover");
      }, settings.hoverDelayMs);
    }
  };

  const handlePillLeave = () => {
    setHovered(false);
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleExpandedEnter = () => {
    pointerEnteredExpandedRef.current = true;
    if (leaveTimerRef.current) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  // Resizable expanded dimensions drag handler
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      if (!resizeStartRef.current) return;
      const dx = (e.clientX - resizeStartRef.current.x) * 2;
      const dy = e.clientY - resizeStartRef.current.y;
      const nextW = Math.round(
        Math.max(500, Math.min(980, resizeStartRef.current.w + dx))
      );
      const nextH = Math.round(
        Math.max(240, Math.min(620, resizeStartRef.current.h + dy))
      );
      updateSettings({ expandedWidth: nextW, expandedHeight: nextH });
    };
    const onUp = () => {
      setResizing(false);
      resizeStartRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [resizing, updateSettings]);

  // Escape key closes Add-to-Dock or collapses notch
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showAddToDock) {
          setShowAddToDock(false);
        } else if (expanded) {
          setPinned(false);
          closeNotch();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded, showAddToDock, closeNotch, setPinned]);

  // Header metadata matching Real Vayli v1.1.101
  const currentToolMeta =
    activeTab === "home"
      ? null
      : TOOLS_REGISTRY.find((t) => t.id === activeTab) || null;
  const headerTitle = currentToolMeta
    ? tr(settings.language, `tool.${currentToolMeta.id}`, currentToolMeta.name)
    : tr(settings.language, "tool.home", "Home");
  const headerSubtitle = activeTab === "screen-time"
    ? formatShortDate(new Date())
    : currentToolMeta
    ? currentToolMeta.headerSubtitle
    : formatLongDate(new Date());

  const visibleDockTools = settings.dockTools.filter(
    (id) => settings.enabledTools[id]
  );

  const cycleTheme = () => {
    const idx = THEME_LIST.findIndex((t) => t.id === settings.theme);
    const next = THEME_LIST[(idx + 1) % THEME_LIST.length];
    updateSettings({ theme: next.id });
  };

  const isNotch = settings.notchStyle === "notch";
  const effectiveOutlineColor =
    settings.tintOutlineFromWallpaper && wallpaperTint
      ? `${wallpaperTint}99`
      : themeSpec.shellBorder;
  const borderStyle = settings.outlineEnabled
    ? `${settings.outlineWidth}px solid ${effectiveOutlineColor}`
    : "none";
  const softEdgeFilter =
    gpuSavingActive || settings.softEdge === "none"
      ? undefined
      : settings.softEdge === "high"
        ? `drop-shadow(0 14px 28px ${settings.tintOutlineFromWallpaper && wallpaperTint ? `${wallpaperTint}44` : "rgba(0,0,0,0.88)"})`
        : settings.softEdge === "medium"
          ? `drop-shadow(0 9px 18px ${settings.tintOutlineFromWallpaper && wallpaperTint ? `${wallpaperTint}33` : "rgba(0,0,0,0.75)"})`
          : `drop-shadow(0 4px 10px ${settings.tintOutlineFromWallpaper && wallpaperTint ? `${wallpaperTint}22` : "rgba(0,0,0,0.58)"})`;
  const shadowStyle =
    gpuSavingActive || settings.shadowLevel === "none"
      ? "none"
      : settings.shadowLevel === "deep"
        ? "0 24px 64px rgba(0,0,0,0.9)"
        : settings.shadowLevel === "medium"
          ? "0 18px 46px rgba(0,0,0,0.78)"
          : themeSpec.shellShadow;

  const isCustomSize = settings.expandedWidth !== COMFORTABLE_WIDTH;
  const batteryPct = systemStats?.battery?.present
    ? systemStats.battery.percent
    : null;

  return (
    <div className="w-full h-full flex flex-col items-center justify-start bg-transparent">
      {gameAutoHide ? (
        <div
          onClick={() => triggerExpand("click")}
          className="w-24 h-1.5 rounded-b-full bg-white/15 hover:bg-white/45 transition-all cursor-pointer"
          title="Vayli hidden (Game Mode) — click to open"
        />
      ) : showGameHud ? (
        <GameStatsHud />
      ) : !expanded ? (
        <RestingPill
          hovered={hovered}
          onPillMouseEnter={handlePillEnter}
          onPillMouseLeave={handlePillLeave}
          onClick={() => triggerExpand("click")}
        />
      ) : (
        (() => {
          const earR = 16;
          const botR = 22;
          const bw = settings.expandedWidth;
          const bh = settings.expandedHeight;
          const totalW = bw + earR * 2;
          const useUnifiedSvg = isNotch && settings.theme === "pure-black";
          const right = totalW - earR;
          const expBottom = bh - botR;
          const expPath = `M0 0 A${earR} ${earR} 0 0 1 ${earR} ${earR}
            V${expBottom} a${botR} ${botR} 0 0 0 ${botR} ${botR}
            H${right - botR} a${botR} ${botR} 0 0 0 ${botR} ${-botR}
            V${earR} A${earR} ${earR} 0 0 1 ${totalW} 0 Z`;
          // Mathematically exact open-top continuous outline path (concave ears + sides + bottom corners, open at y=0)
          const inset = 1;
          const outlineBotR = botR - inset;
          const expOutlinePath = `M${inset} ${inset} A${earR} ${earR} 0 0 1 ${earR + inset} ${earR + inset}
            V${expBottom} A${outlineBotR} ${outlineBotR} 0 0 0 ${earR + botR} ${bh - inset}
            H${right - botR} A${outlineBotR} ${outlineBotR} 0 0 0 ${right - inset} ${expBottom}
            V${earR + inset} A${earR} ${earR} 0 0 1 ${totalW - inset} ${inset}`;
          const borderIntensity = Math.max(
            0.25,
            Math.min(1, settings.notchBorderIntensity ?? 0.85)
          );
          const borderPalette = getAnimatedBorderPalette(
            settings.notchBorderMode,
            themeSpec,
            wallpaperTint
          );
          const borderDurSecs = getBorderDurationSecs(settings.notchBorderSpeed);
          const showAnimatedBorder = Boolean(settings.notchBorderAnimation);

          return (
        <div
          onMouseEnter={handleExpandedEnter}
          className="relative flex items-start justify-center"
          style={{
            marginTop: isNotch ? 0 : 8,
            width: isNotch ? totalW : bw,
            height: bh,
          }}
        >
          {/* Single unified continuous OLED black silhouette (ZERO ear seam!) */}
          {useUnifiedSvg && (
            <svg
              width={totalW}
              height={bh}
              viewBox={`0 0 ${totalW} ${bh}`}
              className="absolute inset-0 pointer-events-none"
              style={{ filter: softEdgeFilter }}
            >
              {showAnimatedBorder && (
                <defs>
                  <linearGradient
                    id="vayliExpAnimBorder"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                    gradientUnits="objectBoundingBox"
                  >
                    <stop offset="0%" stopColor={borderPalette.stops[0]} />
                    <stop offset="25%" stopColor={borderPalette.stops[1]} />
                    <stop offset="50%" stopColor={borderPalette.stops[2]} />
                    <stop offset="75%" stopColor={borderPalette.stops[3]} />
                    <stop offset="100%" stopColor={borderPalette.stops[4]} />
                    {!gpuSavingActive && (
                      <animateTransform
                        attributeName="gradientTransform"
                        type="rotate"
                        from="0 0.5 0.5"
                        to="360 0.5 0.5"
                        dur={`${borderDurSecs}s`}
                        repeatCount="indefinite"
                      />
                    )}
                  </linearGradient>
                </defs>
              )}
              <path d={expPath} fill="#000000" />
              {showAnimatedBorder ? (
                <>
                  <path
                    d={expOutlinePath}
                    fill="none"
                    stroke="url(#vayliExpAnimBorder)"
                    strokeWidth={Math.max(1.25, settings.outlineWidth) + 2.8}
                    strokeOpacity={borderIntensity * 0.24}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={expOutlinePath}
                    fill="none"
                    stroke="url(#vayliExpAnimBorder)"
                    strokeWidth={Math.max(1.4, settings.outlineWidth)}
                    strokeOpacity={borderIntensity}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {!gpuSavingActive && (
                    <path
                      d={expOutlinePath}
                      pathLength={1000}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={Math.max(1.25, settings.outlineWidth)}
                      strokeOpacity={borderIntensity * 0.42}
                      strokeDasharray="120 880"
                      strokeLinecap="round"
                      className="vayli-border-flow"
                      style={{ animationDuration: `${borderDurSecs}s` }}
                    />
                  )}
                </>
              ) : (
                settings.outlineEnabled && (
                  <path
                    d={expOutlinePath}
                    fill="none"
                    stroke={
                      settings.tintOutlineFromWallpaper && wallpaperTint
                        ? `${wallpaperTint}aa`
                        : "rgba(255,255,255,0.08)"
                    }
                    strokeWidth={settings.outlineWidth}
                    strokeLinecap="round"
                  />
                )
              )}
            </svg>
          )}

          {/* Animated SVG border overlay for non-Pure-Black themes & Island style */}
          {!useUnifiedSvg && showAnimatedBorder && (
            <svg
              width={isNotch ? totalW : bw}
              height={bh}
              viewBox={`0 0 ${isNotch ? totalW : bw} ${bh}`}
              className="absolute inset-0 pointer-events-none z-20"
            >
              <defs>
                <linearGradient
                  id="vayliExpAltAnimBorder"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                  gradientUnits="objectBoundingBox"
                >
                  <stop offset="0%" stopColor={borderPalette.stops[0]} />
                  <stop offset="25%" stopColor={borderPalette.stops[1]} />
                  <stop offset="50%" stopColor={borderPalette.stops[2]} />
                  <stop offset="75%" stopColor={borderPalette.stops[3]} />
                  <stop offset="100%" stopColor={borderPalette.stops[4]} />
                  {!gpuSavingActive && (
                    <animateTransform
                      attributeName="gradientTransform"
                      type="rotate"
                      from="0 0.5 0.5"
                      to="360 0.5 0.5"
                      dur={`${borderDurSecs}s`}
                      repeatCount="indefinite"
                    />
                  )}
                </linearGradient>
              </defs>
              {isNotch ? (
                <>
                  <path
                    d={expOutlinePath}
                    fill="none"
                    stroke="url(#vayliExpAltAnimBorder)"
                    strokeWidth={Math.max(1.25, settings.outlineWidth) + 2.4}
                    strokeOpacity={borderIntensity * 0.22}
                    strokeLinecap="round"
                  />
                  <path
                    d={expOutlinePath}
                    fill="none"
                    stroke="url(#vayliExpAltAnimBorder)"
                    strokeWidth={Math.max(1.4, settings.outlineWidth)}
                    strokeOpacity={borderIntensity}
                    strokeLinecap="round"
                  />
                </>
              ) : (
                <rect
                  x={1}
                  y={1}
                  width={bw - 2}
                  height={bh - 2}
                  rx={24}
                  fill="none"
                  stroke="url(#vayliExpAltAnimBorder)"
                  strokeWidth={Math.max(1.4, settings.outlineWidth)}
                  strokeOpacity={borderIntensity}
                />
              )}
            </svg>
          )}

          {isNotch && !useUnifiedSvg && (
            <svg
              width={earR}
              height={earR}
              viewBox={`0 0 ${earR} ${earR}`}
              className="shrink-0 pointer-events-none -mr-[1px] relative z-10"
            >
              <path
                d={`M${earR} 0H0C${Math.round(earR * 0.56)} 0 ${earR} ${Math.round(earR * 0.44)} ${earR} ${earR}V0Z`}
                fill={themeSpec.earFill}
              />
            </svg>
          )}

          <div
            className={`vayli-morph relative z-10 flex flex-col overflow-hidden ${!useUnifiedSvg ? themeSpec.extraClass || "" : ""}`}
            style={
              useUnifiedSvg
                ? {
                    width: bw,
                    height: bh,
                    borderRadius: `0 0 ${botR}px ${botR}px`,
                    background: "transparent",
                    color: themeSpec.textPrimary,
                  }
                : {
                    width: bw,
                    height: bh,
                    borderRadius: isNotch ? `0 0 ${botR}px ${botR}px` : "24px",
                    background: themeSpec.shellBg,
                    border: showAnimatedBorder ? "none" : borderStyle,
                    borderTop:
                      isNotch || showAnimatedBorder ? "none" : borderStyle,
                    boxShadow: shadowStyle,
                    color: themeSpec.textPrimary,
                  }
            }
          >
            {/* Header Bar matching Real Vayli v1.1.101 */}
            <header className="flex items-center justify-between gap-3 px-4 h-[50px] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {/* Iconic Real Vayli framed white mascot pill badge */}
                <span
                  className="w-[31px] h-6 rounded-[7px] px-[5px] pt-1 pb-[7px] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: themeSpec.isLight ? "#0f172a" : "#ffffff",
                  }}
                >
                  <span
                    className="w-full h-full rounded-[4px] flex items-center justify-center gap-[5px]"
                    style={{
                      backgroundColor: themeSpec.isLight
                        ? "#ffffff"
                        : "#000000",
                    }}
                  >
                    <span
                      className="w-[3px] h-[5px] rounded-full"
                      style={{
                        backgroundColor: themeSpec.isLight
                          ? "#0f172a"
                          : "#ffffff",
                      }}
                    />
                    <span
                      className="w-[3px] h-[5px] rounded-full"
                      style={{
                        backgroundColor: themeSpec.isLight
                          ? "#0f172a"
                          : "#ffffff",
                      }}
                    />
                  </span>
                </span>
                <span className="text-[17px] font-semibold tracking-[-0.01em] shrink-0">
                  {headerTitle}
                </span>
                {headerSubtitle && (
                  <>
                    <span className="h-[18px] w-px bg-current opacity-20 mx-[3px] shrink-0" />
                    <span
                      className="text-[17px] tracking-tight font-normal truncate"
                      style={{ color: themeSpec.textSecondary }}
                    >
                      {headerSubtitle}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isCustomSize && (
                  <button
                    onClick={resetExpandedSize}
                    className="flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] hover:bg-white/10 cursor-pointer"
                    style={{ color: themeSpec.textSecondary }}
                    title={`Reset size back to Comfortable (${COMFORTABLE_WIDTH} px)`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    {tr(settings.language, "shell.reset", "Reset")}
                  </button>
                )}

                {batteryPct !== null && (
                  <div
                    className="flex items-center px-1.5 py-0.5"
                    style={{ color: themeSpec.textPrimary }}
                    title="Battery status"
                  >
                    <MiniBatteryGlyph
                      percent={batteryPct}
                      charging={systemStats?.battery?.charging ?? false}
                      reverse
                    />
                  </div>
                )}

                <span className="h-6 w-px bg-current opacity-15 mx-1.5 shrink-0" />

                <button
                  onClick={cycleTheme}
                  className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-white/10"
                  style={{ color: themeSpec.textSecondary }}
                  title={`Theme: ${themeSpec.name} (click to cycle)`}
                >
                  <Blend className="w-[20px] h-[20px] stroke-[1.6]" />
                </button>

                <button
                  onClick={() => setPinned(!pinned)}
                  className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-white/10"
                  style={{
                    backgroundColor: pinned
                      ? themeSpec.activeBg
                      : "transparent",
                    color: pinned
                      ? themeSpec.activeText
                      : themeSpec.textSecondary,
                  }}
                  title={pinned ? "Unpin notch" : "Pin notch open"}
                >
                  <Pin className="w-5 h-5 stroke-[1.6]" />
                </button>

                <button
                  onClick={() => {
                    collapseCooldownUntilRef.current = Date.now() + 700;
                    setPinned(false);
                    closeNotch();
                    api.openSettingsWindow();
                  }}
                  className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-white/10"
                  style={{ color: themeSpec.textSecondary }}
                  title="Open Vayli Settings"
                >
                  <Settings className="w-[20px] h-[20px] stroke-[1.6]" />
                </button>

                <button
                  onClick={() => {
                    collapseCooldownUntilRef.current = Date.now() + 650;
                    setPinned(false);
                    closeNotch();
                  }}
                  className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-white/10"
                  style={{ color: themeSpec.textSecondary }}
                  title="Collapse Notch (Esc)"
                >
                  <X className="w-[20px] h-[20px] stroke-[1.6]" />
                </button>
              </div>
            </header>

            {/* Main Tool View Content with Smooth Cross-Transition */}
            <main className="flex-1 min-h-0 overflow-y-auto vayli-scroll px-[15px]">
              <div key={activeTab} className="vayli-tab-enter h-full">
                {renderContent()}
              </div>
            </main>

            {/* "Add to dock" Searchable List Overlay (Matches Real Vayli frame_008) */}
            {showAddToDock && (
              <div
                className="absolute inset-0 z-30 flex flex-col p-3"
                style={{
                  backgroundColor: themeSpec.isLight
                    ? "rgba(244,246,250,0.98)"
                    : "#070709",
                }}
              >
                <div className="flex items-center gap-2 mb-2 shrink-0">
                  <input
                    autoFocus
                    value={dockSearch}
                    onChange={(e) => setDockSearch(e.target.value)}
                    placeholder={tr(
                      settings.language,
                      "shell.addToDock",
                      "Add to dock: search tools"
                    )}
                    className="flex-1 rounded-lg px-2.5 py-1.5 text-[11px] outline-none border"
                    style={{
                      backgroundColor: themeSpec.isLight ? "#ffffff" : "#111114",
                      borderColor: themeSpec.cardBorder,
                      color: themeSpec.textPrimary,
                    }}
                  />
                  <button
                    onClick={() => {
                      setShowAddToDock(false);
                      setDockSearch("");
                    }}
                    className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto vayli-scroll space-y-0.5 pr-0.5">
                  <div
                    className="text-[9.5px] font-medium px-2 py-1"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {tr(settings.language, "shell.inYourDock", "In your dock")}
                  </div>
                  {TOOLS_REGISTRY.filter(
                    (t) =>
                      !dockSearch.trim() ||
                      t.name.toLowerCase().includes(dockSearch.toLowerCase()) ||
                      t.description
                        .toLowerCase()
                        .includes(dockSearch.toLowerCase())
                  )
                    .sort((a, b) => {
                      const ai = settings.dockTools.includes(a.id) ? 0 : 1;
                      const bi = settings.dockTools.includes(b.id) ? 0 : 1;
                      return ai - bi;
                    })
                    .map((tool) => {
                      const Icon = TOOL_ICONS[tool.id];
                      const inDock = settings.dockTools.includes(tool.id);
                      return (
                        <div
                          key={tool.id}
                          onClick={() => toggleDockTool(tool.id)}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.06] cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className="w-3.5 h-3.5 shrink-0 opacity-80"
                              style={{ color: themeSpec.textPrimary }}
                            />
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium leading-tight truncate">
                                {tool.name}
                              </div>
                              <div
                                className="text-[9.5px] truncate"
                                style={{ color: themeSpec.textSecondary }}
                              >
                                {tool.description}
                              </div>
                            </div>
                          </div>
                          <span
                            className="text-[10px] shrink-0"
                            style={{
                              color: inDock
                                ? themeSpec.textSecondary
                                : themeSpec.textPrimary,
                            }}
                          >
                            {inDock
                              ? tr(settings.language, "shell.inDock", "In dock")
                              : tr(settings.language, "shell.add", "+ Add")}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Full-Width Sleek Bottom Dock matching Real Vayli v1.1.101 */}
            <footer className="shrink-0 px-[15px] pt-[10px] pb-[5px]">
              <div
                className="w-full h-[43px] rounded-full px-[5px] flex items-center justify-between gap-1 overflow-x-auto vayli-no-scrollbar border"
                style={{
                  backgroundColor: themeSpec.isLight
                    ? "rgba(15,23,42,0.05)"
                    : "#0e0e0e",
                  borderColor: themeSpec.isLight
                    ? "rgba(15,23,42,0.08)"
                    : "rgba(255,255,255,0.015)",
                }}
              >
                <div className="flex items-center justify-between flex-1 gap-1 min-w-max">
                  <button
                    onClick={() => setActiveTab("home")}
                    className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 hover:scale-[1.08]"
                    style={{
                      backgroundColor:
                        activeTab === "home"
                          ? themeSpec.isLight
                            ? "#0f172a"
                            : "#ffffff"
                          : "transparent",
                      color:
                        activeTab === "home"
                          ? themeSpec.isLight
                            ? "#ffffff"
                            : "#000000"
                          : themeSpec.textSecondary,
                    }}
                    title="Home"
                  >
                    <Home className="w-[19px] h-[19px] stroke-[1.65]" strokeWidth={1.75} />
                  </button>

                  {visibleDockTools.map((toolId) => {
                    const meta = TOOLS_REGISTRY.find((t) => t.id === toolId);
                    const Icon = TOOL_ICONS[toolId];
                    const isActive = activeTab === toolId;
                    return (
                      <button
                        key={toolId}
                        onClick={() => setActiveTab(toolId)}
                        className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 hover:scale-[1.08]"
                        style={{
                          backgroundColor: isActive
                            ? themeSpec.isLight
                              ? "#0f172a"
                              : "#ffffff"
                            : "transparent",
                          color: isActive
                            ? themeSpec.isLight
                              ? "#ffffff"
                              : "#000000"
                            : themeSpec.textSecondary,
                        }}
                        title={meta?.name || toolId}
                      >
                        <Icon className="w-[19px] h-[19px] stroke-[1.65]" />
                      </button>
                    );
                  })}
                </div>

                <div className="h-5 w-px bg-current opacity-15 mx-[6px] shrink-0" />

                <button
                  onClick={() => setShowAddToDock(!showAddToDock)}
                  className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 hover:scale-[1.08] hover:bg-white/10"
                  style={{
                    color: themeSpec.textSecondary,
                  }}
                  title="Add to dock"
                >
                  <Plus className="w-[19px] h-[19px] stroke-[1.65]" />
                </button>
              </div>
            </footer>

            {/* Subtle Bottom-right Resize Handle (visible on hover for clean corner silhouette) */}
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                resizeStartRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  w: settings.expandedWidth,
                  h: settings.expandedHeight,
                };
                setResizing(true);
              }}
              className="absolute bottom-1 right-1.5 w-4 h-4 cursor-nwse-resize flex items-end justify-end opacity-0 hover:opacity-80 transition-opacity"
              title="Drag to resize expanded notch"
            >
              <svg width="9" height="9" viewBox="0 0 10 10">
                <path
                  d="M9 1L1 9M9 5L5 9"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {isNotch && !useUnifiedSvg && (
            <svg
              width={earR}
              height={earR}
              viewBox={`0 0 ${earR} ${earR}`}
              className="shrink-0 pointer-events-none -ml-[1px] relative z-10"
            >
              <path
                d={`M0 0H${earR}C${Math.round(earR * 0.44)} 0 0 ${Math.round(earR * 0.44)} 0 ${earR}V0Z`}
                fill={themeSpec.earFill}
              />
            </svg>
          )}
        </div>
          );
        })()
      )}
    </div>
  );
};
