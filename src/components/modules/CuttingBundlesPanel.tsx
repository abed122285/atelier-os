"use client";

import React, { useMemo, useState } from "react";
import type {
  CuttingPlanItem,
  CuttingPlanLayItem,
  FabricRollItem,
  Language,
  ModelItem,
  ProductionBundleItem,
  ProductionOrderItem,
} from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { AtelierModal } from "@/components/ui/AtelierModal";
import {
  calcCuttingPlannedPieces,
  checkShadeGroupConsistency,
  openPrintableBundleLabels,
} from "@/lib/apparel-math";
import { generateQrDataUrl } from "@/lib/qr";

interface CuttingBundlesPanelProps {
  houseName: string;
  labelWidthMm?: number;
  labelHeightMm?: number;
  isOwner: boolean;
  productionOrders: ProductionOrderItem[];
  models: ModelItem[];
  fabricRolls: FabricRollItem[];
  cuttingPlans: CuttingPlanItem[];
  cuttingPlanLays: CuttingPlanLayItem[];
  productionBundles: ProductionBundleItem[];
  lang: Language;
  t: (ar: string, fr: string) => string;
  onCreateCuttingPlan: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  onGenerateBundles: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  onReleaseOrHold: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  onRecutBundle: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
}

const BUNDLE_BADGE: Record<string, { ar: string; fr: string; color: string; bg: string }> = {
  CUT: { ar: "مقصوص", fr: "Coupé", color: "#475569", bg: "rgba(100,116,139,0.14)" },
  BUNDLED_PENDING_QC: { ar: "بانتظار QC", fr: "Attente QC", color: "#B45309", bg: "rgba(197,160,89,0.2)" },
  RELEASED: { ar: "مُفرج للخياطة", fr: "Libéré QC", color: "#0F766E", bg: "rgba(15,118,110,0.14)" },
  IN_PROGRESS: { ar: "قيد الخياطة", fr: "En cours", color: "#4A1525", bg: "rgba(74,21,37,0.12)" },
  REWORK: { ar: "إعادة عمل", fr: "Retouche", color: "#BE123C", bg: "rgba(190,18,60,0.14)" },
  HOLD: { ar: "معلّق", fr: "Bloqué", color: "#BE123C", bg: "rgba(190,18,60,0.16)" },
  COMPLETED: { ar: "مكتمل", fr: "Terminé", color: "#0F766E", bg: "rgba(15,118,110,0.16)" },
};

export function CuttingBundlesPanel({
  houseName,
  labelWidthMm = 45,
  labelHeightMm = 35,
  isOwner,
  productionOrders,
  models,
  fabricRolls,
  cuttingPlans,
  productionBundles,
  lang,
  t,
  onCreateCuttingPlan,
  onGenerateBundles,
  onReleaseOrHold,
  onRecutBundle,
}: CuttingBundlesPanelProps) {
  const isAr = lang === "ar";
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [poId, setPoId] = useState(productionOrders[0]?.id || "");
  const [markerLen, setMarkerLen] = useState("2.4");
  const [widthCm, setWidthCm] = useState("150");
  const [plies, setPlies] = useState("10");
  const [ratioInput, setRatioInput] = useState("S:1, M:2, L:2, XL:1");
  const [bundleSize, setBundleSize] = useState("10");
  const [partCount, setPartCount] = useState("4");
  const [selectedRollIds, setSelectedRollIds] = useState<string[]>(fabricRolls[0] ? [fabricRolls[0].id] : []);
  const [overrideShade, setOverrideShade] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  const [recutTarget, setRecutTarget] = useState<ProductionBundleItem | null>(null);
  const [recutRollId, setRecutRollId] = useState("");
  const [recutQty, setRecutQty] = useState("1");
  const [recutReason, setRecutReason] = useState("");
  const [recutOverride, setRecutOverride] = useState(false);
  const [recutOverrideReason, setRecutOverrideReason] = useState("");

  const parsedRatio = useMemo(() => {
    const out: Record<string, number> = {};
    for (const part of ratioInput.split(",")) {
      const [k, v] = part.split(":").map((x) => x.trim());
      if (k && Number(v) > 0) out[k.toUpperCase()] = Math.floor(Number(v));
    }
    return out;
  }, [ratioInput]);

  const planned = useMemo(
    () => calcCuttingPlannedPieces(parsedRatio, Number(plies) || 1),
    [parsedRatio, plies]
  );

  const selectedRolls = useMemo(
    () => fabricRolls.filter((r) => selectedRollIds.includes(r.id)),
    [fabricRolls, selectedRollIds]
  );

  const shadeCheck = useMemo(
    () => checkShadeGroupConsistency(selectedRolls.map((r) => ({ shadeGroup: r.shadeGroup, dyeLot: r.dyeLot }))),
    [selectedRolls]
  );

  const orderById = useMemo(() => new Map(productionOrders.map((p) => [p.id, p])), [productionOrders]);
  const modelById = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const rollById = useMemo(() => new Map(fabricRolls.map((r) => [r.id, r])), [fabricRolls]);

  const handleToggleRoll = (id: string) => {
    setSelectedRollIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poId || selectedRolls.length === 0 || planned.plannedPieces <= 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      const totalPlies = Math.max(1, Math.floor(Number(plies) || 1));
      const perRollPlies = Math.max(1, Math.floor(totalPlies / selectedRolls.length));
      let cursor = 1;
      const lays = selectedRolls.map((roll, idx) => {
        const plyFrom = cursor;
        const plyTo = idx === selectedRolls.length - 1 ? totalPlies : Math.min(totalPlies, cursor + perRollPlies - 1);
        cursor = plyTo + 1;
        const span = Math.max(1, plyTo - plyFrom + 1);
        return {
          rollId: roll.id,
          plyFrom,
          plyTo,
          lengthUsedM: Number(((Number(markerLen) || 1) * span).toFixed(3)),
        };
      });

      const res = await onCreateCuttingPlan({
        productionOrderId: poId,
        markerLengthM: Number(markerLen) || 1,
        fabricWidthCm: Number(widthCm) || 150,
        sizeRatio: parsedRatio,
        totalPlies,
        lays,
        overrideShadeMismatch: overrideShade,
        overrideReason: overrideShade ? overrideReason.trim() : undefined,
      });
      if (res && res.ok) {
        setFeedback({ type: "ok", text: t("تم إنشاء خطة القص وخصم الأطوال من الأثواب.", "Plan de coupe enregistré.") });
        setOverrideShade(false);
        setOverrideReason("");
      } else {
        const code = res?.data?.error?.code;
        setFeedback({
          type: "err",
          text:
            code === "SHADE_GROUP_MISMATCH"
              ? t("اختلاف في المجموعة اللونية (Shade Group 555)! لا يمكن خلط الأثواب بدون موافقة المالك.", "Conflit de nuance (Shade Group 555) !")
              : code === "MIGRATION_REQUIRED"
                ? t("يرجى تطبيق ملف الترحيل 20261226000000 أولاً في Supabase.", "Appliquez d'abord la migration V17.1.")
                : t(`تعذر الحفظ (${code || "ERROR"}).`, `Échec (${code || "ERROR"}).`),
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGenBundles = async (plan: CuttingPlanItem) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onGenerateBundles({
        idempotencyKey: `gen-${plan.id}-${Date.now()}`,
        cuttingPlanId: plan.id,
        bundleSize: Math.max(1, Number(bundleSize) || 10),
        partCountPerPiece: Math.max(1, Number(partCount) || 1),
      });
      if (res && res.ok) {
        setFeedback({ type: "ok", text: t("تم توليد حزم QR بنجاح (بانتظار تحرير QC).", "Paquets QR générés (attente QC).") });
      } else {
        setFeedback({ type: "err", text: t(`تعذر التوليد (${res?.data?.error?.code || "ERROR"}).`, "Échec de génération.") });
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePrintBundles = async (items: ProductionBundleItem[]) => {
    const labels = await Promise.all(
      items.map(async (b) => {
        const po = orderById.get(b.productionOrderId);
        const mod = po ? modelById.get(po.modelId) : undefined;
        const roll = b.rollId ? rollById.get(b.rollId) : undefined;
        const qrDataUrl = await generateQrDataUrl(b.qrToken, { size: 160, margin: 0 });
        return {
          bundleCode: b.bundleCode,
          orderCode: po?.code || "",
          modelName: mod ? (isAr ? mod.nameAr : mod.nameFr) : b.productionOrderId.slice(0, 8),
          color: b.color,
          size: b.size,
          qtyPieces: b.qtyPieces,
          partCount: b.partCountPerPiece,
          plyRange: b.plyRange,
          rollCode: roll?.rollCode,
          dyeLot: b.dyeLot,
          shadeGroup: b.shadeGroup,
          status: b.status,
          qrDataUrl,
          isRecut: Boolean(b.recutOfBundleId),
        };
      })
    );
    openPrintableBundleLabels({
      houseName,
      widthMm: labelWidthMm,
      heightMm: labelHeightMm,
      labels,
    });
  };

  const handleConfirmRecut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recutTarget || !recutRollId || !recutReason.trim()) return;
    setBusy(true);
    try {
      const res = await onRecutBundle({
        idempotencyKey: `recut-${recutTarget.id}-${Date.now()}`,
        recutOfBundleId: recutTarget.id,
        rollId: recutRollId,
        qtyPieces: Math.max(1, Number(recutQty) || 1),
        reason: recutReason.trim(),
        overrideShadeMismatch: recutOverride,
        overrideReason: recutOverride ? recutOverrideReason.trim() : undefined,
      });
      if (res && res.ok) {
        setFeedback({ type: "ok", text: t("تم إنشاء حزمة إعادة القص.", "Paquet de recoupe créé.") });
        setRecutTarget(null);
        setRecutReason("");
        setRecutOverride(false);
        setRecutOverrideReason("");
      } else {
        const code = res?.data?.error?.code;
        setFeedback({
          type: "err",
          text:
            code === "SHADE_GROUP_MISMATCH"
              ? t("الثوب المختار لا يطابق المجموعة اللونية للحزمة الأصلية!", "Nuance différente du paquet d'origine !")
              : t(`تعذر إعادة القص (${code || "ERROR"}).`, "Échec de recoupe."),
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {feedback && (
        <div
          role="status"
          className="rounded-xl border px-3.5 py-2.5 font-semibold"
          style={{
            borderColor: feedback.type === "ok" ? "rgba(15,118,110,0.35)" : "rgba(190,18,60,0.35)",
            backgroundColor: feedback.type === "ok" ? "rgba(15,118,110,0.1)" : "rgba(190,18,60,0.1)",
            color: feedback.type === "ok" ? "#0F766E" : "#BE123C",
          }}
        >
          {feedback.text}
        </div>
      )}

      {/* Create Cutting Plan Form */}
      <form onSubmit={handleCreatePlan} className="afa-v16-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)] flex items-center gap-2">
              <LucideIcon name="Scissors" size={16} className="text-[var(--afa-v15-gold)]" />
              <span>{t("خطة قص جديدة (Marker & Lay)", "Nouveau plan de coupe")}</span>
            </h3>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
              {t("حساب القطع من نسب المقاسات × عدد الطبقات مع فحص Shade Group 555", "Calcul auto ratio × plis avec contrôle nuance 555")}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full font-mono font-bold tabular-nums bg-[#C5A059]/18 text-[#926925] dark:text-[#E5C17B]">
            {planned.plannedPieces} {t("قطعة مخططة", "pcs prévues")}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            required
            value={poId}
            onChange={(e) => setPoId(e.target.value)}
            className="px-2.5 py-2 rounded-xl border bg-transparent"
            style={{ borderColor: "var(--afa-v15-border)" }}
          >
            <option value="">{t("أمر الإنتاج...", "Ordre de prod...")}</option>
            {productionOrders.map((po) => (
              <option key={po.id} value={po.id}>
                {po.code} — {po.color} ({po.qty})
              </option>
            ))}
          </select>
          <input
            required
            value={ratioInput}
            onChange={(e) => setRatioInput(e.target.value)}
            placeholder="S:1, M:2, L:2, XL:1"
            className="px-2.5 py-2 rounded-xl border bg-transparent font-mono"
            style={{ borderColor: "var(--afa-v15-border)" }}
          />
          <input
            required
            type="number"
            min="1"
            value={plies}
            onChange={(e) => setPlies(e.target.value)}
            placeholder={t("الطبقات", "Plis")}
            className="px-2.5 py-2 rounded-xl border bg-transparent font-mono"
            style={{ borderColor: "var(--afa-v15-border)" }}
          />
          <input
            required
            type="number"
            step="0.01"
            min="0.1"
            value={markerLen}
            onChange={(e) => setMarkerLen(e.target.value)}
            placeholder={t("طول الماركر (م)", "Long. matelas (m)")}
            className="px-2.5 py-2 rounded-xl border bg-transparent font-mono"
            style={{ borderColor: "var(--afa-v15-border)" }}
          />
          <input
            required
            type="number"
            step="0.5"
            min="10"
            value={widthCm}
            onChange={(e) => setWidthCm(e.target.value)}
            placeholder={t("العرض (سم)", "Laize (cm)")}
            className="px-2.5 py-2 rounded-xl border bg-transparent font-mono"
            style={{ borderColor: "var(--afa-v15-border)" }}
          />
        </div>

        {/* Roll Selector with live Shade Group 555 indicator */}
        <div className="space-y-2">
          <div className="font-semibold text-[var(--v14-ink)]">
            {t("اختر الأثواب للفرشة:", "Sélectionner les rouleaux :")}
          </div>
          {fabricRolls.length === 0 ? (
            <div className="text-[11px] opacity-70">{t("أضف أثواب قماش أولاً من شاشة المخزون ← الأثواب والبقايا.", "Ajoutez des rouleaux depuis Stock → Rouleaux.")}</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {fabricRolls.filter((r) => r.remainingLengthM > 0).map((r) => {
                const active = selectedRollIds.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleToggleRoll(r.id)}
                    className="afa-fluid-press px-2.5 py-1.5 rounded-xl border font-mono text-[11px] flex items-center gap-1.5"
                    style={{
                      borderColor: active ? "var(--afa-v15-wine)" : "var(--afa-v15-border)",
                      backgroundColor: active ? "rgba(74,21,37,0.1)" : "transparent",
                    }}
                  >
                    <strong>{r.rollCode}</strong>
                    <span className="opacity-70">{r.dyeLot}/{r.shadeGroup}</span>
                    <span>({r.remainingLengthM}m)</span>
                  </button>
                );
              })}
            </div>
          )}

          {!shadeCheck.consistent && (
            <div className="rounded-xl border border-[#BE123C]/40 bg-[#BE123C]/10 p-3 space-y-2 text-[#BE123C]">
              <div className="font-bold flex items-center gap-1.5">
                <LucideIcon name="AlertTriangle" size={14} />
                <span>
                  {t(
                    `تحذير Shade Group 555: مجموعات لونية مختلطة (${shadeCheck.shadeGroups.join(", ")})`,
                    `Conflit Shade Group 555 : nuances mixtes (${shadeCheck.shadeGroups.join(", ")})`
                  )}
                </span>
              </div>
              {isOwner && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 font-semibold">
                    <input type="checkbox" checked={overrideShade} onChange={(e) => setOverrideShade(e.target.checked)} />
                    <span>{t("تجاوز المالك مع التوثيق", "Dérogation propriétaire auditée")}</span>
                  </label>
                  {overrideShade && (
                    <input
                      required
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder={t("سبب التجاوز الإلزامي...", "Motif obligatoire...")}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-[#BE123C]/40 bg-white/80 text-[#1A1A1A]"
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px]">
            <label className="flex items-center gap-1">
              <span>{t("حجم الحزمة:", "Taille paquet :")}</span>
              <input type="number" min="1" max="500" value={bundleSize} onChange={(e) => setBundleSize(e.target.value)} className="w-16 px-2 py-1 rounded-lg border bg-transparent font-mono" style={{ borderColor: "var(--afa-v15-border)" }} />
            </label>
            <label className="flex items-center gap-1">
              <span>{t("عدد الأجزاء/قطعة:", "Pièces/unité :")}</span>
              <input type="number" min="1" max="100" value={partCount} onChange={(e) => setPartCount(e.target.value)} className="w-16 px-2 py-1 rounded-lg border bg-transparent font-mono" style={{ borderColor: "var(--afa-v15-border)" }} />
            </label>
          </div>
          <button
            type="submit"
            disabled={busy || (!shadeCheck.consistent && !(isOwner && overrideShade && overrideReason.trim()))}
            className="afa-fluid-press min-h-[40px] px-4 rounded-xl font-bold text-[#FAF9F7] disabled:opacity-45"
            style={{ backgroundColor: "var(--afa-v15-wine)" }}
          >
            {busy ? "..." : t("حفظ خطة القص", "Enregistrer plan de coupe")}
          </button>
        </div>
      </form>

      {/* Cutting Plans List */}
      <div className="afa-v16-glass rounded-2xl p-5 space-y-3">
        <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
          {t(`خطط القص (${cuttingPlans.length})`, `Plans de coupe (${cuttingPlans.length})`)}
        </h3>
        {cuttingPlans.length === 0 ? (
          <div className="rounded-xl border border-dashed p-5 text-center opacity-70" style={{ borderColor: "var(--afa-v15-border)" }}>
            {t("لا توجد خطط قص بعد.", "Aucun plan de coupe enregistré.")}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {cuttingPlans.map((cp) => {
              const po = orderById.get(cp.productionOrderId);
              const existingCount = productionBundles.filter((b) => b.cuttingPlanId === cp.id).length;
              return (
                <div key={cp.id} className="rounded-xl border p-3.5 space-y-2" style={{ borderColor: "var(--afa-v15-border)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[var(--afa-v15-wine)]">{cp.planCode}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#C5A059]/18 text-[#926925] dark:text-[#E5C17B]">
                      {cp.plannedPieces} {t("ق", "pcs")} • {cp.totalPlies} {t("طبقة", "plis")}
                    </span>
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--v14-ink-muted)" }}>
                    {po ? `${po.code} • ${po.color}` : cp.productionOrderId} • {cp.markerLengthM}m × {cp.fabricWidthCm}cm
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-mono">{existingCount} {t("حزمة مولّدة", "paquets")}</span>
                    <button
                      type="button"
                      disabled={busy || existingCount > 0}
                      onClick={() => handleGenBundles(cp)}
                      className="afa-fluid-press px-3 py-1.5 rounded-xl font-bold text-[#FAF9F7] disabled:opacity-40"
                      style={{ backgroundColor: "var(--afa-v15-wine)" }}
                    >
                      {existingCount > 0 ? t("تم التوليد", "Généré") : t("توليد حزم QR", "Générer QR")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bundles Table (Ticket de Paquet) */}
      <div className="afa-v16-glass rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
            {t(`حزم الإنتاج / Ticket de Paquet (${productionBundles.length})`, `Paquets de production (${productionBundles.length})`)}
          </h3>
          {productionBundles.length > 0 && (
            <button
              type="button"
              onClick={() => handlePrintBundles(productionBundles)}
              className="afa-fluid-press px-3 py-1.5 rounded-xl border font-semibold flex items-center gap-1.5"
              style={{ borderColor: "var(--afa-v15-gold)", color: "var(--v14-ink)" }}
            >
              <LucideIcon name="Printer" size={14} />
              <span>{t(`طباعة QR (${labelWidthMm}×${labelHeightMm} مم)`, `Imprimer QR (${labelWidthMm}×${labelHeightMm}mm)`)}</span>
            </button>
          )}
        </div>

        {productionBundles.length === 0 ? (
          <div className="rounded-xl border border-dashed p-5 text-center opacity-70" style={{ borderColor: "var(--afa-v15-border)" }}>
            {t("لا توجد حزم QR بعد — ولّدها من خطة القص أعلاه.", "Aucun paquet généré.")}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "var(--afa-v15-border)" }}>
            <table className="w-full text-start">
              <thead className="text-[11px] uppercase" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
                <tr>
                  <th className="p-2.5 text-start">{t("الحزمة", "Paquet")}</th>
                  <th className="p-2.5 text-start">{t("المقاس/الكمية", "Taille/Qté")}</th>
                  <th className="p-2.5 text-start">{t("الحوض/Shade", "Lot/Nuance")}</th>
                  <th className="p-2.5 text-start">{t("الحالة", "Statut")}</th>
                  <th className="p-2.5 text-start">{t("إجراءات", "Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--afa-v15-border)" }}>
                {productionBundles.map((b) => {
                  const badge = BUNDLE_BADGE[b.status] || BUNDLE_BADGE.BUNDLED_PENDING_QC;
                  return (
                    <tr key={b.id}>
                      <td className="p-2.5 font-mono font-bold">
                        {b.bundleCode}
                        {b.recutOfBundleId && (
                          <span className="ms-1 px-1 py-0.5 rounded text-[9px] bg-[#BE123C]/15 text-[#BE123C]">RECUT</span>
                        )}
                      </td>
                      <td className="p-2.5 font-mono tabular-nums">{b.size} • {b.qtyPieces} {t("ق", "pcs")}</td>
                      <td className="p-2.5 font-mono">{b.dyeLot || "—"} / {b.shadeGroup || "—"}</td>
                      <td className="p-2.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap" style={{ color: badge.color, backgroundColor: badge.bg }}>
                          {isAr ? badge.ar : badge.fr}
                        </span>
                      </td>
                      <td className="p-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onReleaseOrHold({ bundleId: b.id, decision: "RELEASED" })}
                            className="px-2 py-1 rounded-lg text-[10px] font-bold bg-[#0F766E]/15 text-[#0F766E]"
                          >
                            {t("تحرير QC", "Libérer")}
                          </button>
                          <button
                            type="button"
                            onClick={() => onReleaseOrHold({ bundleId: b.id, decision: "HOLD", holdReason: "QC Hold" })}
                            className="px-2 py-1 rounded-lg text-[10px] font-bold bg-[#BE123C]/12 text-[#BE123C]"
                          >
                            {t("تعليق", "Hold")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRecutTarget(b);
                              setRecutRollId(b.rollId || fabricRolls[0]?.id || "");
                            }}
                            className="px-2 py-1 rounded-lg text-[10px] font-bold border"
                            style={{ borderColor: "var(--afa-v15-border)" }}
                          >
                            {t("إعادة قص", "Recoupe")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintBundles([b])}
                            aria-label="Print QR"
                            className="p-1.5 rounded-lg border"
                            style={{ borderColor: "var(--afa-v15-border)" }}
                          >
                            <LucideIcon name="Printer" size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recut Modal */}
      <AtelierModal
        open={Boolean(recutTarget)}
        onClose={() => setRecutTarget(null)}
        title={t(`إعادة قص الحزمة ${recutTarget?.bundleCode || ""}`, `Recoupe ${recutTarget?.bundleCode || ""}`)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmRecut} className="space-y-3 text-xs">
          <p style={{ color: "var(--v14-ink-muted)" }}>
            {t(
              `الحوض الأصلي: ${recutTarget?.dyeLot || "—"} • Shade Group: ${recutTarget?.shadeGroup || "—"}`,
              `Lot origine : ${recutTarget?.dyeLot || "—"} • Nuance : ${recutTarget?.shadeGroup || "—"}`
            )}
          </p>
          <select
            required
            value={recutRollId}
            onChange={(e) => setRecutRollId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border bg-transparent"
            style={{ borderColor: "var(--afa-v15-border)" }}
          >
            <option value="">{t("اختر ثوب إعادة القص...", "Choisir rouleau...")}</option>
            {fabricRolls.map((r) => (
              <option key={r.id} value={r.id}>
                {r.rollCode} — {r.dyeLot}/{r.shadeGroup} ({r.remainingLengthM}m)
              </option>
            ))}
          </select>
          <input
            required
            type="number"
            min="1"
            value={recutQty}
            onChange={(e) => setRecutQty(e.target.value)}
            placeholder={t("عدد القطع", "Quantité")}
            className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono"
            style={{ borderColor: "var(--afa-v15-border)" }}
          />
          <input
            required
            value={recutReason}
            onChange={(e) => setRecutReason(e.target.value)}
            placeholder={t("سبب إعادة القص (عيب نسيج، خطأ قص...)", "Motif de recoupe...")}
            className="w-full px-3 py-2 rounded-xl border bg-transparent"
            style={{ borderColor: "var(--afa-v15-border)" }}
          />
          {isOwner && (
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#BE123C]">
                <input type="checkbox" checked={recutOverride} onChange={(e) => setRecutOverride(e.target.checked)} />
                <span>{t("السماح بتجاوز اختلاف Shade Group (مسجّل بالتدقيق)", "Dérogation nuance (auditée)")}</span>
              </label>
              {recutOverride && (
                <input
                  required
                  value={recutOverrideReason}
                  onChange={(e) => setRecutOverrideReason(e.target.value)}
                  placeholder={t("سبب التجاوز...", "Motif dérogation...")}
                  className="w-full px-3 py-2 rounded-xl border border-[#BE123C]/40 bg-transparent"
                />
              )}
            </div>
          )}
          <button
            type="submit"
            disabled={busy}
            className="afa-fluid-press w-full min-h-[40px] rounded-xl font-bold text-[#FAF9F7]"
            style={{ backgroundColor: "var(--afa-v15-wine)" }}
          >
            {busy ? "..." : t("إنشاء حزمة إعادة القص", "Créer recoupe")}
          </button>
        </form>
      </AtelierModal>
    </div>
  );
}
