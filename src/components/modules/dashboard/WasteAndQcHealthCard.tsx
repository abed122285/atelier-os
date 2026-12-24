"use client";

import React, { useMemo } from "react";
import type {
  ModelItem,
  ProductionConsumptionRecord,
  ProductionOrderItem,
  QualityCheckRecord,
} from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { V15_ACCENTS } from "./dashboardTypes";

interface WasteAndQcHealthCardProps {
  productionOrders: ProductionOrderItem[];
  models: ModelItem[];
  productionConsumptions: ProductionConsumptionRecord[];
  qualityChecks: QualityCheckRecord[];
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  showWaste?: boolean;
  showQc?: boolean;
}

export function WasteAndQcHealthCard({
  productionOrders,
  models,
  productionConsumptions,
  qualityChecks,
  isAr,
  isDark,
  t,
  showWaste = true,
  showQc = true,
}: WasteAndQcHealthCardProps) {
  const wasteStats = useMemo(() => {
    if (!productionConsumptions || productionConsumptions.length === 0) {
      return { hasData: false, theoretical: 0, actual: 0, variancePct: 0, varianceQty: 0, ordersTracked: 0 };
    }

    const poMap = new Map(productionOrders.map((po) => [po.id, po]));
    const modelMap = new Map(models.map((m) => [m.id, m]));
    const trackedOrders = new Set<string>();

    let theoretical = 0;
    let actual = 0;

    for (const pc of productionConsumptions) {
      const consumed = Number(pc.consumedQty || 0);
      if (consumed <= 0 && Number(pc.reservedQty || 0) <= 0) continue;
      trackedOrders.add(pc.productionOrderId);
      actual += consumed;

      const po = poMap.get(pc.productionOrderId);
      const model = po ? modelMap.get(po.modelId) : undefined;
      const bomLine = model?.bom?.find((b) => b.materialId === pc.materialId);
      const producedUnits = po
        ? Number(po.acceptedQty || 0) > 0
          ? Number(po.acceptedQty)
          : Number(po.qty || 0)
        : 0;

      if (bomLine && producedUnits > 0 && Number(bomLine.qtyPerUnit || 0) > 0) {
        theoretical += Number(bomLine.qtyPerUnit) * producedUnits;
      } else {
        theoretical += Number(pc.reservedQty || 0);
      }
    }

    const varianceQty = actual - theoretical;
    const variancePct =
      theoretical > 0 ? Number((((actual - theoretical) / theoretical) * 100).toFixed(1)) : 0;

    return {
      hasData: theoretical > 0 || actual > 0,
      theoretical: Number(theoretical.toFixed(2)),
      actual: Number(actual.toFixed(2)),
      variancePct,
      varianceQty: Number(varianceQty.toFixed(2)),
      ordersTracked: trackedOrders.size,
    };
  }, [productionConsumptions, productionOrders, models]);

  const qcStats = useMemo(() => {
    const useQcTable = Array.isArray(qualityChecks) && qualityChecks.length > 0;
    let inspected = 0;
    let accepted = 0;
    let rejected = 0;
    const reasonCounts = new Map<string, number>();

    if (useQcTable) {
      for (const qc of qualityChecks) {
        inspected += Number(qc.inspectedQty || 0);
        accepted += Number(qc.acceptedQty || 0);
        rejected += Number(qc.rejectedQty || 0);
        const note = String(qc.notes || "").trim();
        if (Number(qc.rejectedQty || 0) > 0 && note) {
          reasonCounts.set(note, (reasonCounts.get(note) || 0) + Number(qc.rejectedQty || 0));
        }
      }
    } else {
      for (const po of productionOrders) {
        const acc = Number(po.acceptedQty || 0);
        const rej = Number(po.rejectedQty || 0);
        if (acc + rej <= 0) continue;
        inspected += acc + rej;
        accepted += acc;
        rejected += rej;
        const reason = String(po.scrapReason || po.qcNotes || "").trim();
        if (rej > 0 && reason) {
          reasonCounts.set(reason, (reasonCounts.get(reason) || 0) + rej);
        }
      }
    }

    const passRate = inspected > 0 ? Number(((accepted / inspected) * 100).toFixed(1)) : 0;
    const defectRate = inspected > 0 ? Number(((rejected / inspected) * 100).toFixed(1)) : 0;
    const topDefectReason = Array.from(reasonCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "";

    return {
      hasData: inspected > 0,
      source: useQcTable ? "qc" : "orders",
      inspected,
      accepted,
      rejected,
      passRate,
      defectRate,
      topDefectReason,
      checksCount: useQcTable ? qualityChecks.length : 0,
    };
  }, [qualityChecks, productionOrders]);

  const wasteColor =
    wasteStats.variancePct <= 3
      ? isDark
        ? V15_ACCENTS.emeraldDark
        : V15_ACCENTS.emerald
      : wasteStats.variancePct <= 7
        ? isDark
          ? V15_ACCENTS.amberDark
          : V15_ACCENTS.amber
        : isDark
          ? V15_ACCENTS.roseDark
          : V15_ACCENTS.rose;

  const wasteBg =
    wasteStats.variancePct <= 3
      ? "rgba(5,150,105,0.1)"
      : wasteStats.variancePct <= 7
        ? "rgba(217,119,6,0.1)"
        : "rgba(225,29,72,0.1)";

  const greenColor = isDark ? V15_ACCENTS.emeraldDark : V15_ACCENTS.emerald;
  const roseColor = isDark ? V15_ACCENTS.roseDark : V15_ACCENTS.rose;

  if (!showWaste && !showQc) return null;

  return (
    <section className={`grid gap-5 ${showWaste && showQc ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}>
      {/* Fabric Waste Card */}
      {showWaste && (
      <div className="afa-v16-glass rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)] flex items-center gap-2">
              <LucideIcon name="Ruler" size={16} />
              <span>{t("مؤشر هدر الأقمشة والخامات", "Taux de perte matières")}</span>
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
              {t(
                "مقارنة الاستهلاك النظري (BOM) بالاستهلاك الفعلي المسجّل",
                "Consommation théorique (BOM) vs réelle"
              )}
            </p>
          </div>
          {wasteStats.hasData && (
            <span
              dir="ltr"
              className="px-2.5 py-1 rounded-full text-xs font-mono font-bold tabular-nums shrink-0"
              style={{ backgroundColor: wasteBg, color: wasteColor }}
            >
              {wasteStats.variancePct > 0 ? "+" : ""}
              {wasteStats.variancePct}%
            </span>
          )}
        </div>

        {!wasteStats.hasData ? (
          <div
            className="rounded-xl border border-dashed p-6 text-center text-xs flex flex-col items-center gap-2"
            style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
          >
            <LucideIcon name="Ruler" size={22} className="opacity-40" />
            <p>
              {t(
                "لا توجد سجلات استهلاك خامات مرتبطة بأوامر الإنتاج بعد.",
                "Aucune consommation enregistrée pour le moment."
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--afa-v15-border)] p-3">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("النظري (BOM)", "Théorique")}
                </div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5">
                  {wasteStats.theoretical}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--afa-v15-border)] p-3">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("الفعلي", "Réel")}
                </div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5">
                  {wasteStats.actual}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--afa-v15-border)] p-3">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("الفرق", "Écart")}
                </div>
                <div dir="ltr" className="font-mono font-bold text-sm tabular-nums mt-0.5" style={{ color: wasteColor, textAlign: isAr ? "right" : "left" }}>
                  {wasteStats.varianceQty > 0 ? "+" : ""}
                  {wasteStats.varianceQty}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2.5 w-full rounded-full overflow-hidden bg-black/[0.06] dark:bg-white/[0.08]">
                <div
                  className="h-full rounded-full"
                  style={{
                    backgroundColor: wasteColor,
                    transformOrigin: isAr ? "right" : "left",
                    transform: `scaleX(${Math.min(1, Math.max(0.05, Math.abs(wasteStats.variancePct) / 15))})`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                <span>{t("ممتاز ≤ 3% • مقبول 3–7% • مرتفع > 7%", "Idéal ≤ 3% • Modéré 3–7% • Élevé > 7%")}</span>
                <span className="font-mono tabular-nums">{wasteStats.ordersTracked} {t("أمر متتبّع", "OF suivis")}</span>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* QC Pass / Defect Rate Card */}
      {showQc && (
      <div className="afa-v16-glass rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)] flex items-center gap-2">
              <LucideIcon name="ShieldCheck" size={16} />
              <span>{t("مراقبة الجودة ومعدل العيوب (QC)", "Contrôle qualité & défauts")}</span>
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
              {qcStats.hasData && qcStats.source === "qc"
                ? t(`${qcStats.checksCount} عملية فحص مسجّلة`, `${qcStats.checksCount} contrôle(s) enregistré(s)`)
                : t("نسبة القطع المقبولة مقابل المعادة/التالفة", "Taux d'acceptation vs rebut / retouche")}
            </p>
          </div>
          {qcStats.hasData && (
            <span
              className="px-2.5 py-1 rounded-full text-xs font-mono font-bold tabular-nums shrink-0"
              style={{
                backgroundColor: qcStats.passRate >= 95 ? "rgba(5,150,105,0.11)" : "rgba(217,119,6,0.12)",
                color: qcStats.passRate >= 95 ? greenColor : V15_ACCENTS.amber,
              }}
            >
              {qcStats.passRate}% {t("مقبول", "OK")}
            </span>
          )}
        </div>

        {!qcStats.hasData ? (
          <div
            className="rounded-xl border border-dashed p-6 text-center text-xs flex flex-col items-center gap-2"
            style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
          >
            <LucideIcon name="ShieldCheck" size={22} className="opacity-40" />
            <p>
              {t(
                "لا توجد فحوصات جودة مسجّلة بعد — ستظهر النسب تلقائياً عند إتمام الفحص.",
                "Aucun contrôle qualité enregistré pour le moment."
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--afa-v15-border)] p-3">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("مفحوصة", "Inspectées")}</div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5">{qcStats.inspected}</div>
              </div>
              <div className="rounded-xl border border-[var(--afa-v15-border)] p-3">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("مقبولة", "Acceptées")}</div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5" style={{ color: greenColor }}>
                  {qcStats.accepted}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--afa-v15-border)] p-3">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("مرفوضة/عيوب", "Défauts")}</div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5" style={{ color: qcStats.rejected > 0 ? roseColor : "var(--v14-ink)" }}>
                  {qcStats.rejected} ({qcStats.defectRate}%)
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-black/[0.06] dark:bg-white/[0.08]">
                <div className="h-full" style={{ width: `${qcStats.passRate}%`, backgroundColor: greenColor }} />
                {qcStats.defectRate > 0 && (
                  <div className="h-full" style={{ width: `${qcStats.defectRate}%`, backgroundColor: roseColor }} />
                )}
              </div>
              {qcStats.topDefectReason && (
                <div className="text-[11px] flex items-center gap-1.5" style={{ color: roseColor }}>
                  <LucideIcon name="AlertTriangle" size={12} />
                  <span>{t("أبرز سبب:", "Motif principal :")} {qcStats.topDefectReason}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      )}
    </section>
  );
}
