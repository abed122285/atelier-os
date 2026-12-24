"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { EChartsCoreOption } from "echarts";
import type {
  CustomerItem,
  FinishedProductItem,
  InvoiceItemRecord,
  Language,
} from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { EChartBox } from "./EChartBox";
import {
  FLUID_SPRING,
  formatDzdPrecise,
  formatGlassTooltipCard,
  getLuxuryChartTheme,
} from "./dashboardTypes";

type DimensionKey = "model" | "color" | "size" | "wilaya";

interface WilayaAndSize3DBarsChartProps {
  invoices: InvoiceItemRecord[];
  finishedProducts: FinishedProductItem[];
  customers: CustomerItem[];
  lang: Language;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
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
 * Pure ECharts 5 Beveled 3D Horizontal Bars with glowing end-caps
 * across Model / Color / Size / Wilaya dimensions.
 */
export function WilayaAndSize3DBarsChart({
  invoices,
  finishedProducts,
  customers,
  lang,
  isAr,
  isDark,
  t,
}: WilayaAndSize3DBarsChartProps) {
  const [dimension, setDimension] = useState<DimensionKey>("model");
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const th = getLuxuryChartTheme(isDark);

  const dimensionData = useMemo(() => {
    const map = new Map<string, { label: string; revenue: number; units: number; colorHex?: string }>();

    const add = (rawKey: string, label: string, rev: number, qty: number, colorHex?: string) => {
      const k = rawKey || "UNKNOWN";
      const prev = map.get(k) || { label, revenue: 0, units: 0, colorHex };
      prev.revenue += rev;
      prev.units += qty;
      if (!prev.colorHex && colorHex) prev.colorHex = colorHex;
      map.set(k, prev);
    };

    if (dimension === "wilaya") {
      for (const inv of invoices) {
        if (inv.status === "CANCELLED") continue;
        const cust = customers.find((c) => c.id === inv.customerId);
        const wilaya = (cust?.wilaya || cust?.city || "").trim() || t("غير محددة", "Non définie");
        const qtySum = (inv.items || []).reduce((s, it) => s + Number(it.qty || 0), 0);
        add(wilaya, wilaya, Number(inv.total || 0), qtySum);
      }
    } else {
      for (const inv of invoices) {
        if (inv.status === "CANCELLED") continue;
        for (const it of inv.items || []) {
          const lineRev = Math.max(
            0,
            Number(it.qty || 0) * Number(it.unitPrice || 0) - Number(it.lineDiscount || 0)
          );
          const qty = Number(it.qty || 0);
          if (dimension === "model") {
            const label = (isAr ? it.nameAr || it.nameFr : it.nameFr || it.nameAr) || it.code || "—";
            add(label, label, lineRev, qty);
          } else if (dimension === "color") {
            const colorLabel = (it.color || "").trim() || t("غير محدد", "Sans couleur");
            const fp = finishedProducts.find((x) => x.id === it.variantId || x.code === it.code);
            add(colorLabel, colorLabel, lineRev, qty, fp?.colorHex || undefined);
          } else {
            const sizeLabel = (it.size || "").trim() || t("موحد", "Standard");
            add(sizeLabel, sizeLabel, lineRev, qty);
          }
        }
      }
    }

    const sorted = Array.from(map.values())
      .filter((x) => x.revenue > 0 || x.units > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
    const totalRev = sorted.reduce((s, x) => s + x.revenue, 0);
    const rows = [...sorted].reverse(); // top bar renders at top of ECharts category Y axis
    return { rows, sorted, totalRev, maxRev: sorted[0]?.revenue || 1 };
  }, [dimension, invoices, customers, finishedProducts, isAr, t]);

  const option = useMemo<EChartsCoreOption>(() => {
    const { rows, totalRev, maxRev } = dimensionData;

    return {
      backgroundColor: "transparent",
      grid: { left: 108, right: 24, top: 14, bottom: 20 },
      tooltip: {
        trigger: "item",
        backgroundColor: "transparent",
        borderWidth: 0,
        padding: 0,
        formatter: (params: any) => {
          const row = rows[params.dataIndex];
          if (!row) return "";
          const pct = totalRev > 0 ? Math.round((row.revenue / totalRev) * 100) : 0;
          const barColor =
            dimension === "color" && row.colorHex
              ? row.colorHex
              : th.palette[params.dataIndex % th.palette.length];
          return formatGlassTooltipCard(
            row.label,
            [
              { label: t("المبيعات", "Revenu"), value: formatDzdPrecise(row.revenue, lang), color: barColor },
              { label: t("القطع", "Unités"), value: `${row.units} ${t("قطعة", "pcs")}` },
              { label: t("الحصة", "Part"), value: `${pct}%` },
            ],
            isDark,
            isAr
          );
        },
      },
      xAxis: {
        type: "value",
        min: 0,
        max: maxRev * 1.12,
        show: false,
      },
      yAxis: {
        type: "category",
        data: rows.map((r) => r.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: th.labelInk,
          fontSize: 11,
          fontWeight: 600,
          width: 96,
          overflow: "truncate",
        },
      },
      series: [
        {
          type: "custom",
          data: rows.map((r, i) => [r.revenue, i, r.units]),
          renderItem: (_params: any, api: any) => {
            const val = api.value(0);
            const idx = api.value(1);
            const row = rows[idx];
            if (!row) return null;

            const endPt = api.coord([val, idx]);
            const startPt = api.coord([0, idx]);
            const barH = Math.min(20, Math.max(12, api.size([0, 1])[1] * 0.48));
            const bevel = 6;
            const x0 = startPt[0];
            const x1 = Math.max(startPt[0] + 10, endPt[0]);
            const yCenter = startPt[1];
            const yTop = yCenter - barH / 2;
            const yBot = yCenter + barH / 2;

            const baseHex =
              dimension === "color" && row.colorHex && /^#[0-9a-fA-F]{6}$/.test(row.colorHex)
                ? row.colorHex
                : th.palette[idx % th.palette.length];
            const dimmed = activeLabel && activeLabel !== row.label;

            return {
              type: "group",
              children: [
                // Background track
                {
                  type: "rect",
                  shape: {
                    x: x0,
                    y: yTop,
                    width: Math.max(20, api.coord([maxRev * 1.05, idx])[0] - x0),
                    height: barH,
                    r: 6,
                  },
                  style: { fill: isDark ? "rgba(255,255,255,0.06)" : "rgba(74,21,37,0.06)" },
                  silent: true,
                },
                // Main front beveled face
                {
                  type: "rect",
                  shape: { x: x0, y: yTop, width: x1 - x0, height: barH, r: 5 },
                  style: {
                    fill: {
                      type: "linear" as const,
                      x: 0, y: 0, x2: 1, y2: 0,
                      colorStops: [
                        { offset: 0, color: shadeHex(baseHex, 0.85) },
                        { offset: 1, color: shadeHex(baseHex, 1.18) },
                      ],
                    },
                    opacity: dimmed ? 0.35 : 1,
                    shadowBlur: 10,
                    shadowOffsetY: 3,
                    shadowColor: isDark ? "rgba(0,0,0,0.45)" : "rgba(30,41,59,0.14)",
                  },
                },
                // Top glossy 3D bevel highlight strip
                {
                  type: "polygon",
                  shape: {
                    points: [
                      [x0 + 3, yTop],
                      [x1 + bevel * 0.6, yTop - bevel * 0.65],
                      [x0 + bevel * 0.6, yTop - bevel * 0.65],
                      [x1 - 2, yTop],
                    ],
                  },
                  style: {
                    fill: shadeHex(baseHex, 1.35),
                    opacity: dimmed ? 0.25 : 0.72,
                  },
                  silent: true,
                },
                // Glowing right end-cap facet
                {
                  type: "polygon",
                  shape: {
                    points: [
                      [x1, yTop],
                      [x1 + bevel * 0.6, yTop - bevel * 0.65],
                      [x1 + bevel * 0.6, yBot - bevel * 0.65],
                      [x1, yBot],
                    ],
                  },
                  style: {
                    fill: shadeHex(baseHex, 1.4),
                    shadowBlur: 8,
                    shadowColor: baseHex,
                    opacity: dimmed ? 0.3 : 1,
                  },
                  silent: true,
                },
              ],
            };
          },
        },
      ],
    };
  }, [dimensionData, dimension, activeLabel, isDark, isAr, lang, th, t]);

  const dimTabs: Array<{ key: DimensionKey; ar: string; fr: string }> = [
    { key: "model", ar: "الموديل", fr: "Modèle" },
    { key: "color", ar: "اللون", fr: "Couleur" },
    { key: "size", ar: "المقاس", fr: "Taille" },
    { key: "wilaya", ar: "الولاية", fr: "Wilaya" },
  ];

  return (
    <div className="afa-v16-glass afa-v16-chart-glow rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
            {t("تفصيل المبيعات المتعدد (3D)", "Ventes par dimension (3D)")}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
            {t("أشرطة أفقية ثلاثية الأبعاد مع الحصة وعدد القطع", "Barres horizontales 3D avec unités et part")}
          </p>
        </div>

        <div
          className="inline-flex p-1 rounded-xl border text-[11px] font-semibold overflow-x-auto max-w-full"
          style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--afa-v15-border)" }}
          role="tablist"
        >
          {dimTabs.map((tab) => {
            const active = dimension === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setDimension(tab.key);
                  setActiveLabel(null);
                }}
                className="relative px-2.5 py-1 rounded-lg whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                style={{ color: active ? "var(--v14-ink)" : "var(--v14-ink-muted)" }}
              >
                {active && (
                  <motion.span
                    layoutId="v16-dim-pill"
                    transition={FLUID_SPRING}
                    className="absolute inset-0 rounded-lg bg-white dark:bg-[#2A2230] shadow-sm"
                  />
                )}
                <span className="relative z-10">{isAr ? tab.ar : tab.fr}</span>
              </button>
            );
          })}
        </div>
      </div>

      {dimensionData.sorted.length === 0 ? (
        <div
          className="h-[240px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
          style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
        >
          <LucideIcon name="Shirt" size={22} className="opacity-45" />
          <p className="text-xs">{t("لا توجد مبيعات مطابقة في هذه الفترة.", "Aucune vente sur cette période.")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <EChartBox
            option={option}
            height={Math.max(180, dimensionData.sorted.length * 42 + 24)}
            ariaLabel={t("تفصيل المبيعات المتعدد", "Barres 3D ventes par dimension")}
            onChartClick={(params) => {
              const row = dimensionData.rows[params?.dataIndex];
              if (!row) return;
              setActiveLabel((prev) => (prev === row.label ? null : row.label));
            }}
          />

          {/* Compact exact tabular list below chart (zero truncation!) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {dimensionData.sorted.map((row, idx) => {
              const sharePct =
                dimensionData.totalRev > 0
                  ? Math.round((row.revenue / dimensionData.totalRev) * 100)
                  : 0;
              const isSelected = activeLabel === row.label;
              const dotColor =
                dimension === "color" && row.colorHex
                  ? row.colorHex
                  : th.palette[idx % th.palette.length];
              return (
                <button
                  key={`${dimension}-${row.label}-${idx}`}
                  type="button"
                  onClick={() => setActiveLabel((prev) => (prev === row.label ? null : row.label))}
                  className="afa-fluid-press rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-start"
                  style={{
                    borderColor: isSelected ? dotColor : "var(--afa-v15-border)",
                    backgroundColor: isSelected ? `${dotColor}12` : "transparent",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: dotColor }} />
                    <span className="font-semibold truncate text-[var(--v14-ink)]">{row.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[11px]">
                    <span style={{ color: "var(--v14-ink-muted)" }}>{row.units}{t("ق", "p")} • {sharePct}%</span>
                    <span dir="ltr" className="font-bold whitespace-nowrap text-[var(--v14-ink)]">{formatDzdPrecise(row.revenue, lang)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
