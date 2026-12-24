"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import type { EChartsCoreOption } from "echarts";
import type { Language } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { formatCompactTick } from "@/components/modules/DashboardAnalyticsPanels";
import { EChartBox } from "./EChartBox";
import {
  FLUID_SPRING,
  formatDzdPrecise,
  formatGlassTooltipCard,
  getLuxuryChartTheme,
} from "./dashboardTypes";

export interface TimelinePoint {
  isoDate: string;
  label: string;
  revenue: number;
  prevRevenue: number;
  movingAvg: number;
  collected: number;
  expenses: number;
  net: number;
  invoices: number;
}

export type TimelineMode = "revenue" | "cashflow" | "overview";

interface Timeline3DAreaChartProps {
  series: TimelinePoint[];
  hasCurrentData: boolean;
  hasPrevData: boolean;
  chartMode: TimelineMode;
  onChangeMode: (mode: TimelineMode) => void;
  canViewCashFlow: boolean;
  isSingleDay: boolean;
  lang: Language;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
}

export function Timeline3DAreaChart({
  series,
  hasCurrentData,
  hasPrevData,
  chartMode,
  onChangeMode,
  canViewCashFlow,
  isSingleDay,
  lang,
  isAr,
  isDark,
  t,
}: Timeline3DAreaChartProps) {
  const th = getLuxuryChartTheme(isDark);

  const option = useMemo<EChartsCoreOption>(() => {
    const labels = series.map((s) => s.label);
    const activePoints = series
      .map((s, idx) => {
        const val = chartMode === "cashflow" ? s.net : s.revenue;
        const active = chartMode === "cashflow" ? s.collected > 0 || s.expenses > 0 : s.revenue > 0;
        return active ? [idx, val] : null;
      })
      .filter((x): x is [number, number] => x !== null);

    const tooltipFormatter = (params: any) => {
      const list = Array.isArray(params) ? params : [params];
      const idx = list[0]?.dataIndex ?? 0;
      const pt = series[idx];
      if (!pt) return "";
      const rows: Array<{ label: string; value: string; color?: string }> = [];
      if (chartMode === "revenue") {
        rows.push({ label: t("المبيعات", "Ventes"), value: formatDzdPrecise(pt.revenue, lang), color: th.wine });
        rows.push({ label: t("المحصّل", "Encaissé"), value: formatDzdPrecise(pt.collected, lang), color: th.emerald });
        rows.push({ label: t("المتوسط المتحرك", "Moy. mobile"), value: formatDzdPrecise(pt.movingAvg, lang), color: th.gold });
        if (hasPrevData) {
          rows.push({ label: t("الفترة السابقة", "Période préc."), value: formatDzdPrecise(pt.prevRevenue, lang), color: th.slate });
        }
        if (pt.prevRevenue > 0) {
          const delta = Number((((pt.revenue - pt.prevRevenue) / pt.prevRevenue) * 100).toFixed(1));
          rows.push({
            label: t("الفرق", "Delta"),
            value: `${delta >= 0 ? "+" : ""}${delta}%`,
            color: delta >= 0 ? th.emerald : th.rose,
          });
        }
      } else if (chartMode === "cashflow") {
        rows.push({ label: t("المحصّل", "Encaissé"), value: formatDzdPrecise(pt.collected, lang), color: th.emerald });
        rows.push({ label: t("المصاريف", "Charges"), value: formatDzdPrecise(pt.expenses, lang), color: th.rose });
        rows.push({ label: t("صافي التدفق", "Flux net"), value: formatDzdPrecise(pt.net, lang), color: th.gold });
      } else {
        rows.push({ label: t("المبيعات", "Ventes"), value: formatDzdPrecise(pt.revenue, lang), color: th.wine });
        rows.push({ label: t("المحصّل", "Encaissé"), value: formatDzdPrecise(pt.collected, lang), color: th.emerald });
        if (canViewCashFlow) {
          rows.push({ label: t("المصاريف", "Charges"), value: formatDzdPrecise(pt.expenses, lang), color: th.gold });
        }
      }
      return formatGlassTooltipCard(`${pt.label} (${pt.isoDate})`, rows, isDark, isAr);
    };

    const baseGrid = { left: 50, right: 16, top: 22, bottom: 26, containLabel: false };
    const xAxis = {
      type: "category",
      boundaryGap: chartMode === "overview" || isSingleDay,
      data: labels,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: th.axisText,
        fontSize: 10,
        hideOverlap: true,
        fontFamily: "ui-monospace, monospace",
      },
    };
    const yAxis = {
      type: "value",
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: th.splitLine, type: "dashed" } },
      axisLabel: {
        color: th.axisText,
        fontSize: 10,
        formatter: (v: number) => formatCompactTick(v),
        fontFamily: "ui-monospace, monospace",
      },
    };

    if (chartMode === "overview" || isSingleDay) {
      const bars: any[] = [
        {
          name: t("المبيعات", "Ventes"),
          type: "bar",
          barMaxWidth: 26,
          data: series.map((s) => s.revenue),
          itemStyle: {
            borderRadius: [7, 7, 2, 2],
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: th.wineEnd },
                { offset: 1, color: th.wine },
              ],
            },
            shadowBlur: 12,
            shadowOffsetY: 6,
            shadowColor: isDark ? "rgba(184,59,94,0.35)" : "rgba(74,21,37,0.18)",
          },
        },
        {
          name: t("المحصّل", "Encaissé"),
          type: "bar",
          barMaxWidth: 26,
          data: series.map((s) => s.collected),
          itemStyle: {
            borderRadius: [7, 7, 2, 2],
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: th.emeraldEnd },
                { offset: 1, color: th.emerald },
              ],
            },
          },
        },
      ];
      if (canViewCashFlow) {
        bars.push({
          name: t("المصاريف", "Charges"),
          type: "bar",
          barMaxWidth: 26,
          data: series.map((s) => s.expenses),
          itemStyle: {
            borderRadius: [7, 7, 2, 2],
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: th.goldEnd },
                { offset: 1, color: th.gold },
              ],
            },
          },
        });
      }
      return {
        backgroundColor: "transparent",
        grid: baseGrid,
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, backgroundColor: "transparent", borderWidth: 0, padding: 0, formatter: tooltipFormatter },
        xAxis,
        yAxis,
        series: bars,
      };
    }

    if (chartMode === "revenue") {
      const sList: any[] = [
        {
          name: t("المبيعات", "Ventes"),
          type: "line",
          smooth: 0.42,
          showSymbol: false,
          data: series.map((s) => s.revenue),
          lineStyle: {
            width: 3,
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 1,
              y2: 0,
              colorStops: [
                { offset: 0, color: th.wine },
                { offset: 0.55, color: th.gold },
                { offset: 1, color: th.wineEnd },
              ],
            },
            shadowBlur: 18,
            shadowOffsetY: 10,
            shadowColor: isDark ? "rgba(229,193,123,0.34)" : "rgba(74,21,37,0.28)",
          },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: isDark ? "rgba(184,59,94,0.42)" : "rgba(74,21,37,0.28)" },
                { offset: 0.55, color: isDark ? "rgba(229,193,123,0.18)" : "rgba(197,160,89,0.16)" },
                { offset: 1, color: "rgba(197,160,89,0.01)" },
              ],
            },
          },
        },
        {
          name: t("المتوسط المتحرك", "Moy. mobile"),
          type: "line",
          smooth: 0.42,
          showSymbol: false,
          data: series.map((s) => s.movingAvg),
          lineStyle: { width: 1.8, color: th.gold, type: "solid", opacity: 0.9 },
        },
        // Glowing pulse markers specifically on days with non-zero activity
        {
          type: "effectScatter",
          coordinateSystem: "cartesian2d",
          rippleEffect: { scale: 3.1, brushType: "stroke", period: 4.5 },
          symbolSize: 8,
          z: 6,
          data: activePoints,
          itemStyle: {
            color: th.gold,
            borderColor: isDark ? "#0C0B0E" : "#FFFFFF",
            borderWidth: 2,
            shadowBlur: 12,
            shadowColor: th.gold,
          },
        },
      ];
      if (hasPrevData) {
        sList.push({
          name: t("الفترة السابقة", "Période préc."),
          type: "line",
          smooth: 0.42,
          showSymbol: false,
          data: series.map((s) => s.prevRevenue),
          lineStyle: { width: 1.5, color: th.slate, type: "dashed", opacity: 0.7 },
        });
      }
      return {
        backgroundColor: "transparent",
        grid: baseGrid,
        tooltip: { trigger: "axis", axisPointer: { type: "line", lineStyle: { color: th.gold, opacity: 0.5, type: "dashed" } }, backgroundColor: "transparent", borderWidth: 0, padding: 0, formatter: tooltipFormatter },
        xAxis,
        yAxis,
        series: sList,
      };
    }

    // Cashflow mode
    return {
      backgroundColor: "transparent",
      grid: baseGrid,
      tooltip: { trigger: "axis", axisPointer: { type: "line", lineStyle: { color: th.emerald, opacity: 0.5, type: "dashed" } }, backgroundColor: "transparent", borderWidth: 0, padding: 0, formatter: tooltipFormatter },
      xAxis,
      yAxis,
      series: [
        {
          name: t("المحصّل", "Encaissé"),
          type: "line",
          smooth: 0.42,
          showSymbol: false,
          data: series.map((s) => s.collected),
          lineStyle: { width: 2.5, color: th.emerald, shadowBlur: 14, shadowOffsetY: 8, shadowColor: isDark ? "rgba(45,212,191,0.3)" : "rgba(15,118,110,0.22)" },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: isDark ? "rgba(45,212,191,0.3)" : "rgba(15,118,110,0.22)" },
                { offset: 1, color: "rgba(15,118,110,0.01)" },
              ],
            },
          },
        },
        {
          name: t("المصاريف", "Charges"),
          type: "line",
          smooth: 0.42,
          showSymbol: false,
          data: series.map((s) => s.expenses),
          lineStyle: { width: 2, color: th.rose },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: isDark ? "rgba(251,113,133,0.22)" : "rgba(190,18,60,0.14)" },
                { offset: 1, color: "rgba(190,18,60,0.01)" },
              ],
            },
          },
        },
        {
          name: t("صافي التدفق", "Flux net"),
          type: "line",
          smooth: 0.42,
          showSymbol: false,
          data: series.map((s) => s.net),
          lineStyle: { width: 2.6, color: th.gold, shadowBlur: 12, shadowColor: isDark ? "rgba(229,193,123,0.32)" : "rgba(197,160,89,0.26)" },
        },
        {
          type: "effectScatter",
          coordinateSystem: "cartesian2d",
          rippleEffect: { scale: 2.8, brushType: "stroke" },
          symbolSize: 7,
          data: activePoints,
          itemStyle: { color: th.gold, borderColor: isDark ? "#0C0B0E" : "#FFFFFF", borderWidth: 1.5 },
        },
      ],
    };
  }, [series, chartMode, hasPrevData, canViewCashFlow, isSingleDay, isDark, isAr, lang, th, t]);

  return (
    <section className="afa-v16-glass afa-v16-chart-glow rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
            {chartMode === "revenue"
              ? t("تحليل المبيعات والاتجاه ثلاثي الأبعاد", "Courbe des ventes 3D & tendance")
              : chartMode === "cashflow"
                ? t("السيولة والمصاريف اليومية", "Trésorerie & charges")
                : t("مقارنة شاملة: المبيعات، التحصيل والمصاريف", "Comparatif : Ventes, encaissé & charges")}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
            {t("خط زمني مضيء مع نقاط نبض للأيام النشطة ومتوسط متحرك", "Série continue lumineuse avec marqueurs d'activité")}
          </p>
        </div>

        <div
          className="inline-flex p-1 rounded-xl border text-[11px] font-semibold"
          style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--afa-v15-border)" }}
        >
          {(
            [
              { key: "revenue", ar: "المبيعات", fr: "Ventes", allow: true },
              { key: "cashflow", ar: "السيولة", fr: "Flux", allow: canViewCashFlow },
              { key: "overview", ar: "مقارنة", fr: "Comparatif", allow: canViewCashFlow },
            ] as const
          )
            .filter((m) => m.allow)
            .map((m) => {
              const active = chartMode === m.key;
              return (
                <motion.button
                  key={m.key}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={FLUID_SPRING}
                  onClick={() => onChangeMode(m.key)}
                  className="afa-fluid-press px-3 py-1 rounded-lg whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                  style={{
                    backgroundColor: active ? (isDark ? "#2A2230" : "#FFFFFF") : "transparent",
                    color: active ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                    boxShadow: active ? "var(--v14-shadow)" : "none",
                  }}
                >
                  {isAr ? m.ar : m.fr}
                </motion.button>
              );
            })}
        </div>
      </div>

      {!hasCurrentData ? (
        <div
          className="h-[260px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-6"
          style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
        >
          <LucideIcon name="ChartNoAxesCombined" size={24} className="opacity-45" />
          <p className="text-xs">
            {t("لا توجد بيانات مالية في هذه الفترة بعد.", "Aucune donnée financière sur cette période.")}
          </p>
        </div>
      ) : (
        <>
          <EChartBox
            option={option}
            height={275}
            ariaLabel={t("منحنى المبيعات والسيولة", "Graphique des ventes et trésorerie")}
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]" style={{ color: "var(--v14-ink-muted)" }}>
            {chartMode === "overview" || isSingleDay ? (
              <>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: th.wine }} />{t("المبيعات", "Ventes")}</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: th.emerald }} />{t("المحصّل", "Encaissé")}</span>
                {canViewCashFlow && <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: th.gold }} />{t("المصاريف", "Charges")}</span>}
              </>
            ) : chartMode === "revenue" ? (
              <>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: th.wine }} />{t("المبيعات", "Ventes")}</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: th.gold }} />{t("المتوسط المتحرك", "Moy. mobile")}</span>
                {hasPrevData && <span className="inline-flex items-center gap-1.5"><span className="w-3 border-t-2 border-dashed" style={{ borderColor: th.slate }} />{t("الفترة السابقة", "Période préc.")}</span>}
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: th.emerald }} />{t("المحصّل", "Encaissé")}</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: th.rose }} />{t("المصاريف", "Charges")}</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: th.gold }} />{t("صافي التدفق", "Flux net")}</span>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
