"use client";

import React, { useEffect, useMemo, useState } from "react";
import { formatDZD, Language, MaterialItem } from "@/context/AtelierStoreContext";
import { AtelierColor, AtelierUnit, WarehouseItem } from "@/lib/catalog";
import {
  buildColorSummaryText,
  detectMaterialProfile,
  MATERIAL_PROFILES,
  MaterialProfileDef,
  MaterialProfileKey,
  parseMaterialSpecs,
  serializeMaterialSpecs,
} from "@/lib/materialSpecs";
import { AtelierModal } from "@/components/ui/AtelierModal";
import { InlineCategoryField } from "@/components/ui/InlineCategoryField";
import { LuxuryColorPicker } from "@/components/ui/LuxuryColorPicker";
import { LucideIcon, LucideIconName } from "@/components/icons/LucideIcons";

const PROFILE_ICONS: Record<MaterialProfileKey, LucideIconName> = {
  FABRIC: "Shirt",
  GALON: "Layers",
  STRASS: "Palette",
  THREAD: "Ruler",
  CHAINS: "Barcode",
  LACE: "Layers",
  OTHER: "Boxes",
};

const FABRIC_WEIGHTS = [
  { key: "خفيف / ناعم", fr: "Léger" },
  { key: "متوسط", fr: "Moyen" },
  { key: "ثقيل / فاخر", fr: "Lourd" },
];

export function SmartMaterialModal({
  open,
  onClose,
  editing,
  state,
  lang,
  t,
  onCreateMaterial,
  onUpdateMaterial,
  onCreatedIds,
  upsertColor,
  upsertCategory,
  deleteCategory,
  canManageCategories = false,
}: {
  open: boolean;
  onClose: () => void;
  editing: MaterialItem | null;
  state: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
  onCreateMaterial: (m: any) => Promise<{ ok: boolean; data?: any } | void>;
  onUpdateMaterial?: (m: any) => Promise<{ ok: boolean; data?: any } | void>;
  onCreatedIds?: (ids: string[]) => void;
  upsertColor?: (p: any) => Promise<{ ok: boolean; data?: any } | void>;
  upsertCategory?: (p: any) => Promise<{ ok: boolean; data?: any } | void>;
  deleteCategory?: (id: string) => Promise<{ ok: boolean; data?: any } | void>;
  canManageCategories?: boolean;
}) {
  const isAr = lang === "ar";
  const colors: AtelierColor[] = (state?.colors || []).filter((c: AtelierColor) => c.isActive !== false);
  const units: AtelierUnit[] = state?.units || [
    { id: "m", code: "m", nameAr: "متر", nameFr: "Mètre", precision: 2, isActive: true },
    { id: "pcs", code: "pcs", nameAr: "قطعة", nameFr: "Pièce", precision: 0, isActive: true },
    { id: "roll", code: "roll", nameAr: "رول / بكرة", nameFr: "Rouleau", precision: 0, isActive: true },
    { id: "pkg", code: "pkg", nameAr: "علبة / باكي", nameFr: "Paquet", precision: 0, isActive: true },
  ];
  const warehouses: WarehouseItem[] = state?.warehouses || [];
  const suppliers: any[] = state?.suppliers || [];
  const matCategories: any[] = (state?.categories || []).filter((c: any) => !c.domain || c.domain === "MATERIAL");

  const [profileKey, setProfileKey] = useState<MaterialProfileKey>("FABRIC");
  const [categoryId, setCategoryId] = useState("");
  const [code, setCode] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameFr, setNameFr] = useState("");
  const [unit, setUnit] = useState("m");
  const [stock, setStock] = useState(10);
  const [minStock, setMinStock] = useState(5);
  const [cost, setCost] = useState(3000);
  const [warehouseId, setWarehouseId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [lotReference, setLotReference] = useState("");
  const [location, setLocation] = useState("RACK-A1");

  // Dynamic category-specific customization state
  const [subType, setSubType] = useState("");
  const [specSize, setSpecSize] = useState("");
  const [packOrFinish, setPackOrFinish] = useState("");
  const [fabricWeight, setFabricWeight] = useState("");
  const [rollsCount, setRollsCount] = useState<number>(0);
  const [piecesPerPack, setPiecesPerPack] = useState<number>(0);
  const [factoryRef, setFactoryRef] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedColorCodes, setSelectedColorCodes] = useState<string[]>([]);
  const [splitByColor, setSplitByColor] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    setErrorMsg("");
    setSplitByColor(false);
    if (editing) {
      const specs = parseMaterialSpecs(editing.description);
      const matchedCat = matCategories.find((c) => c.id === editing.category);
      const detectedProfile =
        specs?.profile || detectMaterialProfile(`${matchedCat?.nameAr || ""} ${matchedCat?.code || ""} ${editing.nameAr}`);
      setProfileKey(detectedProfile);
      setCategoryId(editing.category || matCategories[0]?.id || "MATERIAL");
      setCode(editing.code || "");
      setNameAr(editing.nameAr || "");
      setNameFr(editing.nameFr || "");
      setUnit(editing.unit || "m");
      setStock(Number(editing.stock || 0));
      setMinStock(Number(editing.minStock || 0));
      setCost(Number(editing.cost || 0));
      setWarehouseId(editing.warehouseId || warehouses[0]?.id || "");
      setSupplierId(editing.supplierId || "");
      setLotReference("");
      setLocation(editing.location || "RACK-A1");
      setSubType(specs?.subType || "");
      setSpecSize(specs?.specSize || "");
      setPackOrFinish(specs?.packOrFinish || "");
      setFabricWeight(specs?.fabricWeight || "");
      setRollsCount(Number(specs?.rollsCount || 0));
      setPiecesPerPack(Number(specs?.piecesPerPack || 0));
      setFactoryRef(specs?.factoryRef || "");
      setNotes(specs?.notes || "");
      setSelectedColorCodes(specs?.colorCodes || []);
    } else {
      const defaultCat = matCategories[0];
      const detected = defaultCat
        ? detectMaterialProfile(`${defaultCat.nameAr} ${defaultCat.nameFr} ${defaultCat.code}`)
        : "FABRIC";
      const prof = MATERIAL_PROFILES.find((p) => p.key === detected) || MATERIAL_PROFILES[0];
      setProfileKey(prof.key);
      setCategoryId(defaultCat?.id || "MATERIAL");
      setCode("");
      setNameAr("");
      setNameFr("");
      setUnit(prof.defaultUnit);
      setStock(prof.key === "FABRIC" || prof.key === "LACE" || prof.key === "GALON" ? 20 : 10);
      setMinStock(state?.workshop?.lowStockDefaultThreshold ?? 5);
      setCost(prof.key === "FABRIC" ? 2500 : 1000);
      setWarehouseId(warehouses[0]?.id || "");
      setSupplierId("");
      setLotReference("");
      setLocation("RACK-A1");
      setSubType("");
      setSpecSize(prof.sizes?.[2] || prof.sizes?.[0] || "");
      setPackOrFinish(prof.packTypes?.[0] || "");
      setFabricWeight("");
      setRollsCount(prof.key === "FABRIC" ? 1 : 0);
      setPiecesPerPack(0);
      setFactoryRef("");
      setNotes("");
      setSelectedColorCodes([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id]);

  const activeProfile: MaterialProfileDef = useMemo(
    () => MATERIAL_PROFILES.find((p) => p.key === profileKey) || MATERIAL_PROFILES[0],
    [profileKey]
  );

  const selectProfile = (prof: MaterialProfileDef) => {
    setProfileKey(prof.key);
    if (!editing) {
      setUnit(prof.defaultUnit);
      setSpecSize(prof.sizes?.[0] || "");
      setPackOrFinish(prof.packTypes?.[0] || "");
      setRollsCount(prof.key === "FABRIC" ? 1 : 0);
      if (subType && !prof.subTypes.includes(subType)) setSubType("");
      // Match existing org category by name/code when available
      const hit = matCategories.find((c) => detectMaterialProfile(`${c.nameAr} ${c.nameFr} ${c.code}`) === prof.key);
      if (hit) setCategoryId(hit.id);
    }
  };

  const applySubType = (label: string) => {
    setSubType(label);
    if (!nameAr.trim() || activeProfile.subTypes.includes(nameAr.trim())) {
      setNameAr(label);
    }
  };

  const totalValuation = Math.max(0, Number(stock || 0)) * Math.max(0, Number(cost || 0)) * (splitByColor && selectedColorCodes.length > 1 ? selectedColorCodes.length : 1);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const finalNameAr = nameAr.trim() || subType.trim();
    if (!finalNameAr) {
      setErrorMsg(t("يرجى كتابة اسم المادة أو اختيار نوعها.", "Veuillez saisir le nom ou choisir un type."));
      return;
    }

    setSaving(true);
    setErrorMsg("");

    const buildDescription = (colorCodesForRow: string[]) => {
      const hexMap: Record<string, string> = {};
      const labels: string[] = [];
      for (const cc of colorCodesForRow) {
        const found = colors.find((c) => c.code === cc);
        if (found) {
          hexMap[cc] = found.hexCode;
          labels.push(isAr ? found.nameAr : found.nameFr);
        }
      }
      return serializeMaterialSpecs({
        profile: profileKey,
        subType: subType || undefined,
        specSize: specSize || undefined,
        packOrFinish: packOrFinish || undefined,
        fabricWeight: profileKey === "FABRIC" ? fabricWeight || undefined : undefined,
        rollsCount: profileKey === "FABRIC" ? rollsCount : undefined,
        piecesPerPack: profileKey === "STRASS" ? piecesPerPack : undefined,
        factoryRef: factoryRef || undefined,
        colorCodes: colorCodesForRow,
        colorHexes: hexMap,
        colorLabels: labels,
        notes: notes || undefined,
      });
    };

    try {
      const baseCode = code.trim().toUpperCase() || `${activeProfile.skuPrefix}-${Date.now().toString().slice(-4)}`;
      if (editing) {
        if (!onUpdateMaterial) return;
        const res = await onUpdateMaterial({
          ...editing,
          code: baseCode,
          nameAr: finalNameAr,
          nameFr: nameFr.trim() || finalNameAr,
          category: categoryId || "MATERIAL",
          unit: unit || activeProfile.defaultUnit,
          minStock: Number(minStock) || 0,
          color: buildColorSummaryText(selectedColorCodes, colors, isAr) || editing.color || undefined,
          warehouseId: warehouseId || "",
          supplierId: supplierId || "",
          location: location.trim() || "RACK-A1",
          description: buildDescription(selectedColorCodes),
        });
        if (res?.ok) onClose();
        else setErrorMsg(t("تعذر حفظ تعديلات المادة.", "Échec de mise à jour."));
      } else if (splitByColor && selectedColorCodes.length > 1) {
        const createdIds: string[] = [];
        let okCount = 0;
        for (const cc of selectedColorCodes) {
          const cObj = colors.find((c) => c.code === cc);
          const colorName = cObj ? (isAr ? cObj.nameAr : cObj.nameFr) : cc;
          const res = await onCreateMaterial({
            code: `${baseCode}-${cc}`.slice(0, 64),
            nameAr: `${finalNameAr} — ${colorName}`,
            nameFr: `${nameFr.trim() || finalNameAr} — ${cObj?.nameFr || cc}`,
            category: categoryId || "MATERIAL",
            unit: unit || activeProfile.defaultUnit,
            stock: Number(stock) || 0,
            minStock: Number(minStock) || 0,
            cost: Number(cost) || 0,
            color: colorName.slice(0, 64),
            supplierId: supplierId || "",
            warehouseId: warehouseId || "",
            lotReference: lotReference.trim() || undefined,
            location: location.trim() || "RACK-A1",
            description: buildDescription([cc]),
          });
          if (res?.ok) {
            okCount += 1;
            const newId = res?.data?.result?.id;
            if (typeof newId === "string" && newId) createdIds.push(newId);
          }
        }
        if (okCount > 0) {
          if (createdIds.length > 0 && onCreatedIds) onCreatedIds(createdIds);
          onClose();
        } else {
          setErrorMsg(t("تعذر إنشاء السجلات. تحقق من الكود.", "Impossible de créer les matières."));
        }
      } else {
        const res = await onCreateMaterial({
          code: baseCode,
          nameAr: finalNameAr,
          nameFr: nameFr.trim() || finalNameAr,
          category: categoryId || "MATERIAL",
          unit: unit || activeProfile.defaultUnit,
          stock: Number(stock) || 0,
          minStock: Number(minStock) || 0,
          cost: Number(cost) || 0,
          color: buildColorSummaryText(selectedColorCodes, colors, isAr) || undefined,
          supplierId: supplierId || "",
          warehouseId: warehouseId || "",
          lotReference: lotReference.trim() || undefined,
          location: location.trim() || "RACK-A1",
          description: buildDescription(selectedColorCodes),
        });
        if (res?.ok) {
          const newId = res?.data?.result?.id;
          if (typeof newId === "string" && newId && onCreatedIds) onCreatedIds([newId]);
          onClose();
        } else {
          setErrorMsg(t("تعذر حفظ المادة. قد يكون الكود مكرراً.", "Impossible de créer cette matière."));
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
      title={editing ? t(`تعديل المادة: ${editing.code}`, `Modifier : ${editing.code}`) : t("إضافة مادة جديدة للمخزون", "Nouvelle matière première")}
      subtitle={t("خصّص الأقمشة والإكسسوارات والجيلاتين والستراس والخيط والسناسل والدونتال", "Paramétrage dédié pour tissus, galons, strass, fils, chaînes et dentelle")}
      maxWidthClass="max-w-3xl"
    >
      <form dir={isAr ? "rtl" : "ltr"} onSubmit={handleSubmit} className="space-y-5 text-xs">
        {/* Step 1: Visual Category Profile Selector */}
        <div className="space-y-2.5">
          <div className="font-bold text-[var(--color-text)]">
            {t("1. اختر نوع المادة (تظهر خيارات مخصصة تلقائياً)", "1. Type de matière")}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MATERIAL_PROFILES.map((prof) => {
              const active = profileKey === prof.key;
              return (
                <button
                  key={prof.key}
                  type="button"
                  onClick={() => selectProfile(prof)}
                  className={`p-3 rounded-2xl border text-start transition-colors flex flex-col gap-1 min-h-[70px] ${
                    active
                      ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                      : "bg-[var(--color-background)] text-[var(--color-text)] border-[var(--v14-border)] hover:bg-[var(--afa-champagne-soft)]/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <LucideIcon name={PROFILE_ICONS[prof.key]} size={15} className={active ? "text-[#E4D0AE]" : "text-[var(--accent)]"} />
                    {active && <LucideIcon name="Check" size={14} className="text-[#E4D0AE]" />}
                  </div>
                  <div className="font-bold text-xs leading-tight">{isAr ? prof.ar : prof.fr}</div>
                  <div className={`text-[10px] leading-tight line-clamp-1 ${active ? "text-[#E4D0AE]/90" : "text-[var(--v14-ink-muted)]"}`}>
                    {isAr ? prof.hintAr : prof.hintFr}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Category & Basic Identity */}
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-4 space-y-3.5">
          <div className="font-bold text-[var(--color-text)]">
            {t("2. التعريف والفئة", "2. Identification & catégorie")}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <InlineCategoryField
                categories={state?.categories || []}
                domain="MATERIAL"
                value={categoryId}
                onChange={(id) => {
                  setCategoryId(id);
                  const found = matCategories.find((c) => c.id === id);
                  if (found) {
                    const detected = detectMaterialProfile(`${found.nameAr} ${found.nameFr} ${found.code}`);
                    if (detected !== "OTHER") setProfileKey(detected);
                  }
                }}
                lang={lang}
                t={t}
                labelAr="الفئة المحاسبية / المخزنية (قابلة للإضافة والتعديل)"
                labelFr="Catégorie stock (modifiable)"
                canManage={canManageCategories}
                onUpsertCategory={upsertCategory}
                onDeleteCategory={deleteCategory}
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">
                {profileKey === "FABRIC"
                  ? t("اسم القماش بالعربية *", "Nom du tissu AR *")
                  : t("اسم المادة بالعربية *", "Nom de la matière AR *")}
              </label>
              <input
                required
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder={profileKey === "FABRIC" ? t("مثال: كريب كوري فاخر", "Ex: Crêpe coréen") : t(`مثال: ${activeProfile.subTypes[0] || "اسم المادة"}`, activeProfile.ar)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{t("الاسم بالفرنسية (اختياري)", "Nom FR (optionnel)")}</label>
              <input
                value={nameFr}
                onChange={(e) => setNameFr(e.target.value)}
                placeholder={activeProfile.fr}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{t("كود المادة SKU (تلقائي إن تُرك فارغاً)", "Code SKU (auto si vide)")}</label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                dir="ltr"
                placeholder={`${activeProfile.skuPrefix}-001`}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{t("وحدة القياس", "Unité")}</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
              >
                {units.map((u) => (
                  <option key={u.code} value={u.code}>
                    {isAr ? u.nameAr : u.nameFr} ({u.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Step 3: Category-Specific Customizations */}
        <div className="rounded-2xl border border-[#B18B56]/45 bg-[var(--v14-pill-bg)]/45 p-4 space-y-4">
          <div className="font-bold text-[var(--accent)] flex items-center gap-1.5">
            <LucideIcon name={PROFILE_ICONS[profileKey]} size={15} />
            <span>{t(`3. تخصيصات ${activeProfile.ar}`, `3. Détails ${activeProfile.fr}`)}</span>
          </div>

          {/* Quick Sub-type Chips */}
          {activeProfile.subTypes.length > 0 && (
            <div className="space-y-1.5">
              <label className="block font-semibold text-[var(--color-text)]">
                {profileKey === "FABRIC"
                  ? t("اختر نوع القماش (أو اكتب اسماً مخصصاً):", "Type de tissu :")
                  : t("اختر النوع السريع:", "Sous-type rapide :")}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {activeProfile.subTypes.map((st) => {
                  const chosen = subType === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => applySubType(st)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                        chosen
                          ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                          : "bg-[var(--v14-card)] text-[var(--color-text)] border-[var(--v14-border)] hover:bg-[var(--afa-champagne-soft)]"
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dynamic Size / Width / Gauge + Pack / Finish */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeProfile.sizes && (
              <div>
                <label className="block font-semibold mb-1">
                  {profileKey === "FABRIC" || profileKey === "LACE" || profileKey === "GALON"
                    ? t("العرض (Width)", "Largeur / Laize")
                    : profileKey === "STRASS"
                      ? t("مقاس الستراس (SS)", "Taille SS")
                      : profileKey === "THREAD"
                        ? t("سمك الخيط / الرقم", "Épaisseur / Titre")
                        : t("الطول / المقاس", "Longueur")}
                </label>
                <div className="flex flex-wrap gap-1 mb-1.5">
                  {activeProfile.sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSpecSize(sz)}
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-semibold transition-colors ${
                        specSize === sz
                          ? "bg-[#E4D0AE] text-[#382B29] border-[#B18B56]"
                          : "bg-[var(--v14-card)] border-[var(--v14-border)]"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                <input
                  value={specSize}
                  onChange={(e) => setSpecSize(e.target.value)}
                  placeholder={activeProfile.sizes[0]}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] font-mono"
                />
              </div>
            )}

            {activeProfile.packTypes && (
              <div>
                <label className="block font-semibold mb-1">
                  {profileKey === "THREAD"
                    ? t("طول البكرة", "Longueur bobine")
                    : profileKey === "CHAINS"
                      ? t("خامة / طلاء السنسال", "Finition / Matière")
                      : t("نوع التعبئة", "Conditionnement")}
                </label>
                <select
                  value={packOrFinish}
                  onChange={(e) => setPackOrFinish(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)]"
                >
                  <option value="">{t("— اختياري —", "— Optionnel —")}</option>
                  {activeProfile.packTypes.map((pk) => (
                    <option key={pk} value={pk}>
                      {pk}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {profileKey === "FABRIC" && (
              <>
                <div>
                  <label className="block font-semibold mb-1">{t("وزن / ملمس القماش", "Grammage / Tombé")}</label>
                  <div className="flex flex-wrap gap-1.5">
                    {FABRIC_WEIGHTS.map((fw) => (
                      <button
                        key={fw.key}
                        type="button"
                        onClick={() => setFabricWeight(fabricWeight === fw.key ? "" : fw.key)}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold transition-colors ${
                          fabricWeight === fw.key
                            ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                            : "bg-[var(--v14-card)] border-[var(--v14-border)]"
                        }`}
                      >
                        {isAr ? fw.key : fw.fr}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">{t("عدد الأثواب / الرولات", "Nb de rouleaux")}</label>
                  <input
                    type="number"
                    min={0}
                    value={rollsCount}
                    onChange={(e) => setRollsCount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] font-mono tabular-nums"
                  />
                </div>
              </>
            )}

            {profileKey === "STRASS" && (
              <div>
                <label className="block font-semibold mb-1">{t("عدد الحبات في العلبة (اختياري)", "Pièces / paquet (opt.)")}</label>
                <input
                  type="number"
                  min={0}
                  value={piecesPerPack}
                  onChange={(e) => setPiecesPerPack(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="1440"
                  className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] font-mono tabular-nums"
                />
              </div>
            )}

            {profileKey === "THREAD" && (
              <div>
                <label className="block font-semibold mb-1">{t("رقم درجة المصنع (اختياري)", "Réf. nuance (opt.)")}</label>
                <input
                  value={factoryRef}
                  onChange={(e) => setFactoryRef(e.target.value)}
                  placeholder="DMC-321 / 804"
                  dir="ltr"
                  className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] font-mono"
                />
              </div>
            )}
          </div>

          {/* Multi-Color Swatch Picker */}
          <LuxuryColorPicker
            colors={colors}
            selectedCodes={selectedColorCodes}
            onChangeSelected={setSelectedColorCodes}
            onUpsertColor={canManageCategories ? upsertColor : undefined}
            lang={lang}
            t={t}
          />

          {/* Smart Split-by-Color option on creation */}
          {!editing && selectedColorCodes.length > 1 && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#B18B56]/40 bg-[#E4D0AE]/30 cursor-pointer">
              <input
                type="checkbox"
                checked={splitByColor}
                onChange={(e) => setSplitByColor(e.target.checked)}
                className="mt-0.5 accent-[#64283E] w-4 h-4 shrink-0"
              />
              <div className="space-y-0.5">
                <div className="font-bold text-[#382B29]">
                  {t(
                    `إنشاء ${selectedColorCodes.length} سجلات منفصلة (سجل مستقل لكل لون)`,
                    `Créer ${selectedColorCodes.length} fiches séparées (une par couleur)`
                  )}
                </div>
                <div className="text-[11px] text-[#6B5A56]">
                  {t(
                    "مفيد جداً لتتبع طول كل لون من القماش أو عدد بكرات كل لون بدقة في المخزون.",
                    "Idéal pour suivre le métrage exact de chaque coloris séparément."
                  )}
                </div>
              </div>
            </label>
          )}
        </div>

        {/* Step 4: Clearly Labelled Stock, Cost & Warehouse */}
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-4 space-y-3.5">
          <div className="font-bold text-[var(--color-text)]">
            {t("4. الكمية والتكلفة ومكان التخزين", "4. Stock, coût & emplacement")}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {!editing && (
              <div>
                <label className="block font-semibold mb-1">{isAr ? activeProfile.qtyLabelAr : activeProfile.qtyLabelFr}</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={stock}
                  onChange={(e) => setStock(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">{t("حد التنبيه بالنقص", "Seuil d'alerte")}</label>
              <input
                type="number"
                min={0}
                step="any"
                value={minStock}
                onChange={(e) => setMinStock(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
              />
            </div>

            {!editing && (
              <div>
                <label className="block font-semibold mb-1">{t(`تكلفة الـ (${unit}) بالدينار`, `Coût unitaire (${unit}) DZD`)}</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={cost}
                  onChange={(e) => setCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                />
              </div>
            )}

            {warehouses.length > 0 && (
              <div>
                <label className="block font-semibold mb-1">{t("المخزن / الورشة", "Entrepôt")}</label>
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

            <div>
              <label className="block font-semibold mb-1">{t("الموقع / الرف", "Emplacement / Rayon")}</label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                dir="ltr"
                placeholder="RACK-A1"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono"
              />
            </div>

            {!editing && (
              <div>
                <label className="block font-semibold mb-1">{t("مرجع الرول / الدفعة (Lot)", "Réf. lot / rouleau")}</label>
                <input
                  value={lotReference}
                  onChange={(e) => setLotReference(e.target.value)}
                  dir="ltr"
                  placeholder="LOT-2026-01"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono"
                />
              </div>
            )}

            {suppliers.length > 0 && (
              <div>
                <label className="block font-semibold mb-1">{t("المورد (اختياري)", "Fournisseur (opt.)")}</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
                >
                  <option value="">{t("— بدون تحديد —", "— Aucun —")}</option>
                  {suppliers.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold mb-1">{t("ملاحظات إضافية (اختياري)", "Notes (opt.)")}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("بلد المنشأ، تعليمات التخزين أو الغسيل...", "Origine, entretien...")}
              className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
            />
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-[var(--v14-alert)]/35 bg-[var(--v14-alert-soft)] px-4 py-2.5 text-[var(--v14-alert)] font-medium">
            {errorMsg}
          </div>
        )}

        {/* Footer with Live Valuation */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--v14-border)]">
          {!editing ? (
            <div className="text-xs">
              <span className="text-[var(--v14-ink-muted)]">{t("القيمة الافتتاحية:", "Valeur initiale :")} </span>
              <strong className="font-mono text-sm text-[var(--accent)] tabular-nums">
                {formatDZD(totalValuation, lang)}
              </strong>
            </div>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-[var(--v14-border)] font-semibold"
            >
              {t("إلغاء", "Annuler")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-6 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-50 text-[#F4EEE7] font-bold flex items-center gap-2 transition-colors"
            >
              <LucideIcon name="Check" size={16} />
              <span>
                {saving
                  ? t("جاري الحفظ...", "Enregistrement...")
                  : editing
                    ? t("حفظ التعديلات", "Mettre à jour")
                    : splitByColor && selectedColorCodes.length > 1
                      ? t(`حفظ (${selectedColorCodes.length} سجلات)`, `Créer (${selectedColorCodes.length})`)
                      : t("حفظ المادة", "Enregistrer")}
              </span>
            </button>
          </div>
        </div>
      </form>
    </AtelierModal>
  );
}
