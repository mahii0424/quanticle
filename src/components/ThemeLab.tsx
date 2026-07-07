import React, { useState, useEffect, useRef, useCallback } from "react";
import { Palette, X, RotateCcw } from "lucide-react";

// ---------------------------------------------------------------------------
// The app's color system has two layers:
//  1. CSS custom properties on :root (drive the `nt-*` Tailwind tokens)
//  2. Hundreds of hardcoded `bg-[#8b5cf6]` style arbitrary-value classes that
//     reuse these same 6 hex codes directly.
// To make every color truly live-editable, this panel updates both: the CSS
// variables directly, and a generated stylesheet that overrides every
// hardcoded arbitrary-value class using one of the 6 base hex codes.
// ---------------------------------------------------------------------------

interface Swatch {
  key: string;
  label: string;
  hint: string;
  defaultHex: string;
}

const SWATCHES: Swatch[] = [
  { key: "bg", label: "Background", hint: "Base page background", defaultHex: "#0a080f" },
  { key: "surface", label: "Surface", hint: "Cards & panels", defaultHex: "#1f1634" },
  { key: "elevated", label: "Elevated / Border", hint: "Raised panels & borders", defaultHex: "#322154" },
  { key: "primary", label: "Primary Accent", hint: "Buttons, links, primary icons", defaultHex: "#8b5cf6" },
  { key: "secondary", label: "Secondary Accent", hint: "Lavender highlights & body text", defaultHex: "#c4b5fd" },
  { key: "brass", label: "Brass / Highlight", hint: "Lime accents & call-outs", defaultHex: "#a3e635" },
];

const STATE_PREFIXES = ["", "hover:", "focus:", "disabled:", "focus-within:"];
const PROPERTY_MAP: Record<string, string> = {
  bg: "background-color",
  text: "color",
  border: "border-color",
  "border-l": "border-left-color",
  "border-t": "border-top-color",
  "border-r": "border-right-color",
  "border-b": "border-bottom-color",
  from: "--tw-gradient-from",
  to: "--tw-gradient-to",
  via: "--tw-gradient-via",
  ring: "--tw-ring-color",
  outline: "outline-color",
};
const OPACITY_SUFFIXES = ["", "5", "10", "12", "15", "18", "20", "22", "25", "30", "35", "40", "45", "50", "55", "60", "65", "70", "75", "80", "85", "90", "95"];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
}

function hexToHsl(hex: string): [number, number, number] {
  let [r, g, b] = hexToRgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r: h = ((g - b) / d) % 6; break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (n: number) => Math.round(f(n) * 255).toString(16).padStart(2, "0");
  return `#${toHex(0)}${toHex(8)}${toHex(4)}`;
}

function buildOverrideCSS(colorMap: Record<string, string>): string {
  const rules: string[] = [];
  for (const [oldHex, newHex] of Object.entries(colorMap)) {
    const [r, g, b] = hexToRgb(newHex);
    for (const prop of Object.keys(PROPERTY_MAP)) {
      const cssProp = PROPERTY_MAP[prop];
      for (const state of STATE_PREFIXES) {
        const pseudo = state === "hover:" ? ":hover" : state === "focus:" ? ":focus" : state === "disabled:" ? ":disabled" : state === "focus-within:" ? ":focus-within" : "";
        for (const op of OPACITY_SUFFIXES) {
          const token = `${state}${prop}-[#${oldHex}]${op ? "/" + op : ""}`;
          const value = op ? `rgba(${r}, ${g}, ${b}, ${parseInt(op, 10) / 100})` : newHex;
          rules.push(`[class~="${token}"]${pseudo}{${cssProp}:${value} !important;}`);
        }
      }
    }
  }
  return rules.join("");
}

export default function ThemeLab() {
  const [open, setOpen] = useState(false);
  const [colors, setColors] = useState<Record<string, string>>(() =>
    Object.fromEntries(SWATCHES.map(s => [s.key, s.defaultHex]))
  );
  const styleTagRef = useRef<HTMLStyleElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const applyColors = useCallback((next: Record<string, string>) => {
    const root = document.documentElement.style;
    root.setProperty("--bg-color", next.bg);
    root.setProperty("--surface-color", next.surface);
    root.setProperty("--surface-elevated-color", next.elevated);
    root.setProperty("--border-color", next.elevated);
    root.setProperty("--primary-accent", next.primary);
    root.setProperty("--secondary-accent", next.secondary);
    root.setProperty("--brass-accent", next.brass);
    root.setProperty("--text-primary", next.secondary);
    root.setProperty("--text-secondary", next.primary);
    const [sr, sg, sb] = hexToRgb(next.secondary);
    root.setProperty("--text-muted", `rgba(${sr}, ${sg}, ${sb}, 0.5)`);

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (!styleTagRef.current) return;
      const colorMap: Record<string, string> = {
        "0a080f": next.bg,
        "1f1634": next.surface,
        "322154": next.elevated,
        "8b5cf6": next.primary,
        c4b5fd: next.secondary,
        a3e635: next.brass,
      };
      styleTagRef.current.textContent = buildOverrideCSS(colorMap);
    });
  }, []);

  useEffect(() => {
    const tag = document.createElement("style");
    tag.id = "theme-lab-overrides";
    document.body.appendChild(tag);
    styleTagRef.current = tag;
    applyColors(colors);
    return () => { tag.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSwatch = (key: string, hex: string) => {
    const next = { ...colors, [key]: hex };
    setColors(next);
    applyColors(next);
  };

  const updateHsl = (key: string, part: "h" | "s" | "l", value: number) => {
    const [h, s, l] = hexToHsl(colors[key]);
    const nextHsl: [number, number, number] = part === "h" ? [value, s, l] : part === "s" ? [h, value, l] : [h, s, value];
    updateSwatch(key, hslToHex(...nextHsl));
  };

  const resetAll = () => {
    const defaults = Object.fromEntries(SWATCHES.map(s => [s.key, s.defaultHex]));
    setColors(defaults);
    applyColors(defaults);
  };

  return (
    <>
      <button
        onClick={() => setOpen(o => !o)}
        className="fixed bottom-4 left-4 z-[9998] w-11 h-11 flex items-center justify-center border-2 shadow-lg cursor-pointer transition-all"
        style={{ backgroundColor: "var(--surface-color)", borderColor: "var(--primary-accent)", color: "var(--primary-accent)" }}
        title="Theme Lab — adjust colors live"
      >
        <Palette className="w-5 h-5" />
      </button>

      {open && (
        <div
          className="fixed bottom-[72px] left-4 z-[9998] w-80 max-h-[75vh] overflow-y-auto border shadow-2xl p-4 space-y-4"
          style={{ backgroundColor: "var(--surface-color)", borderColor: "var(--border-color)" }}
        >
          <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-color)" }}>
            <div className="flex items-center gap-1.5 text-sm font-mono font-bold" style={{ color: "var(--text-primary)" }}>
              <Palette className="w-3.5 h-3.5" /> Theme Lab
            </div>
            <div className="flex items-center gap-2">
              <button onClick={resetAll} title="Reset to defaults" className="cursor-pointer" style={{ color: "var(--text-muted)" }}>
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setOpen(false)} className="cursor-pointer" style={{ color: "var(--text-muted)" }}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {SWATCHES.map(swatch => {
            const hex = colors[swatch.key];
            const [h, s, l] = hexToHsl(hex);
            return (
              <div key={swatch.key} className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 border shrink-0" style={{ backgroundColor: hex, borderColor: "var(--border-color)" }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold truncate" style={{ color: "var(--text-primary)" }}>{swatch.label}</p>
                    <p className="text-[12px] truncate" style={{ color: "var(--text-muted)" }}>{swatch.hint}</p>
                  </div>
                  <span className="text-[12px] font-mono shrink-0" style={{ color: "var(--text-secondary)" }}>{hex}</span>
                </div>

                <div className="space-y-1 pl-1">
                  <label className="flex items-center gap-2 text-[12px] font-mono" style={{ color: "var(--text-muted)" }}>
                    <span className="w-3 shrink-0">H</span>
                    <input
                      type="range" min={0} max={360} value={h}
                      onChange={e => updateHsl(swatch.key, "h", Number(e.target.value))}
                      className="flex-1 cursor-pointer"
                      style={{ accentColor: hex }}
                    />
                    <span className="w-7 text-right shrink-0">{h}</span>
                  </label>
                  <label className="flex items-center gap-2 text-[12px] font-mono" style={{ color: "var(--text-muted)" }}>
                    <span className="w-3 shrink-0">S</span>
                    <input
                      type="range" min={0} max={100} value={s}
                      onChange={e => updateHsl(swatch.key, "s", Number(e.target.value))}
                      className="flex-1 cursor-pointer"
                      style={{ accentColor: hex }}
                    />
                    <span className="w-7 text-right shrink-0">{s}%</span>
                  </label>
                  <label className="flex items-center gap-2 text-[12px] font-mono" style={{ color: "var(--text-muted)" }}>
                    <span className="w-3 shrink-0">L</span>
                    <input
                      type="range" min={0} max={100} value={l}
                      onChange={e => updateHsl(swatch.key, "l", Number(e.target.value))}
                      className="flex-1 cursor-pointer"
                      style={{ accentColor: hex }}
                    />
                    <span className="w-7 text-right shrink-0">{l}%</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
