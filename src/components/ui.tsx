import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { useVayli } from "../context/VayliContext";

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = "", onClick }) => {
  const { themeSpec } = useVayli();
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border p-3 transition-all ${onClick ? "cursor-pointer hover:brightness-110" : ""} ${className}`}
      style={{
        backgroundColor: themeSpec.cardBg,
        borderColor: themeSpec.cardBorder,
        color: themeSpec.textPrimary,
      }}
    >
      {children}
    </div>
  );
};

export const PillButton: React.FC<{
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  title?: string;
  type?: "button" | "submit";
}> = ({
  children,
  onClick,
  active = false,
  disabled = false,
  className = "",
  title,
  type = "button",
}) => {
  const { themeSpec } = useVayli();
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-115 ${className}`}
      style={{
        backgroundColor: active
          ? themeSpec.activeBg
          : themeSpec.isLight
            ? "rgba(255,255,255,0.72)"
            : "rgba(255,255,255,0.06)",
        color: active ? themeSpec.activeText : themeSpec.textPrimary,
        border: `1px solid ${active ? themeSpec.activeBorder : themeSpec.cardBorder}`,
      }}
    >
      {children}
    </button>
  );
};

export const ThemedInput: React.FC<
  React.InputHTMLAttributes<HTMLInputElement>
> = ({ className = "", style, ...props }) => {
  const { themeSpec } = useVayli();
  return (
    <input
      {...props}
      className={`w-full rounded-xl px-3 py-1.5 text-xs outline-none border transition-colors placeholder:text-slate-500 ${className}`}
      style={{
        backgroundColor: themeSpec.inputBg,
        borderColor: themeSpec.cardBorder,
        color: themeSpec.textPrimary,
        ...style,
      }}
    />
  );
};

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * Custom dark-styled dropdown replacing native selects so WebKit2GTK on Linux
 * never paints bright white GTK light-theme boxes.
 */
export const ThemedSelect: React.FC<{
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  className?: string;
  darkOnly?: boolean;
  variant?: "default" | "ghost";
}> = ({
  value,
  onChange,
  options,
  className = "",
  darkOnly = false,
  variant = "default",
}) => {
  const ctx = useVayli();
  const isLight = darkOnly ? false : ctx.themeSpec.isLight;
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
  } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom;
      const width = Math.max(rect.width, 138);
      const left = Math.max(
        8,
        Math.min(rect.left, window.innerWidth - width - 8)
      );
      if (spaceBelow < 150 && rect.top > spaceBelow) {
        setMenuPos({
          left,
          bottom: window.innerHeight - rect.top + 4,
          width,
        });
      } else {
        setMenuPos({
          left,
          top: rect.bottom + 4,
          width,
        });
      }
    };
    updatePos();
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("resize", updatePos);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("resize", updatePos);
    };
  }, [open]);

  const current = options.find((o) => o.value === value) || options[0];

  const popover =
    open && menuPos
      ? createPortal(
          <div
            ref={menuRef}
            className="fixed z-[9999] rounded-xl border p-1 shadow-2xl max-h-40 overflow-y-auto vayli-scroll"
            style={{
              left: menuPos.left,
              top: menuPos.top,
              bottom: menuPos.bottom,
              width: menuPos.width,
              backgroundColor: isLight ? "#f8fafc" : "#12141a",
              borderColor: isLight
                ? "rgba(15,23,42,0.16)"
                : "rgba(255,255,255,0.16)",
            }}
          >
            {options.map((opt) => {
              const sel = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[13px] text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: sel
                      ? isLight
                        ? "rgba(37,99,235,0.12)"
                        : "rgba(56,189,248,0.18)"
                      : "transparent",
                    color: sel
                      ? isLight
                        ? "#1d4ed8"
                        : "#7dd3fc"
                      : isLight
                        ? "#0f172a"
                        : "#e4e4e7",
                  }}
                >
                  <span className="truncate">{opt.label}</span>
                  {sel && <Check className="w-3 h-3 shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={
          variant === "ghost"
            ? "w-full flex items-center justify-end gap-1 rounded-lg px-1 py-0.5 text-[14px] transition-colors cursor-pointer hover:bg-white/[0.06]"
            : "w-full flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer"
        }
        style={
          variant === "ghost"
            ? {
                backgroundColor: "transparent",
                color: isLight ? "#475569" : "#a1a1aa",
              }
            : {
                backgroundColor: isLight ? "#ffffff" : "#15171e",
                borderColor: isLight
                  ? "rgba(15,23,42,0.16)"
                  : "rgba(255,255,255,0.13)",
                color: isLight ? "#0f172a" : "#f4f4f5",
              }
        }
      >
        <span className="truncate">{current?.label || value}</span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 opacity-65 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {popover}
    </div>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ title, subtitle, right }) => {
  const { themeSpec } = useVayli();
  return (
    <div className="flex items-center justify-between gap-2 mb-2">
      <div className="min-w-0">
        <h2 className="text-xs font-semibold tracking-tight truncate">{title}</h2>
        {subtitle && (
          <p
            className="text-[10px] truncate"
            style={{ color: themeSpec.textSecondary }}
          >
            {subtitle}
          </p>
        )}
      </div>
      {right && <div className="flex items-center gap-1 shrink-0">{right}</div>}
    </div>
  );
};

export const Sparkline: React.FC<{
  values: number[];
  color: string;
  height?: number;
  max?: number;
}> = ({ values, color, height = 34, max }) => {
  if (values.length < 2) {
    return <div style={{ height }} className="w-full opacity-30" />;
  }
  const hi = max ?? Math.max(...values, 1);
  const w = 160;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = height - (Math.min(v, hi) / hi) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
