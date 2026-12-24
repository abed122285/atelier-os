"use client";

import React, { useMemo, useState } from "react";
import type { EChartsCoreOption } from "echarts";
import type { Language } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { EChartBox } from "./EChartBox";
import {
  formatDzdPrecise,
  formatGlassTooltipCard,
  getLuxuryChartTheme,
} from "./dashboardTypes";

export interface DonutSliceDatum {
  name: string;
  value: number;
  count: number;
  color: string;
}

interface Extruded3DDonutChartProps {
  title: string;
  subtitle: string;
  items: DonutSliceDatum[];
  total: number;
  centerLabel: string;
  headerRight?: React.ReactNode;
  emptyText: string;
  lang: Language;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  onSliceSelect?: (name: string | null) => void;
}

function darkenHex(hex: string, factor = 0.56): string {
  const c = hex.replace("#", "");
  if (c.length !== 6) return hex;
  const r = Math.round(parseInt(c.slice(0, 2), 16) * factor);
  const g = Math.round(parseInt(c.slice(2, 4), 16) * factor);
  const b = Math.round(parseInt(c.slice(4, 6), 16) * factor);
  return `rgb(${r},${g},${b})`;
}

/**
 * Layered 3D Extruded Ring / Donut using pure ECharts 5 canvas pie stacking:
 * thickened shaded base extrusion + glossy top ring with inner rim highlight.
 */
export function Extruded3DDonutChart({
  title,
  subtitle,
  items,
  total,
  centerLabel,
  headerRight,
  emptyText,
  lang,
  isAr,
  isDark,
  t,
  onSliceSelect,
}: Extruded3DDonutChartProps) {
  const th = getLuxuryChartTheme(isDark);
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const handleToggle = (name: string) => {
    const next = selectedName === name ? null : name;
    setSelectedName(next);
    onSliceSelect?.(next);
  };

  const option = useMemo<EChartsCoreOption>(() => {
    const activeTotal = selectedName
      ? items.find((i) => i.name === selectedName)?.value ?? total
      : total;

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "item",
        backgroundColor: "transparent",
        borderWidth: 0,
        padding: 0,
        formatter: (params: any) => {
          const item = items[params.dataIndex];
          if (!item || params.seriesIndex === 0) return "";
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return formatGlassTooltipCard(
            item.name,
            [
              { label: t("المبلغ", "Montant"), value: formatDzdPrecise(item.value, lang), color: item.color },
              { label: t("الحصة", "Part"), value: `${pct}%` },
              { label: t("العمليات", "Opérations"), value: String(item.count) },
            ],
            isDark,
            isAr
          );
        },
      },
      series: [
        // Lower extruded 3D base wall
        {
          type: "pie",
          silent: true,
          radius: ["54%", "80%"],
          center: ["50%", "54%"],
          startAngle: 220,
          padAngle: 3,
          label: { show: false },
          labelLine: { show: false },
          itemStyle: {
            borderWidth: 0,
            borderRadius: 6,
          },
          data: items.map((d) => ({
            value: d.value,
            name: d.name,
            itemStyle: {
              color: darkenHex(d.color, isDark ? 0.5 : 0.65),
              opacity: selectedName && selectedName !== d.name ? 0.25 : 0.92,
            },
          })),
        },
        // Upper glossy beveled ring
        {
          type: "pie",
          radius: ["54%", "80%"],
          center: ["50%", "47%"],
          startAngle: 220,
          padAngle: 3,
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 5,
          },
          itemStyle: {
            borderRadius: 6,
            borderColor: isDark ? "rgba(24,21,28,0.85)" : "rgba(255,255,255,0.92)",
            borderWidth: 2,
            shadowBlur: 14,
            shadowOffsetY: 5,
            shadowColor: isDark ? "rgba(0,0,0,0.5)" : "rgba(74,21,37,0.16)",
          },
          data: items.map((d) => ({
            value: d.value,
            name: d.name,
            itemStyle: {
              color: d.color,
              opacity: selectedName && selectedName !== d.name ? 0.35 : 1,
            },
          })),
        },
      ],
      graphic: [
        {
          type: "text",
          left: "center",
          top: "40%",
          silent: true,
          style: {
            text: formatDzdPrecise(activeTotal, lang),
            fill: th.labelInk,
            font: "700 11px ui-monospace, monospace",
            textAlign: "center",
          },
        },
        {
          type: "text",
          left: "center",
          top: "52%",
          silent: true,
          style: {
            text: selectedName || centerLabel,
            fill: th.axisText,
            font: "600 10px system-ui, sans-serif",
            textAlign: "center",
          },
        },
      ],
    };
  }, [items, total, selectedName, centerLabel, isDark, isAr, lang, th, t]);

  return (
    <section className="afa-v16-glass afa-v16-chart-glow rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">{title}</h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>{subtitle}</p>
        </div>
        {headerRight}
      </div>

      {items.length === 0 ? (
        <div
          className="h-[195px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
          style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
        >
          <LucideIcon name="ChartPie" size={22} className="opacity-45" />
          <p className="text-xs">{emptyText}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-4">
          <div className="md:col-span-5">
            <EChartBox
              option={option}
              height={220}
              ariaLabel={title}
              onChartClick={(params) => {
                if (params?.seriesIndex === 1 && params?.name) {
                  handleToggle(String(params.name));
                }
              }}
            />
          </div>
          <div className="md:col-span-7 space-y-2 text-xs">
            {items.map((item) => {
              const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
              const isSelected = selectedName === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => handleToggle(item.name)}
                  className="afa-fluid-press w-full rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                  style={{
                    borderColor: isSelected ? item.color : "var(--afa-v15-border)",
                    backgroundColor: isSelected ? `${item.color}14` : "transparent",
                    opacity: selectedName && !isSelected ? 0.55 : 1,
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: item.color }} />
                    <div className="min-w-0">
                      <div className="font-semibold truncate text-[var(--v14-ink)]">{item.name}</div>
                      <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                        {item.count} {t("عملية", "opér.")}
                      </div>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap text-[var(--v14-ink)]">
                      {formatDzdPrecise(item.value, lang)}
                    </div>
                    <div className="text-[10px] font-mono font-bold tabular-nums" style={{ color: item.color }}>
                      {pct}%
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
