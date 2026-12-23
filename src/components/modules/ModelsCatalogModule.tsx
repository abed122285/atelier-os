"use client";

import React, { useMemo, useState } from "react";
import { formatDZD, Language, ModelItem } from "@/context/AtelierStoreContext";
import {
  AtelierColor,
  AtelierSize,
  buildVariantMatrix,
  MODEL_IMAGE_SLOTS,
  openPrintableBarcodeLabels,
  VariantMatrixRow,
} from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { AtelierDrawer, AtelierModal } from "@/components/ui/AtelierModal";
import { AtelierEmptyState } from "@/components/ui/AtelierEmptyState";
import { BarcodeSvg } from "@/components/ui/BarcodeSvg";
import { ModelImagesState, MultiAngleImageUploader } from "@/components/ui/MultiAngleImageUploader";
import { ProductQrModal } from "@/components/ui/ProductQrCard";
import { InlineCategoryField } from "@/components/ui/InlineCategoryField";
import { buildPublicProductUrl, generateQrDataUrl } from "@/lib/qr";

interface ModelsCatalogProps {
  state: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
  addModel: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  updateModel: (payload: any) => Promise<{ ok: boolean } | void>;
  archiveModel: (id: string) => Promise<{ ok: boolean } | void>;
  upsertColor: (payload: any) => Promise<{ ok: boolean } | void>;
  upsertCategory?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  deleteCategory?: (id: string) => Promise<{ ok: boolean; data?: any } | void>;
  canManageCategories?: boolean;
  onLaunchProduction?: (modelId: string, color?: string, size?: string) => void;
}

const EMPTY_IMAGES: ModelImagesState = {
  coverImageUrl: "",
  frontImageUrl: "",
  backImageUrl: "",
  sideImageUrl: "",
  detailImageUrl: "",
};

export function ModelsCatalogView({
  state,
  lang,
  t,
  addModel,
  updateModel,
  archiveModel,
  upsertColor,
  upsertCategory,
  deleteCategory,
  canManageCategories = false,
  onLaunchProduction,
}: ModelsCatalogProps) {
  const isAr = lang === "ar";
  const colors: AtelierColor[] = (state.colors || []).filter((c: AtelierColor) => c.isActive !== false);
  const sizes: AtelierSize[] = (state.sizes || []).filter((s: AtelierSize) => s.isActive !== false);
  const modelCategories = (state.categories || []).filter((c: any) => !c.domain || c.domain === "MODEL");
  const allCategories = modelCategories.length > 0 ? modelCategories : state.categories || [];

  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [searchLocal, setSearchLocal] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<ModelItem | null>(null);
  const [detailModelId, setDetailModelId] = useState<string | null>(null);
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [code, setCode] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameFr, setNameFr] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [laborCost, setLaborCost] = useState(12000);
  const [overheadCost, setOverheadCost] = useState(3000);
  const [retailPrice, setRetailPrice] = useState(55000);
  const [images, setImages] = useState<ModelImagesState>(EMPTY_IMAGES);
  const [bomLines, setBomLines] = useState<Array<{ materialId: string; qtyPerUnit: number; wastePct: number }>>([]);

  // Variant matrix state
  const [selectedColorCodes, setSelectedColorCodes] = useState<string[]>([]);
  const [selectedSizeCodes, setSelectedSizeCodes] = useState<string[]>([]);
  const [activeScaleFilter, setActiveScaleFilter] = useState<string>("ALL");
  const [matrixRows, setMatrixRows] = useState<VariantMatrixRow[]>([]);

  // Quick inline color adder
  const [quickColorOpen, setQuickColorOpen] = useState(false);
  const [quickColor, setQuickColor] = useState({ code: "", nameAr: "", nameFr: "", hexCode: "#64283E" });
  const [qrTarget, setQrTarget] = useState<{ code: string; barcode?: string; title: string; meta?: string; price?: string } | null>(null);

  const scaleNames = useMemo(() => {
    return Array.from(new Set(sizes.map((s) => s.scaleName)));
  }, [sizes]);

  const computeMaterialCost = (bom: Array<{ materialId: string; qtyPerUnit: number; wastePct: number }>) => {
    return (bom || []).reduce((sum, line) => {
      const mat = state.materials.find((m: any) => m.id === line.materialId);
      return sum + (mat ? mat.cost : 0) * line.qtyPerUnit * (1 + (line.wastePct || 0) / 100);
    }, 0);
  };

  const openCreateModal = () => {
    setEditingModel(null);
    setCode("");
    setNameAr("");
    setNameFr("");
    setCategory(allCategories[0]?.id || "MODEL");
    setDescription("");
    setLaborCost(12000);
    setOverheadCost(3000);
    setRetailPrice(55000);
    setImages(EMPTY_IMAGES);
    setBomLines(
      state.materials[0] ? [{ materialId: state.materials[0].id, qtyPerUnit: 3.5, wastePct: 5 }] : []
    );
    setSelectedColorCodes(colors[0] ? [colors[0].code] : []);
    setSelectedSizeCodes(sizes.filter((s) => ["S", "M", "L"].includes(s.code)).map((s) => s.code));
    setMatrixRows([]);
    setModalOpen(true);
  };

  const openEditModal = (mod: ModelItem) => {
    setEditingModel(mod);
    setCode(mod.code);
    setNameAr(mod.nameAr);
    setNameFr(mod.nameFr);
    setCategory(mod.category || allCategories[0]?.id || "MODEL");
    setDescription(mod.description || "");
    setLaborCost(mod.laborCost || 0);
    setOverheadCost(mod.overheadCost || 0);
    setRetailPrice(mod.retailPrice || 0);
    setImages({
      coverImageUrl: mod.coverImageUrl || mod.image || "",
      frontImageUrl: mod.frontImageUrl || "",
      backImageUrl: mod.backImageUrl || "",
      sideImageUrl: mod.sideImageUrl || "",
      detailImageUrl: mod.detailImageUrl || "",
    });
    setBomLines(mod.bom || []);
    setMatrixRows([]);
    setModalOpen(true);
  };

  const handleGenerateMatrix = () => {
    const modelCode = code.trim() || `MDL-${Date.now().toString().slice(-4)}`;
    if (!code.trim()) setCode(modelCode);
    const chosenColors = colors
      .filter((c) => selectedColorCodes.includes(c.code))
      .map((c) => ({ code: c.code, label: isAr ? c.nameAr : c.nameFr, hexCode: c.hexCode }));
    const chosenSizes = sizes
      .filter((s) => selectedSizeCodes.includes(s.code))
      .map((s) => ({ code: s.code, label: isAr ? s.labelAr : s.labelFr }));
    if (chosenColors.length === 0 || chosenSizes.length === 0) return;

    const unitCostEstimate = Math.round(computeMaterialCost(bomLines) + laborCost + overheadCost);
    const existingByKey: Record<string, Partial<VariantMatrixRow>> = {};
    for (const r of matrixRows) existingByKey[r.key] = r;

    setMatrixRows(
      buildVariantMatrix({
        modelCode,
        colors: chosenColors,
        sizes: chosenSizes,
        defaultSellingPrice: retailPrice,
        defaultUnitCost: unitCostEstimate,
        existingByKey,
      })
    );
  };

  const handleQuickAddColor = async () => {
    if (!quickColor.code.trim() || !quickColor.nameAr.trim()) return;
    const res = await upsertColor({
      code: quickColor.code.trim().toUpperCase(),
      nameAr: quickColor.nameAr.trim(),
      nameFr: quickColor.nameFr.trim() || quickColor.nameAr.trim(),
      hexCode: quickColor.hexCode,
      isActive: true,
      sortOrder: colors.length + 1,
    });
    if (res?.ok) {
      setSelectedColorCodes((prev) => Array.from(new Set([...prev, quickColor.code.trim().toUpperCase()])));
      setQuickColor({ code: "", nameAr: "", nameFr: "", hexCode: "#64283E" });
      setQuickColorOpen(false);
    }
  };

  const handleSubmitModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim() || submitting) return;
    setSubmitting(true);
    try {
      if (editingModel) {
        const res = await updateModel({
          id: editingModel.id,
          nameAr: nameAr.trim(),
          nameFr: nameFr.trim() || nameAr.trim(),
          categoryId: category || undefined,
          description: description || undefined,
          estimatedLaborCost: Number(laborCost) || 0,
          estimatedOverheadCost: Number(overheadCost) || 0,
          defaultSellingPrice: Number(retailPrice) || 1,
          primaryImageUrl: images.coverImageUrl || null,
          frontImageUrl: images.frontImageUrl || null,
          backImageUrl: images.backImageUrl || null,
          sideImageUrl: images.sideImageUrl || null,
          detailImageUrl: images.detailImageUrl || null,
        });
        if (res?.ok) setModalOpen(false);
      } else {
        const chosenColorLabels = colors
          .filter((c) => selectedColorCodes.includes(c.code))
          .map((c) => (isAr ? c.nameAr : c.nameFr));
        const chosenSizeLabels = sizes
          .filter((s) => selectedSizeCodes.includes(s.code))
          .map((s) => (isAr ? s.labelAr : s.labelFr));
        const includedVariants = matrixRows
          .filter((r) => r.include)
          .map((r) => ({
            sku: r.sku.trim().toUpperCase(),
            barcode: r.barcode.trim() || null,
            colorLabel: r.colorLabel,
            colorHex: r.colorHex,
            sizeLabel: r.sizeLabel,
            sellingPrice: Math.max(1, Number(r.sellingPrice) || retailPrice),
            unitCost: Math.max(0, Number(r.unitCost) || 0),
            openingStock: Math.max(0, Math.round(Number(r.openingStock) || 0)),
            reorderLevel: Math.max(0, Number(r.reorderLevel) || 2),
          }));

        const res = await addModel({
          code: code.trim() || `MDL-${Date.now().toString().slice(-4)}`,
          nameAr: nameAr.trim(),
          nameFr: nameFr.trim() || nameAr.trim(),
          category: category || "MODEL",
          description: description || undefined,
          colors: chosenColorLabels.length > 0 ? chosenColorLabels : ["Noir"],
          sizes: chosenSizeLabels.length > 0 ? chosenSizeLabels : ["S", "M", "L"],
          laborCost: Number(laborCost) || 0,
          overheadCost: Number(overheadCost) || 0,
          retailPrice: Number(retailPrice) || 1,
          ...images,
          bom: bomLines.filter((b) => b.materialId && b.qtyPerUnit > 0),
          variants: includedVariants.length > 0 ? includedVariants : undefined,
        });
        if (res?.ok) setModalOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filteredModels = useMemo(() => {
    const q = searchLocal.trim().toLowerCase();
    return (state.models || []).filter((m: ModelItem) => {
      if (!showArchived && m.status === "ARCHIVED") return false;
      if (categoryFilter !== "ALL" && m.category !== categoryFilter) return false;
      if (q) {
        return (
          m.code.toLowerCase().includes(q) ||
          m.nameAr.toLowerCase().includes(q) ||
          m.nameFr.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.models, categoryFilter, searchLocal, showArchived]);

  const detailModel: ModelItem | null = useMemo(() => {
    if (!detailModelId) return null;
    return (state.models || []).find((m: ModelItem) => m.id === detailModelId) || null;
  }, [detailModelId, state.models]);

  const detailVariants = useMemo(() => {
    if (!detailModel) return [];
    return (state.finishedProducts || []).filter((fp: any) => fp.modelId === detailModel.id);
  }, [detailModel, state.finishedProducts]);

  const gallerySlides = detailModel
    ? MODEL_IMAGE_SLOTS.map((slot) => ({
        label: isAr ? slot.ar : slot.fr,
        url: (detailModel as any)[slot.key] || "",
      })).filter((s) => Boolean(s.url))
    : [];

  const getCategoryLabel = (catId: string) => {
    const found = (state.categories || []).find((c: any) => c.id === catId);
    return found ? (isAr ? found.nameAr : found.nameFr) : catId;
  };

  const unitCostEstimateLive = Math.round(computeMaterialCost(bomLines) + laborCost + overheadCost);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[200px]">
          <input
            type="search"
            value={searchLocal}
            onChange={(e) => setSearchLocal(e.target.value)}
            placeholder={t("بحث بالكود أو اسم الموديل...", "Rechercher code, modèle...")}
            className="min-w-[180px] flex-1 max-w-xs px-3 py-2 rounded-xl border text-xs bg-transparent"
            style={{ borderColor: "var(--border)" }}
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border text-xs bg-transparent"
            style={{ borderColor: "var(--border)" }}
          >
            <option value="ALL">{t("كل الفئات", "Toutes catégories")}</option>
            {allCategories.map((c: any) => (
              <option key={c.id} value={c.id}>
                {isAr ? c.nameAr : c.nameFr}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-[#64283E]"
            />
            <span style={{ color: "var(--text-secondary)" }}>{t("عرض المؤرشفة", "Voir archivés")}</span>
          </label>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 transition-opacity hover:opacity-90"
          style={{ backgroundColor: "var(--accent)" }}
        >
          <LucideIcon name="Plus" size={15} />
          <span>{t("إضافة موديل + متغيرات SKU", "Nouveau Modèle & Variantes")}</span>
        </button>
      </div>

      {/* Model Grid */}
      {filteredModels.length === 0 ? (
        <AtelierEmptyState
          icon="Shirt"
          titleAr="لا توجد موديلات مطابقة"
          titleFr="Aucun modèle trouvé"
          descriptionAr="أضف موديلاً جديداً مع معرض الصور من 5 زوايا ومصفوفة الألوان والمقاسات."
          descriptionFr="Créez un modèle avec galerie 5 vues et matrice couleurs/tailles."
          lang={lang}
          isDark={false}
          actionLabelAr="إضافة موديل جديد"
          actionLabelFr="Nouveau Modèle"
          onAction={openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredModels.map((mod: ModelItem) => {
            const matCost = computeMaterialCost(mod.bom);
            const totalUnitCost = Math.round(matCost + mod.laborCost + (mod.overheadCost || 0));
            const margin = mod.retailPrice - totalUnitCost;
            const marginPct = mod.retailPrice > 0 ? Math.round((margin / mod.retailPrice) * 100) : 0;
            const variantCount = (state.finishedProducts || []).filter((fp: any) => fp.modelId === mod.id).length;
            const angleCount = MODEL_IMAGE_SLOTS.filter((s) => Boolean((mod as any)[s.key])).length;

            return (
              <div
                key={mod.id}
                onClick={() => {
                  setActiveGalleryIdx(0);
                  setDetailModelId(mod.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveGalleryIdx(0);
                    setDetailModelId(mod.id);
                  }
                }}
                className="group rounded-2xl border overflow-hidden flex flex-col cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 text-start"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div className="aspect-[4/3] bg-[#2E141F] relative overflow-hidden">
                  <img
                    src={mod.coverImageUrl || mod.image || "/assets/abaya_black.webp"}
                    alt={isAr ? mod.nameAr : mod.nameFr}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <span className="absolute top-3 start-3 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#64283E]/90 text-[#E4D0AE]">
                    {mod.code}
                  </span>
                  <div className="absolute top-3 end-3 flex items-center gap-1.5">
                    {angleCount > 1 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-black/70 text-white flex items-center gap-1">
                        <LucideIcon name="ImagePlus" size={11} />
                        {angleCount}/5
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={t("رمز QR للموديل", "Code QR du modèle")}
                      onClick={(e) => {
                        e.stopPropagation();
                        setQrTarget({
                          code: mod.code,
                          title: isAr ? mod.nameAr : mod.nameFr,
                          meta: getCategoryLabel(mod.category),
                          price: formatDZD(mod.retailPrice, lang),
                        });
                      }}
                      className="w-7 h-7 rounded-full bg-[#FFFDFB]/95 text-[#64283E] border border-[#B18B56]/40 flex items-center justify-center shadow-sm hover:scale-105 transition-transform"
                    >
                      <LucideIcon name="QrCode" size={14} />
                    </button>
                    {mod.status === "ARCHIVED" && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-red-600/90 text-white">
                        {t("مؤرشف", "Archivé")}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold" style={{ color: "var(--accent)" }}>
                        {getCategoryLabel(mod.category)}
                      </span>
                      <span className="font-mono" style={{ color: "var(--text-muted)" }}>
                        {variantCount} {t("متغير SKU", "SKUs")}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold truncate">{isAr ? mod.nameAr : mod.nameFr}</h3>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {(mod.sizes || []).slice(0, 6).map((sz) => (
                        <span
                          key={sz}
                          className="px-1.5 py-0.5 rounded-md border text-[10px] font-mono"
                          style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
                        >
                          {sz}
                        </span>
                      ))}
                      {(mod.sizes || []).length > 6 && (
                        <span className="text-[10px] px-1" style={{ color: "var(--text-muted)" }}>
                          +{(mod.sizes || []).length - 6}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="pt-3 border-t grid grid-cols-3 gap-2 text-center text-[11px]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>{t("التكلفة", "Coût")}</div>
                      <div className="font-mono font-bold tabular-nums">{formatDZD(totalUnitCost, lang)}</div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>{t("البيع", "Vente")}</div>
                      <div className="font-mono font-bold tabular-nums" style={{ color: "var(--accent)" }}>
                        {formatDZD(mod.retailPrice, lang)}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>{t("الهامش", "Marge")}</div>
                      <div className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {marginPct}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Model Modal */}
      <AtelierModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingModel
            ? t(`تعديل الموديل: ${editingModel.code}`, `Modifier modèle : ${editingModel.code}`)
            : t("إضافة موديل جديد مع معرض صور ومصفوفة SKU", "Nouveau modèle — Galerie 5 angles & Matrice SKU")
        }
        subtitle={t(
          "ارفع صور الزوايا الخمس وحدد BOM والألوان والمقاسات لتوليد المتغيرات تلقائياً.",
          "Chargez les 5 vues, configurez la nomenclature BOM et générez les variantes."
        )}
        maxWidthClass="max-w-5xl"
      >
        <form onSubmit={handleSubmitModel} className="space-y-6 text-xs">
          {/* Basic Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold mb-1">{t("كود الموديل *", "Code modèle *")}</label>
              <input
                required
                disabled={Boolean(editingModel)}
                placeholder="ABY-001"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono disabled:opacity-60"
                style={{ borderColor: "var(--border)" }}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("الاسم بالعربية *", "Nom AR *")}</label>
              <input
                required
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border bg-transparent"
                style={{ borderColor: "var(--border)" }}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("الاسم بالفرنسية", "Nom FR")}</label>
              <input
                value={nameFr}
                onChange={(e) => setNameFr(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border bg-transparent"
                style={{ borderColor: "var(--border)" }}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <InlineCategoryField
                categories={state.categories || []}
                domain="MODEL"
                value={category}
                onChange={setCategory}
                lang={lang}
                t={t}
                canManage={canManageCategories}
                onUpsertCategory={upsertCategory}
                onDeleteCategory={deleteCategory}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("تكلفة اليد العاملة (د.ج)", "Main d'œuvre (DZD)")}</label>
              <input
                type="number"
                min={0}
                value={laborCost}
                onChange={(e) => setLaborCost(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono tabular-nums"
                style={{ borderColor: "var(--border)" }}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("تكاليف عامة (د.ج)", "Frais généraux (DZD)")}</label>
              <input
                type="number"
                min={0}
                value={overheadCost}
                onChange={(e) => setOverheadCost(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono tabular-nums"
                style={{ borderColor: "var(--border)" }}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("سعر البيع المقترح (د.ج) *", "Prix vente (DZD) *")}</label>
              <input
                required
                type="number"
                min={1}
                value={retailPrice}
                onChange={(e) => setRetailPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono tabular-nums"
                style={{ borderColor: "var(--border)" }}
              />
            </div>
            <div
              className="rounded-xl border px-3 py-2 flex flex-col justify-center"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
            >
              <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                {t("التكلفة التقديرية للقطعة", "Coût estimé / unité")}
              </span>
              <span className="font-mono font-bold tabular-nums">{formatDZD(unitCostEstimateLive, lang)}</span>
            </div>
          </div>

          <textarea
            rows={2}
            placeholder={t("وصف الموديل أو ملاحظات القص والتطريز...", "Description du modèle / notes couture...")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border bg-transparent"
            style={{ borderColor: "var(--border)" }}
          />

          {/* 5-Angle Image Gallery */}
          <MultiAngleImageUploader
            images={images}
            onChange={setImages}
            entityId={editingModel?.id || "new-model"}
            lang={lang}
          />

          {/* BOM Lines (Create mode) */}
          {!editingModel && (
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold flex items-center gap-1.5">
                  <LucideIcon name="Layers" size={14} />
                  <span>{t("بطاقة المواد الخام (BOM)", "Nomenclature matières (BOM)")}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    if (!state.materials[0]) return;
                    setBomLines((prev) => [...prev, { materialId: state.materials[0].id, qtyPerUnit: 1, wastePct: 5 }]);
                  }}
                  className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                >
                  + {t("سطر مادة", "Ligne matière")}
                </button>
              </div>
              {bomLines.length === 0 ? (
                <p className="text-[11px] text-amber-600">
                  {t(
                    "أضف مادة خام واحدة على الأقل في قسم المخزون أولاً.",
                    "Ajoutez d'abord au moins une matière première dans Stock."
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {bomLines.map((line, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={line.materialId}
                        onChange={(e) =>
                          setBomLines((prev) => prev.map((x, i) => (i === idx ? { ...x, materialId: e.target.value } : x)))
                        }
                        className="col-span-6 px-2.5 py-1.5 rounded-lg border bg-transparent"
                        style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                      >
                        {state.materials.map((m: any) => (
                          <option key={m.id} value={m.id}>
                            {isAr ? m.nameAr : m.nameFr} ({m.code})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min={0.01}
                        value={line.qtyPerUnit}
                        onChange={(e) =>
                          setBomLines((prev) => prev.map((x, i) => (i === idx ? { ...x, qtyPerUnit: Number(e.target.value) } : x)))
                        }
                        placeholder={t("الكمية", "Qté")}
                        className="col-span-3 px-2 py-1.5 rounded-lg border font-mono tabular-nums"
                        style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={line.wastePct}
                        onChange={(e) =>
                          setBomLines((prev) => prev.map((x, i) => (i === idx ? { ...x, wastePct: Number(e.target.value) } : x)))
                        }
                        placeholder={t("هدر %", "Perte %")}
                        className="col-span-2 px-2 py-1.5 rounded-lg border font-mono tabular-nums"
                        style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                      />
                      <button
                        type="button"
                        onClick={() => setBomLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 flex justify-center text-red-500 p-1"
                        aria-label="Remove BOM line"
                      >
                        <LucideIcon name="Trash2" size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Color × Size Variant Matrix Generator (Create mode) */}
          {!editingModel && (
            <div
              className="rounded-2xl border p-4 space-y-4"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold flex items-center gap-1.5">
                  <LucideIcon name="Palette" size={14} />
                  <span>{t("مصفوفة الألوان × المقاسات (توليد SKU تلقائياً)", "Matrice Couleurs × Tailles (SKUs automatiques)")}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickColorOpen((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                >
                  + {t("لون سريع", "Couleur rapide")}
                </button>
              </div>

              {quickColorOpen && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 rounded-xl border" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}>
                  <input placeholder="CODE (ex: WHT)" value={quickColor.code} onChange={(e) => setQuickColor({ ...quickColor, code: e.target.value })} className="px-2 py-1.5 rounded-lg border font-mono" style={{ borderColor: "var(--border)" }} />
                  <input placeholder={t("الاسم بالعربية", "Nom AR")} value={quickColor.nameAr} onChange={(e) => setQuickColor({ ...quickColor, nameAr: e.target.value })} className="px-2 py-1.5 rounded-lg border" style={{ borderColor: "var(--border)" }} />
                  <input placeholder={t("الاسم بالفرنسية", "Nom FR")} value={quickColor.nameFr} onChange={(e) => setQuickColor({ ...quickColor, nameFr: e.target.value })} className="px-2 py-1.5 rounded-lg border" style={{ borderColor: "var(--border)" }} />
                  <input type="color" value={quickColor.hexCode} onChange={(e) => setQuickColor({ ...quickColor, hexCode: e.target.value })} className="w-full h-8 rounded-lg border cursor-pointer" style={{ borderColor: "var(--border)" }} />
                  <button type="button" onClick={handleQuickAddColor} className="rounded-lg text-white font-semibold" style={{ backgroundColor: "var(--accent)" }}>
                    {t("إضافة اللون", "Ajouter")}
                  </button>
                </div>
              )}

              {/* Color Swatches */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {t("الألوان المتاحة:", "Couleurs :")}
                </div>
                <div className="flex flex-wrap gap-2">
                  {colors.map((c) => {
                    const active = selectedColorCodes.includes(c.code);
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() =>
                          setSelectedColorCodes((prev) =>
                            active ? prev.filter((x) => x !== c.code) : [...prev, c.code]
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl border text-[11px] font-medium flex items-center gap-2 transition-colors"
                        style={{
                          borderColor: active ? "var(--accent)" : "var(--border)",
                          backgroundColor: active ? "var(--accent-soft)" : "var(--surface)",
                        }}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: c.hexCode }}
                        />
                        <span>{isAr ? c.nameAr : c.nameFr}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Size Chips */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                    {t("المقاسات:", "Tailles :")}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {["ALL", ...scaleNames].map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setActiveScaleFilter(sc)}
                        className="px-2 py-0.5 rounded-lg border text-[10px] font-semibold"
                        style={{
                          borderColor: activeScaleFilter === sc ? "var(--accent)" : "var(--border)",
                          backgroundColor: activeScaleFilter === sc ? "var(--accent-soft)" : "var(--surface)",
                        }}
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
                          className="min-w-[40px] px-2.5 py-1.5 rounded-xl border text-[11px] font-mono font-semibold"
                          style={{
                            borderColor: active ? "var(--accent)" : "var(--border)",
                            backgroundColor: active ? "var(--accent-soft)" : "var(--surface)",
                          }}
                        >
                          {isAr ? s.labelAr : s.labelFr}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                  {t(
                    `المختار: ${selectedColorCodes.length} ألوان × ${selectedSizeCodes.length} مقاسات = ${selectedColorCodes.length * selectedSizeCodes.length} تركيبة`,
                    `Sélection : ${selectedColorCodes.length} × ${selectedSizeCodes.length} = ${selectedColorCodes.length * selectedSizeCodes.length} variantes`
                  )}
                </span>
                <button
                  type="button"
                  disabled={selectedColorCodes.length === 0 || selectedSizeCodes.length === 0}
                  onClick={handleGenerateMatrix}
                  className="px-4 py-2 rounded-xl text-white font-semibold disabled:opacity-40"
                  style={{ backgroundColor: "var(--accent)" }}
                >
                  {t("توليد المتغيرات تلقائياً", "Générer les variantes")}
                </button>
              </div>

              {matrixRows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}>
                  <table className="w-full text-[11px]">
                    <thead className="border-b" style={{ borderColor: "var(--border-subtle)" }}>
                      <tr>
                        <th className="p-2 text-start">✓</th>
                        <th className="p-2 text-start">{t("اللون / المقاس", "Couleur / Taille")}</th>
                        <th className="p-2 text-start">SKU</th>
                        <th className="p-2 text-start">{t("الباركود", "Code-barres")}</th>
                        <th className="p-2 text-start">{t("سعر البيع", "Prix")}</th>
                        <th className="p-2 text-start">{t("التكلفة", "Coût")}</th>
                        <th className="p-2 text-start">{t("مخزون افتتاحي", "Stock init.")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matrixRows.map((row) => (
                        <tr key={row.key} className="border-t" style={{ borderColor: "var(--border-subtle)" }}>
                          <td className="p-2">
                            <input
                              type="checkbox"
                              checked={row.include}
                              onChange={(e) =>
                                setMatrixRows((prev) =>
                                  prev.map((x) => (x.key === row.key ? { ...x, include: e.target.checked } : x))
                                )
                              }
                              className="accent-[#64283E]"
                            />
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-full border border-black/15" style={{ backgroundColor: row.colorHex }} />
                              <span>{row.colorLabel}</span>
                              <span className="font-mono opacity-70">/ {row.sizeLabel}</span>
                            </span>
                          </td>
                          <td className="p-2">
                            <input
                              value={row.sku}
                              onChange={(e) =>
                                setMatrixRows((prev) =>
                                  prev.map((x) => (x.key === row.key ? { ...x, sku: e.target.value.toUpperCase() } : x))
                                )
                              }
                              className="w-36 px-2 py-1 rounded border font-mono bg-transparent"
                              style={{ borderColor: "var(--border)" }}
                            />
                          </td>
                          <td className="p-2">
                            <input
                              value={row.barcode}
                              onChange={(e) =>
                                setMatrixRows((prev) =>
                                  prev.map((x) => (x.key === row.key ? { ...x, barcode: e.target.value } : x))
                                )
                              }
                              className="w-32 px-2 py-1 rounded border font-mono bg-transparent"
                              style={{ borderColor: "var(--border)" }}
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={1}
                              value={row.sellingPrice}
                              onChange={(e) =>
                                setMatrixRows((prev) =>
                                  prev.map((x) => (x.key === row.key ? { ...x, sellingPrice: Number(e.target.value) } : x))
                                )
                              }
                              className="w-24 px-2 py-1 rounded border font-mono tabular-nums bg-transparent"
                              style={{ borderColor: "var(--border)" }}
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={0}
                              value={row.unitCost}
                              onChange={(e) =>
                                setMatrixRows((prev) =>
                                  prev.map((x) => (x.key === row.key ? { ...x, unitCost: Number(e.target.value) } : x))
                                )
                              }
                              className="w-24 px-2 py-1 rounded border font-mono tabular-nums bg-transparent"
                              style={{ borderColor: "var(--border)" }}
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={0}
                              value={row.openingStock}
                              onChange={(e) =>
                                setMatrixRows((prev) =>
                                  prev.map((x) => (x.key === row.key ? { ...x, openingStock: Number(e.target.value) } : x))
                                )
                              }
                              className="w-20 px-2 py-1 rounded border font-mono tabular-nums bg-transparent"
                              style={{ borderColor: "var(--border)" }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border font-semibold"
              style={{ borderColor: "var(--border)" }}
            >
              {t("إلغاء", "Annuler")}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl text-white font-bold disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {submitting
                ? t("جاري الحفظ...", "Enregistrement...")
                : editingModel
                  ? t("حفظ التعديلات", "Mettre à jour")
                  : t("حفظ الموديل والمتغيرات", "Créer modèle & variantes")}
            </button>
          </div>
        </form>
      </AtelierModal>

      {/* Model Detail Drawer */}
      <AtelierDrawer
        open={Boolean(detailModel)}
        onClose={() => setDetailModelId(null)}
        title={detailModel ? (isAr ? detailModel.nameAr : detailModel.nameFr) : ""}
        subtitle={detailModel ? `${detailModel.code} • ${getCategoryLabel(detailModel.category)}` : ""}
        isRtl={isAr}
      >
        {detailModel && (
          <div className="space-y-6 text-xs">
            {/* 5-Angle Gallery Viewer */}
            <div className="space-y-2">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border bg-[#2E141F]" style={{ borderColor: "var(--border)" }}>
                <img
                  src={gallerySlides[activeGalleryIdx]?.url || detailModel.coverImageUrl || detailModel.image || "/assets/abaya_black.webp"}
                  alt={gallerySlides[activeGalleryIdx]?.label || detailModel.nameFr}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
              {gallerySlides.length > 1 && (
                <div className="grid grid-cols-5 gap-2">
                  {gallerySlides.map((slide, idx) => (
                    <button
                      key={slide.label}
                      type="button"
                      onClick={() => setActiveGalleryIdx(idx)}
                      className="rounded-xl overflow-hidden border-2 aspect-square"
                      style={{ borderColor: idx === activeGalleryIdx ? "var(--accent)" : "var(--border)" }}
                      title={slide.label}
                    >
                      <img src={slide.url} alt={slide.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Cost Breakdown */}
            {(() => {
              const matCost = computeMaterialCost(detailModel.bom);
              const totalUnit = Math.round(matCost + detailModel.laborCost + (detailModel.overheadCost || 0));
              const margin = detailModel.retailPrice - totalUnit;
              const pct = detailModel.retailPrice > 0 ? Math.round((margin / detailModel.retailPrice) * 100) : 0;
              return (
                <div className="rounded-2xl border p-4 space-y-2" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}>
                  <h3 className="font-bold">{t("تحليل التكلفة والهامش (BOM)", "Analyse Coût & Marge")}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>{t("المواد الخام", "Matières")}</div>
                      <div className="font-mono font-bold tabular-nums">{formatDZD(matCost, lang)}</div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>{t("اليد العاملة", "Main d'œuvre")}</div>
                      <div className="font-mono font-bold tabular-nums">{formatDZD(detailModel.laborCost, lang)}</div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>{t("التكلفة الإجمالية", "Coût Total")}</div>
                      <div className="font-mono font-bold tabular-nums">{formatDZD(totalUnit, lang)}</div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>{t("هامش الربح", "Marge Brute")}</div>
                      <div className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatDZD(margin, lang)} ({pct}%)
                      </div>
                    </div>
                  </div>
                  {(detailModel.bom || []).length > 0 && (
                    <div className="pt-2 border-t space-y-1" style={{ borderColor: "var(--border-subtle)" }}>
                      {detailModel.bom.map((line, i) => {
                        const mat = state.materials.find((m: any) => m.id === line.materialId);
                        return (
                          <div key={i} className="flex justify-between">
                            <span>{mat ? (isAr ? mat.nameAr : mat.nameFr) : line.materialId}</span>
                            <span className="font-mono tabular-nums">
                              {line.qtyPerUnit} {mat?.unit || ""} (+{line.wastePct}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Variants Table + Barcode Print */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">
                  {t(`متغيرات SKU (${detailVariants.length})`, `Variantes SKU (${detailVariants.length})`)}
                </h3>
                {detailVariants.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const labels = await Promise.all(
                        detailVariants.map(async (v: any) => ({
                          title: isAr ? v.nameAr : v.nameFr,
                          sku: v.code,
                          barcode: v.barcode || v.code,
                          meta: `${v.color} / ${v.size}`,
                          price: formatDZD(v.price, lang),
                          qrDataUrl: await generateQrDataUrl(buildPublicProductUrl(v.code), { size: 180, margin: 1 }),
                        }))
                      );
                      await openPrintableBarcodeLabels({
                        houseName: state.workshop.nameAr || state.workshop.name,
                        widthMm: state.workshop.barcodeWidthMm || 50,
                        heightMm: state.workshop.barcodeHeightMm || 35,
                        includeQr: true,
                        labels,
                      });
                    }}
                    className="px-3 py-1.5 rounded-xl border font-semibold flex items-center gap-1.5"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <LucideIcon name="Barcode" size={14} />
                    <span>{t("طباعة ملصقات الباركود", "Imprimer étiquettes")}</span>
                  </button>
                )}
              </div>

              {detailVariants.length === 0 ? (
                <p className="text-xs opacity-70">
                  {t("لا توجد متغيرات SKU مسجّلة بعد لهذا الموديل.", "Aucune variante SKU pour ce modèle.")}
                </p>
              ) : (
                <div className="space-y-2">
                  {detailVariants.map((v: any) => (
                    <div
                      key={v.id}
                      className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold flex items-center gap-2">
                          {v.colorHex && (
                            <span className="w-3 h-3 rounded-full border border-black/15" style={{ backgroundColor: v.colorHex }} />
                          )}
                          <span>{v.code}</span>
                        </div>
                        <div className="opacity-75">
                          {v.color} • {v.size} • {formatDZD(v.price, lang)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="hidden sm:block text-[var(--color-text)]">
                          <BarcodeSvg value={v.barcode || v.code} height={22} className="w-24" />
                        </div>
                        <button
                          type="button"
                          aria-label={`QR ${v.code}`}
                          onClick={() =>
                            setQrTarget({
                              code: v.code,
                              barcode: v.barcode || v.code,
                              title: isAr ? v.nameAr : v.nameFr,
                              meta: `${v.color} • ${v.size}`,
                              price: formatDZD(v.price, lang),
                            })
                          }
                          className="w-8 h-8 rounded-lg border flex items-center justify-center hover:bg-[var(--afa-champagne-soft)] transition-colors"
                          style={{ borderColor: "var(--border)" }}
                        >
                          <LucideIcon name="QrCode" size={14} />
                        </button>
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                            v.stock <= (v.reorderLevel ?? 2)
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {v.stock} {t("قطعة", "pcs")}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap gap-2 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <button
                type="button"
                onClick={() => {
                  const m = detailModel;
                  setDetailModelId(null);
                  openEditModal(m);
                }}
                className="flex-1 min-h-[40px] px-4 rounded-xl border font-semibold flex items-center justify-center gap-1.5"
                style={{ borderColor: "var(--border)" }}
              >
                <LucideIcon name="Pencil" size={14} />
                <span>{t("تعديل", "Modifier")}</span>
              </button>
              {onLaunchProduction && (
                <button
                  type="button"
                  onClick={() => {
                    onLaunchProduction(detailModel.id, detailModel.colors[0], detailModel.sizes[0]);
                    setDetailModelId(null);
                  }}
                  className="flex-1 min-h-[40px] px-4 rounded-xl text-white font-semibold flex items-center justify-center gap-1.5"
                  style={{ backgroundColor: "var(--accent)" }}
                >
                  <LucideIcon name="Factory" size={14} />
                  <span>{t("إطلاق أمر إنتاج", "Lancer production")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setQrTarget({
                    code: detailModel.code,
                    title: isAr ? detailModel.nameAr : detailModel.nameFr,
                    meta: getCategoryLabel(detailModel.category),
                    price: formatDZD(detailModel.retailPrice, lang),
                  })
                }
                className="min-h-[40px] px-4 rounded-xl bg-[#E4D0AE] hover:bg-[#d8c199] text-[#382B29] font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <LucideIcon name="QrCode" size={14} />
                <span>{t("رمز QR", "Code QR")}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await archiveModel(detailModel.id);
                  if (res?.ok) setDetailModelId(null);
                }}
                className="min-h-[40px] px-4 rounded-xl border border-red-500/35 text-red-600 dark:text-red-400 font-semibold flex items-center justify-center gap-1.5"
              >
                <LucideIcon name="Trash2" size={14} />
                <span>{t("أرشفة", "Archiver")}</span>
              </button>
            </div>
          </div>
        )}
      </AtelierDrawer>
      {qrTarget && (
        <ProductQrModal
          open={Boolean(qrTarget)}
          onClose={() => setQrTarget(null)}
          code={qrTarget.code}
          barcode={qrTarget.barcode}
          title={qrTarget.title}
          meta={qrTarget.meta}
          price={qrTarget.price}
          houseName={state.workshop.nameAr || state.workshop.name || "AFAF EL ASLI"}
          widthMm={state.workshop.barcodeWidthMm || 50}
          heightMm={state.workshop.barcodeHeightMm || 35}
          isAr={isAr}
        />
      )}
    </div>
  );
}
