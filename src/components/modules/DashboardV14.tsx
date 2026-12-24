"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  CustomerItem,
  ExpenseItem,
  FinishedProductItem,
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
import { InventoryAndProductionHealthRow } from "@/components/modules/DashboardAnalyticsPanels";
import { DashboardCommandHeader } from "./dashboard/DashboardCommandHeader";
import { ActionableAlertsRail } from "./dashboard/ActionableAlertsRail";
import { ExecutiveKpiGrid } from "./dashboard/ExecutiveKpiGrid";
import { ProductionPipeline3DChart } from "./dashboard/ProductionPipeline3DChart";
import { WasteAndQcHealthCard } from "./dashboard/WasteAndQcHealthCard";
import { ReceivablesPayablesCard } from "./dashboard/ReceivablesPayablesCard";
import { Timeline3DAreaChart, type TimelineMode, type TimelinePoint } from "./dashboard/Timeline3DAreaChart";
import { Profitability3DColumnsChart, type ProfitColumnDatum } from "./dashboard/Profitability3DColumnsChart";
import { Extruded3DDonutChart, type DonutSliceDatum } from "./dashboard/Extruded3DDonutChart";
import { Executive3DGaugesRow } from "./dashboard/Executive3DGaugesRow";
import { WilayaAndSize3DBarsChart } from "./dashboard/WilayaAndSize3DBarsChart";
import {
  computeDeltaPercent,
  computeInvoicePeriodCogs,
  DashboardNavTarget,
  DashboardTabKey,
  detectSizeStockouts,
  FLUID_SPRING,
  formatDzdPrecise,
  getLuxuryChartTheme,
  isOrderOverdue,
  parseIsoDayMs,
  PERIOD_OPTIONS,
  PeriodKey,
  resolveDashboardAccess,
  V15_ACCENTS,
} from "./dashboard/dashboardTypes";

type ChannelMode = "payments" | "expenses" | "models";

interface DashboardV14Props {
  onNavigate: (tab: DashboardNavTarget) => void;
  onViewInvoice?: (invoiceId: string) => void;
  onOpenScanner?: () => void;
  onLaunchProduction?: (modelId: string, color?: string, size?: string) => void;
  onFilterProductionStage?: (stageCode: string) => void;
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

function getInvoiceStatusStyle(status: string, isDark: boolean): { bg: string; color: string; ar: string; fr: string } {
  const th = getLuxuryChartTheme(isDark);
  switch (status.toUpperCase()) {
    case "PAID":
      return {
        bg: isDark ? "rgba(45,212,191,0.14)" : "rgba(15,118,110,0.1)",
        color: th.emerald,
        ar: "مدفوعة",
        fr: "Payée",
      };
    case "PARTIALLY_PAID":
    case "PARTIAL":
      return {
        bg: isDark ? "rgba(229,193,123,0.15)" : "rgba(197,160,89,0.16)",
        color: isDark ? th.gold : V15_ACCENTS.amber,
        ar: "جزئية",
        fr: "Partielle",
      };
    case "OVERDUE":
    case "CANCELLED":
      return {
        bg: isDark ? "rgba(251,113,133,0.15)" : "rgba(190,18,60,0.1)",
        color: th.rose,
        ar: status === "CANCELLED" ? "ملغاة" : "متأخرة",
        fr: status === "CANCELLED" ? "Annulée" : "En retard",
      };
    case "REFUNDED":
    case "PARTIALLY_REFUNDED":
      return { bg: "var(--v14-pill-bg)", color: "var(--v14-ink-muted)", ar: "مسترجعة", fr: "Remboursée" };
    default:
      return {
        bg: isDark ? "rgba(251,113,133,0.14)" : "rgba(190,18,60,0.09)",
        color: th.rose,
        ar: "غير مدفوعة",
        fr: "Impayée",
      };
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
  const th = getLuxuryChartTheme(isDark);

  const access = useMemo(() => resolveDashboardAccess(authUser), [authUser]);
  const [activeTab, setActiveTab] = useState<DashboardTabKey>(access.defaultTab);
  const [period, setPeriod] = useState<PeriodKey>("30D");
  const [chartMode, setChartMode] = useState<TimelineMode>("revenue");
  const [channelMode, setChannelMode] = useState<ChannelMode>("payments");

  // Keep active tab strictly inside role-permitted tabs
  useEffect(() => {
    if (!access.allowedTabs.includes(activeTab)) {
      setActiveTab(access.defaultTab);
    }
  }, [access.allowedTabs, access.defaultTab, activeTab]);

  // Keep chart modes strictly inside permissions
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

  // 100% White-Label workshop name from workshop_settings (neutral fallback only if empty)
  const workshopName =
    (isAr ? state.workshop?.nameAr : state.workshop?.nameFr) ||
    state.workshop?.name ||
    "ATELIER OS";

  // Period calculations + continuous timeline + real BOM-backed Net Profit & Margin %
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
    const netMarginPct = revenue > 0 ? Number(((netProfit / revenue) * 100).toFixed(1)) : 0;
    const prevNetProfit = prevRevenue - prevCogs.cogs - prevTotalExpenses;

    const cogsSourceNote =
      currCogs.bomMatchedCount > 0
        ? t("محسوب من تكلفة BOM", "Basé sur le coût BOM")
        : currCogs.fallbackCount > 0
          ? t("محسوب من تكلفة الوحدة المسجّلة", "Basé sur coût unitaire saisi")
          : currCogs.missingCount > 0
            ? t("لم تُسجّل تكلفة BOM/وحدة لبعض الأصناف", "Coût BOM/unitaire non renseigné")
            : undefined;

    // Continuous series buckets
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

    const rawSeries: Omit<TimelinePoint, "movingAvg">[] = [];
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

    const series: TimelinePoint[] = rawSeries.map((pt, idx) => {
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
      cogs: currCogs.cogs,
      grossProfit,
      grossMarginPct,
      netProfit,
      netMarginPct,
      netProfitDelta: computeDeltaPercent(netProfit, prevNetProfit),
      cogsSourceNote,
      series,
      hasPrevData: series.some((s) => s.prevRevenue > 0),
      hasCurrentData,
      recentInvoices: [...currentInvoices]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .slice(0, 6),
    };
  }, [invoices, expenses, finishedProducts, models, materials, period, kpis.currentDateIso, lang]);

  // Inventory & Production stats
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

  // Live QC & Waste availability flags (for Tab 2 Smart Empty-State Strip)
  const hasWasteData = useMemo(
    () => productionConsumptions.some((pc) => Number(pc.consumedQty || 0) > 0 || Number(pc.reservedQty || 0) > 0),
    [productionConsumptions]
  );

  const qcGaugeStats = useMemo(() => {
    const useQc = qualityChecks.length > 0;
    let inspected = 0;
    let accepted = 0;
    if (useQc) {
      for (const qc of qualityChecks) {
        inspected += Number(qc.inspectedQty || 0);
        accepted += Number(qc.acceptedQty || 0);
      }
    } else {
      for (const po of productionOrders) {
        const acc = Number(po.acceptedQty || 0);
        const rej = Number(po.rejectedQty || 0);
        if (acc + rej > 0) {
          inspected += acc + rej;
          accepted += acc;
        }
      }
    }
    const passRatePct = inspected > 0 ? Number(((accepted / inspected) * 100).toFixed(1)) : 0;
    return {
      hasData: inspected > 0,
      inspected,
      passRatePct,
      sourceLabel: useQc
        ? t(`من ${qualityChecks.length} فحص QC`, `${qualityChecks.length} contrôle(s) QC`)
        : t("نسبة القبول من أوامر الإنتاج", "Acceptation (ordres prod.)"),
    };
  }, [qualityChecks, productionOrders, t]);

  const sizeStockouts = useMemo(
    () => detectSizeStockouts(invoices, finishedProducts, models),
    [invoices, finishedProducts, models]
  );

  // Payment methods / Expenses / Top Models 3D Donut data
  const channelItems: DonutSliceDatum[] = useMemo(() => {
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
    } else if (channelMode === "expenses") {
      for (const ex of periodData.currentExpenses) {
        const label = ex.category || t("أخرى", "Autre");
        const cur = map.get(label) || { value: 0, count: 0 };
        cur.value += Number(ex.amount || 0);
        cur.count += 1;
        map.set(label, cur);
      }
    } else {
      for (const inv of periodData.currentInvoices) {
        for (const it of inv.items || []) {
          const label = (isAr ? it.nameAr || it.nameFr : it.nameFr || it.nameAr) || it.code || "—";
          const rev = Math.max(0, Number(it.qty || 0) * Number(it.unitPrice || 0) - Number(it.lineDiscount || 0));
          const cur = map.get(label) || { value: 0, count: 0 };
          cur.value += rev;
          cur.count += Number(it.qty || 0);
          map.set(label, cur);
        }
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
        color: th.palette[idx % th.palette.length],
      }));
  }, [channelMode, periodData.currentInvoices, periodData.currentExpenses, isAr, th.palette]);

  const channelTotal = channelItems.reduce((sum, item) => sum + item.value, 0);

  const profitColumns: ProfitColumnDatum[] = useMemo(
    () => [
      { key: "revenue", label: t("المبيعات", "Ventes"), value: periodData.revenue, target: "invoices" },
      { key: "cogs", label: t("تكلفة BOM", "COGS BOM"), value: periodData.cogs, target: "models" },
      { key: "expenses", label: t("المصاريف", "Charges"), value: periodData.totalExpenses, target: "finance" },
      { key: "net", label: t("صافي الربح", "Net"), value: periodData.netProfit, target: "finance" },
    ],
    [periodData.revenue, periodData.cogs, periodData.totalExpenses, periodData.netProfit, t]
  );

  const getCustomerName = (id: string) => {
    if (!id || id === "WALKIN") return t("زبونة عابرة", "Passage");
    return customers.find((c) => c.id === id)?.name || t("زبونة", "Cliente");
  };

  // Compact Smart Empty-State Strip items on Tab 2
  const emptyMonitors = useMemo(() => {
    const items: Array<{ label: string; actionLabel: string; target: DashboardNavTarget }> = [];
    if (!hasWasteData) {
      items.push({
        label: t("لا يوجد هدر مسجّل", "Aucune perte enregistrée"),
        actionLabel: t("تسجيل استهلاك", "Consigner"),
        target: "production",
      });
    }
    if (!qcGaugeStats.hasData) {
      items.push({
        label: t("لا توجد عيوب QC", "Aucun défaut QC"),
        actionLabel: t("فحص جودة", "Contrôle QC"),
        target: "production",
      });
    }
    if (sizeStockouts.length === 0) {
      items.push({
        label: t("جميع المقاسات متوفرة", "Toutes tailles disponibles"),
        actionLabel: t("الموديلات", "Modèles"),
        target: "models",
      });
    }
    return items;
  }, [hasWasteData, qcGaugeStats.hasData, sizeStockouts.length, t]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-5 sm:space-y-6 w-full min-w-0" style={{ color: "var(--v14-ink)" }}>
        <DashboardCommandHeader
          workshopName={workshopName}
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
                onNavigate={onNavigate}
              />

              {(access.canViewClientReceivables || access.canViewFinance || access.canCreateSale) && (
                <Timeline3DAreaChart
                  series={periodData.series}
                  hasCurrentData={periodData.hasCurrentData}
                  hasPrevData={periodData.hasPrevData}
                  chartMode={chartMode}
                  onChangeMode={setChartMode}
                  canViewCashFlow={access.canViewCashFlow}
                  isSingleDay={period === "TODAY" && periodData.series.length === 1}
                  lang={lang}
                  isAr={isAr}
                  isDark={isDark}
                  t={t}
                />
              )}

              <Executive3DGaugesRow
                showMarginGauge={access.canViewMargins}
                showQcGauge={access.canViewProductionFloor && qcGaugeStats.hasData}
                grossMarginPct={periodData.grossMarginPct}
                hasRevenue={periodData.revenue > 0}
                qcPassRatePct={qcGaugeStats.passRatePct}
                qcInspected={qcGaugeStats.inspected}
                qcSourceLabel={qcGaugeStats.sourceLabel}
                isDark={isDark}
                t={t}
              />

              {access.canViewProductionFloor && (
                <ProductionPipeline3DChart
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

              {(access.canViewClientReceivables || access.canCreateSale) && (
                <section className="afa-v16-glass rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
                      {t("أحدث المبيعات والفواتير", "Factures récentes")}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigate("invoices")}
                      className="afa-fluid-press text-xs font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                      style={{ color: isDark ? th.gold : th.wine }}
                    >
                      {t("عرض الكل", "Tout voir")}
                    </button>
                  </div>
                  {periodData.recentInvoices.length === 0 ? (
                    <div
                      className="rounded-xl border border-dashed p-6 text-center text-xs"
                      style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
                    >
                      {t("لا توجد فواتير مسجّلة في هذه الفترة.", "Aucune facture sur cette période.")}
                    </div>
                  ) : (
                    <div className="divide-y" style={{ borderColor: "var(--afa-v15-border)" }}>
                      {periodData.recentInvoices.map((inv) => {
                        const badge = getInvoiceStatusStyle(inv.status, isDark);
                        return (
                          <button
                            key={inv.id}
                            type="button"
                            onClick={() => (onViewInvoice ? onViewInvoice(inv.id) : onNavigate("invoices"))}
                            className="afa-fluid-press w-full py-3 text-start flex flex-wrap items-center justify-between gap-3 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                          >
                            <div className="min-w-0 flex-1">
                              <div dir="ltr" className="font-mono font-bold text-xs" style={{ color: isDark ? th.gold : th.wine, textAlign: isAr ? "right" : "left" }}>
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
              {/* Single Unified 3D Production Pipeline (duplicate WIP funnel removed!) */}
              <ProductionPipeline3DChart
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

              {/* Compact Smart Empty-State Strip for healthy/empty monitors */}
              {emptyMonitors.length > 0 && (
                <section
                  role="status"
                  className="afa-v16-glass rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
                    {emptyMonitors.map((em) => (
                      <span
                        key={em.label}
                        className="inline-flex items-center gap-1.5 font-semibold"
                        style={{ color: th.emerald }}
                      >
                        <LucideIcon name="ShieldCheck" size={14} className="shrink-0" />
                        <span className="text-[var(--v14-ink)]">{em.label}</span>
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {emptyMonitors.slice(0, 2).map((em) => (
                      <button
                        key={`act-${em.label}`}
                        type="button"
                        onClick={() => onNavigate(em.target)}
                        className="afa-fluid-press px-2.5 py-1 rounded-lg border text-[11px] font-semibold hover:border-[#C5A059]"
                        style={{ borderColor: "var(--afa-v15-border)", color: isDark ? th.gold : th.wine }}
                      >
                        {em.actionLabel}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Expanded 3D QC Gauge only when real QC data exists */}
              {qcGaugeStats.hasData && (
                <Executive3DGaugesRow
                  showMarginGauge={false}
                  showQcGauge
                  grossMarginPct={0}
                  hasRevenue={false}
                  qcPassRatePct={qcGaugeStats.passRatePct}
                  qcInspected={qcGaugeStats.inspected}
                  qcSourceLabel={qcGaugeStats.sourceLabel}
                  isDark={isDark}
                  t={t}
                />
              )}

              {/* Expanded Waste / QC Health cards ONLY when corresponding real data exists */}
              <WasteAndQcHealthCard
                productionOrders={productionOrders}
                models={models}
                productionConsumptions={productionConsumptions}
                qualityChecks={qualityChecks}
                isAr={isAr}
                isDark={isDark}
                t={t}
                showWaste={hasWasteData}
                showQc={qcGaugeStats.hasData}
              />

              {/* Expanded Size Stockout Matrix ONLY when real stockouts exist */}
              {sizeStockouts.length > 0 && (
                <section className="afa-v16-glass rounded-2xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)]">
                      {t("مصفوفة نقص المقاسات (Size Stockouts)", "Ruptures de tailles par modèle")}
                    </h3>
                    <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                      {t("موديلات نفدت فيها مقاسات معينة مع توفر باقي المقاسات", "Modèles ayant une ou plusieurs tailles à 0")}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {sizeStockouts.slice(0, 6).map((so) => (
                      <div
                        key={`${so.modelId}-${so.color}`}
                        className="rounded-xl border p-4 flex flex-col justify-between gap-3 text-xs"
                        style={{ borderColor: "var(--afa-v15-border)" }}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--v14-ink)] truncate">
                            {isAr ? so.modelNameAr : so.modelNameFr}
                            {so.color ? ` — ${so.color}` : ""}
                          </div>
                          <div className="text-[11px] mt-1 flex flex-wrap gap-1.5">
                            {so.zeroSizes.map((z) => (
                              <span
                                key={z}
                                className="px-2 py-0.5 rounded-full font-mono font-bold"
                                style={{ backgroundColor: isDark ? "rgba(251,113,133,0.16)" : "rgba(190,18,60,0.1)", color: th.rose }}
                              >
                                {z}: 0
                              </span>
                            ))}
                            {so.availableSizes.slice(0, 4).map((a) => (
                              <span
                                key={a}
                                className="px-2 py-0.5 rounded-full font-mono"
                                style={{ backgroundColor: isDark ? "rgba(45,212,191,0.14)" : "rgba(15,118,110,0.1)", color: th.emerald }}
                              >
                                {a}
                              </span>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (onLaunchProduction) onLaunchProduction(so.modelId, so.color || undefined, so.zeroSizes[0]);
                            else onNavigate("production");
                          }}
                          className="afa-fluid-press min-h-[34px] px-3 rounded-xl font-bold text-[#FAF9F7] self-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                          style={{ backgroundColor: isDark ? V15_ACCENTS.wineDark : V15_ACCENTS.wine }}
                        >
                          {t("أمر إنتاج للمقاس الناقص", "Lancer production")}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Material Stock Health vs Reorder Threshold (duplicate WIP funnel removed!) */}
              <InventoryAndProductionHealthRow
                materials={materials}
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

              {/* Signature 3D Isometric Profitability Prism Columns (gated to canViewMargins) */}
              {access.canViewMargins && (
                <Profitability3DColumnsChart
                  items={profitColumns}
                  grossMarginPct={periodData.grossMarginPct}
                  netMarginPct={periodData.netMarginPct}
                  grossProfit={periodData.grossProfit}
                  netProfit={periodData.netProfit}
                  cogsSourceNote={periodData.cogsSourceNote}
                  lang={lang}
                  isAr={isAr}
                  isDark={isDark}
                  t={t}
                  onNavigate={onNavigate}
                />
              )}

              {/* Signature 3D Extruded Donut (Payments / Expenses / Top Models) */}
              <Extruded3DDonutChart
                title={
                  channelMode === "payments"
                    ? t("توزيع طرق الدفع (3D)", "Modes de paiement (3D)")
                    : channelMode === "expenses"
                      ? t("توزيع المصاريف (3D)", "Répartition des charges (3D)")
                      : t("أعلى الموديلات مبيعاً (3D)", "Top modèles vendus (3D)")
                }
                subtitle={
                  channelMode === "payments"
                    ? t("المبالغ المحصّلة حسب قناة الدفع — انقر للتصفية", "Encaissements par moyen — cliquez pour filtrer")
                    : channelMode === "expenses"
                      ? t("فئات المصاريف في الفترة المحددة", "Postes de charges sur la période")
                      : t("إيرادات الموديلات الأعلى أداءً", "Revenu par modèle")
                }
                items={channelItems}
                total={channelTotal}
                centerLabel={t("الإجمالي", "Total")}
                emptyText={t("لا توجد بيانات مسجّلة في هذه الفترة.", "Aucune donnée sur cette période.")}
                lang={lang}
                isAr={isAr}
                isDark={isDark}
                t={t}
                headerRight={
                  <div
                    className="inline-flex p-0.5 rounded-lg border text-[11px] font-semibold"
                    style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--afa-v15-border)" }}
                  >
                    {(
                      [
                        { key: "payments", ar: "طرق الدفع", fr: "Paiements", allow: true },
                        { key: "expenses", ar: "المصاريف", fr: "Charges", allow: access.canViewFinance },
                        { key: "models", ar: "الموديلات", fr: "Modèles", allow: true },
                      ] as const
                    )
                      .filter((m) => m.allow)
                      .map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setChannelMode(m.key)}
                          className="afa-fluid-press px-2.5 py-1 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                          style={{
                            backgroundColor: channelMode === m.key ? (isDark ? "#2A2230" : "#FFFFFF") : "transparent",
                            color: channelMode === m.key ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                          }}
                        >
                          {isAr ? m.ar : m.fr}
                        </button>
                      ))}
                  </div>
                }
              />

              {/* Signature 3D Horizontal Bars (Model / Color / Size / Wilaya) */}
              {(access.canViewMargins || access.canCreateSale || access.canViewClientReceivables) && (
                <WilayaAndSize3DBarsChart
                  invoices={periodData.currentInvoices}
                  finishedProducts={finishedProducts}
                  customers={customers}
                  lang={lang}
                  isAr={isAr}
                  isDark={isDark}
                  t={t}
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
export const DashboardV16 = DashboardV14;
