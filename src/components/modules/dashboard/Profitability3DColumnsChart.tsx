"use client";

import React, { useMemo } from "react";
import type { EChartsCoreOption } from "echarts";
import type { Language } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { formatCompactTick } from "@/components/modules/DashboardAnalyticsPanels";
import { EChartBox } from "./EChartBox";
import {
  DashboardNavTarget,
  formatDzdPrecise,
  formatGlassTooltipCard,
  getLuxuryChartTheme,
} from "./dashboardTypes";

export interface ProfitColumnDatum {
  key: "revenue" | "cogs" | "expenses" | "net";
  label: string;
  value: number;
  target: DashboardNavTarget;
}

interface Profitability3DColumnsChartProps {
  items: ProfitColumnDatum[];
  grossMarginPct: number;
  netMarginPct: number;
  grossProfit: number;
  netProfit: number;
  cogsSourceNote?: string;
  lang: Language;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  onNavigate: (tab: DashboardNavTarget) => void;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Pure ECharts 5 Isometric 3D Extruded Prism Columns (zero WebGL / echarts-gl).
 * Renders illuminated left face, shaded right face, glossy top diamond cap,
 * and soft floor ellipse shadow at 60fps across desktop & mobile.
 */
export function Profitability3DColumnsChart({
  items,
  grossMarginPct,
  netMarginPct,
  grossProfit,
  netProfit,
  cogsSourceNote,
  lang,
  isAr,
  isDark,
  t,
  onNavigate,
}: Profitability3DColumnsChartProps) {
  const th = getLuxuryChartTheme(isDark);
  const hasAny = items.some((x) => Math.abs(x.value) > 0);

  const colorMap = useMemo<Record<ProfitColumnDatum["key"], string>>(
    () => ({
      revenue: th.wine,
      cogs: th.slate,
      expenses: th.gold,
      net: netProfit >= 0 ? th.emerald : th.rose,
    }),
    [th, netProfit]
  );

  const option = useMemo<EChartsCoreOption>(() => {
    const absMax = Math.max(1, ...items.map((x) => Math.abs(x.value)));

    return {
      backgroundColor: "transparent",
      grid: { left: 52, right: 16, top: 34, bottom: 38 },
      tooltip: {
        trigger: "item",
        backgroundColor: "transparent",
        borderWidth: 0,
        padding: 0,
        formatter: (params: any) => {
          const item = items[params.dataIndex];
          if (!item) return "";
          const rev = items.find((i) => i.key === "revenue")?.value || 0;
          const share = rev > 0 ? `${Math.round((item.value / rev) * 100)}%` : "—";
          return formatGlassTooltipCard(
            item.label,
            [
              { label: t("القيمة", "Montant"), value: formatDzdPrecise(item.value, lang), color: colorMap[item.key] },
              { label: t("النسبة من المبيعات", "% du CA"), value: share },
            ],
            isDark,
            isAr
          );
        },
      },
      xAxis: {
        type: "category",
        data: items.map((x) => x.label),
        axisLine: { lineStyle: { color: th.splitLine } },
        axisTick: { show: false },
        axisLabel: { color: th.labelInk, fontSize: 11, fontWeight: 600, interval: 0, margin: 14 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: Math.ceil(absMax * 1.18),
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: th.splitLine, type: "dashed" } },
        axisLabel: { color: th.axisText, fontSize: 10, formatter: (v: number) => formatCompactTick(v), fontFamily: "ui-monospace, monospace" },
      },
      series: [
        {
          type: "custom",
          name: "3D-Prisms",
          data: items.map((item, idx) => [idx, Math.max(0, Math.abs(item.value)), item.value]),
          renderItem: (params: any, api: any) => {
            const idx = api.value(0);
            const mag = api.value(1);
            const rawVal = api.value(2);
            const item = items[idx];
            if (!item) return null;

            const topPt = api.coord([idx, mag]);
            const basePt = api.coord([idx, 0]);
            const halfW = Math.min(28, Math.max(14, api.size([1, 0])[0] * 0.24));
            const depthY = Math.round(halfW * 0.42);
            const x = topPt[0];
            const yTop = Math.min(topPt[1], basePt[1] - 4);
            const yBot = basePt[1];

            const baseHex = colorMap[item.key];
            const leftFill = {
              type: "linear" as const,
              x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: shadeHex(baseHex, isDark ? 1.16 : 1.24) },
                { offset: 1, color: baseHex },
              ],
            };
            const rightFill = {
              type: "linear" as const,
              x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: shadeHex(baseHex, 0.88) },
                { offset: 1, color: shadeHex(baseHex, 0.6) },
              ],
            };
            const topFill = {
              type: "linear" as const,
              x: 0, y: 0, x2: 1, y2: 1,
              colorStops: [
                { offset: 0, color: shadeHex(baseHex, 1.38) },
                { offset: 1, color: shadeHex(baseHex, 1.08) },
              ],
            };

            return {
              type: "group",
              children: [
                // Soft elliptical floor shadow
                {
                  type: "ellipse",
                  shape: { cx: x, cy: yBot + 4, rx: halfW * 1.12, ry: depthY * 0.65 },
                  style: { fill: isDark ? "rgba(0,0,0,0.52)" : "rgba(30,41,59,0.12)" },
                  silent: true,
                },
                // Left illuminated face
                {
                  type: "polygon",
                  shape: {
                    points: [
                      [x - halfW, yTop + depthY],
                      [x, yTop + depthY * 2],
                      [x, yBot + depthY],
                      [x - halfW, yBot],
                    ],
                  },
                  style: { fill: leftFill, stroke: "rgba(255,255,255,0.14)", lineWidth: 0.7 },
                },
                // Right shaded face
                {
                  type: "polygon",
                  shape: {
                    points: [
                      [x + halfW, yTop + depthY],
                      [x, yTop + depthY * 2],
                      [x, yBot + depthY],
                      [x + halfW, yBot],
                    ],
                  },
                  style: { fill: rightFill },
                },
                // Glossy top diamond cap
                {
                  type: "polygon",
                  shape: {
                    points: [
                      [x, yTop],
                      [x + halfW, yTop + depthY],
                      [x, yTop + depthY * 2],
                      [x - halfW, yTop + depthY],
                    ],
                  },
                  style: { fill: topFill, stroke: "rgba(255,255,255,0.38)", lineWidth: 0.8 },
                },
                // Value badge above prism
                {
                  type: "text",
                  style: {
                    text: `${rawVal < 0 ? "-" : ""}${formatCompactTick(Math.abs(rawVal))}`,
                    x,
                    y: yTop - 10,
                    textAlign: "center",
                    fill: rawVal < 0 ? th.rose : th.labelInk,
                    font: "700 10.5px ui-monospace, monospace",
                  },
                  silent: true,
                },
              ],
            };
          },
        },
      ],
    };
  }, [items, colorMap, isDark, isAr, lang, th, t]);

  return (
    <div className="afa-v16-glass afa-v16-chart-glow rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
            {t("أعمدة الربحية ثلاثية الأبعاد (3D)", "Colonnes de rentabilité 3D")}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
            {t("انقر على أي عمود للانتقال للتفاصيل", "Cliquez sur une colonne pour ouvrir le détail")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("finance")}
          className="afa-fluid-press text-xs font-semibold hover:underline shrink-0"
          style={{ color: th.gold }}
        >
          {t("المالية", "Finance")}
        </button>
      </div>

      {/* Crisp margin summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl border border-[var(--afa-v15-border)] p-3">
          <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("الهامش الإجمالي", "Marge brute")}</div>
          <div className="font-mono font-bold text-base tabular-nums mt-0.5" style={{ color: grossProfit >= 0 ? th.emerald : th.rose }}>
            {grossMarginPct}%
          </div>
          <div dir="ltr" className="text-[10px] font-mono tabular-nums whitespace-nowrap" style={{ color: "var(--v14-ink-muted)", textAlign: isAr ? "right" : "left" }}>
            {formatDzdPrecise(grossProfit, lang)}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--afa-v15-border)] p-3">
          <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("الهامش الصافي", "Marge nette")}</div>
          <div className="font-mono font-bold text-base tabular-nums mt-0.5" style={{ color: netProfit >= 0 ? th.wine : th.rose }}>
            {netMarginPct}%
          </div>
          <div dir="ltr" className="text-[10px] font-mono tabular-nums whitespace-nowrap" style={{ color: "var(--v14-ink-muted)", textAlign: isAr ? "right" : "left" }}>
            {formatDzdPrecise(netProfit, lang)}
          </div>
        </div>
        {cogsSourceNote && (
          <div className="col-span-2 sm:col-span-1 rounded-xl border border-[var(--afa-v15-border)] p-3 flex items-center text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
            {cogsSourceNote}
          </div>
        )}
      </div>

      {!hasAny ? (
        <div
          className="h-[240px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
          style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
        >
          <LucideIcon name="ChartNoAxesCombined" size={22} className="opacity-45" />
          <p className="text-xs">{t("لا توجد بيانات ربحية في هذه الفترة.", "Aucune donnée de rentabilité.")}</p>
        </div>
      ) : (
        <EChartBox
          option={option}
          height={255}
          ariaLabel={t("أعمدة الربحية ثلاثية الأبعاد", "Histogramme 3D de rentabilité")}
          onChartClick={(params) => {
            const target = items[params?.dataIndex]?.target;
            if (target) onNavigate(target);
          }}
        />
      )}
    </div>
  );
}
