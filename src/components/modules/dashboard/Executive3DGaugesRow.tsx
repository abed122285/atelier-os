"use client";

import React, { useMemo } from "react";
import type { EChartsCoreOption } from "echarts";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { EChartBox } from "./EChartBox";
import { getLuxuryChartTheme } from "./dashboardTypes";

interface Executive3DGaugesRowProps {
  showMarginGauge: boolean;
  showQcGauge: boolean;
  grossMarginPct: number;
  hasRevenue: boolean;
  qcPassRatePct: number;
  qcInspected: number;
  qcSourceLabel: string;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
}

function buildSemicircleGaugeOption(
  value: number,
  unitLabel: string,
  primaryStart: string,
  primaryEnd: string,
  isDark: boolean,
  empty: boolean
): EChartsCoreOption {
  const th = getLuxuryChartTheme(isDark);
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

  return {
    backgroundColor: "transparent",
    series: [
      // Subtle recessed 3D outer rim shadow ring
      {
        type: "gauge",
        startAngle: 185,
        endAngle: -5,
        center: ["50%", "74%"],
        radius: "100%",
        min: 0,
        max: 100,
        pointer: { show: false },
        axisLine: {
          lineStyle: {
            width: 24,
            color: [[1, isDark ? "rgba(255,255,255,0.04)" : "rgba(74,21,37,0.05)"]],
            shadowBlur: 10,
            shadowColor: isDark ? "rgba(0,0,0,0.55)" : "rgba(30,41,59,0.12)",
          },
        },
        splitLine: { show: false },
        axisTick: { show: false },
        axisLabel: { show: false },
        detail: { show: false },
      },
      // Main sculpted 3D glossy arc + glowing needle
      {
        type: "gauge",
        startAngle: 180,
        endAngle: 0,
        center: ["50%", "74%"],
        radius: "92%",
        min: 0,
        max: 100,
        progress: {
          show: !empty,
          roundCap: true,
          width: 18,
          itemStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 1,
              x2: 1,
              y2: 0,
              colorStops: [
                { offset: 0, color: primaryStart },
                { offset: 1, color: primaryEnd },
              ],
            },
            shadowBlur: 14,
            shadowColor: primaryEnd,
          },
        },
        axisLine: {
          roundCap: true,
          lineStyle: {
            width: 18,
            color: [[1, isDark ? "rgba(255,255,255,0.09)" : "rgba(74,21,37,0.09)"]],
          },
        },
        pointer: {
          show: !empty,
          icon: "path://M-2,0 L0,-62 L2,0 Z",
          length: "64%",
          width: 5,
          offsetCenter: [0, "0%"],
          itemStyle: {
            color: th.gold,
            shadowBlur: 10,
            shadowColor: th.gold,
          },
        },
        anchor: {
          show: !empty,
          showAbove: true,
          size: 14,
          itemStyle: {
            color: isDark ? "#18151C" : "#FFFFFF",
            borderWidth: 3.5,
            borderColor: th.gold,
            shadowBlur: 10,
            shadowColor: th.gold,
          },
        },
        axisTick: {
          distance: -26,
          splitNumber: 4,
          lineStyle: { width: 1, color: isDark ? "rgba(229,193,123,0.28)" : "rgba(74,21,37,0.22)" },
        },
        splitLine: {
          distance: -30,
          length: 6,
          lineStyle: { width: 1.5, color: isDark ? "rgba(229,193,123,0.45)" : "rgba(74,21,37,0.32)" },
        },
        axisLabel: {
          distance: -10,
          color: th.axisText,
          fontSize: 9,
          fontFamily: "ui-monospace, monospace",
          formatter: (v: number) => (v === 0 || v === 50 || v === 100 ? `${v}` : ""),
        },
        detail: {
          valueAnimation: !empty,
          offsetCenter: [0, "-16%"],
          formatter: () => (empty ? "—" : `${clamped.toFixed(1)}%`),
          fontSize: 21,
          fontWeight: 700,
          fontFamily: "ui-monospace, monospace",
          color: th.labelInk,
        },
        title: {
          offsetCenter: [0, "18%"],
          fontSize: 11,
          fontWeight: 600,
          color: th.axisText,
        },
        data: [{ value: empty ? 0 : clamped, name: unitLabel }],
      },
    ],
  };
}

export function Executive3DGaugesRow({
  showMarginGauge,
  showQcGauge,
  grossMarginPct,
  hasRevenue,
  qcPassRatePct,
  qcInspected,
  qcSourceLabel,
  isDark,
  t,
}: Executive3DGaugesRowProps) {
  const th = getLuxuryChartTheme(isDark);

  const marginOption = useMemo(
    () =>
      buildSemicircleGaugeOption(
        grossMarginPct,
        t("هامش الربح الإجمالي", "Marge brute"),
        grossMarginPct >= 0 ? th.wine : th.rose,
        grossMarginPct >= 0 ? th.gold : th.rose,
        isDark,
        !hasRevenue
      ),
    [grossMarginPct, hasRevenue, isDark, th, t]
  );

  const qcOption = useMemo(
    () =>
      buildSemicircleGaugeOption(
        qcPassRatePct,
        qcSourceLabel,
        qcPassRatePct >= 90 ? th.emerald : th.wine,
        qcPassRatePct >= 90 ? th.emeraldEnd : th.gold,
        isDark,
        qcInspected <= 0
      ),
    [qcPassRatePct, qcInspected, qcSourceLabel, isDark, th]
  );

  if (!showMarginGauge && !showQcGauge) return null;

  return (
    <section
      className={`grid gap-4 ${
        showMarginGauge && showQcGauge ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
      }`}
    >
      {showMarginGauge && (
        <div className="afa-v16-glass afa-v16-chart-glow rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)] flex items-center gap-2">
              <LucideIcon name="ChartNoAxesCombined" size={16} className="text-[var(--afa-v15-gold)]" />
              <span>{t("مقياس هامش الربح (3D)", "Jauge de marge brute (3D)")}</span>
            </h3>
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
              style={{
                backgroundColor: hasRevenue ? (isDark ? "rgba(229,193,123,0.14)" : "rgba(74,21,37,0.08)") : "var(--v14-pill-bg)",
                color: hasRevenue ? th.gold : th.axisText,
              }}
            >
              {hasRevenue ? t("مباشر", "Live") : t("بانتظار المبيعات", "En attente")}
            </span>
          </div>
          <EChartBox
            option={marginOption}
            height={195}
            ariaLabel={t("مقياس هامش الربح", "Jauge de marge brute")}
          />
        </div>
      )}

      {showQcGauge && (
        <div className="afa-v16-glass afa-v16-chart-glow rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)] flex items-center gap-2">
              <LucideIcon name="ShieldCheck" size={16} className="text-[var(--afa-v15-emerald)]" />
              <span>{t("مقياس جودة الإنتاج QC (3D)", "Jauge qualité QC (3D)")}</span>
            </h3>
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums"
              style={{
                backgroundColor: qcInspected > 0 ? (isDark ? "rgba(45,212,191,0.14)" : "rgba(15,118,110,0.09)") : "var(--v14-pill-bg)",
                color: qcInspected > 0 ? th.emerald : th.axisText,
              }}
            >
              {qcInspected > 0 ? `${qcInspected} ${t("قطعة", "pcs")}` : t("لا توجد فحوصات", "Aucun contrôle")}
            </span>
          </div>
          <EChartBox
            option={qcOption}
            height={195}
            ariaLabel={t("مقياس جودة الإنتاج", "Jauge qualité QC")}
          />
        </div>
      )}
    </section>
  );
}
