"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  Area,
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
  CustomerItem,
  ExpenseItem,
  FinishedProductItem,
  formatDZD,
  InvoiceItemRecord,
  Language,
  MaterialItem,
  ModelItem,
  ProductionConsumptionRecord,
  ProductionOrderItem,
  PurchaseItemRecord,
  QualityCheckRecord,
  SupplierItem,
  SupplierPaymentRecord,
  useAtelierStore,
} from "@/context/AtelierStoreContext";
import type { ProductionStage } from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";
import {
  BI_COLORS,
  BI_PALETTE_DARK,
  BI_PALETTE_LIGHT,
  formatCompactTick,
  InventoryAndProductionHealthRow,
  ProfitAndSalesBreakdownRow,
} from "@/components/modules/DashboardAnalyticsPanels";
import { DashboardCommandHeader } from "./dashboard/DashboardCommandHeader";
import { ActionableAlertsRail } from "./dashboard/ActionableAlertsRail";
import { ExecutiveKpiGrid } from "./dashboard/ExecutiveKpiGrid";
import { ProductionPipelineCard } from "./dashboard/ProductionPipelineCard";
import { WasteAndQcHealthCard } from "./dashboard/WasteAndQcHealthCard";
import { ReceivablesPayablesCard } from "./dashboard/ReceivablesPayablesCard";
import {
  computeDeltaPercent,
  computeInvoicePeriodCogs,
  DashboardNavTarget,
  DashboardTabKey,
  detectSizeStockouts,
  FLUID_SPRING,
  formatDzdPrecise,
  isOrderOverdue,
  parseIsoDayMs,
  PERIOD_OPTIONS,
  PeriodKey,
  resolveDashboardAccess,
  V15_ACCENTS,
} from "./dashboard/dashboardTypes";

type ChartMetricMode = "revenue" | "cashflow" | "overview";
type ChannelMode = "payments" | "expenses";

interface DashboardV14Props {
  onNavigate: (tab: DashboardNavTarget) => void;
  onViewInvoice?: (invoiceId: string) => void;
  onOpenScanner?: () => void;
  onLaunchProduction?: (modelId: string, color?: string, size?: string) => void;
  onFilterProductionStage?: (stageCode: string) => void;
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

const DAY_MS = 24 * 60 * 60 * 1000;

function msToIsoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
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

function getInvoiceStatusStyle(status: string): { bg: string; color: string; ar: string; fr: string } {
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

export function DashboardV14({
  onNavigate,
  onViewInvoice,
  onOpenScanner,
  onLaunchProduction,
  onFilterProductionStage,
}: DashboardV14Props) {
  const { state, lang, theme, kpis, authUser } = useAtelierStore();
  const isAr = lang === "ar";
  const isDark = theme === "dark";
  const t = (ar: string, fr: string) => (isAr ? ar : fr);

  const access = useMemo(() => resolveDashboardAccess(authUser), [authUser]);
  const [activeTab, setActiveTab] = useState<DashboardTabKey>(access.defaultTab);
  const [period, setPeriod] = useState<PeriodKey>("30D");
  const [chartMode, setChartMode] = useState<ChartMetricMode>("revenue");
  const [channelMode, setChannelMode] = useState<ChannelMode>("payments");

  // Keep active tab strictly inside the role's permitted tabs (e.g. after user switch)
  useEffect(() => {
    if (!access.allowedTabs.includes(activeTab)) {
      setActiveTab(access.defaultTab);
    }
  }, [access.allowedTabs, access.defaultTab, activeTab]);

  // Ensure chart mode stays allowed if user lacks cashflow permissions
  useEffect(() => {
    if (!access.canViewCashFlow && chartMode === "cashflow") {
      setChartMode("revenue");
    }
    if (!access.canViewFinance && channelMode === "expenses") {
      setChannelMode("payments");
    }
  }, [access.canViewCashFlow, access.canViewFinance, chartMode, channelMode]);

  const invoices: InvoiceItemRecord[] = useMemo(() => state.invoices || [], [state.invoices]);
  const expenses: ExpenseItem[] = useMemo(() => state.expenses || [], [state.expenses]);
  const materials: MaterialItem[] = useMemo(() => state.materials || [], [state.materials]);
  const finishedProducts: FinishedProductItem[] = useMemo(() => state.finishedProducts || [], [state.finishedProducts]);
  const productionOrders: ProductionOrderItem[] = useMemo(() => state.productionOrders || [], [state.productionOrders]);
  const models: ModelItem[] = useMemo(() => state.models || [], [state.models]);
  const customers: CustomerItem[] = useMemo(() => state.customers || [], [state.customers]);
  const purchases: PurchaseItemRecord[] = useMemo(() => state.purchases || [], [state.purchases]);
  const suppliers: SupplierItem[] = useMemo(() => state.suppliers || [], [state.suppliers]);
  const supplierPayments: SupplierPaymentRecord[] = useMemo(() => state.supplierPayments || [], [state.supplierPayments]);
  const qualityChecks: QualityCheckRecord[] = useMemo(() => state.qualityChecks || [], [state.qualityChecks]);
  const productionConsumptions: ProductionConsumptionRecord[] = useMemo(
    () => state.productionConsumptions || [],
    [state.productionConsumptions]
  );
  const stages: ProductionStage[] = useMemo(
    () =>
      [...((state.productionStages || []) as ProductionStage[])]
        .filter((s) => s.isActive !== false)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [state.productionStages]
  );

  const biPalette = isDark ? BI_PALETTE_DARK : BI_PALETTE_LIGHT;
  const revColor = isDark ? BI_COLORS.blueDark : BI_COLORS.blue;
  const collectedColor = isDark ? BI_COLORS.emeraldDark : BI_COLORS.emerald;
  const avgLineColor = isDark ? BI_COLORS.indigoDark : BI_COLORS.indigo;
  const prevColor = isDark ? BI_COLORS.slateDark : BI_COLORS.slate;
  const expenseColor = isDark ? BI_COLORS.roseDark : BI_COLORS.rose;

  // Period calculations + continuous timeline series + real BOM-backed Net Profit & Margin %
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

    const currCogs = computeInvoicePeriodCogs(currentInvoices, finishedProducts, models, materials);
    const prevCogs = computeInvoicePeriodCogs(prevInvoices, finishedProducts, models, materials);

    const grossProfit = revenue - currCogs.cogs;
    const grossMarginPct = revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(1)) : 0;
    const netProfit = grossProfit - totalExpenses;
    const prevNetProfit = prevRevenue - prevCogs.cogs - prevTotalExpenses;

    const cogsSourceNote =
      currCogs.bomMatchedCount > 0
        ? t("محسوب من تكلفة BOM", "Basé sur le coût BOM")
        : currCogs.fallbackCount > 0
          ? t("محسوب من تكلفة الوحدة المسجّلة", "Basé sur coût unitaire saisi")
          : currCogs.missingCount > 0
            ? t("لم تُسجّل تكلفة BOM/وحدة لبعض الأصناف", "Coût BOM/unitaire non renseigné")
            : undefined;

    // Build continuous series buckets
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
        rawSeries.push({
          isoDate: msToIsoDay(todayMs),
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
        const startMs = todayMs - 90 * DAY_MS;
        for (let w = 0; w < 13; w++) {
          const wStart = startMs + w * 7 * DAY_MS;
          const wEnd = Math.min(todayMs, wStart + 6 * DAY_MS);
          let wRev = 0, wPrev = 0, wCol = 0, wExp = 0, wCnt = 0;
          for (let ms = wStart; ms <= wEnd; ms += DAY_MS) {
            const d = dayCurr.get(msToIsoDay(ms));
            if (d) {
              wRev += d.revenue;
              wCol += d.collected;
              wExp += d.expenses;
              wCnt += d.invoices;
            }
            wPrev += dayPrev.get(msToIsoDay(ms - 90 * DAY_MS)) || 0;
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
        const allDays = Array.from(dayCurr.keys()).sort();
        const firstMs = parseIsoDayMs(allDays[0]) ?? todayMs;
        const lastMs = parseIsoDayMs(allDays[allDays.length - 1]) ?? todayMs;
        const spanDays = Math.round((lastMs - firstMs) / DAY_MS);
        const startMs = spanDays < 6 ? firstMs - 3 * DAY_MS : firstMs;
        const endMs = spanDays < 6 ? lastMs + 3 * DAY_MS : lastMs;
        const stepDays = spanDays > 60 ? Math.ceil(spanDays / 24) : 1;

        for (let ms = startMs; ms <= endMs; ms += stepDays * DAY_MS) {
          let bRev = 0, bCol = 0, bExp = 0, bCnt = 0;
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

    const series: SeriesPoint[] = rawSeries.map((pt, idx) => {
      const lo = Math.max(0, idx - 2);
      let sum = 0;
      for (let j = lo; j <= idx; j++) sum += rawSeries[j].revenue;
      return { ...pt, movingAvg: Math.round(sum / (idx - lo + 1)) };
    });

    const collectionRate =
      revenue > 0 ? Math.min(100, Math.round((collected / revenue) * 100)) : 0;

    return {
      currentInvoices,
      currentExpenses,
      revenue,
      revenueDelta: computeDeltaPercent(revenue, prevRevenue),
      collected,
      collectionRate,
      totalExpenses,
      netCashFlow,
      cashFlowDelta: computeDeltaPercent(netCashFlow, prevNetCashFlow),
      netProfit,
      netProfitDelta: computeDeltaPercent(netProfit, prevNetProfit),
      grossMarginPct,
      cogsSourceNote,
      series,
      sparkSeries: series.slice(-14),
      hasPrevData: series.some((s) => s.prevRevenue > 0),
      hasCurrentData,
      recentInvoices: [...currentInvoices]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .slice(0, 6),
    };
  }, [invoices, expenses, finishedProducts, models, materials, period, kpis.currentDateIso, lang]);

  // Inventory & Production summary stats
  const rawStockValue = useMemo(
    () => materials.reduce((sum, m) => sum + Number(m.stock || 0) * Number(m.cost || 0), 0),
    [materials]
  );
  const finishedStockValue = useMemo(
    () => finishedProducts.reduce((sum, fp) => sum + Number(fp.stock || 0) * Number(fp.price || 0), 0),
    [finishedProducts]
  );
  const lowStockCount = useMemo(
    () => materials.filter((m) => Number(m.stock || 0) <= Number(m.minStock || 0)).length,
    [materials]
  );
  const activeOrders = useMemo(
    () => productionOrders.filter((po) => po.status !== "COMPLETED" && po.status !== "CANCELLED"),
    [productionOrders]
  );
  const overdueOrdersCount = useMemo(
    () => activeOrders.filter((po) => isOrderOverdue(po, kpis.currentDateIso)).length,
    [activeOrders, kpis.currentDateIso]
  );
  const completedOrdersCount = useMemo(
    () => productionOrders.filter((po) => po.status === "COMPLETED").length,
    [productionOrders]
  );
  const completionRate =
    productionOrders.length > 0 ? Math.round((completedOrdersCount / productionOrders.length) * 100) : 0;

  const sizeStockouts = useMemo(
    () => detectSizeStockouts(invoices, finishedProducts, models),
    [invoices, finishedProducts, models]
  );

  // Payment methods vs Expense categories donut data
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

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: isDark ? "#1E1621" : "#FFFFFF",
    border: `1px solid ${isDark ? "rgba(148,163,184,0.28)" : "#E2E8F0"}`,
    borderRadius: "12px",
    boxShadow: "0 12px 28px rgba(15, 23, 42, 0.14)",
    color: isDark ? "#F8FAFC" : "#0F172A",
    fontSize: "12px",
    fontVariantNumeric: "tabular-nums",
  };
  const gridStroke = isDark ? "rgba(148,163,184,0.16)" : "#E2E8F0";
  const tickFill = isDark ? "#CBD5E1" : "#64748B";
  const useSingleDayBars = period === "TODAY" && periodData.series.length === 1;

  const getCustomerName = (id: string) => {
    if (!id || id === "WALKIN") return t("زبونة عابرة", "Passage");
    return customers.find((c) => c.id === id)?.name || t("زبونة", "Cliente");
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-5 sm:space-y-6 w-full min-w-0" style={{ color: "var(--v14-ink)" }}>
        {/* Command Header + Translucent Sticky 3-Tab Bar */}
        <DashboardCommandHeader
          workshopName={isAr ? state.workshop.nameAr || "ورشة عفاف الاصلي" : state.workshop.nameFr || "Maison AFAF EL ASSLI"}
          currentDateIso={kpis.currentDateIso}
          isAr={isAr}
          isDark={isDark}
          t={t}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          period={period}
          onSelectPeriod={setPeriod}
          access={access}
          onNavigate={onNavigate}
          onOpenScanner={onOpenScanner}
        />

        {/* Active Tab Panels — Interruptible Apple Fluid Cross-Fade */}
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === "overview" && (
            <motion.div
              key="tab-overview"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={FLUID_SPRING}
              className="space-y-5"
            >
              {/* Smart Actionable Alerts Rail */}
              <ActionableAlertsRail
                materials={materials}
                finishedProducts={finishedProducts}
                models={models}
                productionOrders={productionOrders}
                invoices={invoices}
                todayIso={kpis.currentDateIso}
                lang={lang}
                isAr={isAr}
                isDark={isDark}
                t={t}
                access={access}
                onNavigate={onNavigate}
                onLaunchProduction={onLaunchProduction}
              />

              {/* 4 Role-Aware Executive KPI Cards */}
              <ExecutiveKpiGrid
                lang={lang}
                isAr={isAr}
                isDark={isDark}
                t={t}
                access={access}
                revenue={periodData.revenue}
                revenueDelta={periodData.revenueDelta}
                invoiceCount={periodData.currentInvoices.length}
                collected={periodData.collected}
                collectionRate={periodData.collectionRate}
                netProfit={periodData.netProfit}
                netProfitDelta={periodData.netProfitDelta}
                grossMarginPct={periodData.grossMarginPct}
                cogsSourceNote={periodData.cogsSourceNote}
                netCashFlow={periodData.netCashFlow}
                cashFlowDelta={periodData.cashFlowDelta}
                totalExpenses={periodData.totalExpenses}
                rawStockValue={rawStockValue}
                finishedStockValue={finishedStockValue}
                lowStockCount={lowStockCount}
                activeOrdersCount={activeOrders.length}
                overdueOrdersCount={overdueOrdersCount}
                completionRate={completionRate}
                sparkSeries={periodData.sparkSeries}
                onNavigate={onNavigate}
              />

              {/* Continuous Revenue / Cashflow Composed Chart */}
              {(access.canViewClientReceivables || access.canViewFinance || access.canCreateSale) && (
                <section className="afa-v15-surface rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
                        {chartMode === "revenue"
                          ? t("تحليل المبيعات والاتجاه الزمني", "Courbe des ventes & tendance")
                          : chartMode === "cashflow"
                            ? t("السيولة والمصاريف اليومية", "Trésorerie & charges")
                            : t("مقارنة شاملة: المبيعات، التحصيل والمصاريف", "Comparatif : Ventes, encaissé & charges")}
                      </h3>
                      <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                        {t("خط زمني متصل مع متوسط متحرك ومقارنة الفترة السابقة", "Série continue, moyenne mobile et période précédente")}
                      </p>
                    </div>
                    <div className="inline-flex p-1 rounded-xl border text-[11px] font-semibold" style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--afa-v15-border)" }}>
                      {(
                        [
                          { key: "revenue", ar: "المبيعات", fr: "Ventes", allow: true },
                          { key: "cashflow", ar: "السيولة", fr: "Flux", allow: access.canViewCashFlow },
                          { key: "overview", ar: "مقارنة", fr: "Comparatif", allow: access.canViewCashFlow },
                        ] as const
                      )
                        .filter((m) => m.allow)
                        .map((m) => {
                          const active = chartMode === m.key;
                          return (
                            <motion.button
                              key={m.key}
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              transition={FLUID_SPRING}
                              onClick={() => setChartMode(m.key)}
                              className="afa-fluid-press px-3 py-1 rounded-lg whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                              style={{
                                backgroundColor: active ? "var(--afa-v15-card)" : "transparent",
                                color: active ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                                boxShadow: active ? "var(--v14-shadow)" : "none",
                              }}
                            >
                              {isAr ? m.ar : m.fr}
                            </motion.button>
                          );
                        })}
                    </div>
                  </div>

                  <div className="h-[260px] w-full" dir="ltr">
                    {!periodData.hasCurrentData ? (
                      <div className="h-full rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-6" style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}>
                        <LucideIcon name="ChartNoAxesCombined" size={24} className="opacity-45" />
                        <p className="text-xs">{t("لا توجد بيانات مالية في هذه الفترة بعد.", "Aucune donnée financière sur cette période.")}</p>
                      </div>
                    ) : chartMode === "overview" || useSingleDayBars ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={periodData.series} margin={{ top: 10, right: 12, left: 0, bottom: 2 }}>
                          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: tickFill }} minTickGap={24} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fontSize: 10, fill: tickFill }} tickFormatter={formatCompactTick} axisLine={false} tickLine={false} width={46} />
                          <Tooltip contentStyle={tooltipStyle} formatter={(val: number) => formatDzdPrecise(Number(val), lang)} />
                          <Bar dataKey="revenue" fill={revColor} radius={[6, 6, 0, 0]} maxBarSize={28} />
                          <Bar dataKey="collected" fill={collectedColor} radius={[6, 6, 0, 0]} maxBarSize={28} />
                          {access.canViewCashFlow && <Bar dataKey="expenses" fill={expenseColor} radius={[6, 6, 0, 0]} maxBarSize={28} />}
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={periodData.series} margin={{ top: 10, right: 12, left: 0, bottom: 2 }}>
                          <defs>
                            <linearGradient id="v15BlueGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={revColor} stopOpacity={isDark ? 0.34 : 0.2} />
                              <stop offset="100%" stopColor={revColor} stopOpacity={0.01} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: tickFill }} minTickGap={26} interval="preserveStartEnd" axisLine={false} tickLine={false} />
                          <YAxis tick={{ fontSize: 10, fill: tickFill }} tickFormatter={formatCompactTick} axisLine={false} tickLine={false} width={46} />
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
                              return [formatDzdPrecise(Number(val), lang), labels[name] || name];
                            }}
                          />
                          {chartMode === "revenue" ? (
                            <>
                              <Area type="monotone" dataKey="revenue" stroke={revColor} strokeWidth={2.4} fill="url(#v15BlueGrad)" dot={{ r: 2, fill: revColor, strokeWidth: 0 }} activeDot={{ r: 5, fill: revColor, stroke: "#FFFFFF", strokeWidth: 2 }} />
                              <Line type="monotone" dataKey="movingAvg" stroke={avgLineColor} strokeWidth={2} dot={false} />
                              {periodData.hasPrevData && <Line type="monotone" dataKey="prevRevenue" stroke={prevColor} strokeWidth={1.6} strokeDasharray="4 4" dot={false} />}
                            </>
                          ) : (
                            <>
                              <Area type="monotone" dataKey="collected" stroke={collectedColor} strokeWidth={2} fillOpacity={0.14} fill={collectedColor} dot={false} />
                              <Area type="monotone" dataKey="expenses" stroke={expenseColor} strokeWidth={1.8} fillOpacity={0.1} fill={expenseColor} dot={false} />
                              <Line type="monotone" dataKey="net" stroke={revColor} strokeWidth={2.2} dot={false} />
                            </>
                          )}
                        </ComposedChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  {periodData.hasCurrentData && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] pt-1" style={{ color: "var(--v14-ink-muted)" }}>
                      {chartMode === "overview" || useSingleDayBars ? (
                        <>
                          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: revColor }} />{t("المبيعات", "Ventes")}</span>
                          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: collectedColor }} />{t("المحصّل", "Encaissé")}</span>
                          {access.canViewCashFlow && <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: expenseColor }} />{t("المصاريف", "Charges")}</span>}
                        </>
                      ) : chartMode === "revenue" ? (
                        <>
                          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: revColor }} />{t("المبيعات", "Ventes")}</span>
                          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: avgLineColor }} />{t("المتوسط المتحرك", "Moy. mobile")}</span>
                          {periodData.hasPrevData && <span className="inline-flex items-center gap-1.5"><span className="w-3 border-t-2 border-dashed" style={{ borderColor: prevColor }} />{t("الفترة السابقة", "Période préc.")}</span>}
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: collectedColor }} />{t("المحصّل", "Encaissé")}</span>
                          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: expenseColor }} />{t("المصاريف", "Charges")}</span>
                          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: revColor }} />{t("الصافي", "Solde net")}</span>
                        </>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* Production Pipeline Funnel (Executive Snapshot) */}
              {access.canViewProductionFloor && (
                <ProductionPipelineCard
                  stages={stages}
                  productionOrders={productionOrders}
                  finishedProducts={finishedProducts}
                  todayIso={kpis.currentDateIso}
                  isAr={isAr}
                  isDark={isDark}
                  t={t}
                  onNavigate={onNavigate}
                  onFilterProductionStage={onFilterProductionStage}
                />
              )}

              {/* Recent Invoices Quick List */}
              {(access.canViewClientReceivables || access.canCreateSale) && (
                <section className="afa-v15-surface rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
                      {t("أحدث المبيعات والفواتير", "Factures récentes")}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigate("invoices")}
                      className="afa-fluid-press text-xs font-semibold hover:underline"
                      style={{ color: isDark ? "#D8B878" : V15_ACCENTS.wine }}
                    >
                      {t("عرض الكل", "Tout voir")}
                    </button>
                  </div>
                  {periodData.recentInvoices.length === 0 ? (
                    <div className="rounded-xl border border-dashed p-6 text-center text-xs" style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}>
                      {t("لا توجد فواتير مسجّلة في هذه الفترة.", "Aucune facture sur cette période.")}
                    </div>
                  ) : (
                    <div className="divide-y" style={{ borderColor: "var(--afa-v15-border)" }}>
                      {periodData.recentInvoices.map((inv) => {
                        const badge = getInvoiceStatusStyle(inv.status);
                        return (
                          <button
                            key={inv.id}
                            type="button"
                            onClick={() => (onViewInvoice ? onViewInvoice(inv.id) : onNavigate("invoices"))}
                            className="afa-fluid-press w-full py-3 text-start flex flex-wrap items-center justify-between gap-3 hover:opacity-85"
                          >
                            <div className="min-w-0 flex-1">
                              <div dir="ltr" className="font-mono font-bold text-xs" style={{ color: revColor, textAlign: isAr ? "right" : "left" }}>
                                {inv.invoiceNumber || inv.id.slice(0, 8)}
                              </div>
                              <div className="text-xs truncate mt-0.5">{getCustomerName(inv.customerId)}</div>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span dir="ltr" className="font-mono font-bold text-xs tabular-nums whitespace-nowrap">
                                {formatDzdPrecise(inv.total, lang)}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold" style={{ backgroundColor: badge.bg, color: badge.color }}>
                                {isAr ? badge.ar : badge.fr}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </motion.div>
          )}

          {activeTab === "production" && (
            <motion.div
              key="tab-production"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={FLUID_SPRING}
              className="space-y-5"
            >
              <ProductionPipelineCard
                stages={stages}
                productionOrders={productionOrders}
                finishedProducts={finishedProducts}
                todayIso={kpis.currentDateIso}
                isAr={isAr}
                isDark={isDark}
                t={t}
                onNavigate={onNavigate}
                onFilterProductionStage={onFilterProductionStage}
              />

              <WasteAndQcHealthCard
                productionOrders={productionOrders}
                models={models}
                productionConsumptions={productionConsumptions}
                qualityChecks={qualityChecks}
                isAr={isAr}
                isDark={isDark}
                t={t}
              />

              {/* Size Stockout Matrix */}
              <section className="afa-v15-surface rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
                      {t("مصفوفة نقص المقاسات (Size Stockouts)", "Ruptures de tailles par modèle")}
                    </h3>
                    <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                      {t("موديلات نفدت فيها مقاسات معينة مع توفر باقي المقاسات", "Modèles ayant une ou plusieurs tailles à 0")}
                    </p>
                  </div>
                </div>
                {sizeStockouts.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-6 text-center text-xs" style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}>
                    {t("لا توجد مقاسات نافدة في الموديلات النشطة حالياً.", "Aucune rupture de taille détectée.")}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {sizeStockouts.slice(0, 6).map((so) => (
                      <div
                        key={`${so.modelId}-${so.color}`}
                        className="rounded-xl border p-4 flex flex-col justify-between gap-3 text-xs"
                        style={{ borderColor: "var(--afa-v15-border)" }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--v14-ink)] truncate">
                              {isAr ? so.modelNameAr : so.modelNameFr}
                              {so.color ? ` — ${so.color}` : ""}
                            </div>
                            <div className="text-[11px] mt-1 flex flex-wrap gap-1.5">
                              {so.zeroSizes.map((z) => (
                                <span key={z} className="px-2 py-0.5 rounded-full bg-[#E11D48]/12 text-[#E11D48] dark:text-[#FB7185] font-mono font-bold">
                                  {z}: 0
                                </span>
                              ))}
                              {so.availableSizes.slice(0, 4).map((a) => (
                                <span key={a} className="px-2 py-0.5 rounded-full bg-[#059669]/10 text-[#059669] dark:text-[#34D399] font-mono">
                                  {a}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (onLaunchProduction) onLaunchProduction(so.modelId, so.color || undefined, so.zeroSizes[0]);
                            else onNavigate("production");
                          }}
                          className="afa-fluid-press min-h-[34px] px-3 rounded-xl font-bold text-[#FAF9F7] self-start"
                          style={{ backgroundColor: isDark ? "#7B324C" : V15_ACCENTS.wine }}
                        >
                          {t("أمر إنتاج للمقاس الناقص", "Lancer production")}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <InventoryAndProductionHealthRow
                materials={materials}
                productionOrders={productionOrders}
                stages={stages}
                onNavigate={onNavigate}
                lang={lang}
                isDark={isDark}
                t={t}
              />
            </motion.div>
          )}

          {activeTab === "finance" && (
            <motion.div
              key="tab-finance"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={FLUID_SPRING}
              className="space-y-5"
            >
              <ReceivablesPayablesCard
                invoices={invoices}
                customers={customers}
                purchases={purchases}
                suppliers={suppliers}
                supplierPayments={supplierPayments}
                lang={lang}
                isAr={isAr}
                isDark={isDark}
                t={t}
                access={access}
                onNavigate={onNavigate}
              />

              {/* Payment Methods vs Expense Categories Donut */}
              <section className="afa-v15-surface rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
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
                  {access.canViewFinance && (
                    <div className="inline-flex p-0.5 rounded-lg border text-[11px] font-semibold" style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--afa-v15-border)" }}>
                      <button
                        type="button"
                        onClick={() => setChannelMode("payments")}
                        className="px-2.5 py-1 rounded-md"
                        style={{
                          backgroundColor: channelMode === "payments" ? "var(--afa-v15-card)" : "transparent",
                          color: channelMode === "payments" ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                        }}
                      >
                        {t("طرق الدفع", "Paiements")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setChannelMode("expenses")}
                        className="px-2.5 py-1 rounded-md"
                        style={{
                          backgroundColor: channelMode === "expenses" ? "var(--afa-v15-card)" : "transparent",
                          color: channelMode === "expenses" ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                        }}
                      >
                        {t("المصاريف", "Charges")}
                      </button>
                    </div>
                  )}
                </div>

                {channelItems.length === 0 ? (
                  <div className="h-[190px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4" style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}>
                    <LucideIcon name="Wallet" size={22} className="opacity-45" />
                    <p className="text-xs">{t("لا توجد بيانات مسجّلة في هذه الفترة.", "Aucune donnée sur cette période.")}</p>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div className="relative h-[180px] w-[180px] shrink-0" dir="ltr">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={channelItems} dataKey="value" nameKey="name" innerRadius={56} outerRadius={80} paddingAngle={3} strokeWidth={0}>
                            {channelItems.map((entry, idx) => (
                              <Cell key={idx} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={tooltipStyle} formatter={(val: number) => formatDzdPrecise(Number(val), lang)} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                        <span dir="ltr" className="text-xs font-bold font-mono tabular-nums whitespace-nowrap">
                          {formatDZD(channelTotal, lang)}
                        </span>
                        <span className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("الإجمالي", "Total")}</span>
                      </div>
                    </div>
                    <div className="w-full space-y-2.5 text-xs">
                      {channelItems.map((item) => {
                        const pct = channelTotal > 0 ? Math.round((item.value / channelTotal) * 100) : 0;
                        return (
                          <div key={item.name} className="rounded-xl border border-[var(--afa-v15-border)] px-3 py-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                              <div className="min-w-0">
                                <div className="font-semibold truncate">{item.name}</div>
                                <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{item.count} {t("عملية", "opér.")}</div>
                              </div>
                            </div>
                            <div className="text-end shrink-0">
                              <div dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap">{formatDzdPrecise(item.value, lang)}</div>
                              <div className="text-[10px] font-mono tabular-nums" style={{ color: item.color }}>{pct}%</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Profit Margin & Sales Breakdown (ONLY when role may inspect internal BOM margins!) */}
              {access.canViewMargins && (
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
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export const DashboardV15 = DashboardV14;
