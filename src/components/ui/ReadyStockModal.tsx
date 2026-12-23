"use client";

import React, { useEffect, useMemo, useState } from "react";
import { formatDZD, Language, ModelItem } from "@/context/AtelierStoreContext";
import {
  AtelierColor,
  AtelierSize,
  buildVariantMatrix,
  generateVariantBarcode,
  generateVariantSku,
  WarehouseItem,
} from "@/lib/catalog";
import { AtelierModal } from "@/components/ui/AtelierModal";
import { LuxuryColorPicker } from "@/components/ui/LuxuryColorPicker";
import { InlineCategoryField } from "@/components/ui/InlineCategoryField";
import { LucideIcon } from "@/components/icons/LucideIcons";

type ModalMode = "restock" | "create";
type CreateKind = "existing" | "new_model";

export function ReadyStockModal({
  open,
  onClose,
  initialMode = "restock",
  preselectedModelId,
  preselectedVariantId,
  state,
  lang,
  t,
  onReceiveStock,
  onCreateFinishedProduct,
  onCreateModel,
  upsertColor,
  upsertCategory,
  deleteCategory,
  canManageCategories = false,
}: {
  open: boolean;
  onClose: () => void;
  initialMode?: ModalMode;
  preselectedModelId?: string;
  preselectedVariantId?: string;
  state: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
  onReceiveStock?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  onCreateFinishedProduct?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  onCreateModel?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  upsertColor?: (p: any) => Promise<{ ok: boolean } | void>;
  upsertCategory?: (p: any) => Promise<{ ok: boolean; data?: any } | void>;
  deleteCategory?: (id: string) => Promise<{ ok: boolean; data?: any } | void>;
  canManageCategories?: boolean;
}) {
  const isAr = lang === "ar";
  const models: ModelItem[] = useMemo(
    () => (state?.models || []).filter((m: ModelItem) => m.status !== "ARCHIVED"),
    [state?.models]
  );
  const finishedProducts: any[] = useMemo(() => state?.finishedProducts || [], [state?.finishedProducts]);
  const colors: AtelierColor[] = (state?.colors || []).filter((c: AtelierColor) => c.isActive !== false);
  const sizes: AtelierSize[] = (state?.sizes || []).filter((s: AtelierSize) => s.isActive !== false);
  const warehouses: WarehouseItem[] = state?.warehouses || [];
  const modelCategories = (state?.categories || []).filter((c: any) => !c.domain || c.domain === "MODEL");

  const defaultReason = isAr
    ? "استلام منتجات جاهزة مكتملة الخياطة إلى المستودع"
    : "Réception de pièces finies prêtes en stock";

  const [mode, setMode] = useState<ModalMode>(initialMode);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [qtyByVariant, setQtyByVariant] = useState<Record<string, number>>({});
  const [costByVariant, setCostByVariant] = useState<Record<string, string>>({});
  const [priceByVariant, setPriceByVariant] = useState<Record<string, string>>({});
  const [showPricingOverrides, setShowPricingOverrides] = useState(false);

  const [createKind, setCreateKind] = useState<CreateKind>("existing");
  const [newModelCode, setNewModelCode] = useState("");
  const [newModelNameAr, setNewModelNameAr] = useState("");
  const [newModelNameFr, setNewModelNameFr] = useState("");
  const [newModelCategory, setNewModelCategory] = useState("");
  const [selectedColorCodes, setSelectedColorCodes] = useState<string[]>([]);
  const [selectedSizeCodes, setSelectedSizeCodes] = useState<string[]>([]);
  const [activeScaleFilter, setActiveScaleFilter] = useState("ALL");
  const [qtyPerVariant, setQtyPerVariant] = useState(1);
  const [unitCost, setUnitCost] = useState(0);
  const [sellingPrice, setSellingPrice] = useState(5500);
  const [reorderLevel, setReorderLevel] = useState(2);

  const [warehouseId, setWarehouseId] = useState("");
  const [reason, setReason] = useState(defaultReason);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const modelsWithVariants = useMemo(() => {
    const ids = new Set(finishedProducts.map((fp) => fp.modelId));
    return models.filter((m) => ids.has(m.id));
  }, [models, finishedProducts]);

  const scaleNames = useMemo(() => Array.from(new Set(sizes.map((s) => s.scaleName))), [sizes]);

  useEffect(() => {
    if (!open) return;
    setErrorMsg("");
    setShowPricingOverrides(false);
    setReason(defaultReason);
    setWarehouseId(warehouses[0]?.id || "");

    const resolvedModelId =
      preselectedModelId ||
      (initialMode === "restock" ? modelsWithVariants[0]?.id : models[0]?.id) ||
      models[0]?.id ||
      "";
    setSelectedModelId(resolvedModelId);

    const effectiveMode: ModalMode =
      initialMode === "restock" && modelsWithVariants.length === 0 ? "create" : initialMode;
    setMode(effectiveMode);

    if (preselectedVariantId) {
      setQtyByVariant({ [preselectedVariantId]: 1 });
    } else {
      setQtyByVariant({});
    }
    setCostByVariant({});
    setPriceByVariant({});

    const refModel = models.find((m) => m.id === resolvedModelId);
    setCreateKind(models.length > 0 ? "existing" : "new_model");
    setNewModelCode("");
    setNewModelNameAr("");
    setNewModelNameFr("");
    setNewModelCategory(modelCategories[0]?.id || "MODEL");
    setSelectedColorCodes(colors[0] ? [colors[0].code] : []);
    setSelectedSizeCodes(sizes[0] ? [sizes[0].code] : []);
    setActiveScaleFilter("ALL");
    setQtyPerVariant(1);
    setUnitCost(refModel ? Math.round((refModel.laborCost || 0) + (refModel.overheadCost || 0)) : 0);
    setSellingPrice(refModel?.retailPrice || 5500);
    setReorderLevel(2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode, preselectedModelId, preselectedVariantId]);

  const selectedModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) || null,
    [models, selectedModelId]
  );

  const modelVariants = useMemo(
    () => finishedProducts.filter((fp) => fp.modelId === selectedModelId),
    [finishedProducts, selectedModelId]
  );

  const totalRestockUnits = useMemo(
    () =>
      modelVariants.reduce((sum, v) => {
        const q = Math.max(0, Math.round(Number(qtyByVariant[v.id] || 0)));
        return sum + q;
      }, 0),
    [modelVariants, qtyByVariant]
  );

  const totalCreateVariants = selectedColorCodes.length * selectedSizeCodes.length;
  const totalCreateUnits = totalCreateVariants * Math.max(0, Math.round(Number(qtyPerVariant) || 0));

  const handleSubmitRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onReceiveStock) return;
    const items = modelVariants
      .map((v) => {
        const qty = Math.max(0, Math.round(Number(qtyByVariant[v.id] || 0)));
        if (qty <= 0) return null;
        const costRaw = costByVariant[v.id];
        const priceRaw = priceByVariant[v.id];
        return {
          finishedProductId: v.id,
          quantity: qty,
          ...(showPricingOverrides && costRaw !== undefined && costRaw !== "" && Number(costRaw) >= 0
            ? { unitCost: Number(costRaw) }
            : {}),
          ...(showPricingOverrides && priceRaw !== undefined && priceRaw !== "" && Number(priceRaw) > 0
            ? { sellingPrice: Number(priceRaw) }
            : {}),
        };
      })
      .filter(Boolean) as Array<{
      finishedProductId: string;
      quantity: number;
      unitCost?: number;
      sellingPrice?: number;
    }>;

    if (items.length === 0) {
      setErrorMsg(t("أدخل كمية واحدة على الأقل (أكبر من صفر).", "Saisissez au moins une quantité > 0."));
      return;
    }
    if (reason.trim().length < 3) {
      setErrorMsg(t("يرجى كتابة سبب الإدخال للمستودع.", "Veuillez indiquer le motif de réception."));
      return;
    }

    setSaving(true);
    setErrorMsg("");
    try {
      const res = await onReceiveStock({
        items,
        warehouseId: warehouseId || null,
        reason: reason.trim(),
      });
      if (res?.ok) {
        onClose();
      } else {
        setErrorMsg(t("تعذر تعبئة الكمية. تحقق من الصلاحيات أو أعد المحاولة.", "Impossible de réceptionner le stock."));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedColorCodes.length === 0 || selectedSizeCodes.length === 0) {
      setErrorMsg(t("اختر لوناً واحداً ومقاساً واحداً على الأقل.", "Sélectionnez au moins une couleur et une taille."));
      return;
    }
    if (sellingPrice <= 0) {
      setErrorMsg(t("يجب أن يكون سعر البيع أكبر من صفر.", "Le prix de vente doit être positif."));
      return;
    }

    const chosenColors = colors.filter((c) => selectedColorCodes.includes(c.code));
    const chosenSizes = sizes.filter((s) => selectedSizeCodes.includes(s.code));
    const safeQty = Math.max(0, Math.round(Number(qtyPerVariant) || 0));
    const safeCost = Math.max(0, Number(unitCost) || 0);
    const safePrice = Math.max(1, Number(sellingPrice) || 1);
    const safeReason = reason.trim() || defaultReason;

    setSaving(true);
    setErrorMsg("");
    try {
      if (createKind === "new_model") {
        if (!onCreateModel) return;
        if (!newModelNameAr.trim()) {
          setErrorMsg(t("يرجى إدخال اسم الموديل بالعربية.", "Veuillez saisir le nom du modèle."));
          setSaving(false);
          return;
        }
        const finalCode = newModelCode.trim().toUpperCase() || `MDL-${Date.now().toString().slice(-4)}`;
        const matrix = buildVariantMatrix({
          modelCode: finalCode,
          colors: chosenColors.map((c) => ({
            code: c.code,
            label: isAr ? c.nameAr : c.nameFr,
            hexCode: c.hexCode,
          })),
          sizes: chosenSizes.map((s) => ({
            code: s.code,
            label: isAr ? s.labelAr : s.labelFr,
          })),
          defaultSellingPrice: safePrice,
          defaultUnitCost: safeCost,
          defaultReorderLevel: Math.max(0, Number(reorderLevel) || 2),
        });

        const res = await onCreateModel({
          code: finalCode,
          nameAr: newModelNameAr.trim(),
          nameFr: newModelNameFr.trim() || newModelNameAr.trim(),
          category: newModelCategory || "MODEL",
          colors: chosenColors.map((c) => (isAr ? c.nameAr : c.nameFr)),
          sizes: chosenSizes.map((s) => (isAr ? s.labelAr : s.labelFr)),
          laborCost: safeCost,
          overheadCost: 0,
          retailPrice: safePrice,
          bom: [],
          skipBom: true,
          variants: matrix.map((r) => ({
            sku: r.sku,
            barcode: r.barcode,
            colorLabel: r.colorLabel,
            colorHex: r.colorHex,
            sizeLabel: r.sizeLabel,
            sellingPrice: safePrice,
            unitCost: safeCost,
            openingStock: safeQty,
            reorderLevel: Math.max(0, Number(reorderLevel) || 2),
          })),
        });
        if (res?.ok) onClose();
        else setErrorMsg(t("تعذر إنشاء الموديل الجاهز. تحقق من عدم تكرار الكود.", "Impossible de créer ce modèle."));
      } else {
        if (!onCreateFinishedProduct || !selectedModel) return;
        let created = 0;
        let skipped = 0;
        for (const c of chosenColors) {
          for (const s of chosenSizes) {
            const sku = generateVariantSku(selectedModel.code, c.code, s.code);
            const res = await onCreateFinishedProduct({
              modelId: selectedModel.id,
              sku,
              barcode: generateVariantBarcode(sku),
              variantColorHex: c.hexCode,
              reorderLevel: Math.max(0, Number(reorderLevel) || 2),
              nameAr: selectedModel.nameAr,
              nameFr: selectedModel.nameFr || selectedModel.nameAr,
              color: isAr ? c.nameAr : c.nameFr,
              size: isAr ? s.labelAr : s.labelFr,
              qty: safeQty,
              unitCost: safeCost,
              sellingPrice: safePrice,
              primaryImageUrl: selectedModel.coverImageUrl || selectedModel.image || null,
              warehouseId: warehouseId || null,
              reason: safeReason,
            });
            if (res?.ok) created += 1;
            else skipped += 1;
          }
        }
        if (created > 0) {
          onClose();
        } else if (skipped > 0) {
          setErrorMsg(
            t(
              "هذه المقاسات/الألوان موجودة مسبقاً لهذا الموديل. استخدم تبويب «تعبئة كمية جاهزة» لزيادة عددها.",
              "Ces variantes existent déjà. Utilisez l'onglet « Réapprovisionner »."
            )
          );
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AtelierModal
      open={open}
      onClose={onClose}
      title={t("إضافة منتجات جاهزة إلى المستودع", "Réception de produits finis")}
      subtitle={t(
        "إدخال مباشر لقطع مكتملة الخياطة دون خصم أقمشة خام.",
        "Entrée directe de pièces prêtes sans déduire de matières premières."
      )}
      maxWidthClass="max-w-3xl"
    >
      <div dir={isAr ? "rtl" : "ltr"} className="space-y-4 text-xs">
        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-pill-bg)]/50">
          <button
            type="button"
            onClick={() => {
              setErrorMsg("");
              setMode("restock");
            }}
            className={`min-h-[40px] px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors ${
              mode === "restock"
                ? "bg-[#64283E] text-[#F4EEE7]"
                : "text-[var(--color-text)] hover:bg-[var(--afa-champagne-soft)]/50"
            }`}
          >
            <LucideIcon name="PackageCheck" size={15} />
            <span>{t("تعبئة كمية جاهزة", "Réapprovisionner")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg("");
              setMode("create");
            }}
            className={`min-h-[40px] px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors ${
              mode === "create"
                ? "bg-[#64283E] text-[#F4EEE7]"
                : "text-[var(--color-text)] hover:bg-[var(--afa-champagne-soft)]/50"
            }`}
          >
            <LucideIcon name="Plus" size={15} />
            <span>{t("منتج جاهز جديد", "Nouvelle variante / modèle")}</span>
          </button>
        </div>

        {/* Mode 1: Batch Restock Existing Variants */}
        {mode === "restock" && (
          <form onSubmit={handleSubmitRestock} className="space-y-4">
            {modelsWithVariants.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--v14-border)] p-6 text-center space-y-2">
                <p className="text-[var(--v14-ink-muted)]">
                  {t(
                    "لا توجد مقاسات مسجّلة بعد لتعبئتها. أضف منتجاً جاهزاً جديداً من التبويب الثاني.",
                    "Aucune variante existante. Créez un produit fini dans le second onglet."
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setMode("create")}
                  className="px-4 py-2 rounded-xl bg-[#64283E] text-[#F4EEE7] font-semibold"
                >
                  + {t("منتج جاهز جديد", "Nouveau produit fini")}
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">{t("اختر الموديل", "Choisir le modèle")}</label>
                    <select
                      value={selectedModelId}
                      onChange={(e) => {
                        setSelectedModelId(e.target.value);
                        setQtyByVariant({});
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)]"
                    >
                      {modelsWithVariants.map((m) => (
                        <option key={m.id} value={m.id}>
                          {isAr ? m.nameAr : m.nameFr} ({m.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  {warehouses.length > 0 && (
                    <div>
                      <label className="block font-semibold mb-1">{t("المستودع", "Entrepôt")}</label>
                      <select
                        value={warehouseId}
                        onChange={(e) => setWarehouseId(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)]"
                      >
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {isAr ? w.nameAr : w.nameFr}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Variant Qty Rows */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[var(--color-text)]">
                      {t("حدد الكمية الجاهزة المضافة لكل مقاس:", "Quantité ajoutée par taille :")}
                    </span>
                    <label className="flex items-center gap-1.5 text-[11px] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showPricingOverrides}
                        onChange={(e) => setShowPricingOverrides(e.target.checked)}
                        className="accent-[#64283E]"
                      />
                      <span>{t("تعديل التكلفة أو سعر البيع", "Modifier coût / prix")}</span>
                    </label>
                  </div>

                  <div className="space-y-2 max-h-[40vh] overflow-y-auto pe-1">
                    {modelVariants.map((v) => {
                      const isHighlighted = preselectedVariantId === v.id;
                      const added = qtyByVariant[v.id] ?? 0;
                      return (
                        <div
                          key={v.id}
                          className={`rounded-xl border p-3 space-y-2 ${
                            isHighlighted
                              ? "border-[#64283E] bg-[#64283E]/[0.06]"
                              : "border-[var(--v14-border)] bg-[var(--v14-card)]"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold flex items-center gap-2">
                                {v.colorHex && (
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                                    style={{ backgroundColor: v.colorHex }}
                                  />
                                )}
                                <span>
                                  {v.color} • {t("مقاس", "Taille")} {v.size}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                                    v.stock <= 0
                                      ? "bg-red-500/15 text-red-700 dark:text-red-300"
                                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  }`}
                                >
                                  {t("الحالي:", "Actuel :")} {v.stock}
                                </span>
                              </div>
                              <div className="text-[10px] font-mono text-[var(--v14-ink-muted)] mt-0.5">
                                {v.code} • {formatDZD(v.price, lang)}
                              </div>
                            </div>

                            <div className="w-28 shrink-0">
                              <label className="block text-[10px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                                {t("الكمية المضافة", "Qté ajoutée")}
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={10000}
                                value={added}
                                onChange={(e) =>
                                  setQtyByVariant((prev) => ({
                                    ...prev,
                                    [v.id]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                  }))
                                }
                                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums text-center font-bold"
                              />
                            </div>
                          </div>

                          {showPricingOverrides && (
                            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--v14-border)]">
                              <div>
                                <label className="block text-[10px] mb-1 text-[var(--v14-ink-muted)]">
                                  {t("تكلفة الوحدة الجديدة (اختياري)", "Nouveau coût (opt.)")}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  placeholder={String(v.cost ?? 0)}
                                  value={costByVariant[v.id] ?? ""}
                                  onChange={(e) =>
                                    setCostByVariant((prev) => ({ ...prev, [v.id]: e.target.value }))
                                  }
                                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] mb-1 text-[var(--v14-ink-muted)]">
                                  {t("سعر البيع الجديد (اختياري)", "Nouveau prix (opt.)")}
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  placeholder={String(v.price ?? 0)}
                                  value={priceByVariant[v.id] ?? ""}
                                  onChange={(e) =>
                                    setPriceByVariant((prev) => ({ ...prev, [v.id]: e.target.value }))
                                  }
                                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">{t("سبب الإدخال للمستودع *", "Motif de réception *")}</label>
                  <input
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)]"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="text-[11px] font-medium text-[var(--v14-alert)]">
                    {errorMsg}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--v14-border)]">
                  <div className="text-xs font-semibold">
                    {t("إجمالي القطع المضافة:", "Total ajouté :")}{" "}
                    <span className="font-mono text-sm text-[var(--accent)] tabular-nums">
                      +{totalRestockUnits} {t("قطعة", "pcs")}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[42px] px-4 rounded-xl border border-[var(--v14-border)] font-semibold"
                    >
                      {t("إلغاء", "Annuler")}
                    </button>
                    <button
                      type="submit"
                      disabled={saving || totalRestockUnits <= 0}
                      className="min-h-[42px] px-5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-45 text-[#F4EEE7] font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <LucideIcon name="Check" size={16} />
                      <span>{saving ? t("جاري الحفظ...", "Enregistrement...") : t("حفظ الكمية في المستودع", "Ajouter au stock")}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </form>
        )}

        {/* Mode 2: Add New Ready-Made Variant(s) or Ready-Made Model (No BOM) */}
        {mode === "create" && (
          <form onSubmit={handleSubmitCreate} className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCreateKind("existing")}
                disabled={models.length === 0}
                className={`px-3.5 py-2 rounded-xl border font-semibold transition-colors disabled:opacity-40 ${
                  createKind === "existing"
                    ? "bg-[#E4D0AE] text-[#382B29] border-[#B18B56]"
                    : "bg-[var(--v14-card)] border-[var(--v14-border)]"
                }`}
              >
                {t("إضافة مقاس/لون لموديل موجود", "Ajouter variante à un modèle")}
              </button>
              <button
                type="button"
                onClick={() => setCreateKind("new_model")}
                className={`px-3.5 py-2 rounded-xl border font-semibold transition-colors ${
                  createKind === "new_model"
                    ? "bg-[#E4D0AE] text-[#382B29] border-[#B18B56]"
                    : "bg-[var(--v14-card)] border-[var(--v14-border)]"
                }`}
              >
                {t("موديل جديد جاهز (بدون BOM)", "Nouveau modèle prêt (sans BOM)")}
              </button>
            </div>

            {createKind === "existing" ? (
              <div>
                <label className="block font-semibold mb-1">{t("الموديل *", "Modèle *")}</label>
                <select
                  value={selectedModelId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedModelId(id);
                    const mod = models.find((m) => m.id === id);
                    if (mod) {
                      setSellingPrice(mod.retailPrice || 5500);
                      setUnitCost(Math.round((mod.laborCost || 0) + (mod.overheadCost || 0)));
                    }
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)]"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {isAr ? m.nameAr : m.nameFr} ({m.code})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-4">
                <div>
                  <label className="block font-semibold mb-1">{t("اسم الموديل بالعربية *", "Nom du modèle AR *")}</label>
                  <input
                    required
                    value={newModelNameAr}
                    onChange={(e) => setNewModelNameAr(e.target.value)}
                    placeholder={t("مثال: عباية برادا جاهزة", "Ex: Abaya Prada prête")}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{t("الاسم بالفرنسية (اختياري)", "Nom FR (opt.)")}</label>
                  <input
                    value={newModelNameFr}
                    onChange={(e) => setNewModelNameFr(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{t("كود الموديل (تلقائي إن تُرك فارغاً)", "Code modèle (auto si vide)")}</label>
                  <input
                    value={newModelCode}
                    onChange={(e) => setNewModelCode(e.target.value.toUpperCase())}
                    dir="ltr"
                    placeholder="ABY-102"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono"
                  />
                </div>
                <div>
                  <InlineCategoryField
                    categories={state?.categories || []}
                    domain="MODEL"
                    value={newModelCategory}
                    onChange={setNewModelCategory}
                    lang={lang}
                    t={t}
                    canManage={canManageCategories}
                    onUpsertCategory={upsertCategory}
                    onDeleteCategory={deleteCategory}
                  />
                </div>
              </div>
            )}

            <LuxuryColorPicker
              colors={colors}
              selectedCodes={selectedColorCodes}
              onChangeSelected={setSelectedColorCodes}
              onUpsertColor={canManageCategories ? upsertColor : undefined}
              lang={lang}
              t={t}
            />

            {/* Size Chips */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[var(--color-text)]">{t("المقاسات الجاهزة:", "Tailles prêtes :")}</span>
                <div className="flex flex-wrap gap-1">
                  {["ALL", ...scaleNames].map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setActiveScaleFilter(sc)}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-semibold transition-colors ${
                        activeScaleFilter === sc
                          ? "bg-[#E4D0AE] text-[#382B29] border-[#B18B56]"
                          : "bg-[var(--v14-card)] text-[var(--v14-ink-muted)] border-[var(--v14-border)]"
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sizes
                  .filter((s) => activeScaleFilter === "ALL" || s.scaleName === activeScaleFilter)
                  .map((s) => {
                    const active = selectedSizeCodes.includes(s.code);
                    return (
                      <button
                        key={`${s.scaleName}-${s.code}`}
                        type="button"
                        onClick={() =>
                          setSelectedSizeCodes((prev) =>
                            active ? prev.filter((x) => x !== s.code) : [...prev, s.code]
                          )
                        }
                        className={`min-w-[44px] min-h-[38px] px-3 py-1.5 rounded-xl border text-[11px] font-mono font-semibold transition-colors ${
                          active
                            ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                            : "bg-[var(--v14-card)] text-[var(--color-text)] border-[var(--v14-border)] hover:bg-[var(--afa-champagne-soft)]/50"
                        }`}
                      >
                        {isAr ? s.labelAr : s.labelFr}
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-4">
              <div>
                <label className="block font-semibold mb-1">{t("الكمية لكل مقاس", "Qté / taille")}</label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={qtyPerVariant}
                  onChange={(e) => setQtyPerVariant(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("تكلفة الوحدة (د.ج)", "Coût unitaire")}</label>
                <input
                  type="number"
                  min={0}
                  value={unitCost}
                  onChange={(e) => setUnitCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("سعر البيع (د.ج) *", "Prix vente *")}</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("حد التنبيه", "Seuil alerte")}</label>
                <input
                  type="number"
                  min={0}
                  value={reorderLevel}
                  onChange={(e) => setReorderLevel(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                />
              </div>

              {warehouses.length > 0 && (
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">{t("المستودع", "Entrepôt")}</label>
                  <select
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {isAr ? w.nameAr : w.nameFr}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={warehouses.length > 0 ? "col-span-2" : "col-span-2 sm:col-span-4"}>
                <label className="block font-semibold mb-1">{t("سبب الإدخال", "Motif")}</label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
                />
              </div>
            </div>

            {errorMsg && (
              <p role="alert" className="text-[11px] font-medium text-[var(--v14-alert)]">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--v14-border)]">
              <div className="text-[11px] text-[var(--v14-ink-muted)]">
                {t(
                  `سيتم إنشاء ${totalCreateVariants} متغير SKU بإجمالي ${totalCreateUnits} قطعة جاهزة.`,
                  `${totalCreateVariants} SKU • ${totalCreateUnits} pièces prêtes au total.`
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 rounded-xl border border-[var(--v14-border)] font-semibold"
                >
                  {t("إلغاء", "Annuler")}
                </button>
                <button
                  type="submit"
                  disabled={saving || totalCreateVariants === 0}
                  className="min-h-[42px] px-5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-45 text-[#F4EEE7] font-bold flex items-center gap-1.5 transition-colors"
                >
                  <LucideIcon name="Check" size={16} />
                  <span>{saving ? t("جاري الحفظ...", "Enregistrement...") : t("حفظ وإضافة للمستودع", "Créer en stock")}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </AtelierModal>
  );
}
