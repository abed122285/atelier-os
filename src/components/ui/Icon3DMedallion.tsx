"use client";

import React from "react";
import { LucideIcon, LucideIconName } from "@/components/icons/LucideIcons";

type MedallionTone = "bordeaux" | "champagne" | "positive" | "alert" | "warning";

const TONE_STYLES: Record<
  MedallionTone,
  { surface: string; lip: string; iconColor: string; glow: string }
> = {
  bordeaux: {
    surface: "linear-gradient(145deg, #7B324C 0%, #64283E 55%, #4A1C2D 100%)",
    lip: "rgba(228, 208, 174, 0.35)",
    iconColor: "#F4EEE7",
    glow: "rgba(100, 40, 62, 0.28)",
  },
  champagne: {
    surface: "linear-gradient(145deg, #F0E1C6 0%, #E4D0AE 55%, #C9AE82 100%)",
    lip: "rgba(255, 253, 251, 0.65)",
    iconColor: "#382B29",
    glow: "rgba(177, 139, 86, 0.28)",
  },
  positive: {
    surface: "linear-gradient(145deg, #1E7E45 0%, #166534 55%, #114D28 100%)",
    lip: "rgba(244, 238, 231, 0.32)",
    iconColor: "#F4EEE7",
    glow: "rgba(22, 101, 52, 0.24)",
  },
  alert: {
    surface: "linear-gradient(145deg, #B52B2B 0%, #991B1B 55%, #751313 100%)",
    lip: "rgba(244, 238, 231, 0.3)",
    iconColor: "#F4EEE7",
    glow: "rgba(153, 27, 27, 0.25)",
  },
  warning: {
    surface: "linear-gradient(145deg, #C79F65 0%, #B18B56 58%, #8F6D3E 100%)",
    lip: "rgba(255, 253, 251, 0.45)",
    iconColor: "#FFFDFB",
    glow: "rgba(177, 139, 86, 0.3)",
  },
};

/**
 * Lightweight GPU-only 3D relief icon medallion for Dashboard KPI cards.
 * Honors user preference: elevated 3D strictly on main KPIs, flat elsewhere.
 */
export const Icon3DMedallion = React.memo(function Icon3DMedallion({
  icon,
  tone = "bordeaux",
  size = 44,
}: {
  icon: LucideIconName;
  tone?: MedallionTone;
  size?: number;
}) {
  const style = TONE_STYLES[tone];
  return (
    <div
      className="afa-3d-medallion relative rounded-2xl flex items-center justify-center shrink-0 select-none"
      style={{
        width: size,
        height: size,
        background: style.surface,
        color: style.iconColor,
        border: `1px solid ${style.lip}`,
        boxShadow: `0 10px 18px -6px ${style.glow}, 0 3px 0 rgba(56, 43, 41, 0.14), inset 0 1px 1px rgba(255, 255, 255, 0.38)`,
        transformStyle: "preserve-3d",
      }}
      aria-hidden="true"
    >
      <span
        className="pointer-events-none absolute inset-x-1.5 top-1 h-1/3 rounded-full opacity-25"
        style={{
          background: "linear-gradient(180deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 100%)",
        }}
      />
      <LucideIcon
        name={icon}
        size={Math.round(size * 0.44)}
        className="relative z-10 drop-shadow-[0_1px_1px_rgba(0,0,0,0.22)]"
      />
    </div>
  );
});
