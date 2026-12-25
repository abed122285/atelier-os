"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { useAtelierStore, formatDZD } from "@/context/AtelierStoreContext";
import { LucideIcon, LucideIconName } from "@/components/icons/LucideIcons";
import { BlurText } from "@/components/react-bits/BlurText";
import { AuthGateScreen } from "@/components/AuthGateScreen";
import { AtelierEmptyState } from "@/components/ui/AtelierEmptyState";
import { DashboardV14 } from "@/components/modules/DashboardV14";
import { PAYMENT_METHOD_OPTIONS } from "@/components/ui/InvoiceBuilderModal";

function TabSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="h-28 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)]" />
        <div className="h-28 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)]" />
        <div className="h-28 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] hidden lg:block" />
      </div>
      <div className="h-64 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)]" />
    </div>
  );
}

const InventoryView = dynamic(() => import("@/components/modules/CoreModules").then((m) => m.InventoryView), { loading: () => <TabSkeleton /> });
const PurchasesView = dynamic(() => import("@/components/modules/CoreModules").then((m) => m.PurchasesView), { loading: () => <TabSkeleton /> });
const SuppliersView = dynamic(() => import("@/components/modules/CoreModules").then((m) => m.SuppliersView), { loading: () => <TabSkeleton /> });
const ModelsCatalogView = dynamic(() => import("@/components/modules/ModelsCatalogModule").then((m) => m.ModelsCatalogView), { loading: () => <TabSkeleton /> });
const ProductionView = dynamic(() => import("@/components/modules/ProductionModules").then((m) => m.ProductionView), { loading: () => <TabSkeleton /> });
const FinishedProductsView = dynamic(() => import("@/components/modules/ProductionModules").then((m) => m.FinishedProductsView), { loading: () => <TabSkeleton /> });
const InvoicesView = dynamic(() => import("@/components/modules/CommercialModules").then((m) => m.InvoicesView), { loading: () => <TabSkeleton /> });
const PaymentsView = dynamic(() => import("@/components/modules/CommercialModules").then((m) => m.PaymentsView), { loading: () => <TabSkeleton /> });
const CustomersView = dynamic(() => import("@/components/modules/CommercialModules").then((m) => m.CustomersView), { loading: () => <TabSkeleton /> });
const FinanceView = dynamic(() => import("@/components/modules/CommercialModules").then((m) => m.FinanceView), { loading: () => <TabSkeleton /> });
const ReportsView = dynamic(() => import("@/components/modules/CommercialModules").then((m) => m.ReportsView), { loading: () => <TabSkeleton /> });
const SettingsProView = dynamic(() => import("@/components/modules/SettingsProView").then((m) => m.SettingsProView), { loading: () => <TabSkeleton /> });
const UsersRbacView = dynamic(() => import("@/components/modules/UsersRbacView").then((m) => m.UsersRbacView), { loading: () => <TabSkeleton /> });
const CommandPaletteModal = dynamic(() => import("@/components/ui/CommandPaletteModal").then((m) => m.CommandPaletteModal), { ssr: false });
const QrScannerModal = dynamic(() => import("@/components/ui/QrScannerModal").then((m) => m.QrScannerModal), { ssr: false });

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
    createFinishedProduct,
    receiveFinishedStock,
    createProductionOrder,
    assignProductionOrder,
    updateProductionOrderStage,
    completeProductionOrder,
    completeSale,
    recordInvoicePayment,
    addCustomer,
    updateCustomer,
    recordRefund,
    cancelSale,
    updateSaleNotes,
    recordSupplierPayment,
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
    upsertFabricRoll,
    recordFabricRemnant,
    createCuttingPlan,
    generateBundlesFromCut,
    releaseOrHoldBundle,
    createRecutBundle,
  } = useAtelierStore();

  const [activeTab, setActiveTab] = useState<ModuleKey>("dashboard");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [productionPreset, setProductionPreset] = useState<{ modelId: string; color?: string; size?: string } | null>(null);
  const [productionStageFilter, setProductionStageFilter] = useState<string | null>(null);

  const [posCart, setPosCart] = useState<
    Array<{
      variantId: string;
      code: string;
      nameAr: string;
      nameFr: string;
      size: string;
      color: string;
      colorHex?: string;
      stock: number;
      qty: number;
      unitPrice: number;
      lineDiscount: number;
    }>
  >([]);
  const [posCustomerId, setPosCustomerId] = useState<string>("");
  const [posDiscount, setPosDiscount] = useState<number>(0);
  const [posMethod, setPosMethod] = useState<string>("CASH");
  const [posPaymentMode, setPosPaymentMode] = useState<"FULL" | "PARTIAL" | "UNPAID">("FULL");
  const [posPartialPaid, setPosPartialPaid] = useState<number>(0);
  const [posDueDate, setPosDueDate] = useState<string>(() => {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers" }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  });
  const [posNotes, setPosNotes] = useState<string>("");
  const [posSubmitting, setPosSubmitting] = useState<boolean>(false);
  const [posError, setPosError] = useState<string>("");
  const [posNotice, setPosNotice] = useState<string>("");

  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [printFormat, setPrintFormat] = useState<"a4" | "thermal">(state.workshop.defaultPrintFormat || "a4");

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
      document.documentElement.lang = lang;
    }
  }, [lang]);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(searchQuery), 150);
    return () => clearTimeout(id);
  }, [searchQuery]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if (e.key === "Escape") {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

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
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return state.materials;
    return state.materials.filter(
      (m: any) =>
        m.code.toLowerCase().includes(q) ||
        m.nameAr.toLowerCase().includes(q) ||
        m.nameFr.toLowerCase().includes(q)
    );
  }, [state.materials, debouncedQuery]);

  const filteredFinished = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return state.finishedProducts;
    return state.finishedProducts.filter(
      (f: any) =>
        f.code.toLowerCase().includes(q) ||
        (f.barcode || "").toLowerCase().includes(q) ||
        f.nameAr.toLowerCase().includes(q) ||
        f.nameFr.toLowerCase().includes(q)
    );
  }, [state.finishedProducts, debouncedQuery]);

  const handleQrScan = useCallback(
    (code: string) => {
      const upper = code.trim().toUpperCase();
      if (!upper) return;
      const fp = state.finishedProducts.find(
        (f: any) => f.code.toUpperCase() === upper || (f.barcode || "").toUpperCase() === upper
      );
      if (fp) {
        if (activeTab === "pos") {
          if (fp.stock > 0) {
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
                  colorHex: fp.colorHex || "",
                  stock: Number(fp.stock || 0),
                  qty: 1,
                  unitPrice: Number(fp.price || 0),
                  lineDiscount: 0,
                },
              ];
            });
            setScanFeedback(isAr ? `تمت إضافة ${fp.code} إلى السلة` : `${fp.code} ajouté au panier`);
          } else {
            setScanFeedback(isAr ? `القطعة ${fp.code} غير متوفرة في المخزون` : `${fp.code} en rupture de stock`);
          }
        } else {
          setSearchQuery(fp.code);
          setActiveTab("finished");
          setScanFeedback(isAr ? `تم العثور على ${fp.code}` : `Trouvé : ${fp.code}`);
        }
        setTimeout(() => setScanFeedback(""), 2800);
        return;
      }
      setSearchQuery(upper);
      const mat = state.materials.find((m: any) => m.code.toUpperCase() === upper);
      if (mat) setActiveTab("inventory");
      else setActiveTab("models");
      setScanFeedback(isAr ? `تم البحث عن: ${upper}` : `Recherche : ${upper}`);
      setTimeout(() => setScanFeedback(""), 2800);
    },
    [state.finishedProducts, state.materials, activeTab, isAr, setSearchQuery]
  );

  // Mandatory Authentication Gate — zero ERP markup rendered before verified Supabase session
  if (authLoading) {
    return <AuthGateScreen loading />;
  }
  if (!authUser) {
    return <AuthGateScreen />;
  }

  const addToPosCart = (fp: any) => {
    if (Number(fp.stock || 0) <= 0) return;
    setPosError("");
    setPosCart((prev) => {
      const existing = prev.find((i) => i.variantId === fp.id);
      if (existing) {
        if (existing.qty >= fp.stock) {
          setPosError(
            t(
              `الكمية المتوفرة من (${fp.color} • ${fp.size}) هي ${fp.stock} فقط.`,
              `Stock disponible limité à ${fp.stock} pièce(s).`
            )
          );
          return prev;
        }
        return prev.map((i) =>
          i.variantId === fp.id ? { ...i, qty: i.qty + 1, stock: Number(fp.stock || i.stock) } : i
        );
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
          colorHex: fp.colorHex || "",
          stock: Number(fp.stock || 0),
          qty: 1,
          unitPrice: Number(fp.price || 0),
          lineDiscount: 0,
        },
      ];
    });
    setPosNotice(
      t(
        `تمت إضافة ${fp.nameAr || fp.nameFr} (${fp.color} • ${fp.size}) إلى الفاتورة`,
        `${fp.nameFr || fp.nameAr} (${fp.size}) ajouté au panier`
      )
    );
    window.setTimeout(() => setPosNotice(""), 2000);
  };

  const updatePosCartQty = (variantId: string, nextQty: number) => {
    setPosError("");
    setPosCart((prev) =>
      prev
        .map((i) => {
          if (i.variantId !== variantId) return i;
          const clamped = Math.max(0, Math.min(i.stock, Math.round(nextQty || 0)));
          return { ...i, qty: clamped };
        })
        .filter((i) => i.qty > 0)
    );
  };

  const removeFromPosCart = (variantId: string) => {
    setPosError("");
    setPosCart((prev) => prev.filter((i) => i.variantId !== variantId));
  };

  const posSubtotal = posCart.reduce((acc, item) => acc + Math.max(0, item.qty * item.unitPrice - (item.lineDiscount || 0)), 0);
  const posNetTotal = Math.max(0, posSubtotal - Math.min(posSubtotal, posDiscount));
  const posPaidAmount =
    posPaymentMode === "FULL"
      ? posNetTotal
      : posPaymentMode === "UNPAID"
        ? 0
        : Math.max(0, Math.min(posNetTotal, Number(posPartialPaid) || 0));

  const handleCheckoutPos = async () => {
    if (posCart.length === 0 || posSubmitting) return;
    setPosSubmitting(true);
    setPosError("");
    try {
      const res = await completeSale({
        customerId: posCustomerId || "WALKIN",
        items: posCart,
        discount: Math.min(posSubtotal, posDiscount),
        paidAmount: posPaidAmount,
        method: posMethod,
        dueDate: posDueDate,
        notes: posNotes.trim() || undefined,
      });
      if (res?.ok) {
        const newInvId = res?.data?.result?.invoice?.id;
        setPosCart([]);
        setPosDiscount(0);
        setPosPaymentMode("FULL");
        setPosPartialPaid(0);
        setPosNotes("");
        setPosError("");
        setActiveTab("invoices");
        if (typeof newInvId === "string" && newInvId) {
          setPreviewInvoiceId(newInvId);
        }
      } else {
        const code = res?.data?.error?.code;
        setPosError(
          code === "INSUFFICIENT_STOCK"
            ? t("الكمية المطلوبة غير متوفرة في المخزون.", "Stock insuffisant pour valider la vente.")
            : code === "INVALID_DISCOUNT"
              ? t("التخفيض أكبر من إجمالي السلة.", "La remise dépasse le sous-total.")
              : t(
                  `تعذر إصدار الفاتورة${code ? ` (${code})` : ""}. حاول مجدداً أو تحقق من الصلاحيات.`,
                  `Échec de validation${code ? ` (${code})` : ""}.`
                )
        );
      }
    } finally {
      setPosSubmitting(false);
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

  const canManageCategories =
    authUser.accountType === "OWNER" ||
    authUser.roleCode === "OWNER_ADMIN" ||
    (authUser.permissions || []).includes("settings.manage");

  const workshopPrimaryName =
    (isAr ? state.workshop.nameAr : state.workshop.nameFr) ||
    state.workshop.name ||
    "ATELIER OS";
  const workshopSecondaryName =
    (isAr ? state.workshop.nameFr : state.workshop.nameAr) || "";
  const workshopCity = (state.workshop.city || "").trim();
  const workshopLogo = state.workshop.logoUrl || "/assets/logo_af_crest.webp";

  const renderSidebarBody = (isMobileDrawer: boolean) => (
    <>
      <div className="p-4 border-b border-[#E4D0AE]/15 flex items-center justify-between bg-[#4E1F30]/60 dark:bg-[#190F14]/80">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-11 h-11 rounded-xl bg-[#4E1F30] dark:bg-[#24161D] border border-[#C5A059]/45 flex items-center justify-center shrink-0 p-1.5 overflow-hidden">
            <img src={workshopLogo} alt={workshopPrimaryName} className="w-full h-full object-contain" />
          </div>
          {(isMobileDrawer || !sidebarCollapsed) && (
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold tracking-[0.06em] text-[#F6F2EB] truncate">
                {workshopPrimaryName}
              </div>
              <div className="text-[11px] text-[#E5C17B] truncate">
                {workshopSecondaryName && workshopSecondaryName !== workshopPrimaryName
                  ? workshopSecondaryName
                  : "ATELIER OS"}
              </div>
            </div>
          )}
        </div>
        {isMobileDrawer ? (
          <button
            type="button"
            aria-label={t("إغلاق القائمة", "Fermer le menu")}
            onClick={() => setMobileDrawerOpen(false)}
            className="afa-fluid-press w-9 h-9 flex items-center justify-center rounded-xl text-[#E5C17B] hover:bg-white/10"
          >
            <LucideIcon name="X" size={18} />
          </button>
        ) : (
          <button
            type="button"
            aria-label={t("طي القائمة", "Réduire le menu")}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="afa-fluid-press hidden lg:flex w-8 h-8 items-center justify-center rounded-lg text-[#E5C17B]/85 hover:text-[#F6F2EB] hover:bg-white/10 transition-colors"
          >
            <LucideIcon name="Menu" size={17} />
          </button>
        )}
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
              className={`afa-fluid-press w-full min-h-[42px] flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                isActive
                  ? "bg-gradient-to-l from-[#E5C17B] to-[#D4B06A] text-[#28161E] font-bold shadow-sm"
                  : "text-[#F6F2EB]/85 hover:bg-white/10 hover:text-[#F6F2EB] border border-transparent"
              }`}
            >
              <LucideIcon
                name={item.icon}
                size={17}
                className={isActive ? "text-[#4A1525]" : "text-[#E5C17B]/85"}
              />
              {(isMobileDrawer || !sidebarCollapsed) && (
                <span className="truncate">{isAr ? item.ar : item.fr}</span>
              )}
            </button>
          );
        })}
      </nav>

      {(isMobileDrawer || !sidebarCollapsed) && (
        <div className="p-3.5 border-t border-[#E4D0AE]/15 bg-[#3D1624]/60 dark:bg-[#190F14]/80 text-[11px] text-[#F6F2EB]/85 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-[#F6F2EB]">{authUser.fullName}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#E5C17B] text-[#28161E] text-[10px] font-mono font-bold">
              {authUser.accountType === "OWNER" ? "OWNER" : authUser.roleCode}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">{syncLabel}</span>
            <span className="font-mono text-[#E5C17B] tabular-nums">{kpis.currentDateIso}</span>
          </div>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                logout();
              }}
              className="afa-fluid-press w-full min-h-[38px] mt-1 rounded-xl border border-[#FB7185]/35 bg-[#FB7185]/12 text-[#FECDD3] text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <span>{t("تسجيل الخروج", "Se déconnecter")}</span>
            </button>
          )}
        </div>
      )}
    </>
  );

  return (
    <MotionConfig reducedMotion="user">
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="afa-theme-smooth min-h-screen flex flex-col lg:flex-row bg-[var(--afa-v15-canvas)] text-[var(--color-text)]"
    >
      {/* Mobile / Tablet (< 1024px) Interruptible Spring Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <>
            <motion.div
              key="mobile-drawer-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] lg:hidden"
              onClick={() => setMobileDrawerOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              key="mobile-drawer-panel"
              role="dialog"
              aria-modal="true"
              aria-label={t("قائمة التنقل", "Menu de navigation")}
              initial={{ x: isAr ? "100%" : "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: isAr ? "100%" : "-100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.35 }}
              className={`fixed top-0 bottom-0 z-50 w-72 max-w-[85vw] flex flex-col bg-[#4A1525] dark:bg-[#1E1319] text-[#F6F2EB] border-[#C5A059]/25 shadow-2xl lg:hidden ${
                isAr ? "right-0 border-l" : "left-0 border-r"
              }`}
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Desktop (>= 1024px) Persistent Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex lg:sticky top-0 z-30 h-screen flex-col bg-[#4A1525] dark:bg-[#1E1319] text-[#F6F2EB] border-e border-[#C5A059]/22 shrink-0 transition-transform ${
          sidebarCollapsed ? "lg:w-20" : "lg:w-64 xl:w-72"
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="afa-sticky-translucent afa-theme-smooth sticky top-0 z-30 px-3.5 sm:px-5 lg:px-6 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label={t("فتح القائمة", "Ouvrir le menu")}
              onClick={() => setMobileDrawerOpen(true)}
              className="afa-fluid-press lg:hidden min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-[var(--afa-v15-border)] bg-[var(--afa-v15-card)] text-[var(--color-text)] shrink-0"
            >
              <LucideIcon name="Menu" size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="afa-ar-heading text-sm sm:text-base lg:text-lg font-bold flex items-center gap-2 text-[var(--color-text)] truncate">
                <LucideIcon name={activeNav.icon} size={18} className="text-[var(--afa-v15-wine)] shrink-0" />
                <BlurText text={isAr ? activeNav.ar : activeNav.fr} />
              </h1>
              <p className="text-[11px] text-[var(--v14-ink-muted)] hidden sm:block truncate">
                {workshopCity ? `${workshopPrimaryName} — ${workshopCity}` : workshopPrimaryName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="afa-fluid-press hidden md:flex min-h-[40px] items-center gap-2 px-3 py-2 rounded-xl text-xs border border-[var(--afa-v15-border)] bg-[var(--afa-v15-card)] text-[var(--v14-ink-muted)]"
            >
              <LucideIcon name="Search" size={14} />
              <span>{t("بحث سريع...", "Recherche...")}</span>
              <kbd className="hidden xl:inline px-1.5 py-0.5 rounded border border-[var(--afa-v15-border)] text-[10px] font-mono">Ctrl+K</kbd>
            </button>
            <button
              type="button"
              aria-label={t("مسح QR أو باركود", "Scanner QR / code-barres")}
              onClick={() => setScannerOpen(true)}
              className="afa-fluid-press min-w-[40px] min-h-[40px] px-2 rounded-xl text-xs border border-[var(--afa-v15-border)] bg-[var(--afa-v15-card)] text-[var(--color-text)] flex items-center justify-center"
            >
              <LucideIcon name="ScanLine" size={16} />
            </button>
            <button
              type="button"
              onClick={() => setLang(isAr ? "fr" : "ar")}
              className="afa-fluid-press min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs font-semibold border border-[var(--afa-v15-border)] bg-[var(--afa-v15-card)] text-[var(--color-text)] flex items-center gap-1.5"
            >
              <LucideIcon name="Languages" size={15} />
              <span>{isAr ? "FR" : "ع"}</span>
            </button>
            <button
              type="button"
              aria-label={isDark ? t("الوضع النهاري", "Mode clair") : t("الوضع الليلي", "Mode sombre")}
              title={isDark ? t("الوضع النهاري الفاخر", "Mode Jour") : t("الوضع الليلي Obsidian", "Mode Nuit Obsidian")}
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="afa-fluid-press min-w-[40px] min-h-[40px] px-2 rounded-xl text-xs border border-[var(--afa-v15-border)] bg-[var(--afa-v15-card)] text-[var(--afa-v15-gold)] flex items-center justify-center"
            >
              <LucideIcon name={isDark ? "Sun" : "Moon"} size={16} />
            </button>
            {canAccessPos && (
              <button
                type="button"
                onClick={() => setActiveTab("pos")}
                className="afa-fluid-press hidden sm:flex min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#4A1525] hover:bg-[#3A101D] dark:bg-[#B83B5E] dark:hover:bg-[#CC4C70] text-[#FAF9F7] items-center gap-1.5"
              >
                <LucideIcon name="ShoppingCart" size={15} />
                <span className="hidden xl:inline">{t("نقطة البيع POS", "Vente POS")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="afa-fluid-press hidden sm:flex min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--v14-alert)]/30 text-[var(--v14-alert)] hover:bg-[var(--v14-alert-soft)] items-center"
            >
              {t("خروج", "Quitter")}
            </button>
          </div>
        </header>

        <main className="flex-1 px-3 sm:px-4 lg:px-6 pt-4 pb-24 lg:pb-8 space-y-6 max-w-[1640px] w-full mx-auto min-w-0">
          {toastError && (
            <div
              role="alert"
              className="fixed bottom-24 lg:bottom-6 inset-x-4 lg:inset-x-auto lg:end-6 lg:max-w-md z-[70] rounded-xl border border-[var(--v14-alert)]/40 bg-[var(--afa-v15-card-solid)] shadow-2xl px-4 py-3 text-xs font-semibold text-[var(--v14-alert)] flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <LucideIcon name="AlertTriangle" size={16} className="shrink-0" />
                <span>{toastError}</span>
              </div>
              <button type="button" onClick={clearToastError} aria-label="Close" className="shrink-0 p-1">
                <LucideIcon name="X" size={14} />
              </button>
            </div>
          )}

          {scanFeedback && (
            <div className="rounded-xl border border-[#B18B56]/40 bg-[var(--afa-champagne-soft)] px-4 py-2.5 text-xs font-semibold text-[#382B29] flex items-center gap-2">
              <LucideIcon name="QrCode" size={15} />
              <span>{scanFeedback}</span>
            </div>
          )}

          <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="space-y-6"
          >
          {activeTab === "dashboard" && (
            <DashboardV14
              onNavigate={setActiveTab}
              onViewInvoice={(id) => {
                setPreviewInvoiceId(id);
                setActiveTab("invoices");
              }}
              onOpenScanner={() => setScannerOpen(true)}
              onLaunchProduction={(modelId, color, size) => {
                setProductionPreset({ modelId, color, size });
                setActiveTab("production");
              }}
              onFilterProductionStage={(stageCode) => {
                setProductionStageFilter(stageCode);
                setActiveTab("production");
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
              upsertColor={upsertColor}
              upsertCategory={upsertCategory}
              deleteCategory={deleteCategory}
              canManageCategories={canManageCategories}
              upsertFabricRoll={upsertFabricRoll}
              recordFabricRemnant={recordFabricRemnant}
            />
          )}

          {activeTab === "purchases" && (
            <PurchasesView state={state} kpis={kpis} lang={lang} t={t} addPurchase={addPurchase} />
          )}

          {activeTab === "suppliers" && (
            <SuppliersView
              state={state}
              kpis={kpis}
              lang={lang}
              t={t}
              addSupplier={addSupplier}
              recordSupplierPayment={recordSupplierPayment}
            />
          )}

          {activeTab === "models" && (
            <ModelsCatalogView
              state={state}
              lang={lang}
              t={t}
              addModel={addModel}
              updateModel={updateModel}
              archiveModel={archiveModel}
              addMaterial={addMaterial}
              upsertColor={upsertColor}
              upsertCategory={upsertCategory}
              deleteCategory={deleteCategory}
              canManageCategories={canManageCategories}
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
              initialStageFilter={productionStageFilter}
              onClearStageFilter={() => setProductionStageFilter(null)}
              isOwner={authUser.accountType === "OWNER" || authUser.roleCode === "OWNER_ADMIN"}
              onCreateCuttingPlan={createCuttingPlan}
              onGenerateBundles={generateBundlesFromCut}
              onReleaseOrHoldBundle={releaseOrHoldBundle}
              onRecutBundle={createRecutBundle}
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
              onReceiveStock={receiveFinishedStock}
              onCreateFinishedProduct={createFinishedProduct}
              onCreateModel={addModel}
              upsertColor={upsertColor}
              upsertCategory={upsertCategory}
              deleteCategory={deleteCategory}
              canManageCategories={canManageCategories}
            />
          )}

          {activeTab === "pos" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                {filteredFinished.length > 0 && filteredFinished.every((fp: any) => fp.stock <= 0) && (
                  <div className="rounded-2xl border border-[#B18B56]/45 bg-[var(--afa-champagne-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-[var(--color-text)]">
                      {t(
                        "كل المنتجات المعروضة رصيدها 0 حالياً — أضف كميات جاهزة لتفعيل البيع.",
                        "Tous les articles affichés sont à 0 — réapprovisionnez le stock pour vendre."
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("finished")}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <LucideIcon name="Plus" size={14} />
                      <span>{t("تعبئة مخزون جاهز", "Ajouter stock prêt")}</span>
                    </button>
                  </div>
                )}
                {filteredFinished.length === 0 ? (
                  <AtelierEmptyState
                    icon="PackageCheck"
                    titleAr="لا توجد منتجات جاهزة للبيع حالياً"
                    titleFr="Aucun produit fini disponible"
                    descriptionAr="أضف منتجات مكتملة الخياطة إلى المستودع أو أكمل أمر إنتاج لإدخالها إلى نقطة البيع."
                    descriptionFr="Ajoutez des pièces prêtes en stock ou terminez un ordre de production."
                    lang={lang}
                    isDark={isDark}
                    actionLabelAr="إضافة منتجات جاهزة"
                    actionLabelFr="Produits finis"
                    onAction={() => setActiveTab("finished")}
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
                            loading="lazy"
                            decoding="async"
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
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--color-text)]">{t("سلة المبيعات / الفاتورة", "Panier POS / Facture")}</h2>
                  <span className="px-2 py-0.5 rounded-full bg-[#64283E] text-[#F4EEE7] text-[10px] font-mono font-bold">
                    {posCart.reduce((s, x) => s + x.qty, 0)}
                  </span>
                </div>

                {posNotice && (
                  <div className="rounded-xl border border-[#166534]/30 bg-[var(--v14-positive-soft)] px-3 py-2 text-[11px] font-semibold text-[var(--v14-positive)]">
                    {posNotice}
                  </div>
                )}

                <div className="space-y-2.5 text-xs">
                  <div>
                    <label htmlFor="pos-customer" className="block text-[11px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                      {t("الزبونة", "Cliente")}
                    </label>
                    <select
                      id="pos-customer"
                      value={posCustomerId}
                      onChange={(e) => setPosCustomerId(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                    >
                      <option value="">{t("زبونة عابرة (بدون ملف)", "Cliente de passage")}</option>
                      {state.customers.map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.phone ? `— ${c.phone}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="pos-method" className="block text-[11px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                        {t("طريقة الدفع", "Mode de paiement")}
                      </label>
                      <select
                        id="pos-method"
                        value={posMethod}
                        onChange={(e) => setPosMethod(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                      >
                        {PAYMENT_METHOD_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {isAr ? m.ar : m.fr}
                          </option>
                        ))}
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
                        max={posSubtotal}
                        value={posDiscount}
                        onChange={(e) => setPosDiscount(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-[var(--v14-ink-muted)]">
                      {t("حالة الدفع", "Règlement")}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { k: "FULL", ar: "كامل", fr: "Payée" },
                          { k: "PARTIAL", ar: "جزئي", fr: "Acompte" },
                          { k: "UNPAID", ar: "آجل", fr: "Crédit" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.k}
                          type="button"
                          onClick={() => {
                            setPosPaymentMode(opt.k);
                            if (opt.k === "PARTIAL" && posPartialPaid === 0) {
                              setPosPartialPaid(Math.round(posNetTotal / 2));
                            }
                          }}
                          className={`min-h-[34px] rounded-xl border text-[11px] font-semibold transition-colors ${
                            posPaymentMode === opt.k
                              ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                              : "bg-[var(--color-background)] border-[var(--v14-border)]"
                          }`}
                        >
                          {isAr ? opt.ar : opt.fr}
                        </button>
                      ))}
                    </div>
                    {posPaymentMode === "PARTIAL" && (
                      <input
                        type="number"
                        min={0}
                        max={posNetTotal}
                        value={posPartialPaid}
                        onChange={(e) => setPosPartialPaid(Math.max(0, Math.min(posNetTotal, Number(e.target.value) || 0)))}
                        placeholder={t("المبلغ المدفوع الآن", "Montant payé")}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label htmlFor="pos-due" className="block text-[11px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                        {t("تاريخ الاستحقاق", "Échéance")}
                      </label>
                      <input
                        id="pos-due"
                        type="date"
                        value={posDueDate}
                        onChange={(e) => setPosDueDate(e.target.value)}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="pos-notes" className="block text-[11px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                        {t("ملاحظات الفاتورة (اختياري)", "Notes (opt.)")}
                      </label>
                      <input
                        id="pos-notes"
                        value={posNotes}
                        onChange={(e) => setPosNotes(e.target.value)}
                        placeholder={t("تسليم، تعديل أو ملاحظة للزبونة...", "Livraison, retouches...")}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
                      />
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[var(--v14-border-subtle)] max-h-72 overflow-y-auto">
                  {posCart.length === 0 ? (
                    <p className="text-xs text-[var(--v14-ink-muted)] py-4 text-center">
                      {t("السلة فارغة — أضف قطعاً من القائمة.", "Panier vide.")}
                    </p>
                  ) : (
                    posCart.map((item) => (
                      <div key={item.variantId} className="py-2.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold flex items-center gap-1.5 text-[var(--color-text)]">
                              {item.colorHex && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                                  style={{ backgroundColor: item.colorHex }}
                                />
                              )}
                              <span className="truncate">{isAr ? item.nameAr : item.nameFr}</span>
                            </div>
                            <div className="text-[10px] font-mono text-[var(--v14-ink-muted)] mt-0.5">
                              {item.color} • {t("مقاس", "T.")} {item.size} • {item.code}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromPosCart(item.variantId)}
                            aria-label={t("حذف", "Supprimer")}
                            className="p-1.5 text-[var(--v14-alert)] hover:bg-[var(--v14-alert-soft)] rounded-lg transition-colors shrink-0"
                          >
                            <LucideIcon name="Trash2" size={14} />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updatePosCartQty(item.variantId, item.qty - 1)}
                              className="w-7 h-7 rounded-lg border border-[var(--v14-border)] bg-[var(--color-background)] font-bold"
                            >
                              −
                            </button>
                            <span className="w-8 text-center font-mono font-bold tabular-nums">{item.qty}</span>
                            <button
                              type="button"
                              disabled={item.qty >= item.stock}
                              onClick={() => updatePosCartQty(item.variantId, item.qty + 1)}
                              className="w-7 h-7 rounded-lg border border-[var(--v14-border)] bg-[var(--color-background)] font-bold disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                          <div className="font-mono tabular-nums text-[var(--v14-ink-muted)]">
                            {formatDZD(item.qty * item.unitPrice, lang)}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--v14-border)] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--v14-ink-muted)]">{t("المجموع الفرعي", "Sous-total")}</span>
                    <span className="font-mono tabular-nums">{formatDZD(posSubtotal, lang)}</span>
                  </div>
                  {posDiscount > 0 && (
                    <div className="flex justify-between text-[var(--v14-alert)]">
                      <span>{t("التخفيض", "Remise")}</span>
                      <span className="font-mono tabular-nums">-{formatDZD(Math.min(posSubtotal, posDiscount), lang)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-sm text-[var(--accent)]">
                    <span>{t("الصافي للدفع", "Net à payer")}</span>
                    <span className="font-mono tabular-nums">{formatDZD(posNetTotal, lang)}</span>
                  </div>
                  {posPaymentMode !== "FULL" && (
                    <div className="flex justify-between text-[11px] font-mono tabular-nums">
                      <span>{t("المدفوع:", "Payé:")} {formatDZD(posPaidAmount, lang)}</span>
                      <span className="text-[var(--v14-alert)] font-bold">
                        {t("المتبقي:", "Reste:")} {formatDZD(Math.max(0, posNetTotal - posPaidAmount), lang)}
                      </span>
                    </div>
                  )}
                </div>

                {posError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[var(--v14-alert)]/35 bg-[var(--v14-alert-soft)] px-3 py-2.5 text-xs font-semibold text-[var(--v14-alert)] flex items-center gap-2"
                  >
                    <LucideIcon name="AlertTriangle" size={14} className="shrink-0" />
                    <span>{posError}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={posCart.length === 0 || posSubmitting}
                  onClick={handleCheckoutPos}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-40 text-[#F4EEE7] text-xs font-bold transition-colors"
                >
                  {posSubmitting
                    ? t("جاري إصدار الفاتورة...", "Émission en cours...")
                    : t("تأكيد البيع وإصدار الفاتورة", "Valider la vente & Facturer")}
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
              onCancelSale={cancelSale}
              onUpdateSaleNotes={updateSaleNotes}
              onCreateSale={canAccessPos ? completeSale : undefined}
              onAddCustomer={addCustomer}
            />
          )}

          {activeTab === "payments" && (
            <PaymentsView
              state={state}
              kpis={kpis}
              lang={lang}
              t={t}
              recordInvoicePayment={recordInvoicePayment}
              recordRefund={recordRefund}
            />
          )}

          {activeTab === "customers" && (
            <CustomersView
              state={state}
              kpis={kpis}
              lang={lang}
              t={t}
              addCustomer={addCustomer}
              updateCustomer={updateCustomer}
            />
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
          </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Translucent Mobile/Tablet Bottom Navigation Bar (< 1024px) */}
      <nav
        aria-label={t("التنقل السريع", "Navigation rapide")}
        className="afa-v16-bottom-bar lg:hidden fixed bottom-0 inset-x-0 z-40 px-2 pt-1.5 flex items-end justify-around"
      >
        {(
          [
            { key: "dashboard", icon: "LayoutDashboard", ar: "القيادة", fr: "Accueil" },
            { key: "inventory", icon: "Boxes", ar: "المخزون", fr: "Stock" },
            { key: "pos", icon: "ShoppingCart", ar: "POS", fr: "POS", isCenterPill: true },
            { key: "production", icon: "Factory", ar: "الإنتاج", fr: "Prod." },
          ] as Array<{ key: ModuleKey; icon: LucideIconName; ar: string; fr: string; isCenterPill?: boolean }>
        )
          .filter((item) => visibleNavItems.some((v) => v.key === item.key))
          .map((item) => {
            const isActive = activeTab === item.key;
            if (item.isCenterPill) {
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveTab(item.key)}
                  className="afa-fluid-press -mt-3 min-w-[62px] min-h-[48px] px-3.5 py-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-[#FAF9F7] border border-[#E5C17B]/55 shadow-[0_8px_20px_-6px_rgba(74,21,37,0.65)]"
                  style={{
                    background: isDark
                      ? "linear-gradient(135deg, #B83B5E 0%, #7C2D44 65%, #C5A059 140%)"
                      : "linear-gradient(135deg, #4A1525 0%, #7C2D44 70%, #C5A059 140%)",
                  }}
                >
                  <LucideIcon name={item.icon} size={18} className="text-[#E5C17B]" />
                  <span>{isAr ? item.ar : item.fr}</span>
                </button>
              );
            }
            return (
              <button
                key={item.key}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => setActiveTab(item.key)}
                className={`afa-fluid-press min-w-[54px] min-h-[44px] px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  isActive
                    ? "text-[var(--afa-v15-wine)] dark:text-[#E5C17B]"
                    : "text-[var(--v14-ink-muted)] hover:text-[var(--color-text)]"
                }`}
              >
                <LucideIcon name={item.icon} size={18} />
                <span className="whitespace-nowrap">{isAr ? item.ar : item.fr}</span>
              </button>
            );
          })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="afa-fluid-press min-w-[54px] min-h-[44px] px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[var(--v14-ink-muted)] hover:text-[var(--color-text)] transition-colors"
        >
          <LucideIcon name="Menu" size={18} />
          <span className="whitespace-nowrap">{t("المزيد", "Plus")}</span>
        </button>
      </nav>

      <CommandPaletteModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        navItems={visibleNavItems}
        state={state}
        lang={lang}
        onNavigate={(tab) => setActiveTab(tab)}
        onOpenScanner={() => setScannerOpen(true)}
        onViewInvoice={(id) => {
          setPreviewInvoiceId(id);
          setActiveTab("invoices");
        }}
        onToggleLang={() => setLang(isAr ? "fr" : "ar")}
        onToggleTheme={() => setTheme(isDark ? "light" : "dark")}
      />

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleQrScan}
        isAr={isAr}
      />
    </div>
    </MotionConfig>
  );
}
