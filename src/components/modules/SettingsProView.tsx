"use client";

import React, { useEffect, useState } from "react";
import { AuthUserSession, formatDZD, Language } from "@/context/AtelierStoreContext";
import {
  AtelierColor,
  AtelierSize,
  AtelierUnit,
  openPrintableBarcodeLabels,
  ProductionStage,
  WarehouseItem,
} from "@/lib/catalog";
import { LucideIcon, LucideIconName } from "@/components/icons/LucideIcons";
import { SingleLogoUploader } from "@/components/ui/MultiAngleImageUploader";
import { BarcodeSvg } from "@/components/ui/BarcodeSvg";
import { ProductQrThumb } from "@/components/ui/ProductQrCard";
import { buildPublicProductUrl, generateQrDataUrl } from "@/lib/qr";

type SettingsTab = "identity" | "colors" | "sizes" | "categories" | "stages" | "invoices" | "audit";

interface SettingsProProps {
  state: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
  syncStatus: string;
  authUser: AuthUserSession | null;
  onLogout: () => void;
  updateWorkshopSettings: (patch: Record<string, any>) => Promise<{ ok: boolean } | void>;
  upsertColor: (p: Record<string, any>) => Promise<{ ok: boolean } | void>;
  deleteColor: (id: string) => Promise<{ ok: boolean } | void>;
  upsertSize: (p: Record<string, any>) => Promise<{ ok: boolean } | void>;
  deleteSize: (id: string) => Promise<{ ok: boolean } | void>;
  upsertUnit: (p: Record<string, any>) => Promise<{ ok: boolean } | void>;
  deleteUnit: (id: string) => Promise<{ ok: boolean } | void>;
  upsertCategory: (p: Record<string, any>) => Promise<{ ok: boolean } | void>;
  deleteCategory: (id: string) => Promise<{ ok: boolean } | void>;
  upsertProductionStage: (p: Record<string, any>) => Promise<{ ok: boolean } | void>;
  deleteProductionStage: (id: string) => Promise<{ ok: boolean } | void>;
  upsertWarehouse: (p: Record<string, any>) => Promise<{ ok: boolean } | void>;
  deleteWarehouse: (id: string) => Promise<{ ok: boolean } | void>;
}

const TABS: Array<{ key: SettingsTab; icon: LucideIconName; ar: string; fr: string }> = [
  { key: "identity", icon: "Shirt", ar: "هوية الدار والشعار", fr: "Identité & Logo" },
  { key: "colors", icon: "Palette", ar: "ألوان الدار", fr: "Couleurs" },
  { key: "sizes", icon: "Ruler", ar: "المقاسات والمقاييس", fr: "Tailles & Grilles" },
  { key: "categories", icon: "Layers", ar: "الفئات والوحدات", fr: "Catégories & Unités" },
  { key: "stages", icon: "Factory", ar: "مراحل الإنتاج", fr: "Étapes Production" },
  { key: "invoices", icon: "Printer", ar: "الفواتير والباركود", fr: "Factures & Étiquettes" },
  { key: "audit", icon: "History", ar: "سجل التدقيق", fr: "Journal d'audit" },
];

export function SettingsProView({
  state,
  lang,
  t,
  syncStatus,
  authUser,
  onLogout,
  updateWorkshopSettings,
  upsertColor,
  deleteColor,
  upsertSize,
  deleteSize,
  upsertUnit,
  deleteUnit,
  upsertCategory,
  deleteCategory,
  upsertProductionStage,
  deleteProductionStage,
  upsertWarehouse,
  deleteWarehouse,
}: SettingsProProps) {
  const isAr = lang === "ar";
  const canManageSettings =
    !authUser ||
    authUser.accountType === "OWNER" ||
    authUser.roleCode === "OWNER_ADMIN" ||
    (authUser.permissions || []).includes("settings.manage");

  const [tab, setTab] = useState<SettingsTab>("identity");
  const [savedNotice, setSavedNotice] = useState(false);

  // Identity + Invoice settings state synced from store
  const [identity, setIdentity] = useState({
    workshopNameAr: state.workshop.nameAr || state.workshop.name || "",
    workshopNameFr: state.workshop.nameFr || state.workshop.name || "",
    addressAr: state.workshop.addressAr || state.workshop.address || "",
    addressFr: state.workshop.addressFr || state.workshop.address || "",
    phone: state.workshop.phone || "",
    logoUrl: state.workshop.logoUrl || "",
    taxIdNif: state.workshop.taxIdNif || state.workshop.taxId || "",
    taxIdNis: state.workshop.taxIdNis || "",
    rcNumber: state.workshop.rcNumber || "",
    taxIdAi: state.workshop.taxIdAi || "",
    invoicePrefix: state.workshop.invoicePrefix || "INV",
    nextInvoiceNumber: state.workshop.nextInvoiceNumber || 1,
    defaultPaymentTerms: state.workshop.defaultPaymentTerms || "IMMEDIATE",
    currencyDisplay: state.workshop.currencyDisplay || "DZD",
    invoiceFooterAr: state.workshop.invoiceFooterAr || "",
    invoiceFooterFr: state.workshop.invoiceFooterFr || "",
    defaultPrintFormat: (state.workshop.defaultPrintFormat || "a4") as "a4" | "thermal",
    thermalWidthMm: state.workshop.thermalWidthMm || 80,
    barcodeWidthMm: state.workshop.barcodeWidthMm || 50,
    barcodeHeightMm: state.workshop.barcodeHeightMm || 30,
    lowStockDefaultThreshold: state.workshop.lowStockDefaultThreshold || 5,
  });

  useEffect(() => {
    setIdentity({
      workshopNameAr: state.workshop.nameAr || state.workshop.name || "",
      workshopNameFr: state.workshop.nameFr || state.workshop.name || "",
      addressAr: state.workshop.addressAr || state.workshop.address || "",
      addressFr: state.workshop.addressFr || state.workshop.address || "",
      phone: state.workshop.phone || "",
      logoUrl: state.workshop.logoUrl || "",
      taxIdNif: state.workshop.taxIdNif || state.workshop.taxId || "",
      taxIdNis: state.workshop.taxIdNis || "",
      rcNumber: state.workshop.rcNumber || "",
      taxIdAi: state.workshop.taxIdAi || "",
      invoicePrefix: state.workshop.invoicePrefix || "INV",
      nextInvoiceNumber: state.workshop.nextInvoiceNumber || 1,
      defaultPaymentTerms: state.workshop.defaultPaymentTerms || "IMMEDIATE",
      currencyDisplay: state.workshop.currencyDisplay || "DZD",
      invoiceFooterAr: state.workshop.invoiceFooterAr || "",
      invoiceFooterFr: state.workshop.invoiceFooterFr || "",
      defaultPrintFormat: (state.workshop.defaultPrintFormat || "a4") as "a4" | "thermal",
      thermalWidthMm: state.workshop.thermalWidthMm || 80,
      barcodeWidthMm: state.workshop.barcodeWidthMm || 50,
      barcodeHeightMm: state.workshop.barcodeHeightMm || 30,
      lowStockDefaultThreshold: state.workshop.lowStockDefaultThreshold || 5,
    });
  }, [state.workshop]);

  // Sub-forms
  const [colorForm, setColorForm] = useState({ id: "", code: "", nameAr: "", nameFr: "", hexCode: "#64283E", sortOrder: 1, isActive: true });
  const [sizeForm, setSizeForm] = useState({ id: "", scaleName: "LETTER", code: "", labelAr: "", labelFr: "", sortOrder: 1, isActive: true });
  const [unitForm, setUnitForm] = useState({ id: "", code: "", nameAr: "", nameFr: "", precision: 2, isActive: true });
  const [catForm, setCatForm] = useState({ id: "", code: "", domain: "MODEL", nameAr: "", nameFr: "" });
  const [stageForm, setStageForm] = useState({ id: "", code: "", nameAr: "", nameFr: "", colorHex: "#64283E", sortOrder: 1, isQcGate: false, isActive: true });
  const [whForm, setWhForm] = useState({ id: "", code: "", nameAr: "", nameFr: "", locationAddress: "", isDefault: false });

  const isUsingFallbackCatalog =
    (state.colors || []).some((c: AtelierColor) => c.id.startsWith("default-")) ||
    (state.sizes || []).some((s: AtelierSize) => s.id.startsWith("default-"));

  const saveWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateWorkshopSettings({
      ...identity,
      nextInvoiceNumber: Number(identity.nextInvoiceNumber) || 1,
      thermalWidthMm: Number(identity.thermalWidthMm) || 80,
      barcodeWidthMm: Number(identity.barcodeWidthMm) || 50,
      barcodeHeightMm: Number(identity.barcodeHeightMm) || 30,
      lowStockDefaultThreshold: Number(identity.lowStockDefaultThreshold) || 0,
    });
    if (res?.ok) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    }
  };

  if (!canManageSettings) {
    return (
      <div
        className="rounded-2xl border p-8 text-center space-y-2"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <LucideIcon name="ShieldCheck" size={28} className="mx-auto opacity-60" />
        <h2 className="text-sm font-bold">{t("الوصول مقيّد بصلاحية settings.manage", "Accès réservé (settings.manage)")}</h2>
        <p className="text-xs opacity-70">
          {t("تواصل مع مالكة الدار لتعديل إعدادات النظام.", "Contactez la direction pour modifier les paramètres.")}
        </p>
      </div>
    );
  }

  const sizeGroups: Record<string, AtelierSize[]> = {};
  for (const s of (state.sizes || []) as AtelierSize[]) {
    sizeGroups[s.scaleName] = sizeGroups[s.scaleName] || [];
    sizeGroups[s.scaleName].push(s);
  }

  const reorderStage = async (stage: ProductionStage, delta: -1 | 1) => {
    const stages: ProductionStage[] = [...(state.productionStages || [])].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = stages.findIndex((s) => s.id === stage.id);
    const swapIdx = idx + delta;
    if (idx < 0 || swapIdx < 0 || swapIdx >= stages.length) return;
    const other = stages[swapIdx];
    await upsertProductionStage({
      id: stage.id,
      code: stage.code,
      nameAr: stage.nameAr,
      nameFr: stage.nameFr,
      colorHex: stage.colorHex,
      isQcGate: stage.isQcGate,
      isActive: stage.isActive,
      sortOrder: other.sortOrder,
    });
    await upsertProductionStage({
      id: other.id,
      code: other.code,
      nameAr: other.nameAr,
      nameFr: other.nameFr,
      colorHex: other.colorHex,
      isQcGate: other.isQcGate,
      isActive: other.isActive,
      sortOrder: stage.sortOrder,
    });
  };

  const reorderSize = async (size: AtelierSize, delta: -1 | 1) => {
    const sameScale = (sizeGroups[size.scaleName] || []).sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sameScale.findIndex((s) => s.id === size.id);
    const swapIdx = idx + delta;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sameScale.length) return;
    const other = sameScale[swapIdx];
    await upsertSize({ ...size, sortOrder: other.sortOrder });
    await upsertSize({ ...other, sortOrder: size.sortOrder });
  };

  return (
    <div className="space-y-5">
      {isUsingFallbackCatalog && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <LucideIcon name="AlertTriangle" size={15} className="shrink-0" />
          <span>
            {t(
              "تُعرض حالياً القيم الافتراضية. طبّق ملف الهجرة 20261223000000_catalog_settings_and_variants.sql في Supabase لتفعيل حفظ الألوان والمقاسات والمراحل المخصّصة.",
              "Valeurs par défaut affichées. Appliquez la migration 20261223000000_catalog_settings_and_variants.sql dans Supabase pour persister les attributs personnalisés."
            )}
          </span>
        </div>
      )}

      {/* Horizontal Scrollable Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className="shrink-0 min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors"
              style={{
                borderColor: active ? "var(--accent)" : "var(--border)",
                backgroundColor: active ? "var(--accent-soft)" : "var(--surface)",
                color: active ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              <LucideIcon name={item.icon} size={14} />
              <span>{isAr ? item.ar : item.fr}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: House Identity & Branding + Warehouses */}
      {tab === "identity" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 text-xs">
          <form
            onSubmit={saveWorkshop}
            className="xl:col-span-2 rounded-2xl border p-5 space-y-4"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">{t("هوية الدار والبيانات الجبائية", "Identité & Informations Fiscales")}</h2>
              {savedNotice && <span className="text-emerald-600 font-semibold">{t("تم الحفظ ✓", "Enregistré ✓")}</span>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">{t("اسم الدار (عربي)", "Nom Maison (AR)")}</label>
                <input value={identity.workshopNameAr} onChange={(e) => setIdentity({ ...identity, workshopNameAr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("اسم الدار (فرنسي)", "Nom Maison (FR)")}</label>
                <input value={identity.workshopNameFr} onChange={(e) => setIdentity({ ...identity, workshopNameFr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("العنوان (عربي)", "Adresse (AR)")}</label>
                <input value={identity.addressAr} onChange={(e) => setIdentity({ ...identity, addressAr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("العنوان (فرنسي)", "Adresse (FR)")}</label>
                <input value={identity.addressFr} onChange={(e) => setIdentity({ ...identity, addressFr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("الهاتف", "Téléphone")}</label>
                <input value={identity.phone} onChange={(e) => setIdentity({ ...identity, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("الرقم الجبائي NIF", "NIF")}</label>
                <input value={identity.taxIdNif} onChange={(e) => setIdentity({ ...identity, taxIdNif: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("السجل التجاري RC", "Registre RC")}</label>
                <input value={identity.rcNumber} onChange={(e) => setIdentity({ ...identity, rcNumber: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("رقم التعريف الإحصائي NIS", "NIS")}</label>
                <input value={identity.taxIdNis} onChange={(e) => setIdentity({ ...identity, taxIdNis: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("المادة الضريبية AI", "Article d'imposition (AI)")}</label>
                <input value={identity.taxIdAi} onChange={(e) => setIdentity({ ...identity, taxIdAi: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("حد تنبيه المخزون الافتراضي", "Seuil alerte stock défaut")}</label>
                <input type="number" min={0} value={identity.lowStockDefaultThreshold} onChange={(e) => setIdentity({ ...identity, lowStockDefaultThreshold: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
              </div>
            </div>

            <SingleLogoUploader value={identity.logoUrl} onChange={(url) => setIdentity({ ...identity, logoUrl: url })} lang={lang} />

            <button type="submit" className="min-h-[40px] px-5 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>
              {t("حفظ هوية الدار", "Enregistrer l'identité")}
            </button>
          </form>

          <div className="space-y-5">
            {/* Connection Box */}
            <div className="rounded-2xl border p-5 space-y-3" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
              <h3 className="text-sm font-bold">{t("حالة الاتصال والحساب", "Statut Supabase & Session")}</h3>
              <div className="flex justify-between py-1.5 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                <span>{t("المزامنة", "Sync")}</span>
                <strong className="font-mono" style={{ color: "var(--accent)" }}>{syncStatus}</strong>
              </div>
              <div className="flex justify-between py-1.5 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                <span>{t("المستخدم", "Utilisateur")}</span>
                <strong className="truncate max-w-[160px]">{authUser?.fullName || "-"}</strong>
              </div>
              <button type="button" onClick={onLogout} className="w-full min-h-[40px] rounded-xl border border-red-500/35 text-red-600 dark:text-red-400 font-bold hover:bg-red-500/10">
                {t("تسجيل الخروج الآمن", "Se déconnecter")}
              </button>
            </div>

            {/* Warehouses Box */}
            <div className="rounded-2xl border p-5 space-y-3" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <LucideIcon name="Warehouse" size={15} />
                <span>{t("المخازن والمستودعات", "Entrepôts")}</span>
              </h3>
              <div className="space-y-1.5">
                {((state.warehouses || []) as WarehouseItem[]).map((w) => (
                  <div key={w.id} className="p-2.5 rounded-xl border flex items-center justify-between gap-2" style={{ borderColor: "var(--border)" }}>
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{isAr ? w.nameAr : w.nameFr}</div>
                      <div className="font-mono text-[10px] opacity-70">{w.code} {w.isDefault ? "• DEFAULT" : ""}</div>
                    </div>
                    <button type="button" onClick={() => deleteWarehouse(w.id)} className="text-red-500 p-1" aria-label="Delete warehouse">
                      <LucideIcon name="Trash2" size={13} />
                    </button>
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!whForm.code.trim() || !whForm.nameAr.trim()) return;
                  const res = await upsertWarehouse({ ...whForm, id: whForm.id || undefined, nameFr: whForm.nameFr || whForm.nameAr });
                  if (res?.ok) setWhForm({ id: "", code: "", nameAr: "", nameFr: "", locationAddress: "", isDefault: false });
                }}
                className="space-y-2 pt-2 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="CODE" value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value })} className="px-2.5 py-1.5 rounded-lg border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
                  <input required placeholder={t("الاسم بالعربية", "Nom AR")} value={whForm.nameAr} onChange={(e) => setWhForm({ ...whForm, nameAr: e.target.value })} className="px-2.5 py-1.5 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }} />
                </div>
                <input placeholder={t("الموقع / العنوان", "Adresse")} value={whForm.locationAddress} onChange={(e) => setWhForm({ ...whForm, locationAddress: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border bg-transparent" style={{ borderColor: "var(--border)" }} />
                <button type="submit" className="w-full py-1.5 rounded-lg text-white font-semibold" style={{ backgroundColor: "var(--accent)" }}>
                  + {t("إضافة مخزن", "Ajouter entrepôt")}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Colors Library */}
      {tab === "colors" && (
        <div className="rounded-2xl border p-5 space-y-5 text-xs" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!colorForm.code.trim() || !colorForm.nameAr.trim()) return;
              const res = await upsertColor({
                ...colorForm,
                id: colorForm.id && !colorForm.id.startsWith("default-") ? colorForm.id : undefined,
                nameFr: colorForm.nameFr || colorForm.nameAr,
              });
              if (res?.ok) setColorForm({ id: "", code: "", nameAr: "", nameFr: "", hexCode: "#64283E", sortOrder: (state.colors || []).length + 1, isActive: true });
            }}
            className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block mb-1 font-semibold">{t("الكود", "Code")}</label>
              <input required placeholder="BLK" value={colorForm.code} onChange={(e) => setColorForm({ ...colorForm, code: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("الاسم (عربي)", "Nom AR")}</label>
              <input required value={colorForm.nameAr} onChange={(e) => setColorForm({ ...colorForm, nameAr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("الاسم (فرنسي)", "Nom FR")}</label>
              <input value={colorForm.nameFr} onChange={(e) => setColorForm({ ...colorForm, nameFr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">HEX</label>
              <div className="flex gap-1.5 items-center">
                <input type="color" value={colorForm.hexCode} onChange={(e) => setColorForm({ ...colorForm, hexCode: e.target.value })} className="h-9 w-10 rounded-lg border cursor-pointer" style={{ borderColor: "var(--border)" }} />
                <input value={colorForm.hexCode} onChange={(e) => setColorForm({ ...colorForm, hexCode: e.target.value })} className="w-full px-2 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
            </div>
            <label className="flex items-center gap-2 h-9 px-2 cursor-pointer">
              <input type="checkbox" checked={colorForm.isActive} onChange={(e) => setColorForm({ ...colorForm, isActive: e.target.checked })} className="accent-[#64283E]" />
              <span>{t("نشط", "Actif")}</span>
            </label>
            <button type="submit" className="min-h-[38px] px-4 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>
              {colorForm.id ? t("تحديث", "Mettre à jour") : t("إضافة لون", "Ajouter")}
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {((state.colors || []) as AtelierColor[]).map((c) => (
              <div key={c.id} className="p-3 rounded-xl border flex items-center justify-between gap-2" style={{ borderColor: "var(--border)" }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl border border-black/15 shrink-0" style={{ backgroundColor: c.hexCode }} />
                  <div className="min-w-0">
                    <div className="font-bold truncate">{isAr ? c.nameAr : c.nameFr}</div>
                    <div className="font-mono text-[10px] opacity-70">{c.code} • {c.hexCode} {!c.isActive ? "• OFF" : ""}</div>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button type="button" onClick={() => setColorForm(c)} className="p-1.5 rounded-lg border" style={{ borderColor: "var(--border)" }} aria-label="Edit color">
                    <LucideIcon name="Pencil" size={13} />
                  </button>
                  {!c.id.startsWith("default-") && (
                    <button type="button" onClick={() => deleteColor(c.id)} className="p-1.5 rounded-lg border border-red-500/30 text-red-500" aria-label="Delete color">
                      <LucideIcon name="Trash2" size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Sizes & Scales */}
      {tab === "sizes" && (
        <div className="rounded-2xl border p-5 space-y-5 text-xs" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!sizeForm.code.trim()) return;
              const res = await upsertSize({
                ...sizeForm,
                id: sizeForm.id && !sizeForm.id.startsWith("default-") ? sizeForm.id : undefined,
                labelAr: sizeForm.labelAr || sizeForm.code,
                labelFr: sizeForm.labelFr || sizeForm.code,
                sortOrder: Number(sizeForm.sortOrder) || (state.sizes || []).length + 1,
              });
              if (res?.ok) setSizeForm({ id: "", scaleName: "LETTER", code: "", labelAr: "", labelFr: "", sortOrder: 1, isActive: true });
            }}
            className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block mb-1 font-semibold">{t("المقياس", "Grille")}</label>
              <input required placeholder="LETTER" value={sizeForm.scaleName} onChange={(e) => setSizeForm({ ...sizeForm, scaleName: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("الكود", "Code")}</label>
              <input required placeholder="XL" value={sizeForm.code} onChange={(e) => setSizeForm({ ...sizeForm, code: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("التسمية (عربي)", "Label AR")}</label>
              <input value={sizeForm.labelAr} onChange={(e) => setSizeForm({ ...sizeForm, labelAr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("التسمية (فرنسي)", "Label FR")}</label>
              <input value={sizeForm.labelFr} onChange={(e) => setSizeForm({ ...sizeForm, labelFr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("الترتيب", "Ordre")}</label>
              <input type="number" min={0} value={sizeForm.sortOrder} onChange={(e) => setSizeForm({ ...sizeForm, sortOrder: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <button type="submit" className="min-h-[38px] px-4 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>
              {sizeForm.id ? t("تحديث", "Mettre à jour") : t("إضافة مقاس", "Ajouter")}
            </button>
          </form>

          <div className="space-y-4">
            {Object.entries(sizeGroups).map(([scale, list]) => (
              <div key={scale} className="space-y-2">
                <h3 className="font-mono font-bold text-[11px]" style={{ color: "var(--accent)" }}>{scale}</h3>
                <div className="flex flex-wrap gap-2">
                  {list.sort((a, b) => a.sortOrder - b.sortOrder).map((s) => (
                    <div key={s.id} className="px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}>
                      <span className="font-mono font-bold">{isAr ? s.labelAr : s.labelFr}</span>
                      {!s.id.startsWith("default-") && (
                        <>
                          <button type="button" onClick={() => reorderSize(s, -1)} className="opacity-70 hover:opacity-100" aria-label="Move up"><LucideIcon name="ArrowUp" size={12} /></button>
                          <button type="button" onClick={() => reorderSize(s, 1)} className="opacity-70 hover:opacity-100" aria-label="Move down"><LucideIcon name="ArrowDown" size={12} /></button>
                          <button type="button" onClick={() => setSizeForm(s)} className="opacity-70 hover:opacity-100" aria-label="Edit size"><LucideIcon name="Pencil" size={12} /></button>
                          <button type="button" onClick={() => deleteSize(s.id)} className="text-red-500" aria-label="Delete size"><LucideIcon name="Trash2" size={12} /></button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Categories & Units */}
      {tab === "categories" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="rounded-2xl border p-5 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <h2 className="text-sm font-bold">{t("الفئات (مواد / موديلات / مصاريف)", "Catégories")}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!catForm.code.trim() || !catForm.nameAr.trim()) return;
                const res = await upsertCategory({ ...catForm, id: catForm.id || undefined, nameFr: catForm.nameFr || catForm.nameAr });
                if (res?.ok) setCatForm({ id: "", code: "", domain: "MODEL", nameAr: "", nameFr: "" });
              }}
              className="grid grid-cols-2 gap-2"
            >
              <input required placeholder="CODE" value={catForm.code} onChange={(e) => setCatForm({ ...catForm, code: e.target.value.toUpperCase() })} className="px-2.5 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              <select value={catForm.domain} onChange={(e) => setCatForm({ ...catForm, domain: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
                <option value="MATERIAL">MATERIAL</option>
                <option value="MODEL">MODEL</option>
                <option value="EXPENSE">EXPENSE</option>
              </select>
              <input required placeholder={t("الاسم (عربي)", "Nom AR")} value={catForm.nameAr} onChange={(e) => setCatForm({ ...catForm, nameAr: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              <input placeholder={t("الاسم (فرنسي)", "Nom FR")} value={catForm.nameFr} onChange={(e) => setCatForm({ ...catForm, nameFr: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              <button type="submit" className="col-span-2 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>
                {catForm.id ? t("تحديث الفئة", "Mettre à jour") : t("إضافة فئة", "Ajouter catégorie")}
              </button>
            </form>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(state.categories || []).map((c: any) => (
                <div key={c.id} className="p-2.5 rounded-xl border flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
                  <div>
                    <span className="font-semibold">{isAr ? c.nameAr : c.nameFr}</span>
                    <span className="ms-2 font-mono text-[10px] opacity-65">{c.domain} • {c.code}</span>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => setCatForm(c)} className="p-1" aria-label="Edit"><LucideIcon name="Pencil" size={13} /></button>
                    <button type="button" onClick={() => deleteCategory(c.id)} className="p-1 text-red-500" aria-label="Delete"><LucideIcon name="Trash2" size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border p-5 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <h2 className="text-sm font-bold">{t("وحدات القياس", "Unités de mesure")}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!unitForm.code.trim() || !unitForm.nameAr.trim()) return;
                const res = await upsertUnit({
                  ...unitForm,
                  id: unitForm.id && !unitForm.id.startsWith("default-") ? unitForm.id : undefined,
                  nameFr: unitForm.nameFr || unitForm.nameAr,
                  precision: Number(unitForm.precision) || 0,
                });
                if (res?.ok) setUnitForm({ id: "", code: "", nameAr: "", nameFr: "", precision: 2, isActive: true });
              }}
              className="grid grid-cols-2 gap-2"
            >
              <input required placeholder="CODE (ex: m, pcs)" value={unitForm.code} onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value.toLowerCase() })} className="px-2.5 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              <input type="number" min={0} max={4} placeholder={t("الدقة العشرية", "Précision")} value={unitForm.precision} onChange={(e) => setUnitForm({ ...unitForm, precision: Number(e.target.value) })} className="px-2.5 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              <input required placeholder={t("الاسم (عربي)", "Nom AR")} value={unitForm.nameAr} onChange={(e) => setUnitForm({ ...unitForm, nameAr: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              <input placeholder={t("الاسم (فرنسي)", "Nom FR")} value={unitForm.nameFr} onChange={(e) => setUnitForm({ ...unitForm, nameFr: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
              <button type="submit" className="col-span-2 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>
                {unitForm.id ? t("تحديث الوحدة", "Mettre à jour") : t("إضافة وحدة", "Ajouter unité")}
              </button>
            </form>
            <div className="space-y-1.5">
              {((state.units || []) as AtelierUnit[]).map((u) => (
                <div key={u.id} className="p-2.5 rounded-xl border flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
                  <div>
                    <span className="font-semibold">{isAr ? u.nameAr : u.nameFr}</span>
                    <span className="ms-2 font-mono text-[10px] opacity-65">{u.code} • dec:{u.precision}</span>
                  </div>
                  {!u.id.startsWith("default-") && (
                    <div className="flex gap-1">
                      <button type="button" onClick={() => setUnitForm(u)} className="p-1" aria-label="Edit"><LucideIcon name="Pencil" size={13} /></button>
                      <button type="button" onClick={() => deleteUnit(u.id)} className="p-1 text-red-500" aria-label="Delete"><LucideIcon name="Trash2" size={13} /></button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Production Stages */}
      {tab === "stages" && (
        <div className="rounded-2xl border p-5 space-y-5 text-xs" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!stageForm.code.trim() || !stageForm.nameAr.trim()) return;
              const res = await upsertProductionStage({
                ...stageForm,
                id: stageForm.id && !stageForm.id.startsWith("default-") ? stageForm.id : undefined,
                nameFr: stageForm.nameFr || stageForm.nameAr,
                sortOrder: Number(stageForm.sortOrder) || (state.productionStages || []).length + 1,
              });
              if (res?.ok) setStageForm({ id: "", code: "", nameAr: "", nameFr: "", colorHex: "#64283E", sortOrder: (state.productionStages || []).length + 1, isQcGate: false, isActive: true });
            }}
            className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block mb-1 font-semibold">{t("الكود", "Code")}</label>
              <input required placeholder="CUTTING" value={stageForm.code} onChange={(e) => setStageForm({ ...stageForm, code: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("الاسم (عربي)", "Nom AR")}</label>
              <input required value={stageForm.nameAr} onChange={(e) => setStageForm({ ...stageForm, nameAr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("الاسم (فرنسي)", "Nom FR")}</label>
              <input value={stageForm.nameFr} onChange={(e) => setStageForm({ ...stageForm, nameFr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("لون المرحلة", "Couleur")}</label>
              <input type="color" value={stageForm.colorHex} onChange={(e) => setStageForm({ ...stageForm, colorHex: e.target.value })} className="h-9 w-full rounded-xl border cursor-pointer" style={{ borderColor: "var(--border)" }} />
            </div>
            <label className="flex items-center gap-2 h-9 px-2 cursor-pointer">
              <input type="checkbox" checked={stageForm.isQcGate} onChange={(e) => setStageForm({ ...stageForm, isQcGate: e.target.checked })} className="accent-[#64283E]" />
              <span>{t("بوابة جودة QC", "Porte QC")}</span>
            </label>
            <button type="submit" className="min-h-[38px] px-4 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>
              {stageForm.id ? t("تحديث", "Mettre à jour") : t("إضافة مرحلة", "Ajouter")}
            </button>
          </form>

          <div className="space-y-2">
            {((state.productionStages || []) as ProductionStage[])
              .slice()
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((st, idx) => (
                <div key={st.id} className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2" style={{ borderColor: "var(--border)" }}>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] opacity-60 w-5 text-center">{idx + 1}</span>
                    <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: st.colorHex }} />
                    <div>
                      <div className="font-bold flex items-center gap-2">
                        <span>{isAr ? st.nameAr : st.nameFr}</span>
                        {st.isQcGate && (
                          <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 text-[10px] font-mono">
                            QC GATE
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] opacity-65">{st.code}</div>
                    </div>
                  </div>
                  {!st.id.startsWith("default-") && (
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => reorderStage(st, -1)} className="p-1.5 rounded-lg border" style={{ borderColor: "var(--border)" }} aria-label="Move stage up"><LucideIcon name="ArrowUp" size={13} /></button>
                      <button type="button" onClick={() => reorderStage(st, 1)} className="p-1.5 rounded-lg border" style={{ borderColor: "var(--border)" }} aria-label="Move stage down"><LucideIcon name="ArrowDown" size={13} /></button>
                      <button type="button" onClick={() => setStageForm(st)} className="p-1.5 rounded-lg border" style={{ borderColor: "var(--border)" }} aria-label="Edit stage"><LucideIcon name="Pencil" size={13} /></button>
                      <button type="button" onClick={() => deleteProductionStage(st.id)} className="p-1.5 rounded-lg border border-red-500/30 text-red-500" aria-label="Delete stage"><LucideIcon name="Trash2" size={13} /></button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Tab 6: Invoices & Barcode Labels with Live Preview */}
      {tab === "invoices" && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 text-xs">
          <form
            onSubmit={saveWorkshop}
            className="rounded-2xl border p-5 space-y-4"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          >
            <h2 className="text-sm font-bold">{t("إعدادات الفواتير والطباعة والباركود", "Facturation, Impression & Étiquettes")}</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">{t("بادئة رقم الفاتورة", "Préfixe facture")}</label>
                <input value={identity.invoicePrefix} onChange={(e) => setIdentity({ ...identity, invoicePrefix: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("الرقم التالي", "Prochain N°")}</label>
                <input type="number" min={1} value={identity.nextInvoiceNumber} onChange={(e) => setIdentity({ ...identity, nextInvoiceNumber: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("شروط الدفع الافتراضية", "Conditions paiement")}</label>
                <select value={identity.defaultPaymentTerms} onChange={(e) => setIdentity({ ...identity, defaultPaymentTerms: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
                  <option value="IMMEDIATE">{t("فوري", "Immédiat")}</option>
                  <option value="NET_7">NET 7</option>
                  <option value="NET_15">NET 15</option>
                  <option value="NET_30">NET 30</option>
                  <option value="COD">COD</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("العملة المعروضة", "Devise")}</label>
                <input value={identity.currencyDisplay} onChange={(e) => setIdentity({ ...identity, currencyDisplay: e.target.value })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("قالب الطباعة الافتراضي", "Format impression")}</label>
                <select value={identity.defaultPrintFormat} onChange={(e) => setIdentity({ ...identity, defaultPrintFormat: e.target.value as "a4" | "thermal" })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
                  <option value="a4">A4 Couture</option>
                  <option value="thermal">{t("حراري (Ticket 80mm)", "Thermique")}</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("عرض الورق الحراري (mm)", "Largeur thermique (mm)")}</label>
                <input type="number" min={50} max={110} value={identity.thermalWidthMm} onChange={(e) => setIdentity({ ...identity, thermalWidthMm: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("عرض ملصق الباركود (mm)", "Largeur étiquette (mm)")}</label>
                <input type="number" min={30} max={120} value={identity.barcodeWidthMm} onChange={(e) => setIdentity({ ...identity, barcodeWidthMm: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t("ارتفاع ملصق الباركود (mm)", "Hauteur étiquette (mm)")}</label>
                <input type="number" min={20} max={100} value={identity.barcodeHeightMm} onChange={(e) => setIdentity({ ...identity, barcodeHeightMm: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("تذييل الفاتورة (عربي)", "Pied de page facture (AR)")}</label>
              <textarea rows={2} value={identity.invoiceFooterAr} onChange={(e) => setIdentity({ ...identity, invoiceFooterAr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("تذييل الفاتورة (فرنسي)", "Pied de page facture (FR)")}</label>
              <textarea rows={2} value={identity.invoiceFooterFr} onChange={(e) => setIdentity({ ...identity, invoiceFooterFr: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <button type="submit" className="min-h-[40px] px-5 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>
              {savedNotice ? t("تم الحفظ ✓", "Enregistré ✓") : t("حفظ إعدادات الفواتير والملصقات", "Enregistrer")}
            </button>
          </form>

          {/* Live Previews */}
          <div className="space-y-5">
            {/* Invoice Header/Footer Preview */}
            <div className="rounded-2xl border p-5 space-y-4 bg-[#FFFDFB] text-[#382B29]" style={{ borderColor: "var(--border)" }}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B5A56]">
                {t(`معاينة حية للفاتورة (${identity.defaultPrintFormat.toUpperCase()})`, `Aperçu Facture (${identity.defaultPrintFormat.toUpperCase()})`)}
              </div>
              <div className={`${identity.defaultPrintFormat === "thermal" ? "max-w-[260px] mx-auto" : ""} border border-dashed border-[#C5B2A7] rounded-xl p-4 space-y-3`}>
                <div className="flex items-start justify-between gap-2 border-b-2 border-[#64283E] pb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#64283E] p-1 flex items-center justify-center shrink-0">
                      <img
                        src={state.workshop.logoUrl || "/assets/logo_af_crest.webp"}
                        alt="Logo"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{identity.workshopNameAr || identity.workshopNameFr}</div>
                      <div className="text-[9px] uppercase tracking-wider text-[#64283E] truncate">{identity.workshopNameFr}</div>
                      <div className="text-[10px] text-[#6B5A56] truncate">{isAr ? identity.addressAr : identity.addressFr}</div>
                      {identity.phone && <div className="text-[10px] font-mono text-[#6B5A56]">{identity.phone}</div>}
                    </div>
                  </div>
                  <div className="text-end font-mono text-[10px] shrink-0">
                    <div className="font-bold text-[#64283E]">
                      {identity.invoicePrefix}-{new Date().getFullYear()}-{String(identity.nextInvoiceNumber).padStart(4, "0")}
                    </div>
                    <div>{identity.currencyDisplay}</div>
                  </div>
                </div>
                <div className="text-[10px] text-[#6B5A56] flex flex-wrap gap-x-3 gap-y-0.5 font-mono">
                  {identity.taxIdNif && <span>NIF: {identity.taxIdNif}</span>}
                  {identity.rcNumber && <span>RC: {identity.rcNumber}</span>}
                  {identity.taxIdAi && <span>AI: {identity.taxIdAi}</span>}
                </div>
                <div className="py-2 border-y border-[#C5B2A7]/40 text-[10px] flex justify-between">
                  <span>{t("عباية كوتور — أسود / M", "Abaya Couture — Noir / M")}</span>
                  <strong className="font-mono">{formatDZD(55000, lang)}</strong>
                </div>
                <div className="text-center text-[10px] text-[#6B5A56]">
                  {isAr ? identity.invoiceFooterAr : identity.invoiceFooterFr}
                </div>
              </div>
            </div>

            {/* Garment Barcode Tag Preview */}
            <div className="rounded-2xl border p-5 space-y-3" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
              <div className="flex items-center justify-between">
                <span className="font-bold">{t("معاينة ملصق الباركود للملابس", "Aperçu étiquette vêtement")}</span>
                <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                  {identity.barcodeWidthMm}×{identity.barcodeHeightMm} mm
                </span>
              </div>
              <div className="flex justify-center py-2">
                <div className="w-60 border border-dashed border-[#B18B56]/70 rounded-xl p-3 bg-[#FFFDFB] text-[#382B29] text-center space-y-1.5">
                  <div className="flex justify-center"><ProductQrThumb code="ABY-001-BLK-M" size={46} /></div>
                  <div className="text-[9px] uppercase tracking-widest text-[#666]">{identity.workshopNameFr}</div>
                  <div className="text-xs font-bold">{t("عباية ملكية كوتور", "Abaya Royale Couture")}</div>
                  <div className="text-[10px] text-[#444]">{t("أسود ملكي / M", "Noir Royal / M")}</div>
                  <div className="flex justify-center py-1">
                    <BarcodeSvg value="2001234567893" height={34} />
                  </div>
                  <div className="font-mono text-[9px] tracking-widest">2001234567893</div>
                  <div className="flex justify-between font-mono text-[10px] border-t border-[#C5B2A7]/60 pt-1">
                    <span>ABY-001-BLK-M</span>
                    <strong>{formatDZD(55000, lang)}</strong>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const qrDataUrl = await generateQrDataUrl(buildPublicProductUrl("ABY-001"), { size: 180, margin: 1 });
                  await openPrintableBarcodeLabels({
                    houseName: isAr ? identity.workshopNameAr : identity.workshopNameFr,
                    widthMm: Number(identity.barcodeWidthMm) || 50,
                    heightMm: Math.max(35, Number(identity.barcodeHeightMm) || 35),
                    includeQr: true,
                    labels: [
                      {
                        title: isAr ? "عباية ملكية كوتور" : "Abaya Royale Couture",
                        sku: "ABY-001-BLK-M",
                        barcode: "2001234567893",
                        meta: isAr ? "أسود ملكي / M" : "Noir Royal / M",
                        price: formatDZD(55000, lang),
                        qrDataUrl,
                      },
                    ],
                  });
                }}
                className="w-full min-h-[38px] rounded-xl border font-semibold flex items-center justify-center gap-1.5"
                style={{ borderColor: "var(--border)" }}
              >
                <LucideIcon name="Printer" size={14} />
                <span>{t("طباعة ملصق تجريبي", "Imprimer un test")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">{t("سجل التدقيق الأمني والتشغيلي", "Journal d'audit sécurité & opérations")}</h3>
              <p className="text-[11px] text-[var(--v14-ink-muted)]">
                {t("آخر 100 عملية مسجّلة في الدار مع الفاعل والوقت.", "100 dernières opérations tracées avec acteur et horodatage.")}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#E4D0AE] text-[#382B29] font-mono text-[11px] font-semibold">
              {(state.auditLogs || []).length} {t("عملية", "entrées")}
            </span>
          </div>
          {(state.auditLogs || []).length === 0 ? (
            <div className="py-10 text-center text-[var(--v14-ink-muted)]">
              {t("لا توجد عمليات مسجلة بعد.", "Aucune entrée d'audit disponible.")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-[var(--v14-border)] text-[var(--v14-ink-muted)]">
                  <tr>
                    <th className="p-2.5 text-start">{t("الوقت", "Date")}</th>
                    <th className="p-2.5 text-start">{t("المستخدم", "Acteur")}</th>
                    <th className="p-2.5 text-start">{t("الإجراء", "Action")}</th>
                    <th className="p-2.5 text-start">{t("الملخص", "Résumé")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(state.auditLogs || []).map((log: any) => (
                    <tr key={log.id} className="border-t border-[var(--v14-border-subtle)]">
                      <td className="p-2.5 font-mono text-[11px] whitespace-nowrap text-[var(--v14-ink-muted)] tabular-nums">
                        {String(log.created_at || "").slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <span className="font-semibold">{log.actor_username}</span>
                        <span className="ms-1.5 text-[10px] font-mono text-[var(--v14-ink-muted)]">{log.actor_role}</span>
                      </td>
                      <td className="p-2.5 font-mono text-[11px] text-[var(--accent)] whitespace-nowrap">{log.action_code}</td>
                      <td className="p-2.5">{isAr ? log.summary_ar : log.summary_fr}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
