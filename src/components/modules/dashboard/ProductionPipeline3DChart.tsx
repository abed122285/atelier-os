"use client";

import React, { useMemo } from "react";
import type { EChartsCoreOption } from "echarts";
import type { FinishedProductItem, ProductionOrderItem } from "@/context/AtelierStoreContext";
import type { ProductionStage } from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { EChartBox } from "./EChartBox";
import {
  DashboardNavTarget,
  formatGlassTooltipCard,
  getLuxuryChartTheme,
  isOrderOverdue,
} from "./dashboardTypes";

interface ProductionPipeline3DChartProps {
  stages: ProductionStage[];
  productionOrders: ProductionOrderItem[];
  finishedProducts: FinishedProductItem[];
  todayIso: string;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  onNavigate: (tab: DashboardNavTarget) => void;
  onFilterProductionStage?: (stageCode: string) => void;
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
 * Unified 3D Isometric Production Pipeline Chart (replaces duplicate funnels).
 * Clicking any stage prism opens the Production Kanban pre-filtered to that stage.
 */
export function ProductionPipeline3DChart({
  stages,
  productionOrders,
  finishedProducts,
  todayIso,
  isAr,
  isDark,
  t,
  onNavigate,
  onFilterProductionStage,
}: ProductionPipeline3DChartProps) {
  const th = getLuxuryChartTheme(isDark);

  const pipeline = useMemo(() => {
    const active = productionOrders.filter(
      (po) => po.status !== "COMPLETED" && po.status !== "CANCELLED"
    );
    const completed = productionOrders.filter((po) => po.status === "COMPLETED");
    const donePieces = completed.reduce((s, po) => s + Number(po.acceptedQty || po.qty || 0), 0);

    const nodes = stages.map((st, idx) => {
      const inStage = active.filter((po) => po.stageCode === st.code);
      const pieces = inStage.reduce((s, po) => s + Number(po.qty || 0), 0);
      const overdueCount = inStage.filter((po) => isOrderOverdue(po, todayIso)).length;
      const validHex = st.colorHex && /^#[0-9a-fA-F]{6}$/.test(st.colorHex) ? st.colorHex : null;
      return {
        code: st.code,
        name: isAr ? st.nameAr : st.nameFr,
        orders: inStage.length,
        pieces,
        overdueCount,
        color: validHex || th.palette[idx % th.palette.length],
        isFinishedBucket: false,
      };
    });

    // Bottleneck detection: prioritize overdue orders, then highest stalled WIP pieces
    let bottleneckCode: string | null = null;
    let bestScore = 0;
    for (const n of nodes) {
      if (n.orders === 0) continue;
      const score = n.overdueCount * 10000 + n.pieces;
      if (score > bestScore) {
        bestScore = score;
        bottleneckCode = n.code;
      }
    }

    const finishedUnits = finishedProducts.reduce((s, fp) => s + Math.max(0, Number(fp.stock || 0)), 0);
    const allNodes = [
      ...nodes,
      {
        code: "__FINISHED__",
        name: t("المخزن الجاهز", "Stock Fini"),
        orders: completed.length,
        pieces: finishedUnits,
        overdueCount: 0,
        color: th.emerald,
        isFinishedBucket: true,
      },
    ];

    return {
      nodes: allNodes,
      bottleneckCode,
      activeOrders: active.length,
      wipPieces: active.reduce((s, po) => s + Number(po.qty || 0), 0),
      donePieces,
      finishedUnits,
    };
  }, [stages, productionOrders, finishedProducts, todayIso, isAr, th, t]);

  const handleStageSelect = (code: string) => {
    if (code === "__FINISHED__") {
      onNavigate("models");
      return;
    }
    if (onFilterProductionStage) onFilterProductionStage(code);
    else onNavigate("production");
  };

  const option = useMemo<EChartsCoreOption>(() => {
    const maxVal = Math.max(1, ...pipeline.nodes.map((n) => n.pieces));

    return {
      backgroundColor: "transparent",
      grid: { left: 26, right: 20, top: 38, bottom: 42 },
      tooltip: {
        trigger: "item",
        backgroundColor: "transparent",
        borderWidth: 0,
        padding: 0,
        formatter: (params: any) => {
          const node = pipeline.nodes[params.dataIndex];
          if (!node) return "";
          const rows: Array<{ label: string; value: string; color?: string }> = [
            { label: t("عدد القطع", "Pièces"), value: String(node.pieces), color: node.color },
            { label: node.isFinishedBucket ? t("أوامر مكتملة", "OF terminés") : t("أوامر نشطة", "OF actifs"), value: String(node.orders) },
          ];
          if (node.overdueCount > 0) {
            rows.push({ label: t("متأخرة", "En retard"), value: String(node.overdueCount), color: th.rose });
          }
          if (pipeline.bottleneckCode === node.code) {
            rows.push({ label: t("الحالة", "État"), value: t("عنق زجاجة", "Goulot"), color: th.gold });
          }
          return formatGlassTooltipCard(node.name, rows, isDark, isAr);
        },
      },
      xAxis: {
        type: "category",
        data: pipeline.nodes.map((n) => n.name),
        axisLine: { lineStyle: { color: th.splitLine } },
        axisTick: { show: false },
        axisLabel: {
          color: th.labelInk,
          fontSize: 10.5,
          fontWeight: 600,
          interval: 0,
          width: 78,
          overflow: "truncate",
          margin: 12,
        },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: Math.ceil(maxVal * 1.25),
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: th.splitLine, type: "dashed" } },
        axisLabel: { color: th.axisText, fontSize: 10, fontFamily: "ui-monospace, monospace" },
      },
      series: [
        {
          type: "custom",
          data: pipeline.nodes.map((n, idx) => [idx, n.pieces]),
          renderItem: (_params: any, api: any) => {
            const idx = api.value(0);
            const val = api.value(1);
            const node = pipeline.nodes[idx];
            if (!node) return null;

            const isBottleneck = pipeline.bottleneckCode === node.code;
            const baseHex = isBottleneck
              ? node.overdueCount > 0
                ? th.rose
                : th.gold
              : node.color;

            const topPt = api.coord([idx, Math.max(val, 0)]);
            const basePt = api.coord([idx, 0]);
            const halfW = Math.min(26, Math.max(12, api.size([1, 0])[0] * 0.28));
            const depthY = Math.round(halfW * 0.42);
            const x = topPt[0];
            const yBot = basePt[1];
            const minHeight = val > 0 ? 12 : 4;
            const yTop = Math.min(topPt[1], yBot - minHeight);
            const opacity = val > 0 ? 1 : 0.34;

            return {
              type: "group",
              children: [
                {
                  type: "ellipse",
                  shape: { cx: x, cy: yBot + 4, rx: halfW * 1.08, ry: depthY * 0.6 },
                  style: { fill: isDark ? "rgba(0,0,0,0.48)" : "rgba(30,41,59,0.1)" },
                  silent: true,
                },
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
                  style: {
                    fill: {
                      type: "linear" as const,
                      x: 0, y: 0, x2: 0, y2: 1,
                      colorStops: [
                        { offset: 0, color: shadeHex(baseHex, 1.2) },
                        { offset: 1, color: baseHex },
                      ],
                    },
                    opacity,
                    shadowBlur: isBottleneck ? 16 : 8,
                    shadowColor: isBottleneck ? baseHex : "transparent",
                  },
                },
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
                  style: { fill: shadeHex(baseHex, 0.68), opacity },
                },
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
                  style: {
                    fill: shadeHex(baseHex, 1.38),
                    stroke: "rgba(255,255,255,0.34)",
                    lineWidth: 0.7,
                    opacity,
                  },
                },
                {
                  type: "text",
                  style: {
                    text: `${val}${isBottleneck ? " !" : ""}`,
                    x,
                    y: yTop - 10,
                    textAlign: "center",
                    fill: isBottleneck ? baseHex : th.labelInk,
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
  }, [pipeline, isDark, isAr, th, t]);

  return (
    <section className="afa-v16-glass afa-v16-chart-glow rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)] flex items-center gap-2">
            <LucideIcon name="Factory" size={16} className="text-[var(--afa-v15-wine)]" />
            <span>{t("خط الإنتاج الموحّد ثلاثي الأبعاد (3D)", "Pipeline de production 3D unifié")}</span>
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
            {t(
              "انقر على أي مرحلة لفتح لوحة Kanban مصفاة تلقائياً",
              "Cliquez sur une étape pour filtrer le Kanban"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-semibold tabular-nums">
          <span className="px-2.5 py-1 rounded-full" style={{ backgroundColor: "var(--v14-pill-bg)", color: "var(--v14-ink)" }}>
            {pipeline.activeOrders} {t("أمر نشط", "OF actifs")}
          </span>
          <span className="px-2.5 py-1 rounded-full" style={{ backgroundColor: isDark ? "rgba(184,59,94,0.18)" : "rgba(74,21,37,0.09)", color: th.wine }}>
            {pipeline.wipPieces} {t("قطعة WIP", "WIP")}
          </span>
          <span className="px-2.5 py-1 rounded-full" style={{ backgroundColor: isDark ? "rgba(45,212,191,0.16)" : "rgba(15,118,110,0.09)", color: th.emerald }}>
            {pipeline.finishedUnits} {t("جاهز", "en stock")}
          </span>
        </div>
      </div>

      {pipeline.nodes.length <= 1 ? (
        <div
          className="h-[220px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
          style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
        >
          <LucideIcon name="Factory" size={22} className="opacity-45" />
          <p className="text-xs">{t("لا توجد مراحل إنتاج معرّفة حالياً.", "Aucune étape configurée.")}</p>
        </div>
      ) : (
        <EChartBox
          option={option}
          height={250}
          ariaLabel={t("خط الإنتاج ثلاثي الأبعاد", "Pipeline de production 3D")}
          onChartClick={(params) => {
            const node = pipeline.nodes[params?.dataIndex];
            if (node) handleStageSelect(node.code);
          }}
        />
      )}
    </section>
  );
}
