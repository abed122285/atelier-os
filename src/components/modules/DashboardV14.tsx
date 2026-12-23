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
  ComposedChart,
  Line,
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
import {
  BI_COLORS,
  BI_PALETTE_DARK,
  BI_PALETTE_LIGHT,
  formatCompactTick,
  InventoryAndProductionHealthRow,
  ProfitAndSalesBreakdownRow,
} from "@/components/modules/DashboardAnalyticsPanels";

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

interface SeriesPoint {
  isoDate: string;
  label: string;
  revenue: number;
  prevRevenue: number;
  movingAvg: number;
  collected: number;
  expenses: number;
  net: number;
  invoices: number;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const DAY_MS = 24 * 60 * 60 * 1000;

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

function msToIsoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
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
      return {
        bg: "var(--v14-alert-soft)",
        color: "var(--v14-alert)",
        ar: status === "CANCELLED" ? "ملغاة" : "متأخرة",
        fr: status === "CANCELLED" ? "Annulée" : "En retard",
      };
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

  const biPalette = isDark ? BI_PALETTE_DARK : BI_PALETTE_LIGHT;
  const revColor = isDark ? BI_COLORS.blueDark : BI_COLORS.blue;
  const collectedColor = isDark ? BI_COLORS.emeraldDark : BI_COLORS.emerald;
  const avgLineColor = isDark ? BI_COLORS.indigoDark : BI_COLORS.indigo;
  const prevColor = isDark ? BI_COLORS.slateDark : BI_COLORS.slate;
  const expenseColor = isDark ? BI_COLORS.roseDark : BI_COLORS.rose;
  const amberColor = isDark ? BI_COLORS.amberDark : BI_COLORS.amber;
  const primaryButtonBg = "#64283E"; // Atelier Wine reserved for brand action buttons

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
  const canViewCustomers = hasPermission(authUser, "customers.view");

  // Continuous timeline analytics strictly derived from live Supabase state
  const periodData = useMemo(() => {
    const todayMs = parseIsoDayMs(kpis.currentDateIso) ?? Date.now();
    const spec = PERIOD_OPTIONS.find((p) => p.key === period) || PERIOD_OPTIONS[2];
    const minMs = spec.days === null ? null : todayMs - (spec.days - 1) * DAY_MS;
    const prevMinMs = spec.days === null ? null : minMs! - spec.days * DAY_MS;
    const prevMaxMs = spec.days === null ? null : minMs! - DAY_MS;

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

    // Index actual daily records
    const dayCurr = new Map<string, { revenue: number; collected: number; expenses: number; invoices: number }>();
    const dayPrev = new Map<string, number>();

    for (const inv of currentInvoices) {
      const iso = (inv.date || "").slice(0, 10);
      if (!iso) continue;
      const cur = dayCurr.get(iso) || { revenue: 0, collected: 0, expenses: 0, invoices: 0 };
      cur.revenue += Number(inv.total || 0);
      cur.collected += Number(inv.paid || 0);
      cur.invoices += 1;
      dayCurr.set(iso, cur);
    }
    for (const ex of currentExpenses) {
      const iso = (ex.date || "").slice(0, 10);
      if (!iso) continue;
      const cur = dayCurr.get(iso) || { revenue: 0, collected: 0, expenses: 0, invoices: 0 };
      cur.expenses += Number(ex.amount || 0);
      dayCurr.set(iso, cur);
    }
    for (const inv of prevInvoices) {
      const iso = (inv.date || "").slice(0, 10);
      if (!iso) continue;
      dayPrev.set(iso, (dayPrev.get(iso) || 0) + Number(inv.total || 0));
    }

    const rawSeries: Omit<SeriesPoint, "movingAvg">[] = [];
    const hasCurrentData = currentInvoices.length > 0 || currentExpenses.length > 0;

    if (hasCurrentData) {
      if (period === "TODAY") {
        // Show crisp comparison bars for Today rather than a single lonely dot
        const iso = msToIsoDay(todayMs);
        rawSeries.push({
          isoDate: iso,
          label: t("اليوم", "Auj."),
          revenue,
          prevRevenue,
          collected,
          expenses: totalExpenses,
          net: netCashFlow,
          invoices: currentInvoices.length,
        });
      } else if (period === "7D" || period === "30D") {
        const span = period === "7D" ? 7 : 30;
        const startMs = todayMs - (span - 1) * DAY_MS;
        for (let i = 0; i < span; i++) {
          const curMs = startMs + i * DAY_MS;
          const prevMs = curMs - span * DAY_MS;
          const curIso = msToIsoDay(curMs);
          const prevIso = msToIsoDay(prevMs);
          const d = dayCurr.get(curIso) || { revenue: 0, collected: 0, expenses: 0, invoices: 0 };
          rawSeries.push({
            isoDate: curIso,
            label: formatShortDate(curIso, lang),
            revenue: d.revenue,
            prevRevenue: dayPrev.get(prevIso) || 0,
            collected: d.collected,
            expenses: d.expenses,
            net: d.collected - d.expenses,
            invoices: d.invoices,
          });
        }
      } else if (period === "90D") {
        // Aggregate cleanly into 13 weekly buckets ending today
        const startMs = todayMs - 90 * DAY_MS;
        for (let w = 0; w < 13; w++) {
          const wStart = startMs + w * 7 * DAY_MS;
          const wEnd = Math.min(todayMs, wStart + 6 * DAY_MS);
          let wRev = 0;
          let wPrev = 0;
          let wCol = 0;
          let wExp = 0;
          let wCnt = 0;
          for (let ms = wStart; ms <= wEnd; ms += DAY_MS) {
            const iso = msToIsoDay(ms);
            const pIso = msToIsoDay(ms - 90 * DAY_MS);
            const d = dayCurr.get(iso);
            if (d) {
              wRev += d.revenue;
              wCol += d.collected;
              wExp += d.expenses;
              wCnt += d.invoices;
            }
            wPrev += dayPrev.get(pIso) || 0;
          }
          const endIso = msToIsoDay(wEnd);
          rawSeries.push({
            isoDate: endIso,
            label: formatShortDate(endIso, lang),
            revenue: wRev,
            prevRevenue: wPrev,
            collected: wCol,
            expenses: wExp,
            net: wCol - wExp,
            invoices: wCnt,
          });
        }
      } else {
        // ALL period: pad ±3 days when only 1 active day exists so the curve forms a clean peak
        const allDays = Array.from(dayCurr.keys()).sort();
        const firstMs = parseIsoDayMs(allDays[0]) ?? todayMs;
        const lastMs = parseIsoDayMs(allDays[allDays.length - 1]) ?? todayMs;
        const spanDays = Math.round((lastMs - firstMs) / DAY_MS);
        const startMs = spanDays < 6 ? firstMs - 3 * DAY_MS : firstMs;
        const endMs = spanDays < 6 ? lastMs + 3 * DAY_MS : lastMs;
        const stepDays = spanDays > 60 ? Math.ceil(spanDays / 24) : 1;

        for (let ms = startMs; ms <= endMs; ms += stepDays * DAY_MS) {
          let bRev = 0;
          let bCol = 0;
          let bExp = 0;
          let bCnt = 0;
          const bEnd = Math.min(endMs, ms + (stepDays - 1) * DAY_MS);
          for (let dMs = ms; dMs <= bEnd; dMs += DAY_MS) {
            const d = dayCurr.get(msToIsoDay(dMs));
            if (d) {
              bRev += d.revenue;
              bCol += d.collected;
              bExp += d.expenses;
              bCnt += d.invoices;
            }
          }
          const iso = msToIsoDay(bEnd);
          rawSeries.push({
            isoDate: iso,
            label: formatShortDate(iso, lang),
            revenue: bRev,
            prevRevenue: 0,
            collected: bCol,
            expenses: bExp,
            net: bCol - bExp,
            invoices: bCnt,
          });
        }
      }
    }

    // Trailing 3-point moving average for smooth trend line
    const series: SeriesPoint[] = rawSeries.map((pt, idx) => {
      const lo = Math.max(0, idx - 2);
      let sum = 0;
      for (let j = lo; j <= idx; j++) sum += rawSeries[j].revenue;
      return { ...pt, movingAvg: Math.round(sum / (idx - lo + 1)) };
    });

    const hasPrevData = series.some((s) => s.prevRevenue > 0);
    const sparkSeries = series.slice(-14);

    return {
      currentInvoices,
      currentExpenses,
      revenue,
      prevRevenue,
      revenueDelta: computeDeltaPercent(revenue, prevRevenue),
      collected,
      totalExpenses,
      netCashFlow,
      cashFlowDelta: computeDeltaPercent(netCashFlow, prevNetCashFlow),
      series,
      sparkSeries,
      hasPrevData,
      hasCurrentData,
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

  // Breakdown Donut (Stages vs Inventory Value by Category)
  const breakdownItems = useMemo(() => {
    if (breakdownMode === "stages") {
      return stages
        .map((st, idx) => ({
          name: isAr ? st.nameAr : st.nameFr,
          value: activeOrders.filter((po) => po.stageCode === st.code).length,
          color: st.colorHex || biPalette[idx % biPalette.length],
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
        color: biPalette[idx % biPalette.length],
      }));
  }, [breakdownMode, stages, activeOrders, materials, categories, finishedStockValue, isAr, biPalette]);

  const breakdownTotal = breakdownItems.reduce((sum, item) => sum + item.value, 0);

  // Payment methods vs Expense categories
  const channelItems = useMemo(() => {
    const map = new Map<string, { value: number; count: number }>();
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
                : m === "CIB"
                  ? "CIB / Edahabia"
                  : m;
        const cur = map.get(label) || { value: 0, count: 0 };
        cur.value += Number(inv.paid || inv.total || 0);
        cur.count += 1;
        map.set(label, cur);
      }
    } else {
      for (const ex of periodData.currentExpenses) {
        const label = ex.category || t("أخرى", "Autre");
        const cur = map.get(label) || { value: 0, count: 0 };
        cur.value += Number(ex.amount || 0);
        cur.count += 1;
        map.set(label, cur);
      }
    }
    return Array.from(map.entries())
      .filter(([, d]) => d.value > 0)
      .sort((a, b) => b[1].value - a[1].value)
      .slice(0, 6)
      .map(([name, d], idx) => ({
        name,
        value: d.value,
        count: d.count,
        color: biPalette[idx % biPalette.length],
      }));
  }, [channelMode, periodData.currentInvoices, periodData.currentExpenses, isAr, biPalette]);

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
    backgroundColor: isDark ? "#1E1621" : "#FFFFFF",
    border: `1px solid ${isDark ? "rgba(148,163,184,0.28)" : "#E2E8F0"}`,
    borderRadius: "12px",
    boxShadow: "0 12px 28px rgba(15, 23, 42, 0.14)",
    color: isDark ? "#F8FAFC" : "#0F172A",
    fontSize: "12px",
  };

  const gridStroke = isDark ? "rgba(148,163,184,0.16)" : "#E2E8F0";
  const tickFill = isDark ? "#CBD5E1" : "#64748B";
  const useSingleDayBars = period === "TODAY" && periodData.series.length === 1;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative isolate space-y-5 sm:space-y-6 w-full min-w-0" style={{ color: "var(--v14-ink)" }}>
        {/* Subtle Corporate Ambient Depth */}
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-3xl" aria-hidden="true">
          <div
            className="absolute -top-24 -end-20 w-72 h-72 rounded-full blur-3xl opacity-20 dark:opacity-15"
            style={{ background: "radial-gradient(circle, #2563EB 0%, transparent 72%)" }}
          />
          <div
            className="absolute top-60 -start-24 w-80 h-80 rounded-full blur-3xl opacity-20 dark:opacity-12"
            style={{ background: "radial-gradient(circle, #7C3AED 0%, transparent 72%)" }}
          />
          <div
            className="absolute -bottom-24 end-1/4 w-80 h-80 rounded-full blur-3xl opacity-15 dark:opacity-12"
            style={{ background: "radial-gradient(circle, #10B981 0%, transparent 74%)" }}
          />
        </div>

        {/* 1. Executive Top Header (no clipping on mobile!) */}
        <section className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium" style={{ color: "var(--v14-ink-muted)" }}>
              <span>{getAlgiersGreeting(isAr)}</span>
              <span aria-hidden="true" className="opacity-40">/</span>
              <span dir="ltr" className="font-mono tabular-nums">{kpis.currentDateIso}</span>
            </div>
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight leading-snug break-words">
              {t(
                `لوحة القيادة • ${state.workshop.nameAr || "ورشة عفاف الاصلي"}`,
                `Tableau de bord • ${state.workshop.nameFr || "Maison AFAF EL ASSLI"}`
              )}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Period Filter Pills */}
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
                      color: active ? "#FFFFFF" : "var(--v14-ink-muted)",
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="v14-period-pill"
                        transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                        className="absolute inset-0 rounded-full"
                        style={{ backgroundColor: primaryButtonBg }}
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
                className="min-h-[38px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-opacity hover:opacity-90"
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

        {/* 2. Row 1 — 4 Executive KPI Cards */}
        <motion.section
          variants={kpiContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          {/* KPI 1: Total Revenue */}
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
              <div className="space-y-1.5 min-w-0 flex-1">
                <div dir="ltr" className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight whitespace-nowrap" style={{ textAlign: isAr ? "right" : "left" }}>
                  <CountUp value={periodData.revenue} formatter={(v) => formatDZD(v, lang)} />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {periodData.revenueDelta !== null ? (
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums"
                      style={{
                        backgroundColor:
                          periodData.revenueDelta >= 0 ? "var(--v14-positive-soft)" : "var(--v14-alert-soft)",
                        color: periodData.revenueDelta >= 0 ? collectedColor : expenseColor,
                      }}
                    >
                      {periodData.revenueDelta >= 0 ? "+" : ""}
                      {periodData.revenueDelta}%
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono tabular-nums"
                      style={{ backgroundColor: `${revColor}18`, color: revColor }}
                    >
                      {periodData.currentInvoices.length} {t("فاتورة", "fact.")}
                    </span>
                  )}
                  <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
                    {revenueOverview.collectionRate}% {t("تحصيل", "encaissé")}
                  </span>
                </div>
              </div>

              {periodData.sparkSeries.length > 1 && (
                <div className="w-20 h-10 shrink-0" aria-hidden="true" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={periodData.sparkSeries}>
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke={revColor}
                        strokeWidth={2}
                        fill={revColor}
                        fillOpacity={0.14}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
              <div
                className="h-full rounded-full transition-transform duration-500"
                style={{
                  backgroundColor: revColor,
                  transformOrigin: isAr ? "right" : "left",
                  transform: `scaleX(${periodData.revenue > 0 ? Math.max(0.06, revenueOverview.collectionRate / 100) : 0.02})`,
                }}
              />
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
              <div dir="ltr" className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight whitespace-nowrap" style={{ textAlign: isAr ? "right" : "left" }}>
                <CountUp value={periodData.netCashFlow} formatter={(v) => formatDZD(v, lang)} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {periodData.cashFlowDelta !== null && (
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full font-mono font-semibold tabular-nums"
                    style={{
                      backgroundColor:
                        periodData.cashFlowDelta >= 0 ? "var(--v14-positive-soft)" : "var(--v14-alert-soft)",
                      color: periodData.cashFlowDelta >= 0 ? collectedColor : expenseColor,
                    }}
                  >
                    {periodData.cashFlowDelta >= 0 ? "+" : ""}
                    {periodData.cashFlowDelta}%
                  </span>
                )}
                <span className="font-mono tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("مصاريف:", "Charges:")}{" "}
                  <span dir="ltr" className="whitespace-nowrap">{formatDZD(periodData.totalExpenses, lang)}</span>
                </span>
              </div>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
              <div
                className="h-full rounded-full transition-transform duration-500"
                style={{
                  backgroundColor: periodData.netCashFlow >= 0 ? collectedColor : expenseColor,
                  transformOrigin: isAr ? "right" : "left",
                  transform: `scaleX(${
                    periodData.collected > 0
                      ? Math.max(0.06, Math.min(1, Math.abs(periodData.netCashFlow) / Math.max(periodData.collected, periodData.totalExpenses, 1)))
                      : 0.02
                  })`,
                }}
              />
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
              <div dir="ltr" className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight whitespace-nowrap" style={{ textAlign: isAr ? "right" : "left" }}>
                <CountUp value={totalStockValue} formatter={(v) => formatDZD(v, lang)} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{
                    backgroundColor: lowStockMaterials.length > 0 ? "var(--v14-alert-soft)" : "var(--v14-positive-soft)",
                    color: lowStockMaterials.length > 0 ? expenseColor : collectedColor,
                  }}
                >
                  {lowStockMaterials.length > 0
                    ? t(`${lowStockMaterials.length} تنبيه نقص`, `${lowStockMaterials.length} alerte(s)`)
                    : t("المخزون مستقر", "Stock sain")}
                </span>
                <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
                  {materials.length} {t("مادة", "mat.")}
                </span>
              </div>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden flex" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
              <div
                className="h-full"
                style={{
                  width: `${totalStockValue > 0 ? Math.round((rawStockValue / totalStockValue) * 100) : 50}%`,
                  backgroundColor: avgLineColor,
                }}
              />
              <div
                className="h-full"
                style={{
                  width: `${totalStockValue > 0 ? Math.round((finishedStockValue / totalStockValue) * 100) : 0}%`,
                  backgroundColor: amberColor,
                }}
              />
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
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums">
                  <CountUp value={activeOrders.length} />
                </div>
                <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
                  {completionRate}% {t("إنجاز", "terminés")}
                </span>
              </div>
              <div className="text-[11px]" style={{ color: "var(--v14-ink-muted)" }}>
                {completedOrdersCount} {t("مكتمل من أصل", "terminé(s) sur")} {productionOrders.length}
              </div>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
              <div
                className="h-full rounded-full transition-transform duration-500"
                style={{
                  backgroundColor: avgLineColor,
                  transformOrigin: isAr ? "right" : "left",
                  transform: `scaleX(${Math.max(0.03, completionRate / 100)})`,
                }}
              />
            </div>
          </motion.div>
        </motion.section>

        {/* 3. Row 2 — Continuous Executive Timeline (8 cols) + Corporate Breakdown Donut (4 cols) */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Primary Analytics ComposedChart */}
          <div className="afa-glass-card xl:col-span-8 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">
                  {chartMode === "revenue"
                    ? t("تحليل المبيعات والاتجاه الزمني", "Courbe des ventes & tendance")
                    : chartMode === "cashflow"
                      ? t("التدفق النقدي والمصاريف اليومية", "Trésorerie & charges")
                      : t("مقارنة شاملة: المبيعات، التحصيل والمصاريف", "Comparatif : Ventes, encaissé & charges")}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                  {chartMode === "revenue"
                    ? t(
                        "خط زمني متصل مع متوسط متحرك ومقارنة الفترة السابقة",
                        "Série continue, moyenne mobile et période précédente"
                      )
                    : chartMode === "cashflow"
                      ? t("مقارنة التحصيل النقدي الفعلي بالمصاريف", "Encaissements comparés aux charges")
                      : t("تحليل الأداء المالي لكل فترة زمنية", "Performance financière par intervalle")}
                </p>
              </div>

              <div
                className="inline-flex p-1 rounded-xl border text-[11px] font-semibold"
                style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--v14-border)" }}
              >
                {(
                  [
                    { key: "revenue", ar: "المبيعات", fr: "Ventes" },
                    { key: "cashflow", ar: "السيولة", fr: "Flux" },
                    { key: "overview", ar: "مقارنة", fr: "Comparatif" },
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

            {/* Responsive Quick KPI Strip — NEVER truncates 280 500 د.ج on mobile! */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2.5">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("معدل التحصيل", "Taux encaissement")}
                </div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5" style={{ color: collectedColor }}>
                  {revenueOverview.collectionRate}%
                </div>
              </div>
              <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2.5">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("عدد الفواتير", "Factures")}
                </div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5" style={{ color: revColor }}>
                  {revenueOverview.invoiceCount}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2.5">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("متوسط الفاتورة", "Panier moyen")}
                </div>
                <div dir="ltr" className="font-mono font-bold text-xs sm:text-sm tabular-nums mt-0.5 whitespace-nowrap" style={{ textAlign: isAr ? "right" : "left" }}>
                  {formatDZD(revenueOverview.avgOrderValue, lang)}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2.5">
                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                  {t("مستحق التحصيل", "Reste à encaisser")}
                </div>
                <div
                  dir="ltr"
                  className="font-mono font-bold text-xs sm:text-sm tabular-nums mt-0.5 whitespace-nowrap"
                  style={{
                    color: revenueOverview.outstandingPeriod > 0 ? expenseColor : "var(--v14-ink)",
                    textAlign: isAr ? "right" : "left",
                  }}
                >
                  {formatDZD(revenueOverview.outstandingPeriod, lang)}
                </div>
              </div>
            </div>

            {/* Clean Color Legend */}
            {periodData.hasCurrentData && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]" style={{ color: "var(--v14-ink-muted)" }}>
                {chartMode === "revenue" ? (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: revColor }} />
                      {t("الإيرادات", "Revenus")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-0.5 rounded-full" style={{ backgroundColor: avgLineColor }} />
                      {t("المتوسط المتحرك", "Moyenne mobile")}
                    </span>
                    {periodData.hasPrevData && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 h-0.5 border-t-2 border-dashed" style={{ borderColor: prevColor }} />
                        {t("الفترة السابقة", "Période préc.")}
                      </span>
                    )}
                  </>
                ) : chartMode === "cashflow" ? (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: collectedColor }} />
                      {t("المحصّل", "Encaissé")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: expenseColor }} />
                      {t("المصاريف", "Charges")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-0.5 rounded-full" style={{ backgroundColor: revColor }} />
                      {t("الصافي", "Solde net")}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: revColor }} />
                      {t("المبيعات", "Ventes")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: collectedColor }} />
                      {t("المحصّل", "Encaissé")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: expenseColor }} />
                      {t("المصاريف", "Charges")}
                    </span>
                  </>
                )}
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={`${period}-${chartMode}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                className="h-[260px] w-full"
                dir="ltr"
              >
                {!periodData.hasCurrentData ? (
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
                        className="mt-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold"
                        style={{ backgroundColor: primaryButtonBg, color: "#F4EEE7" }}
                      >
                        {t("إصدار أول فاتورة بيع", "Créer une première vente")}
                      </button>
                    )}
                  </div>
                ) : chartMode === "overview" || useSingleDayBars ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={periodData.series} margin={{ top: 10, right: 12, left: 0, bottom: 2 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: tickFill }}
                        minTickGap={24}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: tickFill }}
                        tickFormatter={formatCompactTick}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                      />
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
                      <Bar dataKey="revenue" fill={revColor} radius={[6, 6, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="collected" fill={collectedColor} radius={[6, 6, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="expenses" fill={expenseColor} radius={[6, 6, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={periodData.series} margin={{ top: 10, right: 12, left: 0, bottom: 2 }}>
                      <defs>
                        <linearGradient id="biBlueGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={revColor} stopOpacity={isDark ? 0.34 : 0.22} />
                          <stop offset="100%" stopColor={revColor} stopOpacity={0.01} />
                        </linearGradient>
                        <linearGradient id="biGreenGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={collectedColor} stopOpacity={0.22} />
                          <stop offset="100%" stopColor={collectedColor} stopOpacity={0.01} />
                        </linearGradient>
                        <linearGradient id="biRoseGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={expenseColor} stopOpacity={0.18} />
                          <stop offset="100%" stopColor={expenseColor} stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: tickFill }}
                        minTickGap={26}
                        interval="preserveStartEnd"
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: tickFill }}
                        tickFormatter={formatCompactTick}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val: number, name: string) => {
                          const labels: Record<string, string> = {
                            revenue: t("المبيعات", "Ventes"),
                            movingAvg: t("المتوسط المتحرك", "Moyenne mobile"),
                            prevRevenue: t("الفترة السابقة", "Période préc."),
                            collected: t("المحصّل", "Encaissé"),
                            expenses: t("المصاريف", "Charges"),
                            net: t("الصافي", "Solde net"),
                          };
                          return [formatDZD(Number(val), lang), labels[name] || name];
                        }}
                        labelFormatter={(label, payload) => {
                          const count = payload?.[0]?.payload?.invoices;
                          return count > 0
                            ? `${label} • ${count} ${t("فاتورة", "fact.")}`
                            : String(label);
                        }}
                      />
                      {chartMode === "revenue" ? (
                        <>
                          <Area
                            type="monotone"
                            dataKey="revenue"
                            stroke={revColor}
                            strokeWidth={2.4}
                            fill="url(#biBlueGrad)"
                            dot={{ r: 2, fill: revColor, strokeWidth: 0 }}
                            activeDot={{ r: 5, fill: revColor, stroke: "#FFFFFF", strokeWidth: 2 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="movingAvg"
                            stroke={avgLineColor}
                            strokeWidth={2}
                            dot={false}
                            activeDot={{ r: 4, fill: avgLineColor }}
                          />
                          {periodData.hasPrevData && (
                            <Line
                              type="monotone"
                              dataKey="prevRevenue"
                              stroke={prevColor}
                              strokeWidth={1.6}
                              strokeDasharray="4 4"
                              dot={false}
                            />
                          )}
                        </>
                      ) : (
                        <>
                          <Area
                            type="monotone"
                            dataKey="collected"
                            stroke={collectedColor}
                            strokeWidth={2}
                            fill="url(#biGreenGrad)"
                            dot={false}
                          />
                          <Area
                            type="monotone"
                            dataKey="expenses"
                            stroke={expenseColor}
                            strokeWidth={1.8}
                            fill="url(#biRoseGrad)"
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="net"
                            stroke={revColor}
                            strokeWidth={2.2}
                            dot={false}
                          />
                        </>
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Breakdown Donut Card (Stages vs Stock Value by Category) */}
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
                <div className="relative h-[180px] w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={breakdownItems}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={78}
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
                        <div className="flex items-center gap-2 shrink-0">
                          {breakdownMode === "stock" && (
                            <span dir="ltr" className="text-[11px] font-mono tabular-nums text-[var(--v14-ink-muted)]">
                              {formatCompactTick(item.value)}
                            </span>
                          )}
                          <span className="font-mono font-semibold tabular-nums">{pct}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 4. Row 3 — Profit Margin & Cost Structure + Multi-Dimension Sales Breakdown */}
        <ProfitAndSalesBreakdownRow
          invoices={periodData.currentInvoices}
          expenses={periodData.currentExpenses}
          finishedProducts={finishedProducts}
          models={models}
          customers={customers}
          onNavigate={onNavigate}
          lang={lang}
          isDark={isDark}
          t={t}
          tooltipStyle={tooltipStyle}
          gridStroke={gridStroke}
          tickFill={tickFill}
        />

        {/* 5. Row 4 — Inventory Health vs Threshold + Dynamic Production Funnel */}
        <InventoryAndProductionHealthRow
          materials={materials}
          productionOrders={productionOrders}
          stages={stages}
          onNavigate={onNavigate}
          lang={lang}
          isDark={isDark}
          t={t}
        />

        {/* 6. Row 5 — Payment/Expense Channels Donut + Recent Invoices */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Payment Methods vs Expense Categories Donut Chart */}
          <div className="afa-glass-card xl:col-span-5 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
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
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="relative h-[180px] w-[180px] shrink-0" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={channelItems}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={80}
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
                    <span dir="ltr" className="text-xs font-bold font-mono tabular-nums whitespace-nowrap">
                      {formatDZD(channelTotal, lang)}
                    </span>
                    <span className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                      {t("الإجمالي", "Total")}
                    </span>
                  </div>
                </div>
                <div className="w-full space-y-2.5 text-xs">
                  {channelItems.map((item) => {
                    const pct = channelTotal > 0 ? Math.round((item.value / channelTotal) * 100) : 0;
                    return (
                      <div
                        key={item.name}
                        className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/35 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{item.name}</div>
                            <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
                              {item.count} {t("عملية", "opér.")}
                            </div>
                          </div>
                        </div>
                        <div className="text-end shrink-0">
                          <div dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap">
                            {formatDZD(item.value, lang)}
                          </div>
                          <div className="text-[10px] font-mono tabular-nums" style={{ color: item.color }}>
                            {pct}%
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Recent Sales & Invoices Table */}
          <div className="afa-glass-card xl:col-span-7 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{t("أحدث المبيعات والفواتير", "Factures récentes")}</h3>
              <button
                type="button"
                onClick={() => onNavigate("invoices")}
                className="text-xs font-semibold hover:underline"
                style={{ color: revColor }}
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
              <>
                {/* Mobile Cards */}
                <div className="space-y-2.5 sm:hidden">
                  {periodData.recentInvoices.map((inv) => {
                    const badge = getInvoiceStatusStyle(inv.status);
                    return (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => {
                          if (onViewInvoice) onViewInvoice(inv.id);
                          else onNavigate("invoices");
                        }}
                        className="w-full text-start rounded-xl border p-3 flex items-center justify-between gap-3"
                        style={{ borderColor: "var(--v14-border-subtle)" }}
                      >
                        <div className="min-w-0">
                          <div dir="ltr" className="font-mono font-bold text-xs truncate" style={{ color: revColor, textAlign: isAr ? "right" : "left" }}>
                            {inv.invoiceNumber || inv.id.slice(0, 8)}
                          </div>
                          <div className="text-xs font-medium truncate mt-0.5">{getCustomerName(inv.customerId)}</div>
                          <div dir="ltr" className="text-[10px] font-mono mt-0.5" style={{ color: "var(--v14-ink-muted)", textAlign: isAr ? "right" : "left" }}>
                            {inv.date}
                          </div>
                        </div>
                        <div className="text-end shrink-0 space-y-1">
                          <div dir="ltr" className="font-mono font-bold text-xs tabular-nums whitespace-nowrap">
                            {formatDZD(inv.total, lang)}
                          </div>
                          <span
                            className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold"
                            style={{ backgroundColor: badge.bg, color: badge.color }}
                          >
                            {isAr ? badge.ar : badge.fr}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b" style={{ borderColor: "var(--v14-border-subtle)", color: "var(--v14-ink-muted)" }}>
                        <th className="pb-2.5 text-start font-medium">{t("رقم الفاتورة", "N°")}</th>
                        <th className="pb-2.5 text-start font-medium">{t("الزبونة", "Cliente")}</th>
                        <th className="pb-2.5 text-start font-medium">{t("التاريخ", "Date")}</th>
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
                            className="border-b last:border-b-0 cursor-pointer transition-colors hover:bg-[var(--v14-pill-bg)]/40"
                            style={{ borderColor: "var(--v14-border-subtle)" }}
                          >
                            <td className="py-3 pe-2 font-mono font-semibold whitespace-nowrap" style={{ color: revColor }}>
                              {inv.invoiceNumber || inv.id.slice(0, 8)}
                            </td>
                            <td className="py-3 pe-2 truncate max-w-[160px]">{getCustomerName(inv.customerId)}</td>
                            <td className="py-3 pe-2 font-mono tabular-nums whitespace-nowrap" style={{ color: "var(--v14-ink-muted)" }}>
                              {inv.date}
                            </td>
                            <td dir="ltr" className="py-3 pe-2 text-end font-mono font-semibold tabular-nums whitespace-nowrap">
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
              </>
            )}
          </div>
        </section>

        {/* 7. Row 6 — Alerts & Active Production + Top Buyers */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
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
                  <span>{t("تنبيهات المخزون", "Alertes stock")}</span>
                  <span
                    className="font-mono text-[10px] px-1.5 rounded-full"
                    style={{
                      backgroundColor: lowStockMaterials.length > 0 ? "var(--v14-alert-soft)" : "var(--v14-positive-soft)",
                      color: lowStockMaterials.length > 0 ? expenseColor : collectedColor,
                    }}
                  >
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
                  <span>{t("أوامر الإنتاج", "Production")}</span>
                  <span
                    className="font-mono text-[10px] px-1.5 rounded-full"
                    style={{ backgroundColor: `${avgLineColor}1A`, color: avgLineColor }}
                  >
                    {activeOrders.length}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(opsTab === "alerts" ? "inventory" : "production")}
                className="text-xs font-semibold hover:underline"
                style={{ color: revColor }}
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
                  className="flex-1 space-y-2 max-h-[250px] overflow-y-auto"
                >
                  {lowStockMaterials.length === 0 ? (
                    <div
                      className="min-h-[160px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
                      style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
                    >
                      <LucideIcon name="ShieldCheck" size={22} className="opacity-55 text-[#059669] dark:text-[#34D399]" />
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
                        <span dir="ltr" className="font-mono font-bold tabular-nums shrink-0 whitespace-nowrap" style={{ color: expenseColor }}>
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
                  className="flex-1 space-y-2.5 max-h-[250px] overflow-y-auto"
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
                            <span className="font-mono text-[11px] font-semibold tabular-nums" style={{ color: avgLineColor }}>
                              {po.progress}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
                            <div
                              className="h-full rounded-full transition-transform duration-300"
                              style={{
                                backgroundColor: stageObj?.colorHex || avgLineColor,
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

          {/* Customer Management & Top Buyers Panel */}
          <div className="afa-glass-card lg:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${avgLineColor}1A`, color: avgLineColor }}
                >
                  <LucideIcon name="Users" size={17} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold">{t("أفضل الزبونات", "Meilleures clientes")}</h3>
                  <p className="text-[11px]" style={{ color: "var(--v14-ink-muted)" }}>
                    {customerAnalytics.totalCustomers} {t("زبونة", "clientes")} • {customerAnalytics.activeBuyers} {t("نشطة", "actives")}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {customerAnalytics.outstandingTotal > 0 && (
                  <span
                    dir="ltr"
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums whitespace-nowrap"
                    style={{ backgroundColor: "var(--v14-alert-soft)", color: expenseColor }}
                  >
                    {formatDZD(customerAnalytics.outstandingTotal, lang)}
                  </span>
                )}
                {canViewCustomers && (
                  <button
                    type="button"
                    onClick={() => onNavigate("customers")}
                    className="min-h-[34px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors hover:opacity-90"
                    style={{ backgroundColor: primaryButtonBg, color: "#F4EEE7" }}
                  >
                    <span>{t("إدارة", "Gérer")}</span>
                  </button>
                )}
              </div>
            </div>

            {customerAnalytics.topCustomers.length === 0 ? (
              <div
                className="flex-1 min-h-[160px] rounded-xl border border-dashed p-6 text-center text-xs flex flex-col items-center justify-center gap-2"
                style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
              >
                <LucideIcon name="Users" size={22} className="opacity-45" />
                <p>{t("لا توجد ملفات زبونات مسجّلة بعد.", "Aucune cliente enregistrée pour le moment.")}</p>
              </div>
            ) : (
              <div className="space-y-2.5 flex-1">
                {customerAnalytics.topCustomers.map((cust, idx) => {
                  const initials = (cust.name || "C").trim().slice(0, 2).toUpperCase();
                  return (
                    <button
                      key={cust.id}
                      type="button"
                      onClick={() => {
                        if (canViewCustomers) onNavigate("customers");
                      }}
                      className="w-full rounded-xl border p-3 text-start flex items-center justify-between gap-3 hover:bg-[var(--v14-pill-bg)]/40 transition-colors"
                      style={{ borderColor: "var(--v14-border-subtle)" }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0"
                          style={{
                            backgroundColor: `${biPalette[idx % biPalette.length]}22`,
                            color: biPalette[idx % biPalette.length],
                          }}
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{cust.name}</div>
                          <div className="text-[10px] truncate" style={{ color: "var(--v14-ink-muted)" }}>
                            {cust.wilaya || cust.city || cust.phone || t("ملف عميلة", "Cliente")}
                            {cust.ordersCount > 0 ? ` • ${cust.ordersCount} ${t("فاتورة", "fact.")}` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="text-end shrink-0 space-y-0.5">
                        <div dir="ltr" className="font-mono font-bold text-xs tabular-nums whitespace-nowrap" style={{ color: revColor }}>
                          {formatDZD(cust.computedSpend, lang)}
                        </div>
                        {Number(cust.balance || 0) > 0 && (
                          <div dir="ltr" className="text-[10px] font-mono tabular-nums whitespace-nowrap" style={{ color: expenseColor }}>
                            {t("ذمة:", "Dû:")} {formatDZD(Number(cust.balance), lang)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
