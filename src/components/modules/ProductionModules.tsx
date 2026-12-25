"use client";

import React, { useEffect, useMemo, useState } from "react";
import { formatDZD, Language, ProductionOrderItem } from "@/context/AtelierStoreContext";
import { openPrintableBarcodeLabels, openPrintableWorkOrder, ProductionStage } from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { AtelierModal } from "@/components/ui/AtelierModal";
import { BarcodeSvg } from "@/components/ui/BarcodeSvg";
import { ProductQrModal } from "@/components/ui/ProductQrCard";
import { ReadyStockModal } from "@/components/ui/ReadyStockModal";
import { AtelierEmptyState } from "@/components/ui/AtelierEmptyState";
import { buildPublicProductUrl, generateQrDataUrl } from "@/lib/qr";
import { CuttingBundlesPanel } from "@/components/modules/CuttingBundlesPanel";

interface ProductionSharedProps {
  state: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
}

export function ProductionView({
  state,
  lang,
  t,
  createProductionOrder,
  assignProductionOrder,
  updateProductionOrderStage,
  completeProductionOrder,
  initialPreset,
  onClearPreset,
  initialStageFilter,
  onClearStageFilter,
  isOwner = false,
  onCreateCuttingPlan,
  onGenerateBundles,
  onReleaseOrHoldBundle,
  onRecutBundle,
}: ProductionSharedProps & {
  createProductionOrder: (payload: any) => Promise<{ ok: boolean } | void>;
  assignProductionOrder: (orderId: string, artisan: string) => Promise<{ ok: boolean } | void>;
  updateProductionOrderStage: (
    orderId: string,
    stageCode: string,
    extra?: { status?: string; qcNotes?: string; scrapReason?: string }
  ) => Promise<{ ok: boolean } | void>;
  completeProductionOrder: (params: {
    productionOrderId: string;
    producedQty: number;
    acceptedQty: number;
    rejectedQty: number;
    directLaborCost: number;
    qcNotes?: string;
    scrapReason?: string;
  }) => Promise<{ ok: boolean } | void>;
  initialPreset?: { modelId: string; color?: string; size?: string } | null;
  onClearPreset?: () => void;
  initialStageFilter?: string | null;
  onClearStageFilter?: () => void;
  isOwner?: boolean;
  onCreateCuttingPlan?: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  onGenerateBundles?: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  onReleaseOrHoldBundle?: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  onRecutBundle?: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
}) {
  const isAr = lang === "ar";
  const stages: ProductionStage[] = useMemo(
    () =>
      [...(state.productionStages || [])]
        .filter((s: ProductionStage) => s.isActive !== false)
        .sort((a: ProductionStage, b: ProductionStage) => a.sortOrder - b.sortOrder),
    [state.productionStages]
  );

  const [showAdd, setShowAdd] = useState(false);
  const [viewMode, setViewMode] = useState<"kanban" | "cutting">("kanban");
  const [modelId, setModelId] = useState(state.models[0]?.id || "");
  const [size, setSize] = useState("M");
  const [color, setColor] = useState("Noir");
  const [qty, setQty] = useState(3);
  const [artisan, setArtisan] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "COMPLETED" | "ALL">("ACTIVE");
  const [stageFilter, setStageFilter] = useState<string | null>(null);

  const [assignModal, setAssignModal] = useState<ProductionOrderItem | null>(null);
  const [assignName, setAssignName] = useState("");

  const [qcModal, setQcModal] = useState<ProductionOrderItem | null>(null);
  const [qcForm, setQcForm] = useState({
    producedQty: 1,
    acceptedQty: 1,
    rejectedQty: 0,
    directLaborCost: 0,
    qcNotes: "",
    scrapReason: "",
  });

  useEffect(() => {
    if (initialPreset?.modelId) {
      setModelId(initialPreset.modelId);
      if (initialPreset.color) setColor(initialPreset.color);
      if (initialPreset.size) setSize(initialPreset.size);
      setShowAdd(true);
      onClearPreset?.();
    }
  }, [initialPreset, onClearPreset]);

  useEffect(() => {
    if (initialStageFilter) {
      setStageFilter(initialStageFilter);
      setStatusFilter("ACTIVE");
      onClearStageFilter?.();
    }
  }, [initialStageFilter, onClearStageFilter]);

  useEffect(() => {
    if (!modelId && state.models[0]?.id) {
      setModelId(state.models[0].id);
    }
  }, [modelId, state.models]);

  const activeOrders = useMemo(() => {
    return (state.productionOrders || []).filter((po: ProductionOrderItem) => {
      if (statusFilter === "ACTIVE") return po.status !== "COMPLETED";
      if (statusFilter === "COMPLETED") return po.status === "COMPLETED";
      return true;
    });
  }, [state.productionOrders, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modelId) return;
    const res = await createProductionOrder({
      modelId,
      size,
      color,
      qty: Math.max(1, Number(qty) || 1),
      artisan: artisan.trim(),
      dueDate: dueDate || undefined,
      stageCode: stages[0]?.code || "CUTTING",
    });
    if (res?.ok) {
      setShowAdd(false);
      setArtisan("");
    }
  };

  const openQcModal = (po: ProductionOrderItem) => {
    setQcModal(po);
    setQcForm({
      producedQty: po.qty,
      acceptedQty: po.qty,
      rejectedQty: 0,
      directLaborCost: po.laborCost ?? 0,
      qcNotes: po.qcNotes || "",
      scrapReason: po.scrapReason || "",
    });
  };

  const handlePrintOrder = (po: ProductionOrderItem) => {
    const mod = state.models.find((m: any) => m.id === po.modelId);
    const bomLines = (mod?.bom || []).map((b: any) => {
      const mat = state.materials.find((m: any) => m.id === b.materialId);
      const needed = (Number(b.qtyPerUnit || 0) * (1 + Number(b.wastePct || 0) / 100) * po.qty).toFixed(2);
      return {
        name: mat ? (isAr ? mat.nameAr : mat.nameFr) : b.materialId,
        qty: `${needed} ${mat?.unit || ""}`,
        note: b.note || "",
      };
    });
    const stageObj = stages.find((s) => s.code === po.stageCode);
    const qrTargetCode = mod?.code || po.code;
    void generateQrDataUrl(buildPublicProductUrl(qrTargetCode), { size: 180, margin: 1 }).then((qrDataUrl) =>
    openPrintableWorkOrder({
      houseName: isAr ? state.workshop.nameAr || state.workshop.name : state.workshop.nameFr || state.workshop.name,
      orderCode: po.code,
      modelName: mod ? (isAr ? mod.nameAr : mod.nameFr) : po.modelId,
      modelCode: mod?.code || "",
      color: po.color,
      size: po.size,
      qty: po.qty,
      artisan: po.artisan,
      stage: stageObj ? (isAr ? stageObj.nameAr : stageObj.nameFr) : po.stageCode,
      dueDate: po.dueDate,
      qrDataUrl,
      bomLines,
      notes: po.qcNotes || undefined,
    }));
  };

  const colorOptions = (state.colors || []).map((c: any) => (isAr ? c.nameAr : c.nameFr));
  const sizeOptions = (state.sizes || []).map((s: any) => (isAr ? s.labelAr : s.labelFr));

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div
            className="inline-flex rounded-xl border p-0.5"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
            role="tablist"
            aria-label={t("وضع عرض الإنتاج", "Mode d'affichage production")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "kanban"}
              onClick={() => setViewMode("kanban")}
              className="min-h-[34px] px-3 rounded-lg font-semibold flex items-center gap-1.5 transition-transform active:scale-[0.97]"
              style={{
                backgroundColor: viewMode === "kanban" ? "var(--surface)" : "transparent",
                color: viewMode === "kanban" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <LucideIcon name="Columns3" size={14} />
              <span>{t("لوحة المراحل", "Kanban")}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "cutting"}
              onClick={() => setViewMode("cutting")}
              className="min-h-[34px] px-3 rounded-lg font-semibold flex items-center gap-1.5 transition-transform active:scale-[0.97]"
              style={{
                backgroundColor: viewMode === "cutting" ? "var(--surface)" : "transparent",
                color: viewMode === "cutting" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <LucideIcon name="Scissors" size={14} />
              <span>{t("خطط القص والحزم QR", "Coupe & Paquets QR")}</span>
            </button>
          </div>

          {viewMode === "kanban" && (["ACTIVE", "COMPLETED", "ALL"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className="px-3 py-1.5 rounded-xl border font-semibold transition-colors"
              style={{
                borderColor: statusFilter === k ? "var(--accent)" : "var(--border)",
                backgroundColor: statusFilter === k ? "var(--accent-soft)" : "transparent",
                color: statusFilter === k ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              {k === "ACTIVE" ? t("جارية", "En cours") : k === "COMPLETED" ? t("مكتملة", "Terminés") : t("الكل", "Tous")}
            </button>
          ))}
          {viewMode === "kanban" && stageFilter && (
            <button
              type="button"
              onClick={() => setStageFilter(null)}
              className="px-3 py-1.5 rounded-xl border font-semibold flex items-center gap-1.5 transition-colors"
              style={{
                borderColor: "var(--brand-gold)",
                backgroundColor: "var(--afa-champagne-soft)",
                color: "var(--text-primary)",
              }}
            >
              <span>
                {(() => {
                  const found = stages.find((x) => x.code === stageFilter);
                  return found ? (isAr ? found.nameAr : found.nameFr) : stageFilter;
                })()}
              </span>
              <LucideIcon name="X" size={12} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="min-h-[40px] px-4 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 transition-transform active:scale-[0.97]"
          style={{ backgroundColor: "var(--accent)" }}
        >
          <LucideIcon name="Plus" size={15} />
          <span>{t("إنشاء أمر إنتاج", "Nouvel Ordre")}</span>
        </button>
      </div>

      {viewMode === "cutting" ? (
        <CuttingBundlesPanel
          houseName={(isAr ? state.workshop?.nameAr : state.workshop?.nameFr) || state.workshop?.name || "ATELIER OS"}
          labelWidthMm={45}
          labelHeightMm={35}
          isOwner={isOwner}
          productionOrders={state.productionOrders || []}
          models={state.models || []}
          fabricRolls={state.fabricRolls || []}
          cuttingPlans={state.cuttingPlans || []}
          cuttingPlanLays={state.cuttingPlanLays || []}
          productionBundles={state.productionBundles || []}
          lang={lang}
          t={t}
          onCreateCuttingPlan={onCreateCuttingPlan || (async () => {})}
          onGenerateBundles={onGenerateBundles || (async () => {})}
          onReleaseOrHold={onReleaseOrHoldBundle || (async () => {})}
          onRecutBundle={onRecutBundle || (async () => {})}
        />
      ) : (
      /* Kanban Board (Dynamic stages from Settings) */
      <div className="overflow-x-auto pb-2">
        {(() => {
          const visibleStages = stageFilter ? stages.filter((s) => s.code === stageFilter) : stages;
          return (
            <div
              className="flex gap-4 min-w-max lg:min-w-0 lg:grid"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, Math.min(visibleStages.length, 6))}, minmax(220px, 1fr))`,
              }}
            >
              {visibleStages.map((st) => {
            const stageIdx = stages.findIndex((x) => x.code === st.code);
            const columnOrders = activeOrders.filter((po: ProductionOrderItem) => {
              if (po.status === "COMPLETED") return stageIdx === stages.length - 1;
              return po.stageCode === st.code || (stageIdx === 0 && !stages.some((x) => x.code === po.stageCode));
            });

            return (
              <div
                key={st.id}
                className="w-[260px] lg:w-auto rounded-2xl border flex flex-col max-h-[70vh]"
                style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
              >
                <div className="px-3.5 py-3 border-b flex items-center justify-between gap-2 shrink-0" style={{ borderColor: "var(--border)" }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: st.colorHex }} />
                    <span className="text-xs font-bold truncate">{isAr ? st.nameAr : st.nameFr}</span>
                    {st.isQcGate && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-red-500/15 text-red-600 dark:text-red-400 shrink-0">
                        QC
                      </span>
                    )}
                  </div>
                  <span className="px-2 py-0.5 rounded-full font-mono text-[10px] font-bold" style={{ backgroundColor: "var(--surface)" }}>
                    {columnOrders.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {columnOrders.length === 0 ? (
                    <div className="p-4 text-center text-[11px] opacity-55 border border-dashed rounded-xl" style={{ borderColor: "var(--border)" }}>
                      {t("لا توجد أوامر في هذه المرحلة", "Aucun ordre")}
                    </div>
                  ) : (
                    columnOrders.map((po: ProductionOrderItem) => {
                      const mod = state.models.find((m: any) => m.id === po.modelId);
                      const prevStage = stageIdx > 0 ? stages[stageIdx - 1] : null;
                      const nextStage = stageIdx < stages.length - 1 ? stages[stageIdx + 1] : null;
                      return (
                        <div
                          key={po.id}
                          className="rounded-xl border p-3 space-y-2 text-xs"
                          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="font-mono text-[10px] font-bold" style={{ color: "var(--accent)" }}>
                                {po.code}
                              </div>
                              <div className="font-bold truncate">
                                {mod ? (isAr ? mod.nameAr : mod.nameFr) : po.modelId}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handlePrintOrder(po)}
                              title={t("طباعة بطاقة الإنتاج", "Imprimer fiche")}
                              aria-label={t("طباعة بطاقة الإنتاج", "Imprimer fiche")}
                              className="p-1.5 rounded-lg border shrink-0 hover:opacity-80"
                              style={{ borderColor: "var(--border)" }}
                            >
                              <LucideIcon name="Printer" size={12} />
                            </button>
                          </div>

                          <div className="text-[11px] flex flex-wrap gap-x-2 opacity-80">
                            <span>{po.color}</span>
                            <span className="font-mono">/ {po.size}</span>
                            <span className="font-mono font-bold">× {po.qty}</span>
                          </div>

                          <div className="flex items-center justify-between text-[10px]" style={{ color: "var(--text-secondary)" }}>
                            <button
                              type="button"
                              onClick={() => {
                                setAssignModal(po);
                                setAssignName(po.artisan || "");
                              }}
                              className="underline hover:opacity-80 truncate max-w-[140px]"
                            >
                              {po.artisan || t("تعيين حرفية...", "Assigner...")}
                            </button>
                            <span className="font-mono tabular-nums">{po.dueDate}</span>
                          </div>

                          {po.status === "COMPLETED" ? (
                            <div className="pt-1.5 border-t text-[10px] flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold" style={{ borderColor: "var(--border-subtle)" }}>
                              <span>{t("مكتمل ✓", "Terminé ✓")}</span>
                              <span className="font-mono">{po.acceptedQty ?? po.qty}/{po.qty}</span>
                            </div>
                          ) : (
                            <div className="pt-1.5 border-t flex items-center justify-between gap-1.5" style={{ borderColor: "var(--border-subtle)" }}>
                              {prevStage ? (
                                <button
                                  type="button"
                                  onClick={() => updateProductionOrderStage(po.id, prevStage.code)}
                                  className="px-2 py-1 rounded-lg border text-[10px]"
                                  style={{ borderColor: "var(--border)" }}
                                  title={isAr ? prevStage.nameAr : prevStage.nameFr}
                                >
                                  {isAr ? "→" : "←"}
                                </button>
                              ) : (
                                <span />
                              )}

                              {st.isQcGate || !nextStage ? (
                                <button
                                  type="button"
                                  onClick={() => openQcModal(po)}
                                  className="flex-1 py-1 px-2 rounded-lg text-white text-[10px] font-bold"
                                  style={{ backgroundColor: st.isQcGate ? "#991B1B" : "var(--accent)" }}
                                >
                                  {t("فحص QC وإنهاء", "QC & Terminer")}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => updateProductionOrderStage(po.id, nextStage.code)}
                                  className="flex-1 py-1 px-2 rounded-lg text-white text-[10px] font-semibold"
                                  style={{ backgroundColor: "var(--accent)" }}
                                >
                                  {isAr ? nextStage.nameAr : nextStage.nameFr}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
            </div>
          );
        })()}
      </div>
      )}

      {/* Create Order Modal */}
      <AtelierModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title={t("إنشاء أمر إنتاج جديد", "Nouvel Ordre de Production")}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">{t("الموديل", "Modèle")}</label>
            <select value={modelId} onChange={(e) => setModelId(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
              {state.models.map((m: any) => (
                <option key={m.id} value={m.id}>{isAr ? m.nameAr : m.nameFr} ({m.code})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{t("اللون", "Couleur")}</label>
              <input list="po-colors" value={color} onChange={(e) => setColor(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              <datalist id="po-colors">
                {colorOptions.map((c: string) => <option key={c} value={c} />)}
              </datalist>
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("المقاس", "Taille")}</label>
              <input list="po-sizes" value={size} onChange={(e) => setSize(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
              <datalist id="po-sizes">
                {sizeOptions.map((s: string) => <option key={s} value={s} />)}
              </datalist>
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("الكمية", "Quantité")}</label>
              <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("تاريخ التسليم", "Échéance")}</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">{t("الحرفية / الخياطة المسؤولة", "Artisane responsable")}</label>
            <input value={artisan} onChange={(e) => setArtisan(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl border" style={{ borderColor: "var(--border)" }}>{t("إلغاء", "Annuler")}</button>
            <button type="submit" className="px-5 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>{t("إطلاق الأمر", "Lancer")}</button>
          </div>
        </form>
      </AtelierModal>

      {/* Assign Artisan Modal */}
      <AtelierModal
        open={Boolean(assignModal)}
        onClose={() => setAssignModal(null)}
        title={t(`تعيين حرفية — ${assignModal?.code || ""}`, `Assigner artisane — ${assignModal?.code || ""}`)}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!assignModal || !assignName.trim()) return;
            const res = await assignProductionOrder(assignModal.id, assignName.trim());
            if (res?.ok) setAssignModal(null);
          }}
          className="space-y-3 text-xs"
        >
          <input required placeholder={t("اسم الحرفية أو الورشة", "Nom de l'artisane")} value={assignName} onChange={(e) => setAssignName(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignModal(null)} className="px-4 py-2 rounded-xl border" style={{ borderColor: "var(--border)" }}>{t("إلغاء", "Annuler")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>{t("حفظ", "Enregistrer")}</button>
          </div>
        </form>
      </AtelierModal>

      {/* QC Inspection & Completion Modal */}
      <AtelierModal
        open={Boolean(qcModal)}
        onClose={() => setQcModal(null)}
        title={t(`فحص الجودة وإدخال المخزون — ${qcModal?.code || ""}`, `Contrôle Qualité (QC) — ${qcModal?.code || ""}`)}
        subtitle={t("يجب أن يساوي (المقبول + المرفوض) إجمالي الكمية المنتَجة.", "Accepté + Rejeté doit égaler la quantité produite.")}
        maxWidthClass="max-w-lg"
      >
        {qcModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (qcForm.acceptedQty + qcForm.rejectedQty !== qcForm.producedQty) return;
              const res = await completeProductionOrder({
                productionOrderId: qcModal.id,
                producedQty: Number(qcForm.producedQty),
                acceptedQty: Number(qcForm.acceptedQty),
                rejectedQty: Number(qcForm.rejectedQty),
                directLaborCost: Number(qcForm.directLaborCost) || 0,
                qcNotes: qcForm.qcNotes || undefined,
                scrapReason: qcForm.scrapReason || undefined,
              });
              if (res?.ok) setQcModal(null);
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">{t("المنتَجة", "Produite")}</label>
                <input
                  type="number"
                  min={1}
                  value={qcForm.producedQty}
                  onChange={(e) => {
                    const p = Math.max(1, Number(e.target.value));
                    setQcForm({ ...qcForm, producedQty: p, acceptedQty: Math.max(0, p - qcForm.rejectedQty) });
                  }}
                  className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent"
                  style={{ borderColor: "var(--border)" }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-emerald-600">{t("مقبولة (للمخزون)", "Acceptée")}</label>
                <input
                  type="number"
                  min={0}
                  max={qcForm.producedQty}
                  value={qcForm.acceptedQty}
                  onChange={(e) => {
                    const a = Math.max(0, Math.min(qcForm.producedQty, Number(e.target.value)));
                    setQcForm({ ...qcForm, acceptedQty: a, rejectedQty: qcForm.producedQty - a });
                  }}
                  className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent"
                  style={{ borderColor: "var(--border)" }}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-red-600">{t("مرفوضة / هدر", "Rejetée")}</label>
                <input
                  type="number"
                  min={0}
                  max={qcForm.producedQty}
                  value={qcForm.rejectedQty}
                  onChange={(e) => {
                    const r = Math.max(0, Math.min(qcForm.producedQty, Number(e.target.value)));
                    setQcForm({ ...qcForm, rejectedQty: r, acceptedQty: qcForm.producedQty - r });
                  }}
                  className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent"
                  style={{ borderColor: "var(--border)" }}
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("تكلفة اليد العاملة المباشرة (د.ج)", "Main d'œuvre directe (DZD)")}</label>
              <input type="number" min={0} value={qcForm.directLaborCost} onChange={(e) => setQcForm({ ...qcForm, directLaborCost: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            {qcForm.rejectedQty > 0 && (
              <div>
                <label className="block font-semibold mb-1 text-red-600">{t("سبب الرفض / التلف", "Motif de rebut")}</label>
                <input required placeholder={t("مثال: عيب في التطريز أو القص", "Ex: Défaut couture/broderie")} value={qcForm.scrapReason} onChange={(e) => setQcForm({ ...qcForm, scrapReason: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-red-500/35 bg-transparent" />
              </div>
            )}
            <div>
              <label className="block font-semibold mb-1">{t("ملاحظات مراقبة الجودة", "Notes QC")}</label>
              <textarea rows={2} value={qcForm.qcNotes} onChange={(e) => setQcForm({ ...qcForm, qcNotes: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setQcModal(null)} className="px-4 py-2 rounded-xl border" style={{ borderColor: "var(--border)" }}>{t("إلغاء", "Annuler")}</button>
              <button type="submit" className="px-5 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>
                {t("تأكيد وإدخال القطع الجاهزة", "Valider QC & Entrer en stock")}
              </button>
            </div>
          </form>
        )}
      </AtelierModal>
    </div>
  );
}

export function FinishedProductsView({
  filteredFinished,
  state,
  lang,
  t,
  onAddToPos,
  onReceiveStock,
  onCreateFinishedProduct,
  onCreateModel,
  upsertColor,
  upsertCategory,
  deleteCategory,
  canManageCategories = false,
}: {
  filteredFinished: any[];
  state?: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
  onAddToPos: (fp: any) => void;
  onReceiveStock?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  onCreateFinishedProduct?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  onCreateModel?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  upsertColor?: (p: any) => Promise<{ ok: boolean } | void>;
  upsertCategory?: (p: any) => Promise<{ ok: boolean; data?: any } | void>;
  deleteCategory?: (id: string) => Promise<{ ok: boolean; data?: any } | void>;
  canManageCategories?: boolean;
}) {
  const isAr = lang === "ar";
  const [colorFilter, setColorFilter] = useState("ALL");
  const [sizeFilter, setSizeFilter] = useState("ALL");
  const [stockFilter, setStockFilter] = useState<"ALL" | "IN_STOCK" | "LOW" | "OUT">("ALL");
  const [qrTarget, setQrTarget] = useState<any | null>(null);
  const [readyModal, setReadyModal] = useState<{
    open: boolean;
    mode: "restock" | "create";
    modelId?: string;
    variantId?: string;
  }>({ open: false, mode: "restock" });

  const resolveModelCode = (fp: any): string => {
    if (fp?.modelCode) return fp.modelCode;
    const parent = (state?.models || []).find((m: any) => m.id === fp?.modelId);
    return parent?.code || fp?.code || "";
  };

  const uniqueColors = useMemo(
    () => Array.from(new Set(filteredFinished.map((f) => f.color).filter(Boolean))) as string[],
    [filteredFinished]
  );
  const uniqueSizes = useMemo(
    () => Array.from(new Set(filteredFinished.map((f) => f.size).filter(Boolean))) as string[],
    [filteredFinished]
  );

  const visible = useMemo(() => {
    return filteredFinished.filter((fp) => {
      if (colorFilter !== "ALL" && fp.color !== colorFilter) return false;
      if (sizeFilter !== "ALL" && fp.size !== sizeFilter) return false;
      if (stockFilter === "IN_STOCK" && fp.stock <= 0) return false;
      if (stockFilter === "LOW" && !(fp.stock > 0 && fp.stock <= (fp.reorderLevel ?? 2))) return false;
      if (stockFilter === "OUT" && fp.stock > 0) return false;
      return true;
    });
  }, [filteredFinished, colorFilter, sizeFilter, stockFilter]);

  const handlePrintLabels = async (items: any[]) => {
    const qrCache = new Map<string, string>();
    const labels = await Promise.all(
      items.map(async (fp) => {
        const modelCode = resolveModelCode(fp);
        if (!qrCache.has(modelCode)) {
          qrCache.set(
            modelCode,
            await generateQrDataUrl(buildPublicProductUrl(modelCode), { size: 180, margin: 1 })
          );
        }
        return {
          title: isAr ? fp.nameAr : fp.nameFr,
          sku: fp.code,
          barcode: fp.barcode || fp.code,
          meta: `${fp.color} / ${fp.size}`,
          price: formatDZD(fp.price, lang),
          qrDataUrl: qrCache.get(modelCode),
        };
      })
    );
    await openPrintableBarcodeLabels({
      houseName: state?.workshop?.nameAr || state?.workshop?.name || "AFAF EL ASLI",
      widthMm: state?.workshop?.barcodeWidthMm || 50,
      heightMm: state?.workshop?.barcodeHeightMm || 35,
      includeQr: true,
      labels,
    });
  };

  const canManageReadyStock = Boolean(onReceiveStock || onCreateFinishedProduct || onCreateModel);

  return (
    <div className="space-y-4">
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-2.5 text-xs"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="flex flex-wrap gap-2">
          <select value={colorFilter} onChange={(e) => setColorFilter(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
            <option value="ALL">{t("كل الألوان", "Toutes couleurs")}</option>
            {uniqueColors.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={sizeFilter} onChange={(e) => setSizeFilter(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
            <option value="ALL">{t("كل المقاسات", "Toutes tailles")}</option>
            {uniqueSizes.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value as any)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
            <option value="ALL">{t("كل الحالات", "Tous statuts")}</option>
            <option value="IN_STOCK">{t("متوفر", "En stock")}</option>
            <option value="LOW">{t("منخفض", "Stock bas")}</option>
            <option value="OUT">{t("نفد", "Rupture")}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageReadyStock && (
            <>
              {onReceiveStock && (state?.finishedProducts || []).length > 0 && (
                <button
                  type="button"
                  onClick={() => setReadyModal({ open: true, mode: "restock" })}
                  className="min-h-[38px] px-3.5 rounded-xl border border-[#64283E]/35 text-[#64283E] dark:text-[#E4D0AE] font-semibold flex items-center gap-1.5 hover:bg-[var(--afa-champagne-soft)]/50 transition-colors"
                >
                  <LucideIcon name="PackageCheck" size={14} />
                  <span>{t("تعبئة كميات", "Réapprovisionner")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setReadyModal({ open: true, mode: "create" })}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-semibold flex items-center gap-1.5 transition-colors"
              >
                <LucideIcon name="Plus" size={14} />
                <span>{t("إضافة منتج جاهز", "Ajouter produit fini")}</span>
              </button>
            </>
          )}
          {visible.length > 0 && (
            <button
              type="button"
              onClick={() => handlePrintLabels(visible)}
              className="min-h-[38px] px-3.5 rounded-xl border font-semibold flex items-center gap-1.5"
              style={{ borderColor: "var(--border)" }}
            >
              <LucideIcon name="Barcode" size={14} />
              <span>{t(`طباعة ملصقات (${visible.length})`, `Imprimer étiquettes (${visible.length})`)}</span>
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <AtelierEmptyState
          icon="PackageCheck"
          titleAr="لا توجد منتجات جاهزة في المستودع"
          titleFr="Aucun produit fini en stock"
          descriptionAr="أضف منتجات مكتملة الخياطة مباشرة إلى المستودع لتفعيل البيع الفوري في نقطة البيع POS."
          descriptionFr="Ajoutez vos pièces prêtes directement en stock pour activer la vente en caisse POS."
          lang={lang}
          isDark={false}
          actionLabelAr={canManageReadyStock ? "إضافة منتج جاهز" : undefined}
          actionLabelFr={canManageReadyStock ? "Ajouter produit fini" : undefined}
          onAction={canManageReadyStock ? () => setReadyModal({ open: true, mode: "create" }) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visible.map((fp) => {
            const marginPct = fp.price > 0 ? Math.round(((fp.price - fp.cost) / fp.price) * 100) : 0;
            const modelCode = resolveModelCode(fp);
            return (
              <div key={fp.id} className="rounded-2xl border overflow-hidden flex flex-col" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
                <div className="h-44 bg-[#2E141F] relative">
                  <img src={fp.image || "/assets/abaya_black.webp"} alt={fp.nameFr} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  <span className="absolute top-3 start-3 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#64283E]/90 text-[#E4D0AE]">{fp.code}</span>
                  <span className={`absolute top-3 end-3 px-2.5 py-1 rounded-full text-[11px] font-mono ${fp.stock <= 0 ? "bg-red-900/90 text-red-200" : fp.stock <= (fp.reorderLevel ?? 2) ? "bg-amber-900/90 text-amber-200" : "bg-emerald-950/90 text-emerald-300"}`}>
                    {fp.stock} {t("في المخزون", "en stock")}
                  </span>
                </div>
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold">{isAr ? fp.nameAr : fp.nameFr}</h3>
                    <p className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
                      {fp.colorHex && <span className="w-3 h-3 rounded-full border border-black/15" style={{ backgroundColor: fp.colorHex }} />}
                      <span>{t("المقاس", "Taille")} {fp.size} • {fp.color}</span>
                    </p>
                    <div className="pt-1 text-[var(--color-text)] opacity-85">
                      <BarcodeSvg value={fp.barcode || fp.code} height={22} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                    <div>
                      <div className="text-sm font-mono font-bold tabular-nums" style={{ color: "var(--accent)" }}>{formatDZD(fp.price, lang)}</div>
                      <div className="text-[11px] opacity-70">{t("التكلفة:", "Coût:")} {formatDZD(fp.cost, lang)} ({marginPct}%)</div>
                    </div>
                    <div className="flex gap-1.5">
                      {onReceiveStock && (
                        <button
                          type="button"
                          onClick={() =>
                            setReadyModal({
                              open: true,
                              mode: "restock",
                              modelId: fp.modelId,
                              variantId: fp.id,
                            })
                          }
                          aria-label={t("تعبئة كمية جاهزة", "Réapprovisionner")}
                          title={t("تعبئة كمية جاهزة", "Réapprovisionner")}
                          className={`min-h-[38px] rounded-xl font-semibold text-xs flex items-center justify-center gap-1 transition-colors ${
                            fp.stock <= 0
                              ? "px-3 bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7]"
                              : "min-w-[38px] border hover:bg-[var(--afa-champagne-soft)]"
                          }`}
                          style={fp.stock > 0 ? { borderColor: "var(--border)" } : undefined}
                        >
                          <LucideIcon name="Plus" size={14} />
                          {fp.stock <= 0 && <span>{t("تعبئة", "Stock")}</span>}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setQrTarget({ ...fp, modelCode })}
                        aria-label={t("عرض رمز QR الموحّد للموديل", "Afficher code QR du modèle")}
                        title={t(`QR الموديل: ${modelCode}`, `QR modèle : ${modelCode}`)}
                        className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[var(--afa-champagne-soft)] transition-colors"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <LucideIcon name="QrCode" size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePrintLabels([fp])}
                        aria-label={t("طباعة باركود وQR", "Imprimer étiquette QR")}
                        className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[var(--afa-champagne-soft)] transition-colors"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <LucideIcon name="Printer" size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={fp.stock <= 0}
                        onClick={() => onAddToPos(fp)}
                        className="min-h-[38px] px-3 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
                        style={{ backgroundColor: "var(--accent)" }}
                      >
                        <LucideIcon name="ShoppingCart" size={14} />
                        <span>POS</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {qrTarget && (
        <ProductQrModal
          open={Boolean(qrTarget)}
          onClose={() => setQrTarget(null)}
          code={qrTarget.modelCode || resolveModelCode(qrTarget)}
          skuLabel={qrTarget.code}
          barcode={qrTarget.barcode || qrTarget.code}
          title={isAr ? qrTarget.nameAr : qrTarget.nameFr}
          meta={`${qrTarget.color} • ${qrTarget.size}`}
          price={formatDZD(qrTarget.price, lang)}
          houseName={state?.workshop?.nameAr || state?.workshop?.name || "AFAF EL ASLI"}
          widthMm={state?.workshop?.barcodeWidthMm || 50}
          heightMm={state?.workshop?.barcodeHeightMm || 35}
          isAr={isAr}
        />
      )}

      {canManageReadyStock && (
        <ReadyStockModal
          open={readyModal.open}
          onClose={() => setReadyModal((prev) => ({ ...prev, open: false }))}
          initialMode={readyModal.mode}
          preselectedModelId={readyModal.modelId}
          preselectedVariantId={readyModal.variantId}
          state={state}
          lang={lang}
          t={t}
          onReceiveStock={onReceiveStock}
          onCreateFinishedProduct={onCreateFinishedProduct}
          onCreateModel={onCreateModel}
          upsertColor={upsertColor}
          upsertCategory={upsertCategory}
          deleteCategory={deleteCategory}
          canManageCategories={canManageCategories}
        />
      )}
    </div>
  );
}
