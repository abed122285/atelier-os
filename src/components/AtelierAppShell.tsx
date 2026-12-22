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
      className={`min-h-screen flex flex-col md:flex-row ${
        activeTab === "dashboard"
          ? "bg-[var(--v14-canvas)] text-[var(--v14-ink)]"
          : isDark
            ? "bg-[#0B0B0D] text-[#F6F2EB]"
            : "bg-[#FAF7F2] text-[#141210]"
      }`}
    >
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        />
      )}

      <aside
        className={`fixed md:sticky top-0 z-50 h-screen flex flex-col bg-[#121110] text-[#F6F2EB] border-e border-[#262320] transition-transform shrink-0 ${
          sidebarCollapsed ? "md:w-20" : "md:w-64 lg:w-72"
        } ${
          mobileDrawerOpen
            ? "translate-x-0 w-72"
            : isAr
              ? "translate-x-full md:translate-x-0"
              : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="p-4 border-b border-[#262320] flex items-center justify-between bg-[#09090B]">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 rounded-xl bg-[#161513] border border-[#D4AF37]/40 flex items-center justify-center shrink-0 overflow-hidden">
              <img src="/assets/logo_afaf.webp" alt="AFAF EL ASSLI" className="w-8 h-8 object-contain" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-wider text-[#D4AF37] truncate">AFAF EL ASSLI</div>
                <div className="text-[11px] text-[#9E988E] truncate">
                  {t("دار الأزياء الراقية • ATELIER OS", "Haute Couture • ATELIER OS")}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label={t("طي القائمة", "Réduire le menu")}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden md:flex w-8 h-8 items-center justify-center rounded-lg text-[#9E988E] hover:text-[#D4AF37] transition-colors"
          >
            <LucideIcon name="Menu" size={17} />
          </button>
          <button
            type="button"
            aria-label={t("إغلاق القائمة", "Fermer le menu")}
            onClick={() => setMobileDrawerOpen(false)}
            className="md:hidden w-9 h-9 flex items-center justify-center rounded-lg text-[#9E988E]"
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
                    ? "bg-[#D4AF37]/15 text-[#E8CD7A] border border-[#D4AF37]/35"
                    : "text-[#C4BEB4] hover:bg-white/5 hover:text-white border border-transparent"
                }`}
              >
                <LucideIcon name={item.icon} size={17} className={isActive ? "text-[#D4AF37]" : "text-[#8E887E]"} />
                {!sidebarCollapsed && <span className="truncate">{isAr ? item.ar : item.fr}</span>}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-3.5 border-t border-[#262320] bg-[#09090B]/90 text-[11px] text-[#9E988E] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-[#F6F2EB]">{authUser.fullName}</span>
              <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#D4AF37] text-[10px] font-mono">
                {authUser.accountType === "OWNER" ? "OWNER" : authUser.roleCode}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="truncate">{syncLabel}</span>
              <span className="font-mono text-[#D4AF37] tabular-nums">{kpis.currentDateIso}</span>
            </div>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        <header
          className={`sticky top-0 z-30 border-b px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 ${
            activeTab === "dashboard"
              ? "bg-[var(--v14-card)]/95 border-[var(--v14-border)]"
              : isDark
                ? "bg-[#141315]/95 border-[#272529]"
                : "bg-white/95 border-[#E8E0D2]"
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={t("فتح القائمة", "Ouvrir le menu")}
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#A67C37]/30 text-[#A67C37]"
            >
              <LucideIcon name="Menu" size={20} />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <LucideIcon name={activeNav.icon} size={19} className="text-[#A67C37]" />
                <BlurText text={isAr ? activeNav.ar : activeNav.fr} />
              </h1>
              <p className="text-xs opacity-70 hidden sm:block">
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
              className="hidden sm:block px-3 py-2 rounded-xl text-xs border border-[#A67C37]/30 bg-transparent"
            />
            <button
              type="button"
              onClick={() => setLang(isAr ? "fr" : "ar")}
              className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border border-[#A67C37]/35 text-[#A67C37] flex items-center gap-1.5 transition-colors hover:bg-[#A67C37]/10"
            >
              <LucideIcon name="Languages" size={15} />
              <span>{isAr ? "FR" : "عربي"}</span>
            </button>
            <button
              type="button"
              aria-label={isDark ? "Light mode" : "Dark mode"}
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="min-w-[40px] min-h-[40px] px-2.5 py-2 rounded-xl text-xs border border-[#A67C37]/30 flex items-center justify-center transition-colors hover:bg-[#A67C37]/10"
            >
              <LucideIcon name={isDark ? "Sun" : "Moon"} size={16} />
            </button>
            {canAccessPos && (
              <button
                type="button"
                onClick={() => setActiveTab("pos")}
                className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#A67C37] hover:bg-[#8F682B] text-white flex items-center gap-1.5 transition-colors"
              >
                <LucideIcon name="ShoppingCart" size={15} />
                <span className="hidden lg:inline">{t("نقطة البيع POS", "Vente POS")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
            >
              {t("خروج", "Quitter")}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 space-y-6 max-w-[1600px] w-full mx-auto">
          {toastError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 flex items-center justify-between gap-2"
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
                        className="p-4 rounded-2xl border border-[#A67C37]/25 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={fp.image || "/assets/abaya_black.webp"}
                            alt={fp.nameFr}
                            className="w-12 h-12 rounded-xl object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-mono text-[#A67C37]">
                              {fp.code} • {fp.stock} {t("متوفر", "dispo")}
                            </div>
                            <div className="text-sm font-bold truncate">{isAr ? fp.nameAr : fp.nameFr}</div>
                            <div className="text-xs font-mono tabular-nums">{formatDZD(fp.price, lang)}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={fp.stock <= 0}
                          onClick={() => addToPosCart(fp)}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#A67C37] hover:bg-[#8F682B] text-white flex items-center justify-center disabled:opacity-40 shrink-0"
                        >
                          <LucideIcon name="Plus" size={18} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 rounded-2xl border border-[#A67C37]/25 space-y-4">
                <h2 className="text-sm font-bold">{t("سلة المبيعات POS", "Panier POS")}</h2>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <label htmlFor="pos-customer" className="block text-[11px] font-semibold mb-1 opacity-80">
                      {t("الزبونة", "Cliente")}
                    </label>
                    <select
                      id="pos-customer"
                      value={posCustomerId}
                      onChange={(e) => setPosCustomerId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#A67C37]/30 bg-transparent"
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
                    <label htmlFor="pos-method" className="block text-[11px] font-semibold mb-1 opacity-80">
                      {t("طريقة الدفع", "Mode de paiement")}
                    </label>
                    <select
                      id="pos-method"
                      value={posMethod}
                      onChange={(e) => setPosMethod(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#A67C37]/30 bg-transparent"
                    >
                      <option value="CASH">{t("نقداً (Espèces)", "Espèces")}</option>
                      <option value="CIB">{t("بطاقة CIB", "Carte CIB")}</option>
                      <option value="EDAHABIA">{t("الذهبية Edahabia", "Edahabia")}</option>
                      <option value="BANK_TRANSFER">{t("تحويل بنكي", "Virement bancaire")}</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pos-discount" className="block text-[11px] font-semibold mb-1 opacity-80">
                      {t("التخفيض (د.ج)", "Remise (DZD)")}
                    </label>
                    <input
                      id="pos-discount"
                      type="number"
                      min={0}
                      value={posDiscount}
                      onChange={(e) => setPosDiscount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 rounded-xl border border-[#A67C37]/30 bg-transparent tabular-nums"
                    />
                  </div>
                </div>

                <div className="divide-y divide-[#A67C37]/15 max-h-60 overflow-y-auto">
                  {posCart.length === 0 ? (
                    <p className="text-xs opacity-60 py-4 text-center">
                      {t("السلة فارغة — أضف قطعاً من القائمة.", "Panier vide.")}
                    </p>
                  ) : (
                    posCart.map((item) => (
                      <div key={item.variantId} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{isAr ? item.nameAr : item.nameFr}</div>
                          <div className="opacity-70 font-mono tabular-nums">
                            {item.qty} × {formatDZD(item.unitPrice, lang)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromPosCart(item.variantId)}
                          className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg"
                        >
                          <LucideIcon name="Trash2" size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="pt-3 border-t border-[#A67C37]/20 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="opacity-70">{t("المجموع الفرعي", "Sous-total")}</span>
                    <span className="font-mono tabular-nums">{formatDZD(posSubtotal, lang)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-[#A67C37]">
                    <span>{t("الصافي للدفع", "Net à payer")}</span>
                    <span className="font-mono tabular-nums">{formatDZD(posNetTotal, lang)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={posCart.length === 0}
                  onClick={handleCheckoutPos}
                  className="w-full py-2.5 rounded-xl bg-[#A67C37] hover:bg-[#8F682B] disabled:opacity-40 text-white text-xs font-bold transition-colors"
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
    </div>
  );
}
