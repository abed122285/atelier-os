"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useAtelierStore, formatDZD } from "@/context/AtelierStoreContext";
import { LucideIcon, LucideIconName } from "@/components/icons/LucideIcons";
import { BlurText } from "@/components/react-bits/BlurText";
import { AuthGateScreen } from "@/components/AuthGateScreen";
import { AtelierEmptyState } from "@/components/ui/AtelierEmptyState";
import { InventoryView, PurchasesView, SuppliersView } from "@/components/modules/CoreModules";
import { DashboardV14 } from "@/components/modules/DashboardV14";
import { ModelsCatalogView } from "@/components/modules/ModelsCatalogModule";
import { ProductionView, FinishedProductsView } from "@/components/modules/ProductionModules";
import {
  InvoicesView,
  PaymentsView,
  CustomersView,
  FinanceView,
  ReportsView,
} from "@/components/modules/CommercialModules";
import { SettingsProView } from "@/components/modules/SettingsProView";
import { UsersRbacView } from "@/components/modules/UsersRbacView";

type ModuleKey =
  | "dashboard"
  | "inventory"
  | "purchases"
  | "suppliers"
  | "models"
  | "production"
  | "finished"
  | "pos"
  | "invoices"
  | "payments"
  | "customers"
  | "finance"
  | "reports"
  | "users"
  | "settings";

interface NavItem {
  key: ModuleKey;
  icon: LucideIconName;
  ar: string;
  fr: string;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", icon: "LayoutDashboard", ar: "لوحة القيادة", fr: "Tableau de bord", permission: "dashboard.view" },
  { key: "inventory", icon: "Boxes", ar: "المخزون والمواد", fr: "Stock & Matières", permission: "inventory.view" },
  { key: "purchases", icon: "ShoppingBasket", ar: "المشتريات", fr: "Achats Matières", permission: "purchases.view" },
  { key: "suppliers", icon: "Truck", ar: "الموردون", fr: "Fournisseurs", permission: "purchases.view" },
  { key: "models", icon: "Shirt", ar: "الموديلات و BOM", fr: "Modèles & BOM", permission: "models.view" },
  { key: "production", icon: "Factory", ar: "أوامر الإنتاج", fr: "Ordres Production", permission: "production.view" },
  { key: "finished", icon: "PackageCheck", ar: "المنتجات الجاهزة", fr: "Produits Finis", permission: "models.view" },
  { key: "pos", icon: "ShoppingCart", ar: "نقطة البيع POS", fr: "Point de Vente", permission: "sales.create" },
  { key: "invoices", icon: "FileText", ar: "الفواتير", fr: "Factures", permission: "invoices.view" },
  { key: "payments", icon: "Wallet", ar: "المدفوعات والمرتجعات", fr: "Paiements & Retours", permission: "invoices.view" },
  { key: "customers", icon: "Users", ar: "الزبائن ودفتر القياسات", fr: "Clients & Mesures", permission: "customers.view" },
  { key: "finance", icon: "ChartNoAxesCombined", ar: "المالية والمصاريف", fr: "Finance & Charges", permission: "finance.view" },
  { key: "reports", icon: "ChartPie", ar: "التقارير والتحليلات", fr: "Rapports & Analyses", permission: "reports.view" },
  { key: "users", icon: "SlidersHorizontal", ar: "المستخدمون والصلاحيات", fr: "Utilisateurs & RBAC", permission: "employees.manage" },
  { key: "settings", icon: "Settings2", ar: "الإعدادات والنظام", fr: "Paramètres", permission: "settings.manage" },
];

export default function AtelierAppShell() {
  const {
    state,
    lang,
    theme,
    setLang,
    setTheme,
    searchQuery,
    setSearchQuery,
    syncStatus,
    authLoading,
    authUser,
    toastError,
    clearToastError,
    logout,
    kpis,
    addMaterial,
    updateMaterial,
    adjustStock,
    addSupplier,
    addPurchase,
    addModel,
    updateModel,
    archiveModel,
    createProductionOrder,
    assignProductionOrder,
    updateProductionOrderStage,
    completeProductionOrder,
    completeSale,
    recordInvoicePayment,
    addCustomer,
    addExpense,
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
  } = useAtelierStore();

  const [activeTab, setActiveTab] = useState<ModuleKey>("dashboard");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [productionPreset, setProductionPreset] = useState<{ modelId: string; color?: string; size?: string } | null>(null);

  const [posCart, setPosCart] = useState<
    Array<{ variantId: string; code: string; nameAr: string; nameFr: string; size: string; color: string; qty: number; unitPrice: number }>
  >([]);
  const [posCustomerId, setPosCustomerId] = useState<string>("");
  const [posDiscount, setPosDiscount] = useState<number>(0);
  const [posMethod, setPosMethod] = useState<string>("CASH");

  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [printFormat, setPrintFormat] = useState<"a4" | "thermal">(state.workshop.defaultPrintFormat || "a4");

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
      document.documentElement.lang = lang;
    }
  }, [lang]);

  useEffect(() => {
    if (state.workshop.defaultPrintFormat) {
      setPrintFormat(state.workshop.defaultPrintFormat);
    }
  }, [state.workshop.defaultPrintFormat]);

  const isAr = lang === "ar";
  const isDark = theme === "dark";
  const t = (ar: string, fr: string) => (isAr ? ar : fr);

  const visibleNavItems = useMemo(() => {
    if (!authUser) return [];
    if (authUser.accountType === "OWNER" || authUser.roleCode === "OWNER_ADMIN") {
      return NAV_ITEMS;
    }
    const perms = new Set<string>(authUser.permissions || []);
    return NAV_ITEMS.filter((item) => !item.permission || perms.has(item.permission));
  }, [authUser]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.materials;
    return state.materials.filter(
      (m: any) =>
        m.code.toLowerCase().includes(q) ||
        m.nameAr.toLowerCase().includes(q) ||
        m.nameFr.toLowerCase().includes(q)
    );
  }, [state.materials, searchQuery]);

  const filteredFinished = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.finishedProducts;
    return state.finishedProducts.filter(
      (f: any) =>
        f.code.toLowerCase().includes(q) ||
        f.nameAr.toLowerCase().includes(q) ||
        f.nameFr.toLowerCase().includes(q)
    );
  }, [state.finishedProducts, searchQuery]);

  // Mandatory Authentication Gate — zero ERP markup rendered before verified Supabase session
  if (authLoading) {
    return <AuthGateScreen loading />;
  }
  if (!authUser) {
    return <AuthGateScreen />;
  }

  const addToPosCart = (fp: any) => {
    if (fp.stock <= 0) return;
    setPosCart((prev) => {
      const existing = prev.find((i) => i.variantId === fp.id);
      if (existing) {
        if (existing.qty >= fp.stock) return prev;
        return prev.map((i) => (i.variantId === fp.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          variantId: fp.id,
          code: fp.code,
          nameAr: fp.nameAr,
          nameFr: fp.nameFr,
          size: fp.size,
          color: fp.color,
          qty: 1,
          unitPrice: fp.price,
        },
      ];
    });
  };

  const removeFromPosCart = (variantId: string) => {
    setPosCart((prev) => prev.filter((i) => i.variantId !== variantId));
  };

  const posSubtotal = posCart.reduce((acc, item) => acc + item.qty * item.unitPrice, 0);
  const posNetTotal = Math.max(0, posSubtotal - posDiscount);

  const handleCheckoutPos = async () => {
    if (posCart.length === 0) return;
    const res = await completeSale({
      customerId: posCustomerId || "WALKIN",
      items: posCart,
      discount: posDiscount,
      paidAmount: posNetTotal,
      method: posMethod,
    });
    if (res?.ok) {
      setPosCart([]);
      setPosDiscount(0);
      setActiveTab("invoices");
    }
  };

  const activeNav = visibleNavItems.find((n) => n.key === activeTab) || visibleNavItems[0] || NAV_ITEMS[0];

  const syncLabel =
    syncStatus === "syncing"
      ? t("جاري المزامنة...", "Synchronisation...")
      : syncStatus === "synced"
        ? t("Supabase / متصل", "Supabase / Connecté")
        : t("وضع غير متصل", "Hors ligne");

  const canAccessPos =
    authUser.accountType === "OWNER" ||
    authUser.roleCode === "OWNER_ADMIN" ||
    (authUser.permissions || []).includes("sales.create");

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="min-h-screen flex flex-col md:flex-row bg-[var(--color-background)] text-[var(--color-text)]"
    >
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1B0F14]/60 md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        />
      )}

      <aside
        className={`fixed md:sticky top-0 z-50 h-screen flex flex-col bg-[#64283E] dark:bg-[#2E141F] text-[#F4EEE7] border-e border-[#B18B56]/25 transition-transform shrink-0 ${
          sidebarCollapsed ? "md:w-20" : "md:w-64 lg:w-72"
        } ${
          mobileDrawerOpen
            ? "translate-x-0 w-72"
            : isAr
              ? "translate-x-full md:translate-x-0"
              : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="p-4 border-b border-[#E4D0AE]/15 flex items-center justify-between bg-[#4E1F30]/60 dark:bg-[#241019]">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-11 h-11 rounded-xl bg-[#4E1F30] dark:bg-[#2E141F] border border-[#B18B56]/45 flex items-center justify-center shrink-0 p-1.5 overflow-hidden">
              <img src="/assets/logo_af_crest.webp" alt="AFAF EL ASLI" className="w-full h-full object-contain" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-display text-base font-semibold tracking-[0.1em] text-[#F4EEE7] truncate">
                  AFAF EL ASLI
                </div>
                <div className="text-[11px] text-[#E4D0AE] truncate">
                  {t("دار عفاف الأصلي • ATELIER OS", "Haute Couture • ATELIER OS")}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label={t("طي القائمة", "Réduire le menu")}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden md:flex w-8 h-8 items-center justify-center rounded-lg text-[#E4D0AE]/80 hover:text-[#F4EEE7] hover:bg-white/10 transition-colors"
          >
            <LucideIcon name="Menu" size={17} />
          </button>
          <button
            type="button"
            aria-label={t("إغلاق القائمة", "Fermer le menu")}
            onClick={() => setMobileDrawerOpen(false)}
            className="md:hidden w-9 h-9 flex items-center justify-center rounded-lg text-[#E4D0AE]"
          >
            <LucideIcon name="X" size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {visibleNavItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  setActiveTab(item.key);
                  setMobileDrawerOpen(false);
                }}
                className={`w-full min-h-[42px] flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-[#E4D0AE] text-[#382B29] font-semibold"
                    : "text-[#F4EEE7]/85 hover:bg-[#4E1F30]/65 hover:text-[#F4EEE7] border border-transparent"
                }`}
              >
                <LucideIcon
                  name={item.icon}
                  size={17}
                  className={isActive ? "text-[#64283E]" : "text-[#E4D0AE]/80"}
                />
                {!sidebarCollapsed && <span className="truncate">{isAr ? item.ar : item.fr}</span>}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-3.5 border-t border-[#E4D0AE]/15 bg-[#4E1F30]/55 dark:bg-[#241019] text-[11px] text-[#F4EEE7]/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-[#F4EEE7]">{authUser.fullName}</span>
              <span className="px-2 py-0.5 rounded-full bg-[#E4D0AE] text-[#382B29] text-[10px] font-mono font-semibold">
                {authUser.accountType === "OWNER" ? "OWNER" : authUser.roleCode}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="truncate">{syncLabel}</span>
              <span className="font-mono text-[#E4D0AE] tabular-nums">{kpis.currentDateIso}</span>
            </div>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <header className="sticky top-0 z-30 border-b border-[var(--v14-border)] bg-[var(--v14-card)]/95 px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={t("فتح القائمة", "Ouvrir le menu")}
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[var(--v14-border)] text-[var(--color-text)] hover:bg-[var(--afa-champagne-soft)] transition-colors"
            >
              <LucideIcon name="Menu" size={20} />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold flex items-center gap-2 text-[var(--color-text)]">
                <LucideIcon name={activeNav.icon} size={18} className="text-[var(--accent)]" />
                <BlurText text={isAr ? activeNav.ar : activeNav.fr} />
              </h1>
              <p className="text-xs text-[var(--v14-ink-muted)] hidden sm:block">
                {state.workshop.name} — {state.workshop.city}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("بحث بالكود أو الاسم...", "Rechercher code, nom...")}
              className="hidden sm:block px-3.5 py-2 rounded-xl text-xs border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)] placeholder:text-[var(--v14-ink-muted)]/75"
            />
            <button
              type="button"
              onClick={() => setLang(isAr ? "fr" : "ar")}
              className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--v14-border)] bg-[var(--v14-card)] text-[var(--color-text)] flex items-center gap-1.5 transition-colors hover:bg-[var(--afa-champagne-soft)]"
            >
              <LucideIcon name="Languages" size={15} />
              <span>{isAr ? "FR" : "عربي"}</span>
            </button>
            <button
              type="button"
              aria-label={isDark ? "Light mode" : "Dark mode"}
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="min-w-[40px] min-h-[40px] px-2.5 py-2 rounded-xl text-xs border border-[var(--v14-border)] bg-[var(--v14-card)] text-[var(--color-text)] flex items-center justify-center transition-colors hover:bg-[var(--afa-champagne-soft)]"
            >
              <LucideIcon name={isDark ? "Sun" : "Moon"} size={16} />
            </button>
            {canAccessPos && (
              <button
                type="button"
                onClick={() => setActiveTab("pos")}
                className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] flex items-center gap-1.5 transition-colors"
              >
                <LucideIcon name="ShoppingCart" size={15} />
                <span className="hidden lg:inline">{t("نقطة البيع POS", "Vente POS")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--v14-alert)]/30 text-[var(--v14-alert)] hover:bg-[var(--v14-alert-soft)] transition-colors"
            >
              {t("خروج", "Quitter")}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 space-y-6 max-w-[1600px] w-full mx-auto">
          {toastError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--v14-alert)]/30 bg-[var(--v14-alert-soft)] px-4 py-3 text-xs font-medium text-[var(--v14-alert)] flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                <LucideIcon name="AlertTriangle" size={15} />
                <span>{toastError}</span>
              </div>
              <button type="button" onClick={clearToastError} aria-label="Close">
                <LucideIcon name="X" size={14} />
              </button>
            </div>
          )}

          {activeTab === "dashboard" && (
            <DashboardV14
              onNavigate={setActiveTab}
              onViewInvoice={(id) => {
                setPreviewInvoiceId(id);
                setActiveTab("invoices");
              }}
            />
          )}

          {activeTab === "inventory" && (
            <InventoryView
              filteredMaterials={filteredMaterials}
              state={state}
              lang={lang}
              t={t}
              addMaterial={addMaterial}
              updateMaterial={updateMaterial}
              adjustStock={adjustStock}
            />
          )}

          {activeTab === "purchases" && (
            <PurchasesView state={state} kpis={kpis} lang={lang} t={t} addPurchase={addPurchase} />
          )}

          {activeTab === "suppliers" && (
            <SuppliersView state={state} kpis={kpis} lang={lang} t={t} addSupplier={addSupplier} />
          )}

          {activeTab === "models" && (
            <ModelsCatalogView
              state={state}
              lang={lang}
              t={t}
              addModel={addModel}
              updateModel={updateModel}
              archiveModel={archiveModel}
              upsertColor={upsertColor}
              onLaunchProduction={(modelId, color, size) => {
                setProductionPreset({ modelId, color, size });
                setActiveTab("production");
              }}
            />
          )}

          {activeTab === "production" && (
            <ProductionView
              state={state}
              lang={lang}
              t={t}
              createProductionOrder={createProductionOrder}
              assignProductionOrder={assignProductionOrder}
              updateProductionOrderStage={updateProductionOrderStage}
              completeProductionOrder={completeProductionOrder}
              initialPreset={productionPreset}
              onClearPreset={() => setProductionPreset(null)}
            />
          )}

          {activeTab === "finished" && (
            <FinishedProductsView
              filteredFinished={filteredFinished}
              state={state}
              lang={lang}
              t={t}
              onAddToPos={(fp) => {
                addToPosCart(fp);
                setActiveTab("pos");
              }}
            />
          )}

          {activeTab === "pos" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                {filteredFinished.length === 0 ? (
                  <AtelierEmptyState
                    icon="PackageCheck"
                    titleAr="لا توجد منتجات جاهزة للبيع حالياً"
                    titleFr="Aucun produit fini disponible"
                    descriptionAr="أكمل أمر إنتاج واحد على الأقل لإدخال القطع الجاهزة إلى المخزون وبيعها في نقطة البيع."
                    descriptionFr="Terminez au moins un ordre de production pour alimenter le stock produits finis."
                    lang={lang}
                    isDark={isDark}
                    actionLabelAr="الذهاب إلى أوامر الإنتاج"
                    actionLabelFr="Voir la production"
                    onAction={() => setActiveTab("production")}
                    isSearchEmpty={Boolean(searchQuery.trim()) && state.finishedProducts.length > 0}
                    onResetSearch={() => setSearchQuery("")}
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredFinished.map((fp: any) => (
                      <div
                        key={fp.id}
                        className="p-4 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={fp.image || "/assets/abaya_black.webp"}
                            alt={fp.nameFr}
                            className="w-12 h-12 rounded-xl object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-mono text-[var(--accent)]">
                              {fp.code} • {fp.stock} {t("متوفر", "dispo")}
                            </div>
                            <div className="text-sm font-bold truncate text-[var(--color-text)]">{isAr ? fp.nameAr : fp.nameFr}</div>
                            <div className="text-xs font-mono tabular-nums text-[var(--v14-ink-muted)]">{formatDZD(fp.price, lang)}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={fp.stock <= 0}
                          onClick={() => addToPosCart(fp)}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] flex items-center justify-center disabled:opacity-40 shrink-0 transition-colors"
                        >
                          <LucideIcon name="Plus" size={18} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] space-y-4">
                <h2 className="text-sm font-bold text-[var(--color-text)]">{t("سلة المبيعات POS", "Panier POS")}</h2>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <label htmlFor="pos-customer" className="block text-[11px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                      {t("الزبونة", "Cliente")}
                    </label>
                    <select
                      id="pos-customer"
                      value={posCustomerId}
                      onChange={(e) => setPosCustomerId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                    >
                      <option value="">{t("زبونة عابرة (بدون ملف)", "Cliente de passage")}</option>
                      {state.customers.map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pos-method" className="block text-[11px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                      {t("طريقة الدفع", "Mode de paiement")}
                    </label>
                    <select
                      id="pos-method"
                      value={posMethod}
                      onChange={(e) => setPosMethod(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                    >
                      <option value="CASH">{t("نقداً (Espèces)", "Espèces")}</option>
                      <option value="CIB">{t("بطاقة CIB", "Carte CIB")}</option>
                      <option value="EDAHABIA">{t("الذهبية Edahabia", "Edahabia")}</option>
                      <option value="BANK_TRANSFER">{t("تحويل بنكي", "Virement bancaire")}</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pos-discount" className="block text-[11px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                      {t("التخفيض (د.ج)", "Remise (DZD)")}
                    </label>
                    <input
                      id="pos-discount"
                      type="number"
                      min={0}
                      value={posDiscount}
                      onChange={(e) => setPosDiscount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)] tabular-nums"
                    />
                  </div>
                </div>

                <div className="divide-y divide-[var(--v14-border-subtle)] max-h-60 overflow-y-auto">
                  {posCart.length === 0 ? (
                    <p className="text-xs text-[var(--v14-ink-muted)] py-4 text-center">
                      {t("السلة فارغة — أضف قطعاً من القائمة.", "Panier vide.")}
                    </p>
                  ) : (
                    posCart.map((item) => (
                      <div key={item.variantId} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold truncate text-[var(--color-text)]">{isAr ? item.nameAr : item.nameFr}</div>
                          <div className="text-[var(--v14-ink-muted)] font-mono tabular-nums">
                            {item.qty} × {formatDZD(item.unitPrice, lang)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromPosCart(item.variantId)}
                          className="p-1.5 text-[var(--v14-alert)] hover:bg-[var(--v14-alert-soft)] rounded-lg transition-colors"
                        >
                          <LucideIcon name="Trash2" size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--v14-border)] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--v14-ink-muted)]">{t("المجموع الفرعي", "Sous-total")}</span>
                    <span className="font-mono tabular-nums">{formatDZD(posSubtotal, lang)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-[var(--accent)]">
                    <span>{t("الصافي للدفع", "Net à payer")}</span>
                    <span className="font-mono tabular-nums">{formatDZD(posNetTotal, lang)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={posCart.length === 0}
                  onClick={handleCheckoutPos}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-40 text-[#F4EEE7] text-xs font-bold transition-colors"
                >
                  {t("تأكيد البيع وإصدار الفاتورة", "Valider la vente & Facturer")}
                </button>
              </div>
            </div>
          )}

          {activeTab === "invoices" && (
            <InvoicesView
              state={state}
              kpis={kpis}
              lang={lang}
              t={t}
              previewInvoiceId={previewInvoiceId}
              setPreviewInvoiceId={setPreviewInvoiceId}
              printFormat={printFormat}
              setPrintFormat={setPrintFormat}
            />
          )}

          {activeTab === "payments" && (
            <PaymentsView
              state={state}
              kpis={kpis}
              lang={lang}
              t={t}
              recordInvoicePayment={recordInvoicePayment}
            />
          )}

          {activeTab === "customers" && (
            <CustomersView state={state} kpis={kpis} lang={lang} t={t} addCustomer={addCustomer} />
          )}

          {activeTab === "finance" && (
            <FinanceView state={state} kpis={kpis} lang={lang} t={t} addExpense={addExpense} />
          )}

          {activeTab === "reports" && <ReportsView state={state} kpis={kpis} lang={lang} t={t} />}

          {activeTab === "users" && <UsersRbacView />}

          {activeTab === "settings" && (
            <SettingsProView
              state={state}
              lang={lang}
              t={t}
              syncStatus={syncStatus}
              authUser={authUser}
              onLogout={logout}
              updateWorkshopSettings={updateWorkshopSettings}
              upsertColor={upsertColor}
              deleteColor={deleteColor}
              upsertSize={upsertSize}
              deleteSize={deleteSize}
              upsertUnit={upsertUnit}
              deleteUnit={deleteUnit}
              upsertCategory={upsertCategory}
              deleteCategory={deleteCategory}
              upsertProductionStage={upsertProductionStage}
              deleteProductionStage={deleteProductionStage}
              upsertWarehouse={upsertWarehouse}
              deleteWarehouse={deleteWarehouse}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (max 5 actions, fills pb-20 slot) */}
      <nav
        aria-label={t("التنقل السريع", "Navigation rapide")}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--v14-border)] bg-[var(--v14-card)]/95 px-2 py-1.5 flex items-center justify-around"
      >
        {(
          [
            { key: "dashboard", icon: "LayoutDashboard", ar: "الرئيسية", fr: "Accueil" },
            { key: "inventory", icon: "Boxes", ar: "المخزون", fr: "Stock" },
            { key: "production", icon: "Factory", ar: "الإنتاج", fr: "Prod." },
            { key: "pos", icon: "ShoppingCart", ar: "البيع", fr: "POS" },
          ] as Array<{ key: ModuleKey; icon: LucideIconName; ar: string; fr: string }>
        )
          .filter((item) => visibleNavItems.some((v) => v.key === item.key))
          .map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => setActiveTab(item.key)}
                className={`min-w-[56px] min-h-[44px] px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  isActive
                    ? "bg-[#64283E] text-[#F4EEE7]"
                    : "text-[var(--v14-ink-muted)] hover:text-[var(--color-text)]"
                }`}
              >
                <LucideIcon name={item.icon} size={17} />
                <span>{isAr ? item.ar : item.fr}</span>
              </button>
            );
          })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="min-w-[56px] min-h-[44px] px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[var(--v14-ink-muted)] hover:text-[var(--color-text)] transition-colors"
        >
          <LucideIcon name="Menu" size={17} />
          <span>{t("المزيد", "Plus")}</span>
        </button>
      </nav>
    </div>
  );
}
