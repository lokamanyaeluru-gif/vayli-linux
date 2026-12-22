import React, { useEffect, useState } from "react";
import { api } from "../lib/tauri";
import type { EyeStyle, MonitorInfo } from "../types/vayli";

interface NotchEyesProps {
  style: EyeStyle;
  accent: string;
  isLight: boolean;
  monitor?: MonitorInfo;
  hovered?: boolean;
}

export const NotchEyes: React.FC<NotchEyesProps> = ({
  style,
  accent,
  isLight,
  monitor,
  hovered = false,
}) => {
  const [offset, setOffset] = useState({ dx: 0, dy: 0 });

  useEffect(() => {
    let active = true;
    const monW = monitor?.width || 1920;
    const monH = monitor?.height || 1080;
    const monX = monitor?.x || 0;
    const monY = monitor?.y || 0;
    const anchorX = monX + monW / 2;
    const anchorY = monY + 18;

    // Track both global Wayland/Hyprland cursor AND local mousemove fallback
    const onMouseMove = (e: MouseEvent) => {
      const nx = Math.max(-1, Math.min(1, (e.clientX - window.innerWidth / 2) / 140));
      const ny = Math.max(-1, Math.min(1, (e.clientY - 18) / 80));
      setOffset({ dx: nx * 3.5, dy: ny * 2.5 });
    };
    window.addEventListener("mousemove", onMouseMove);

    const poll = window.setInterval(async () => {
      const pos = await api.getCursorPos();
      if (!active || !pos) return;
      const rx = (pos.x - anchorX) / (monW * 0.42);
      const ry = (pos.y - anchorY) / (monH * 0.55);
      const nx = Math.max(-1, Math.min(1, rx));
      const ny = Math.max(-1, Math.min(1, ry));
      setOffset({ dx: nx * 3.8, dy: ny * 2.8 });
    }, 55);

    return () => {
      active = false;
      window.clearInterval(poll);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, [monitor]);

  const sclera = isLight ? "#0f172a" : "#ffffff";
  const pupil = isLight ? "#ffffff" : "#090b10";

  if (style === "cyber") {
    return (
      <div className="flex items-center gap-2 select-none" aria-label="Cyber Eyes">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="vayli-eye-blink relative w-5 h-3 rounded-sm overflow-hidden flex items-center justify-center"
            style={{
              background: "rgba(0,0,0,0.65)",
              border: `1px solid ${accent}`,
              boxShadow: `0 0 8px ${accent}66`,
            }}
          >
            <div
              className="w-2 h-2 rounded-xs transition-transform duration-75"
              style={{
                background: accent,
                boxShadow: `0 0 8px ${accent}`,
                transform: `translate(${offset.dx}px, ${offset.dy * 0.7}px) scale(${hovered ? 1.2 : 1})`,
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  if (style === "cat") {
    return (
      <div className="flex items-center gap-2.5 select-none" aria-label="Cat Eyes">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="vayli-eye-blink relative w-4 h-3.5 rounded-full flex items-center justify-center overflow-hidden"
            style={{
              background: "#facc15",
              boxShadow: "inset 0 0 3px rgba(0,0,0,0.45)",
              transform: i === 0 ? "rotate(-8deg)" : "rotate(8deg)",
            }}
          >
            <div
              className="w-[3px] h-3 rounded-full bg-black transition-transform duration-75"
              style={{
                transform: `translate(${offset.dx * 0.85}px, ${offset.dy * 0.65}px) scaleX(${hovered ? 1.6 : 1})`,
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  if (style === "cute") {
    return (
      <div className="flex items-center gap-2.5 select-none" aria-label="Cute Eyes">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="vayli-eye-blink relative w-4 h-4 rounded-full flex items-center justify-center overflow-hidden"
            style={{
              background: sclera,
              transform: hovered ? "scaleY(0.85)" : "scaleY(1)",
              transition: "transform 160ms ease",
            }}
          >
            <div
              className="relative w-2.5 h-2.5 rounded-full transition-transform duration-75"
              style={{
                background: pupil,
                transform: `translate(${offset.dx * 0.75}px, ${offset.dy * 0.7}px)`,
              }}
            >
              <span
                className="absolute top-0.5 left-0.5 w-1 h-1 rounded-full"
                style={{ background: sclera }}
              />
              <span
                className="absolute bottom-0.5 right-0.5 w-[2px] h-[2px] rounded-full opacity-80"
                style={{ background: sclera }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Classic style
  return (
    <div className="flex items-center gap-2 select-none" aria-label="Classic Eyes">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="vayli-eye-blink relative w-3.5 h-4 rounded-full flex items-center justify-center overflow-hidden"
          style={{ background: sclera }}
        >
          <div
            className="w-2 h-2 rounded-full transition-transform duration-75"
            style={{
              background: pupil,
              transform: `translate(${offset.dx * 0.75}px, ${offset.dy * 0.8}px)`,
            }}
          />
        </div>
      ))}
    </div>
  );
};
