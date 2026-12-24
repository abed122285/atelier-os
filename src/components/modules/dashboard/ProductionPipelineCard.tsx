"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import type { FinishedProductItem, ProductionOrderItem } from "@/context/AtelierStoreContext";
import type { ProductionStage } from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";
import {
  DashboardNavTarget,
  FLUID_SPRING,
  isOrderOverdue,
  V15_ACCENTS,
} from "./dashboardTypes";

interface ProductionPipelineCardProps {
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

export function ProductionPipelineCard({
  stages,
  productionOrders,
  finishedProducts,
  todayIso,
  isAr,
  isDark,
  t,
  onNavigate,
  onFilterProductionStage,
}: ProductionPipelineCardProps) {
  const pipeline = useMemo(() => {
    const active = productionOrders.filter(
      (po) => po.status !== "COMPLETED" && po.status !== "CANCELLED"
    );

    const nodes = stages.map((st, idx) => {
      const inStage = active.filter((po) => po.stageCode === st.code);
      const pieces = inStage.reduce((s, po) => s + Number(po.qty || 0), 0);
      const overdueCount = inStage.filter((po) => isOrderOverdue(po, todayIso)).length;
      return {
        code: st.code,
        name: isAr ? st.nameAr : st.nameFr,
        orders: inStage.length,
        pieces,
        overdueCount,
        color: st.colorHex || [V15_ACCENTS.blue, V15_ACCENTS.indigo, V15_ACCENTS.amber, V15_ACCENTS.emerald][idx % 4],
        isQc: Boolean(st.isQcGate),
        isFinishedBucket: false,
      };
    });

    // Identify bottleneck: prioritize stage with overdue orders, then highest stalled piece count (> 0)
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
    const maxPieces = Math.max(1, ...nodes.map((n) => n.pieces), finishedUnits > 0 ? Math.min(finishedUnits, 100) : 1);

    return {
      nodes,
      bottleneckCode,
      activeOrders: active.length,
      wipPieces: active.reduce((s, po) => s + Number(po.qty || 0), 0),
      finishedUnits,
      maxPieces,
    };
  }, [stages, productionOrders, finishedProducts, todayIso, isAr]);

  const handleStageClick = (code: string) => {
    if (onFilterProductionStage) {
      onFilterProductionStage(code);
    } else {
      onNavigate("production");
    }
  };

  return (
    <section className="afa-v15-surface rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)] flex items-center gap-2">
            <LucideIcon name="Factory" size={16} />
            <span>{t("نبض خط الإنتاج", "Pipeline de production")}</span>
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
            {t(
              "انقر على أي مرحلة لفتح لوحة الإنتاج مصفاة تلقائياً",
              "Cliquez sur une étape pour filtrer le Kanban de production"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="px-2.5 py-1 rounded-full font-mono font-semibold tabular-nums bg-black/[0.04] dark:bg-white/[0.07]">
            {pipeline.activeOrders} {t("أمر نشط", "OF actifs")}
          </span>
          <span className="px-2.5 py-1 rounded-full font-mono font-semibold tabular-nums bg-[#7C3AED]/10 text-[#7C3AED] dark:text-[#A78BFA]">
            {pipeline.wipPieces} {t("قطعة WIP", "pcs WIP")}
          </span>
          <span className="px-2.5 py-1 rounded-full font-mono font-semibold tabular-nums bg-[#059669]/10 text-[#059669] dark:text-[#34D399]">
            {pipeline.finishedUnits} {t("جاهز", "en stock")}
          </span>
        </div>
      </div>

      {pipeline.nodes.length === 0 ? (
        <div
          className="rounded-xl border border-dashed p-6 text-center text-xs flex flex-col items-center gap-2"
          style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
        >
          <LucideIcon name="Factory" size={22} className="opacity-45" />
          <p>{t("لا توجد مراحل إنتاج معرّفة حالياً.", "Aucune étape de production configurée.")}</p>
        </div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="flex items-stretch gap-2.5 min-w-max sm:min-w-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {pipeline.nodes.map((node, idx) => {
              const isBottleneck = pipeline.bottleneckCode === node.code;
              const fillRatio =
                node.pieces > 0
                  ? Math.max(0.12, Math.min(1, node.pieces / pipeline.maxPieces))
                  : 0.04;
              const bottleneckBorder = isDark ? "rgba(251,191,36,0.5)" : "rgba(217,119,6,0.45)";
              const bottleneckBg = isDark ? "rgba(251,191,36,0.08)" : "rgba(254,243,199,0.55)";

              return (
                <motion.button
                  key={node.code}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={FLUID_SPRING}
                  onClick={() => handleStageClick(node.code)}
                  className="afa-fluid-press min-w-[168px] sm:min-w-0 rounded-xl border p-3.5 text-start flex flex-col justify-between gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                  style={{
                    borderColor: isBottleneck ? bottleneckBorder : "var(--afa-v15-border)",
                    backgroundColor: isBottleneck ? bottleneckBg : "var(--afa-v15-card)",
                  }}
                >
                  <div className="space-y-1.5 w-full">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md"
                        style={{ backgroundColor: `${node.color}1C`, color: node.color }}
                      >
                        {idx + 1}
                      </span>
                      {isBottleneck ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#D97706]/18 text-[#B45309] dark:text-[#FBBF24] whitespace-nowrap">
                          {node.overdueCount > 0 ? t("متأخر", "Retard") : t("عنق زجاجة", "Goulot")}
                        </span>
                      ) : node.isQc ? (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#059669]/12 text-[#059669] dark:text-[#34D399]">
                          QC
                        </span>
                      ) : null}
                    </div>
                    <div className="afa-ar-heading text-xs font-bold text-[var(--v14-ink)] truncate">
                      {node.name}
                    </div>
                  </div>

                  <div className="space-y-1.5 w-full">
                    <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <span className="text-lg font-bold text-[var(--v14-ink)]">{node.pieces}</span>
                      <span className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                        {node.orders} {t("أمر", "OF")}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full overflow-hidden bg-black/[0.06] dark:bg-white/[0.08]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          backgroundColor: isBottleneck ? V15_ACCENTS.amber : node.color,
                          transformOrigin: isAr ? "right" : "left",
                          transform: `scaleX(${fillRatio})`,
                        }}
                      />
                    </div>
                  </div>
                </motion.button>
              );
            })}

            {/* Final Warehouse Bucket */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={FLUID_SPRING}
              onClick={() => onNavigate("models")}
              className="afa-fluid-press min-w-[168px] sm:min-w-0 rounded-xl border p-3.5 text-start flex flex-col justify-between gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
              style={{
                borderColor: isDark ? "rgba(52,211,153,0.3)" : "rgba(5,150,105,0.28)",
                backgroundColor: isDark ? "rgba(52,211,153,0.08)" : "rgba(236,253,245,0.65)",
              }}
            >
              <div className="space-y-1.5 w-full">
                <div className="flex items-center justify-between">
                  <LucideIcon name="PackageCheck" size={15} className="text-[#059669] dark:text-[#34D399]" />
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#059669]/15 text-[#059669] dark:text-[#34D399]">
                    {t("جاهز", "Prêt")}
                  </span>
                </div>
                <div className="afa-ar-heading text-xs font-bold text-[var(--v14-ink)] truncate">
                  {t("المخزن الجاهز", "Stock Produits Finis")}
                </div>
              </div>
              <div className="space-y-1.5 w-full">
                <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <span className="text-lg font-bold text-[#059669] dark:text-[#34D399]">
                    {pipeline.finishedUnits}
                  </span>
                  <span className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                    {t("قطعة", "pcs")}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full overflow-hidden bg-[#059669]/15">
                  <div className="h-full w-full rounded-full bg-[#059669] dark:bg-[#34D399]" />
                </div>
              </div>
            </motion.button>
          </div>
        </div>
      )}
    </section>
  );
}
