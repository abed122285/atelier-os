"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AuthUserSession,
  CustomerItem,
  ExpenseItem,
  FinishedProductItem,
  formatDZD,
  InvoiceItemRecord,
  Language,
  MaterialItem,
  ModelItem,
  ProductionOrderItem,
  useAtelierStore,
} from "@/context/AtelierStoreContext";
import type { ProductionStage } from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { CountUp } from "@/components/react-bits/CountUp";
import { Icon3DMedallion } from "@/components/ui/Icon3DMedallion";

type PeriodKey = "TODAY" | "7D" | "30D" | "90D" | "ALL";
type ChartMetricMode = "revenue" | "cashflow" | "overview";
type BreakdownMode = "stages" | "stock";
type ChannelMode = "payments" | "expenses";
type OpsTab = "alerts" | "production";

interface CategoryRow {
  id: string;
  code: string;
  domain: string;
  nameAr: string;
  nameFr: string;
}

interface DashboardV14Props {
  onNavigate: (tab: "inventory" | "production" | "pos" | "invoices" | "models" | "finance" | "customers") => void;
  onViewInvoice?: (invoiceId: string) => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const BREAKDOWN_PALETTE = [
  "#64283E",
  "#B18B56",
  "#382B29",
  "#C5B2A7",
  "#8F3C59",
  "#E4D0AE",
];

const PERIOD_OPTIONS: Array<{ key: PeriodKey; ar: string; fr: string; days: number | null }> = [
  { key: "TODAY", ar: "اليوم", fr: "Auj.", days: 1 },
  { key: "7D", ar: "7 أيام", fr: "7 j", days: 7 },
  { key: "30D", ar: "30 يوم", fr: "30 j", days: 30 },
  { key: "90D", ar: "90 يوم", fr: "90 j", days: 90 },
  { key: "ALL", ar: "الكل", fr: "Tout", days: null },
];

function parseIsoDayMs(iso: string | undefined): number | null {
  if (!iso) return null;
  const clean = iso.slice(0, 10);
  const parsed = Date.parse(`${clean}T00:00:00Z`);
  return Number.isNaN(parsed) ? null : parsed;
}

function getAlgiersGreeting(isAr: boolean): string {
  try {
    const hourStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Algiers",
      hour: "2-digit",
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr);
    if (hour >= 5 && hour < 12) return isAr ? "صباح الخير" : "Bonjour";
    if (hour >= 12 && hour < 18) return isAr ? "طاب يومك" : "Bon après-midi";
    return isAr ? "مساء الخير" : "Bonsoir";
  } catch {
    return isAr ? "مرحباً" : "Bienvenue";
  }
}

function formatShortDate(iso: string, lang: Language): string {
  const ts = parseIsoDayMs(iso);
  if (ts === null) return iso || "—";
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "fr-DZ", {
      month: "short",
      day: "numeric",
    }).format(new Date(ts));
  } catch {
    return iso.slice(5, 10);
  }
}

function computeDeltaPercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function getInvoiceStatusStyle(status: string): {
  bg: string;
  color: string;
  ar: string;
  fr: string;
} {
  switch (status.toUpperCase()) {
    case "PAID":
      return { bg: "var(--v14-positive-soft)", color: "var(--v14-positive)", ar: "مدفوعة", fr: "Payée" };
    case "PARTIALLY_PAID":
    case "PARTIAL":
      return { bg: "var(--v14-warning-soft)", color: "var(--warning)", ar: "جزئية", fr: "Partielle" };
    case "OVERDUE":
    case "CANCELLED":
      return { bg: "var(--v14-alert-soft)", color: "var(--v14-alert)", ar: status === "CANCELLED" ? "ملغاة" : "متأخرة", fr: status === "CANCELLED" ? "Annulée" : "En retard" };
    case "REFUNDED":
    case "PARTIALLY_REFUNDED":
      return { bg: "var(--v14-pill-bg)", color: "var(--v14-ink-muted)", ar: "مسترجعة", fr: "Remboursée" };
    default:
      return { bg: "var(--v14-alert-soft)", color: "var(--v14-alert)", ar: "غير مدفوعة", fr: "Impayée" };
  }
}

function hasPermission(user: AuthUserSession | null, perm: string): boolean {
  if (!user) return false;
  if (user.accountType === "OWNER" || user.roleCode === "OWNER_ADMIN") return true;
  return (user.permissions || []).includes(perm);
}

export function DashboardV14({ onNavigate, onViewInvoice }: DashboardV14Props) {
  const { state, lang, theme, kpis, authUser } = useAtelierStore();
  const isAr = lang === "ar";
  const isDark = theme === "dark";
  const t = (ar: string, fr: string) => (isAr ? ar : fr);

  const [period, setPeriod] = useState<PeriodKey>("30D");
  const [chartMode, setChartMode] = useState<ChartMetricMode>("revenue");
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>("stages");
  const [channelMode, setChannelMode] = useState<ChannelMode>("payments");
  const [opsTab, setOpsTab] = useState<OpsTab>("alerts");

  const invoices: InvoiceItemRecord[] = useMemo(() => state.invoices || [], [state.invoices]);
  const expenses: ExpenseItem[] = useMemo(() => state.expenses || [], [state.expenses]);
  const materials: MaterialItem[] = useMemo(() => state.materials || [], [state.materials]);
  const finishedProducts: FinishedProductItem[] = useMemo(() => state.finishedProducts || [], [state.finishedProducts]);
  const productionOrders: ProductionOrderItem[] = useMemo(() => state.productionOrders || [], [state.productionOrders]);
  const models: ModelItem[] = useMemo(() => state.models || [], [state.models]);
  const customers: CustomerItem[] = useMemo(() => state.customers || [], [state.customers]);
  const categories: CategoryRow[] = useMemo(() => state.categories || [], [state.categories]);
  const stages: ProductionStage[] = useMemo(
    () =>
      [...((state.productionStages || []) as ProductionStage[])]
        .filter((s) => s.isActive !== false)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [state.productionStages]
  );

  const canCreateSale = hasPermission(authUser, "sales.create");
  const canCreateProduction = hasPermission(authUser, "production.create");

  // Period filtering strictly against live Algiers current date
  const periodData = useMemo(() => {
    const todayMs = parseIsoDayMs(kpis.currentDateIso) ?? Date.now();
    const spec = PERIOD_OPTIONS.find((p) => p.key === period) || PERIOD_OPTIONS[2];
    const dayMs = 24 * 60 * 60 * 1000;
    const minMs = spec.days === null ? null : todayMs - (spec.days - 1) * dayMs;
    const prevMinMs = spec.days === null ? null : minMs! - spec.days * dayMs;
    const prevMaxMs = spec.days === null ? null : minMs! - dayMs;

    const inRange = (iso: string | undefined, lo: number | null, hi: number | null): boolean => {
      if (lo === null) return true;
      const ms = parseIsoDayMs(iso);
      if (ms === null) return false;
      if (ms < lo) return false;
      if (hi !== null && ms > hi) return false;
      return true;
    };

    const currentInvoices = invoices.filter((inv) => inv.status !== "CANCELLED" && inRange(inv.date, minMs, todayMs));
    const prevInvoices =
      prevMinMs !== null && prevMaxMs !== null
        ? invoices.filter((inv) => inv.status !== "CANCELLED" && inRange(inv.date, prevMinMs, prevMaxMs))
        : [];

    const currentExpenses = expenses.filter((ex) => inRange(ex.date, minMs, todayMs));
    const prevExpenses =
      prevMinMs !== null && prevMaxMs !== null
        ? expenses.filter((ex) => inRange(ex.date, prevMinMs, prevMaxMs))
        : [];

    const revenue = currentInvoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
    const prevRevenue = prevInvoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
    const collected = currentInvoices.reduce((sum, inv) => sum + Number(inv.paid || 0), 0);
    const prevCollected = prevInvoices.reduce((sum, inv) => sum + Number(inv.paid || 0), 0);
    const totalExpenses = currentExpenses.reduce((sum, ex) => sum + Number(ex.amount || 0), 0);
    const prevTotalExpenses = prevExpenses.reduce((sum, ex) => sum + Number(ex.amount || 0), 0);
    const netCashFlow = collected - totalExpenses;
    const prevNetCashFlow = prevCollected - prevTotalExpenses;

    // Daily series for primary chart & revenue sparkline
    const byDate = new Map<
      string,
      { isoDate: string; label: string; revenue: number; collected: number; expenses: number; net: number; invoices: number }
    >();

    for (const inv of currentInvoices) {
      const iso = (inv.date || "").slice(0, 10);
      if (!iso) continue;
      const entry = byDate.get(iso) || {
        isoDate: iso,
        label: formatShortDate(iso, lang),
        revenue: 0,
        collected: 0,
        expenses: 0,
        net: 0,
        invoices: 0,
      };
      entry.revenue += Number(inv.total || 0);
      entry.collected += Number(inv.paid || 0);
      entry.invoices += 1;
      entry.net = entry.collected - entry.expenses;
      byDate.set(iso, entry);
    }

    for (const ex of currentExpenses) {
      const iso = (ex.date || "").slice(0, 10);
      if (!iso) continue;
      const entry = byDate.get(iso) || {
        isoDate: iso,
        label: formatShortDate(iso, lang),
        revenue: 0,
        collected: 0,
        expenses: 0,
        net: 0,
        invoices: 0,
      };
      entry.expenses += Number(ex.amount || 0);
      entry.net = entry.collected - entry.expenses;
      byDate.set(iso, entry);
    }

    const series = Array.from(byDate.values()).sort((a, b) => a.isoDate.localeCompare(b.isoDate));

    return {
      currentInvoices,
      currentExpenses,
      revenue,
      revenueDelta: computeDeltaPercent(revenue, prevRevenue),
      collected,
      totalExpenses,
      netCashFlow,
      cashFlowDelta: computeDeltaPercent(netCashFlow, prevNetCashFlow),
      series,
      recentInvoices: [...currentInvoices]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .slice(0, 6),
    };
  }, [invoices, expenses, period, kpis.currentDateIso, lang]);

  // Inventory valuation & low-stock alerts
  const rawStockValue = useMemo(
    () => materials.reduce((sum, m) => sum + Number(m.stock || 0) * Number(m.cost || 0), 0),
    [materials]
  );
  const finishedStockValue = useMemo(
    () => finishedProducts.reduce((sum, fp) => sum + Number(fp.stock || 0) * Number(fp.price || 0), 0),
    [finishedProducts]
  );
  const totalStockValue = rawStockValue + finishedStockValue;
  const lowStockMaterials = useMemo(
    () => materials.filter((m) => Number(m.stock || 0) <= Number(m.minStock || 0)),
    [materials]
  );

  // Production metrics
  const activeOrders = useMemo(
    () => productionOrders.filter((po) => po.status !== "COMPLETED"),
    [productionOrders]
  );
  const completedOrdersCount = useMemo(
    () => productionOrders.filter((po) => po.status === "COMPLETED").length,
    [productionOrders]
  );
  const completionRate =
    productionOrders.length > 0 ? Math.round((completedOrdersCount / productionOrders.length) * 100) : 0;

  // Breakdown chart data (Dynamic stages vs Inventory by category)
  const breakdownItems = useMemo(() => {
    if (breakdownMode === "stages") {
      return stages
        .map((st, idx) => ({
          name: isAr ? st.nameAr : st.nameFr,
          value: activeOrders.filter((po) => po.stageCode === st.code).length,
          color: st.colorHex || BREAKDOWN_PALETTE[idx % BREAKDOWN_PALETTE.length],
        }))
        .filter((x) => x.value > 0);
    }

    const byCat = new Map<string, number>();
    for (const m of materials) {
      const cat = categories.find((c) => c.id === m.category);
      const label = cat ? (isAr ? cat.nameAr : cat.nameFr) : t("مواد أخرى", "Autres matières");
      byCat.set(label, (byCat.get(label) || 0) + Number(m.stock || 0) * Number(m.cost || 0));
    }
    if (finishedStockValue > 0) {
      byCat.set(t("منتجات جاهزة", "Produits finis"), finishedStockValue);
    }
    return Array.from(byCat.entries())
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value], idx) => ({
        name,
        value,
        color: BREAKDOWN_PALETTE[idx % BREAKDOWN_PALETTE.length],
      }));
  }, [breakdownMode, stages, activeOrders, materials, categories, finishedStockValue, isAr]);

  const breakdownTotal = breakdownItems.reduce((sum, item) => sum + item.value, 0);

  // Top-selling models / pieces in the active period
  const topProducts = useMemo(() => {
    const byModel = new Map<string, { name: string; revenue: number; units: number }>();
    for (const inv of periodData.currentInvoices) {
      for (const it of inv.items || []) {
        const key = (isAr ? it.nameAr : it.nameFr) || it.code || "—";
        const current = byModel.get(key) || { name: key.slice(0, 20), revenue: 0, units: 0 };
        current.revenue += Number(it.qty || 0) * Number(it.unitPrice || 0);
        current.units += Number(it.qty || 0);
        byModel.set(key, current);
      }
    }
    return Array.from(byModel.values())
      .filter((x) => x.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [periodData.currentInvoices, isAr]);

  // Payment methods vs Expense categories in the active period
  const channelItems = useMemo(() => {
    const map = new Map<string, number>();
    if (channelMode === "payments") {
      for (const inv of periodData.currentInvoices) {
        const m = (inv.method || "CASH").toUpperCase();
        const label =
          m === "CASH"
            ? t("نقداً", "Espèces")
            : m === "BANK_TRANSFER"
              ? t("تحويل بنكي", "Virement")
              : m === "BARIDIMOB"
                ? "BaridiMob"
                : m;
        map.set(label, (map.get(label) || 0) + Number(inv.paid || inv.total || 0));
      }
    } else {
      for (const ex of periodData.currentExpenses) {
        const label = ex.category || t("أخرى", "Autre");
        map.set(label, (map.get(label) || 0) + Number(ex.amount || 0));
      }
    }
    return Array.from(map.entries())
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value], idx) => ({
        name,
        value,
        color: BREAKDOWN_PALETTE[idx % BREAKDOWN_PALETTE.length],
      }));
  }, [channelMode, periodData.currentInvoices, periodData.currentExpenses, isAr]);

  const channelTotal = channelItems.reduce((sum, item) => sum + item.value, 0);

  const revenueOverview = useMemo(() => {
    const invoiceCount = periodData.currentInvoices.length;
    const avgOrderValue = invoiceCount > 0 ? Math.round(periodData.revenue / invoiceCount) : 0;
    const collectionRate =
      periodData.revenue > 0 ? Math.min(100, Math.round((periodData.collected / periodData.revenue) * 100)) : 0;
    const outstandingPeriod = Math.max(0, periodData.revenue - periodData.collected);
    return { invoiceCount, avgOrderValue, collectionRate, outstandingPeriod };
  }, [periodData]);

  const customerAnalytics = useMemo(() => {
    const orderCountByCust = new Map<string, number>();
    const spendByCust = new Map<string, number>();
    for (const inv of invoices) {
      if (inv.status === "CANCELLED" || !inv.customerId || inv.customerId === "WALKIN") continue;
      orderCountByCust.set(inv.customerId, (orderCountByCust.get(inv.customerId) || 0) + 1);
      spendByCust.set(inv.customerId, (spendByCust.get(inv.customerId) || 0) + Number(inv.total || 0));
    }
    const ranked = [...customers]
      .map((c) => {
        const computedSpend = Math.max(Number(c.totalSpent || 0), spendByCust.get(c.id) || 0);
        return {
          ...c,
          computedSpend,
          ordersCount: orderCountByCust.get(c.id) || 0,
        };
      })
      .sort((a, b) => b.computedSpend - a.computedSpend);
    const activeBuyers = ranked.filter((c) => c.computedSpend > 0 || c.ordersCount > 0).length;
    const outstandingTotal = customers.reduce((sum, c) => sum + Math.max(0, Number(c.balance || 0)), 0);
    return {
      totalCustomers: customers.length,
      activeBuyers,
      outstandingTotal,
      topCustomers: ranked.slice(0, 5),
    };
  }, [customers, invoices]);

  const canViewCustomers = hasPermission(authUser, "customers.view");

  const getCustomerName = (id: string) => {
    if (!id || id === "WALKIN") return t("زبونة عابرة", "Passage");
    return customers.find((c) => c.id === id)?.name || t("زبونة", "Cliente");
  };

  const getModelName = (id: string) => {
    const found = models.find((m) => m.id === id);
    return found ? (isAr ? found.nameAr : found.nameFr) : id;
  };

  const kpiContainer = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.05 },
    },
  };

  const kpiItem = {
    hidden: { opacity: 0, y: 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.3, ease: EASE_OUT_EXPO },
    },
  };

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: isDark ? "#26161C" : "#FFFDFB",
    border: `1px solid ${isDark ? "rgba(197,178,167,0.28)" : "rgba(197,178,167,0.6)"}`,
    borderRadius: "12px",
    boxShadow: "0 8px 24px rgba(56, 43, 41, 0.12)",
    color: isDark ? "#F4EEE7" : "#382B29",
    fontSize: "12px",
  };

  const primaryStroke = isDark ? "#E4D0AE" : "#64283E";
  const accentStroke = "#B18B56";
  const primaryButtonBg = "#64283E";
  const gridStroke = isDark ? "rgba(197,178,167,0.14)" : "rgba(197,178,167,0.35)";
  const tickFill = isDark ? "#C5B2A7" : "#6B5A56";

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative isolate space-y-6 w-full min-w-0" style={{ color: "var(--v14-ink)" }}>
        {/* Subtle Atelier Wine & Champagne Ambient Glass Depth */}
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-3xl" aria-hidden="true">
          <div
            className="absolute -top-24 -end-20 w-72 h-72 rounded-full blur-3xl opacity-35 dark:opacity-25"
            style={{ background: "radial-gradient(circle, #64283E 0%, transparent 72%)" }}
          />
          <div
            className="absolute top-56 -start-24 w-80 h-80 rounded-full blur-3xl opacity-45 dark:opacity-20"
            style={{ background: "radial-gradient(circle, #E4D0AE 0%, transparent 72%)" }}
          />
          <div
            className="absolute -bottom-24 end-1/4 w-80 h-80 rounded-full blur-3xl opacity-30 dark:opacity-20"
            style={{ background: "radial-gradient(circle, #B18B56 0%, transparent 74%)" }}
          />
        </div>

        {/* 1. Minimal Top Header Row */}
        <section className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium" style={{ color: "var(--v14-ink-muted)" }}>
              <span>{getAlgiersGreeting(isAr)}</span>
              <span aria-hidden="true" className="opacity-40">/</span>
              <span className="font-mono tabular-nums">{kpis.currentDateIso}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
              {t(
                `لوحة القيادة • ${state.workshop.nameAr || "دار عفاف الأصلي"}`,
                `Tableau de bord • ${state.workshop.nameFr || "Maison AFAF EL ASLI"}`
              )}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Segmented Pill Filter */}
            <div
              className="afa-glass-card inline-flex items-center p-1 rounded-full overflow-x-auto max-w-full"
              role="tablist"
              aria-label={t("فترة التحليل", "Période d'analyse")}
            >
              {PERIOD_OPTIONS.map((opt) => {
                const active = period === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPeriod(opt.key)}
                    className="relative px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors"
                    style={{
                      color: active ? (isDark ? "#382B29" : "#F4EEE7") : "var(--v14-ink-muted)",
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="v14-period-pill"
                        transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                        className="absolute inset-0 rounded-full"
                        style={{ backgroundColor: isDark ? "#E4D0AE" : "#64283E" }}
                      />
                    )}
                    <span className="relative z-10">{isAr ? opt.ar : opt.fr}</span>
                  </button>
                );
              })}
            </div>

            {canCreateProduction && (
              <button
                type="button"
                onClick={() => onNavigate("production")}
                className="afa-glass-card afa-glass-hover min-h-[38px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                style={{ color: "var(--v14-ink)" }}
              >
                <LucideIcon name="Plus" size={14} />
                <span>{t("أمر إنتاج", "Ordre prod.")}</span>
              </button>
            )}

            {canCreateSale && (
              <button
                type="button"
                onClick={() => onNavigate("pos")}
                className="min-h-[38px] px-4 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: primaryButtonBg,
                  color: "#F4EEE7",
                  boxShadow: "0 8px 20px -10px rgba(100, 40, 62, 0.55)",
                }}
              >
                <LucideIcon name="ShoppingCart" size={14} />
                <span>{t("بيع جديد POS", "Nouvelle vente")}</span>
              </button>
            )}
          </div>
        </section>

        {/* 2. Row 1 — 4 Glassmorphism Analytics KPI Cards */}
        <motion.section
          variants={kpiContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          {/* KPI 1: Total Revenue + Mini Sparkline */}
          <motion.div
            variants={kpiItem}
            whileHover={{ y: -3 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            className="afa-glass-card afa-glass-hover group rounded-2xl p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: "var(--v14-ink-muted)" }}>
                {t("إجمالي المبيعات", "Revenu total")}
              </span>
              <Icon3DMedallion icon="ChartNoAxesCombined" tone="bordeaux" size={44} />
            </div>

            <div className="flex items-end justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight truncate">
                  <CountUp value={periodData.revenue} formatter={(v) => formatDZD(v, lang)} />
                </div>
                <div className="flex items-center gap-1.5">
                  {periodData.revenueDelta !== null ? (
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums"
                      style={{
                        backgroundColor:
                          periodData.revenueDelta >= 0 ? "var(--v14-positive-soft)" : "var(--v14-alert-soft)",
                        color: periodData.revenueDelta >= 0 ? "var(--v14-positive)" : "var(--v14-alert)",
                      }}
                    >
                      {periodData.revenueDelta >= 0 ? "+" : ""}
                      {periodData.revenueDelta}%
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono tabular-nums"
                      style={{ backgroundColor: "var(--v14-pill-bg)", color: "var(--v14-ink-muted)" }}
                    >
                      {periodData.currentInvoices.length} {t("فاتورة", "fact.")}
                    </span>
                  )}
                </div>
              </div>

              {periodData.series.length > 1 && (
                <div className="w-20 h-10 shrink-0" aria-hidden="true">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={periodData.series}>
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke={accentStroke}
                        strokeWidth={1.8}
                        fill={accentStroke}
                        fillOpacity={0.14}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </motion.div>

          {/* KPI 2: Net Cash Flow */}
          <motion.div
            variants={kpiItem}
            whileHover={{ y: -3 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            className="afa-glass-card afa-glass-hover group rounded-2xl p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: "var(--v14-ink-muted)" }}>
                {t("صافي التدفق النقدي", "Trésorerie nette")}
              </span>
              <Icon3DMedallion
                icon="Wallet"
                tone={periodData.netCashFlow >= 0 ? "positive" : "alert"}
                size={44}
              />
            </div>
            <div className="space-y-1.5">
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight truncate">
                <CountUp value={periodData.netCashFlow} formatter={(v) => formatDZD(v, lang)} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {periodData.cashFlowDelta !== null && (
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full font-mono font-semibold tabular-nums"
                    style={{
                      backgroundColor:
                        periodData.cashFlowDelta >= 0 ? "var(--v14-positive-soft)" : "var(--v14-alert-soft)",
                      color: periodData.cashFlowDelta >= 0 ? "var(--v14-positive)" : "var(--v14-alert)",
                    }}
                  >
                    {periodData.cashFlowDelta >= 0 ? "+" : ""}
                    {periodData.cashFlowDelta}%
                  </span>
                )}
                <span className="font-mono tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("مصاريف:", "Charges:")} {formatDZD(periodData.totalExpenses, lang)}
                </span>
              </div>
            </div>
          </motion.div>

          {/* KPI 3: Inventory Valuation */}
          <motion.div
            variants={kpiItem}
            whileHover={{ y: -3 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            onClick={() => onNavigate("inventory")}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("inventory");
              }
            }}
            className="afa-glass-card afa-glass-hover group rounded-2xl p-5 flex flex-col justify-between gap-3 text-start cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: "var(--v14-ink-muted)" }}>
                {t("قيمة المخزون", "Valeur du stock")}
              </span>
              <Icon3DMedallion icon="Boxes" tone="champagne" size={44} />
            </div>
            <div className="space-y-1.5">
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight truncate">
                <CountUp value={totalStockValue} formatter={(v) => formatDZD(v, lang)} />
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{
                    backgroundColor: lowStockMaterials.length > 0 ? "var(--v14-alert-soft)" : "var(--v14-positive-soft)",
                    color: lowStockMaterials.length > 0 ? "var(--v14-alert)" : "var(--v14-positive)",
                  }}
                >
                  {lowStockMaterials.length > 0
                    ? t(`${lowStockMaterials.length} تنبيه نقص`, `${lowStockMaterials.length} alerte(s)`)
                    : t("المخزون مستقر", "Stock sain")}
                </span>
              </div>
            </div>
          </motion.div>

          {/* KPI 4: Active Production Orders */}
          <motion.div
            variants={kpiItem}
            whileHover={{ y: -3 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            onClick={() => onNavigate("production")}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate("production");
              }
            }}
            className="afa-glass-card afa-glass-hover group rounded-2xl p-5 flex flex-col justify-between gap-3 text-start cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: "var(--v14-ink-muted)" }}>
                {t("أوامر الإنتاج النشطة", "Ordres actifs")}
              </span>
              <Icon3DMedallion icon="Factory" tone="warning" size={44} />
            </div>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums">
                  <CountUp value={activeOrders.length} />
                </div>
                <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
                  {completionRate}% {t("إنجاز", "terminés")}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
                <div
                  className="h-full rounded-full transition-transform duration-500"
                  style={{
                    backgroundColor: accentStroke,
                    transformOrigin: isAr ? "right" : "left",
                    transform: `scaleX(${Math.max(0.02, completionRate / 100)})`,
                  }}
                />
              </div>
            </div>
          </motion.div>
        </motion.section>

        {/* 3. Row 2 — Primary Analytics Grid (8 cols + 4 cols) */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Sales & Revenue Area / Overview Chart */}
          <div className="afa-glass-card xl:col-span-8 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">
                  {chartMode === "revenue"
                    ? t("تحليل المبيعات والإيرادات", "Analytique des ventes")
                    : chartMode === "cashflow"
                      ? t("صافي التدفق والمصاريف", "Trésorerie nette & charges")
                      : t("نظرة شاملة: المبيعات مقابل التحصيل والمصاريف", "Vue globale : Ventes, encaissements & charges")}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                  {chartMode === "revenue"
                    ? t("منحنى الفواتير الصادرة في الفترة المحددة", "Courbe des factures émises sur la période")
                    : chartMode === "cashflow"
                      ? t("مقارنة التحصيل النقدي بالمصاريف اليومية", "Encaissements comparés aux charges")
                      : t("متابعة دقيقة لمعدل التحصيل ومتوسط الفاتورة والذمم", "Suivi du taux d'encaissement et panier moyen")}
                </p>
              </div>

              <div
                className="inline-flex p-1 rounded-xl border text-[11px] font-semibold"
                style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--v14-border)" }}
              >
                {(
                  [
                    { key: "revenue", ar: "المبيعات", fr: "Ventes" },
                    { key: "cashflow", ar: "الربح / المصاريف", fr: "Net / Charges" },
                    { key: "overview", ar: "نظرة عامة", fr: "Aperçu" },
                  ] as const
                ).map((m) => {
                  const active = chartMode === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setChartMode(m.key)}
                      className="px-3 py-1 rounded-lg transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: active ? "var(--v14-card)" : "transparent",
                        color: active ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                        boxShadow: active ? "var(--v14-shadow)" : "none",
                      }}
                    >
                      {isAr ? m.ar : m.fr}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Revenue Overview Quick KPI Strip */}
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("معدل التحصيل", "Taux d'encaissement")}
                </div>
                <div className="font-mono font-bold text-sm tabular-nums text-[var(--v14-positive)]">
                  {revenueOverview.collectionRate}%
                </div>
              </div>
              <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("متوسط الفاتورة", "Panier moyen")}
                </div>
                <div className="font-mono font-bold text-sm tabular-nums truncate">
                  {formatDZD(revenueOverview.avgOrderValue, lang)}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("مستحق التحصيل", "Reste à encaisser")}
                </div>
                <div
                  className="font-mono font-bold text-sm tabular-nums truncate"
                  style={{ color: revenueOverview.outstandingPeriod > 0 ? "var(--v14-alert)" : "var(--v14-ink)" }}
                >
                  {formatDZD(revenueOverview.outstandingPeriod, lang)}
                </div>
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`${period}-${chartMode}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                className="h-[250px] w-full"
              >
                {periodData.series.length === 0 ? (
                  <div
                    className="h-full rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-6"
                    style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
                  >
                    <LucideIcon name="ChartNoAxesCombined" size={24} className="opacity-45" />
                    <p className="text-xs font-medium">
                      {t("لا توجد بيانات مالية في هذه الفترة بعد.", "Aucune donnée financière sur cette période.")}
                    </p>
                    {canCreateSale && (
                      <button
                        type="button"
                        onClick={() => onNavigate("pos")}
                        className="mt-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white"
                        style={{ backgroundColor: primaryButtonBg, color: "#F4EEE7" }}
                      >
                        {t("إصدار أول فاتورة بيع", "Créer une première vente")}
                      </button>
                    )}
                  </div>
                ) : chartMode === "overview" ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={periodData.series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickFill }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: tickFill }} axisLine={false} tickLine={false} width={56} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val: number, name: string) => {
                          const lbl =
                            name === "revenue"
                              ? t("المبيعات", "Ventes")
                              : name === "collected"
                                ? t("المحصّل", "Encaissé")
                                : t("المصاريف", "Charges");
                          return [formatDZD(Number(val), lang), lbl];
                        }}
                      />
                      <Bar dataKey="revenue" fill={primaryStroke} radius={[5, 5, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="collected" fill={accentStroke} radius={[5, 5, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="expenses" fill={isDark ? "#FCA5A5" : "#991B1B"} radius={[5, 5, 0, 0]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={periodData.series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="v14PrimaryGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={primaryStroke} stopOpacity={isDark ? 0.25 : 0.14} />
                          <stop offset="100%" stopColor={primaryStroke} stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="v14AccentGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={accentStroke} stopOpacity={0.22} />
                          <stop offset="100%" stopColor={accentStroke} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: tickFill }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: tickFill }}
                        axisLine={false}
                        tickLine={false}
                        width={56}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val: number, name: string) => {
                          if (name === "invoices") return [val, t("عدد الفواتير", "Factures")];
                          const lbl =
                            name === "revenue"
                              ? t("المبيعات", "Ventes")
                              : name === "net"
                                ? t("الصافي", "Net")
                                : t("المصاريف", "Charges");
                          return [formatDZD(Number(val), lang), lbl];
                        }}
                        labelFormatter={(label, payload) => {
                          const count = payload?.[0]?.payload?.invoices;
                          return count !== undefined
                            ? `${label} • ${count} ${t("فاتورة", "fact.")}`
                            : String(label);
                        }}
                      />
                      {chartMode === "revenue" ? (
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke={primaryStroke}
                          strokeWidth={2.2}
                          fill="url(#v14PrimaryGrad)"
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 0, fill: accentStroke }}
                        />
                      ) : (
                        <>
                          <Area
                            type="monotone"
                            dataKey="net"
                            stroke={isDark ? "#6EE7B7" : "#166534"}
                            strokeWidth={2}
                            fill="url(#v14AccentGrad)"
                            dot={false}
                          />
                          <Area
                            type="monotone"
                            dataKey="expenses"
                            stroke={isDark ? "#FCA5A5" : "#991B1B"}
                            strokeWidth={1.8}
                            fillOpacity={0}
                            dot={false}
                          />
                        </>
                      )}
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Production & Stock Breakdown Donut Card */}
          <div className="afa-glass-card xl:col-span-4 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-bold">{t("التوزيع والتفصيل", "Répartition")}</h3>
              <div
                className="inline-flex p-0.5 rounded-lg border text-[11px] font-semibold"
                style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--v14-border)" }}
              >
                <button
                  type="button"
                  onClick={() => setBreakdownMode("stages")}
                  className="px-2.5 py-1 rounded-md transition-colors"
                  style={{
                    backgroundColor: breakdownMode === "stages" ? "var(--v14-card)" : "transparent",
                    color: breakdownMode === "stages" ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                  }}
                >
                  {t("الإنتاج", "Prod.")}
                </button>
                <button
                  type="button"
                  onClick={() => setBreakdownMode("stock")}
                  className="px-2.5 py-1 rounded-md transition-colors"
                  style={{
                    backgroundColor: breakdownMode === "stock" ? "var(--v14-card)" : "transparent",
                    color: breakdownMode === "stock" ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                  }}
                >
                  {t("المخزون", "Stock")}
                </button>
              </div>
            </div>

            {breakdownItems.length === 0 ? (
              <div
                className="flex-1 min-h-[210px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
                style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
              >
                <LucideIcon name="ChartPie" size={22} className="opacity-45" />
                <p className="text-xs">
                  {breakdownMode === "stages"
                    ? t("لا توجد أوامر إنتاج نشطة حالياً.", "Aucun ordre actif.")
                    : t("لا توجد قيمة مخزون مسجّلة بعد.", "Aucune valeur de stock.")}
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between gap-4">
                <div className="relative h-[168px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={breakdownItems}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={74}
                        paddingAngle={3}
                        strokeWidth={0}
                      >
                        {breakdownItems.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val: number) =>
                          breakdownMode === "stock"
                            ? formatDZD(Number(val), lang)
                            : `${val} ${t("أمر", "ordre(s)")}`
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-lg font-bold font-mono tabular-nums">
                      {breakdownMode === "stock" ? breakdownItems.length : breakdownTotal}
                    </span>
                    <span className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                      {breakdownMode === "stock" ? t("فئات", "catég.") : t("أوامر نشطة", "actifs")}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {breakdownItems.map((item) => {
                    const pct = breakdownTotal > 0 ? Math.round((item.value / breakdownTotal) * 100) : 0;
                    return (
                      <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="truncate" style={{ color: "var(--v14-ink-muted)" }}>
                            {item.name}
                          </span>
                        </div>
                        <span className="font-mono font-semibold tabular-nums shrink-0">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 3b. Row 3 — Deep Sales & Payment Analytics (6 cols + 6 cols) */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Top-Selling Models Horizontal Bar Chart */}
          <div className="afa-glass-card xl:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">{t("أكثر الموديلات مبيعاً", "Meilleures ventes")}</h3>
                <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("أعلى 5 موديلات حسب إيراد الفترة المحددة", "Top 5 modèles par chiffre d'affaires")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("models")}
                className="text-xs font-semibold hover:underline shrink-0"
                style={{ color: "var(--accent)" }}
              >
                {t("الكتالوج", "Catalogue")}
              </button>
            </div>

            {topProducts.length === 0 ? (
              <div
                className="h-[220px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
                style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
              >
                <LucideIcon name="Shirt" size={22} className="opacity-45" />
                <p className="text-xs">
                  {t("لا توجد مبيعات موديلات في هذه الفترة.", "Aucune vente de modèle sur cette période.")}
                </p>
              </div>
            ) : (
              <div className="h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topProducts} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: tickFill }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={108}
                      tick={{ fontSize: 11, fill: tickFill }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: number, _name: string, props: { payload?: { units?: number } }) => [
                        `${formatDZD(Number(val), lang)}${props?.payload?.units ? ` (${props.payload.units} ${t("قطعة", "pcs")})` : ""}`,
                        t("الإيراد", "Revenu"),
                      ]}
                    />
                    <Bar dataKey="revenue" fill={primaryStroke} radius={[0, 6, 6, 0]} maxBarSize={26} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Payment Methods vs Expense Categories Donut Chart */}
          <div className="afa-glass-card xl:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">
                  {channelMode === "payments"
                    ? t("توزيع طرق الدفع", "Modes de paiement")
                    : t("توزيع المصاريف", "Répartition des charges")}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                  {channelMode === "payments"
                    ? t("المبالغ المحصّلة حسب قناة الدفع", "Encaissements par moyen de paiement")
                    : t("فئات المصاريف في الفترة المحددة", "Postes de charges sur la période")}
                </p>
              </div>
              <div
                className="inline-flex p-0.5 rounded-lg border text-[11px] font-semibold"
                style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--v14-border)" }}
              >
                <button
                  type="button"
                  onClick={() => setChannelMode("payments")}
                  className="px-2.5 py-1 rounded-md transition-colors"
                  style={{
                    backgroundColor: channelMode === "payments" ? "var(--v14-card)" : "transparent",
                    color: channelMode === "payments" ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                  }}
                >
                  {t("طرق الدفع", "Paiements")}
                </button>
                <button
                  type="button"
                  onClick={() => setChannelMode("expenses")}
                  className="px-2.5 py-1 rounded-md transition-colors"
                  style={{
                    backgroundColor: channelMode === "expenses" ? "var(--v14-card)" : "transparent",
                    color: channelMode === "expenses" ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                  }}
                >
                  {t("المصاريف", "Charges")}
                </button>
              </div>
            </div>

            {channelItems.length === 0 ? (
              <div
                className="h-[220px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
                style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
              >
                <LucideIcon name="Wallet" size={22} className="opacity-45" />
                <p className="text-xs">
                  {channelMode === "payments"
                    ? t("لا توجد مدفوعات مسجّلة في هذه الفترة.", "Aucun paiement sur cette période.")
                    : t("لا توجد مصاريف مسجّلة في هذه الفترة.", "Aucune charge sur cette période.")}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
                <div className="relative h-[190px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={channelItems}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={54}
                        outerRadius={78}
                        paddingAngle={3}
                        strokeWidth={0}
                      >
                        {channelItems.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val: number) => formatDZD(Number(val), lang)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                    <span className="text-xs font-bold font-mono tabular-nums truncate max-w-[100px]">
                      {formatDZD(channelTotal, lang)}
                    </span>
                    <span className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                      {t("الإجمالي", "Total")}
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5 text-xs">
                  {channelItems.map((item) => {
                    const pct = channelTotal > 0 ? Math.round((item.value / channelTotal) * 100) : 0;
                    return (
                      <div key={item.name} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="truncate" style={{ color: "var(--v14-ink-muted)" }}>
                            {item.name}
                          </span>
                        </div>
                        <span className="font-mono font-semibold tabular-nums shrink-0">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 4. Row 4 — Operational Action Grid (6 cols + 6 cols) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Recent Sales & Invoices Table */}
          <div className="afa-glass-card lg:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{t("أحدث المبيعات والفواتير", "Factures récentes")}</h3>
              <button
                type="button"
                onClick={() => onNavigate("invoices")}
                className="text-xs font-semibold hover:underline"
                style={{ color: "var(--accent)" }}
              >
                {t("عرض الكل", "Tout voir")}
              </button>
            </div>

            {periodData.recentInvoices.length === 0 ? (
              <div
                className="flex-1 min-h-[180px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
                style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
              >
                <LucideIcon name="FileText" size={22} className="opacity-45" />
                <p className="text-xs">{t("لا توجد فواتير مسجّلة في هذه الفترة.", "Aucune facture sur cette période.")}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b" style={{ borderColor: "var(--v14-border-subtle)", color: "var(--v14-ink-muted)" }}>
                      <th className="pb-2.5 text-start font-medium">{t("رقم الفاتورة", "N°")}</th>
                      <th className="pb-2.5 text-start font-medium">{t("الزبونة", "Cliente")}</th>
                      <th className="pb-2.5 text-start font-medium hidden sm:table-cell">{t("التاريخ", "Date")}</th>
                      <th className="pb-2.5 text-end font-medium">{t("المبلغ", "Total")}</th>
                      <th className="pb-2.5 text-end font-medium">{t("الحالة", "Statut")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodData.recentInvoices.map((inv) => {
                      const badge = getInvoiceStatusStyle(inv.status);
                      return (
                        <tr
                          key={inv.id}
                          tabIndex={0}
                          onClick={() => {
                            if (onViewInvoice) onViewInvoice(inv.id);
                            else onNavigate("invoices");
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              if (onViewInvoice) onViewInvoice(inv.id);
                              else onNavigate("invoices");
                            }
                          }}
                          className="border-b last:border-b-0 cursor-pointer transition-colors hover:opacity-80"
                          style={{ borderColor: "var(--v14-border-subtle)" }}
                        >
                          <td className="py-3 pe-2 font-mono font-semibold whitespace-nowrap" style={{ color: "var(--accent)" }}>
                            {inv.invoiceNumber || inv.id.slice(0, 8)}
                          </td>
                          <td className="py-3 pe-2 truncate max-w-[140px]">{getCustomerName(inv.customerId)}</td>
                          <td className="py-3 pe-2 font-mono tabular-nums whitespace-nowrap hidden sm:table-cell" style={{ color: "var(--v14-ink-muted)" }}>
                            {inv.date}
                          </td>
                          <td className="py-3 pe-2 text-end font-mono font-semibold tabular-nums whitespace-nowrap">
                            {formatDZD(inv.total, lang)}
                          </td>
                          <td className="py-3 text-end whitespace-nowrap">
                            <span
                              className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              style={{ backgroundColor: badge.bg, color: badge.color }}
                            >
                              {isAr ? badge.ar : badge.fr}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Alerts & Active Production Tabbed Panel */}
          <div className="afa-glass-card lg:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex p-1 rounded-xl border text-xs font-semibold"
                style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--v14-border)" }}
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={opsTab === "alerts"}
                  onClick={() => setOpsTab("alerts")}
                  className="px-3 py-1 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  style={{
                    backgroundColor: opsTab === "alerts" ? "var(--v14-card)" : "transparent",
                    color: opsTab === "alerts" ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                    boxShadow: opsTab === "alerts" ? "var(--v14-shadow)" : "none",
                  }}
                >
                  <span>{t("تنبيهات نقص المخزون", "Alertes stock")}</span>
                  <span className="font-mono text-[10px] px-1.5 rounded-full" style={{ backgroundColor: lowStockMaterials.length > 0 ? "var(--v14-alert-soft)" : "var(--v14-positive-soft)", color: lowStockMaterials.length > 0 ? "var(--v14-alert)" : "var(--v14-positive)" }}>
                    {lowStockMaterials.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={opsTab === "production"}
                  onClick={() => setOpsTab("production")}
                  className="px-3 py-1 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  style={{
                    backgroundColor: opsTab === "production" ? "var(--v14-card)" : "transparent",
                    color: opsTab === "production" ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                    boxShadow: opsTab === "production" ? "var(--v14-shadow)" : "none",
                  }}
                >
                  <span>{t("أوامر الإنتاج الجارية", "Production en cours")}</span>
                  <span className="font-mono text-[10px] px-1.5 rounded-full" style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}>
                    {activeOrders.length}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(opsTab === "alerts" ? "inventory" : "production")}
                className="text-xs font-semibold hover:underline"
                style={{ color: "var(--accent)" }}
              >
                {t("إدارة", "Gérer")}
              </button>
            </div>

            <AnimatePresence mode="wait">
              {opsTab === "alerts" ? (
                <motion.div
                  key="alerts"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="flex-1 space-y-2 max-h-[240px] overflow-y-auto"
                >
                  {lowStockMaterials.length === 0 ? (
                    <div
                      className="min-h-[160px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
                      style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
                    >
                      <LucideIcon name="ShieldCheck" size={22} className="opacity-50 text-[#166534] dark:text-[#6EE7B7]" />
                      <p className="text-xs">{t("جميع المواد الأولية فوق الحد الأدنى الآمن.", "Toutes les matières sont au-dessus du seuil.")}</p>
                    </div>
                  ) : (
                    lowStockMaterials.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-xl border flex items-center justify-between gap-3 text-xs"
                        style={{ borderColor: "var(--v14-border)", backgroundColor: "var(--v14-alert-soft)" }}
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">{isAr ? m.nameAr : m.nameFr}</div>
                          <div className="text-[11px] font-mono opacity-75">{m.code} • {m.location}</div>
                        </div>
                        <span className="font-mono font-bold tabular-nums shrink-0" style={{ color: "var(--v14-alert)" }}>
                          {m.stock} / {m.minStock} {m.unit}
                        </span>
                      </div>
                    ))
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="production"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="flex-1 space-y-2.5 max-h-[240px] overflow-y-auto"
                >
                  {activeOrders.length === 0 ? (
                    <div
                      className="min-h-[160px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
                      style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
                    >
                      <LucideIcon name="Factory" size={22} className="opacity-45" />
                      <p className="text-xs">{t("لا توجد أوامر إنتاج جارية حالياً.", "Aucun ordre de production actif.")}</p>
                    </div>
                  ) : (
                    activeOrders.slice(0, 6).map((po) => {
                      const stageObj = stages.find((s) => s.code === po.stageCode);
                      return (
                        <div
                          key={po.id}
                          className="p-3 rounded-xl border space-y-2 text-xs"
                          style={{ borderColor: "var(--v14-border)" }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold truncate">{getModelName(po.modelId)}</span>
                            <span className="font-mono text-[11px] font-semibold tabular-nums" style={{ color: "var(--accent)" }}>
                              {po.progress}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
                            <div
                              className="h-full rounded-full transition-transform duration-300"
                              style={{
                                backgroundColor: stageObj?.colorHex || accentStroke,
                                transformOrigin: isAr ? "right" : "left",
                                transform: `scaleX(${Math.max(0.04, po.progress / 100)})`,
                              }}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: "var(--v14-ink-muted)" }}>
                            <span className="truncate">
                              {stageObj ? (isAr ? stageObj.nameAr : stageObj.nameFr) : po.stageCode}
                              {po.artisan ? ` • ${po.artisan}` : ""}
                            </span>
                            <span className="font-mono tabular-nums shrink-0">{po.qty} {t("قطعة", "pcs")}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* 5. Row 5 — Customer Management & Top Buyers Panel */}
        <section className="afa-glass-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: isDark ? "rgba(228, 208, 174, 0.14)" : "rgba(100, 40, 62, 0.1)",
                  color: "var(--accent)",
                }}
              >
                <LucideIcon name="Users" size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">
                  {t("إدارة وأفضل الزبونات", "Gestion & meilleures clientes")}
                </h3>
                <p className="text-xs truncate" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("العميلات الأكثر شراءً والرصيد المتبقي للتحصيل", "Top clientes par achats et soldes à encaisser")}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span
                className="px-2.5 py-1 rounded-full font-mono font-semibold tabular-nums"
                style={{ backgroundColor: "var(--v14-pill-bg)", color: "var(--v14-ink)" }}
              >
                {customerAnalytics.totalCustomers} {t("زبونة", "clientes")}
              </span>
              <span
                className="px-2.5 py-1 rounded-full font-mono font-semibold tabular-nums"
                style={{ backgroundColor: "var(--v14-positive-soft)", color: "var(--v14-positive)" }}
              >
                {customerAnalytics.activeBuyers} {t("نشطة", "actives")}
              </span>
              {customerAnalytics.outstandingTotal > 0 && (
                <span
                  className="px-2.5 py-1 rounded-full font-mono font-semibold tabular-nums"
                  style={{ backgroundColor: "var(--v14-alert-soft)", color: "var(--v14-alert)" }}
                >
                  {t("ذمم:", "Solde:")} {formatDZD(customerAnalytics.outstandingTotal, lang)}
                </span>
              )}
              {canViewCustomers && (
                <button
                  type="button"
                  onClick={() => onNavigate("customers")}
                  className="min-h-[34px] px-3.5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>{t("إدارة الزبونات", "Gérer clientes")}</span>
                </button>
              )}
            </div>
          </div>

          {customerAnalytics.topCustomers.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-6 text-center text-xs space-y-2"
              style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
            >
              <LucideIcon name="Users" size={22} className="mx-auto opacity-45" />
              <p>
                {t(
                  "لا توجد ملفات زبونات مسجّلة بعد — أضيفي أول زبونة من قسم الزبونات أو عند إنشاء فاتورة.",
                  "Aucune cliente enregistrée pour le moment."
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
              {customerAnalytics.topCustomers.map((cust, idx) => {
                const initials = (cust.name || "C").trim().slice(0, 2).toUpperCase();
                return (
                  <button
                    key={cust.id}
                    type="button"
                    onClick={() => {
                      if (canViewCustomers) onNavigate("customers");
                    }}
                    className="afa-glass-card afa-glass-hover rounded-xl p-3.5 text-start flex flex-col justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0"
                        style={{
                          backgroundColor: idx === 0 ? "#64283E" : isDark ? "rgba(228,208,174,0.16)" : "rgba(228,208,174,0.55)",
                          color: idx === 0 ? "#E4D0AE" : "var(--v14-ink)",
                        }}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{cust.name}</div>
                        <div className="text-[10px] truncate" style={{ color: "var(--v14-ink-muted)" }}>
                          {cust.city || cust.phone || t("ملف عميلة", "Cliente")}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t flex items-end justify-between gap-2 text-[11px]" style={{ borderColor: "var(--v14-border-subtle)" }}>
                      <div className="min-w-0">
                        <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                          {cust.ordersCount > 0
                            ? t(`${cust.ordersCount} فاتورة`, `${cust.ordersCount} fact.`)
                            : t("إجمالي الشراء", "Total achats")}
                        </div>
                        <div className="font-mono font-bold tabular-nums truncate" style={{ color: "var(--accent)" }}>
                          {formatDZD(cust.computedSpend, lang)}
                        </div>
                      </div>
                      {Number(cust.balance || 0) > 0 && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold shrink-0"
                          style={{ backgroundColor: "var(--v14-alert-soft)", color: "var(--v14-alert)" }}
                        >
                          {formatDZD(Number(cust.balance), lang)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </MotionConfig>
  );
}
