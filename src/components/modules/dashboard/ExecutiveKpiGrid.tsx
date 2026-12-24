"use client";

import React from "react";
import { motion } from "framer-motion";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import type { Language } from "@/context/AtelierStoreContext";
import { CountUp } from "@/components/react-bits/CountUp";
import { Icon3DMedallion } from "@/components/ui/Icon3DMedallion";
import {
  DashboardAccess,
  DashboardNavTarget,
  FLUID_SPRING,
  formatDzdPrecise,
  V15_ACCENTS,
} from "./dashboardTypes";

export interface ExecutiveKpiProps {
  lang: Language;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  access: DashboardAccess;
  revenue: number;
  revenueDelta: number | null;
  invoiceCount: number;
  collected: number;
  collectionRate: number;
  netProfit: number;
  netProfitDelta: number | null;
  grossMarginPct: number;
  cogsSourceNote?: string;
  netCashFlow: number;
  cashFlowDelta: number | null;
  totalExpenses: number;
  rawStockValue: number;
  finishedStockValue: number;
  lowStockCount: number;
  activeOrdersCount: number;
  overdueOrdersCount: number;
  completionRate: number;
  sparkSeries: Array<{ revenue: number; net: number }>;
  onNavigate: (tab: DashboardNavTarget) => void;
}

function DeltaPill({ value, isDark }: { value: number | null; isDark: boolean }) {
  if (value === null) return null;
  const positive = value >= 0;
  const color = positive
    ? isDark
      ? V15_ACCENTS.emeraldDark
      : V15_ACCENTS.emerald
    : isDark
      ? V15_ACCENTS.roseDark
      : V15_ACCENTS.rose;
  const bg = positive
    ? isDark
      ? "rgba(52,211,153,0.16)"
      : "rgba(5,150,105,0.11)"
    : isDark
      ? "rgba(251,113,133,0.16)"
      : "rgba(225,29,72,0.1)";
  return (
    <span
      dir="ltr"
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap"
      style={{ backgroundColor: bg, color }}
    >
      {positive ? "+" : ""}
      {value}%
    </span>
  );
}

export function ExecutiveKpiGrid(props: ExecutiveKpiProps) {
  const {
    lang,
    isAr,
    isDark,
    t,
    access,
    revenue,
    revenueDelta,
    invoiceCount,
    collected,
    collectionRate,
    netProfit,
    netProfitDelta,
    grossMarginPct,
    cogsSourceNote,
    netCashFlow,
    cashFlowDelta,
    totalExpenses,
    rawStockValue,
    finishedStockValue,
    lowStockCount,
    activeOrdersCount,
    overdueOrdersCount,
    completionRate,
    sparkSeries,
    onNavigate,
  } = props;

  const totalStockValue = rawStockValue + finishedStockValue;
  const revColor = isDark ? V15_ACCENTS.blueDark : V15_ACCENTS.blue;
  const greenColor = isDark ? V15_ACCENTS.emeraldDark : V15_ACCENTS.emerald;
  const roseColor = isDark ? V15_ACCENTS.roseDark : V15_ACCENTS.rose;
  const violetColor = isDark ? V15_ACCENTS.indigoDark : V15_ACCENTS.indigo;
  const amberColor = isDark ? V15_ACCENTS.amberDark : V15_ACCENTS.amber;

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* KPI 1 — Net Profit & Real Gross Margin % (Finance/Owner) OR Total Revenue (Sales) */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={FLUID_SPRING}
        whileTap={{ scale: 0.99 }}
        className="afa-v15-surface rounded-2xl p-5 flex flex-col justify-between gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
            {access.canViewNetProfit
              ? t("صافي الربح وهامش الربح", "Bénéfice net & marge")
              : t("إجمالي المبيعات", "Revenu total")}
          </span>
          <Icon3DMedallion icon="ChartNoAxesCombined" tone="bordeaux" size={42} />
        </div>

        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div
              dir="ltr"
              className="afa-num-kpi text-base sm:text-lg font-bold font-mono whitespace-nowrap"
              style={{
                textAlign: isAr ? "right" : "left",
                color: access.canViewNetProfit && netProfit < 0 ? roseColor : "var(--v14-ink)",
              }}
            >
              <CountUp
                value={access.canViewNetProfit ? netProfit : revenue}
                formatter={(v) => formatDzdPrecise(v, lang)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {access.canViewNetProfit ? (
                <>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums whitespace-nowrap"
                    style={{
                      backgroundColor: grossMarginPct >= 0 ? "rgba(5,150,105,0.11)" : "rgba(225,29,72,0.1)",
                      color: grossMarginPct >= 0 ? greenColor : roseColor,
                    }}
                  >
                    {t(`هامش الربح: ${grossMarginPct}%`, `Marge brute : ${grossMarginPct}%`)}
                  </span>
                  <DeltaPill value={netProfitDelta} isDark={isDark} />
                </>
              ) : (
                <>
                  <DeltaPill value={revenueDelta} isDark={isDark} />
                  <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
                    {invoiceCount} {t("فاتورة", "fact.")}
                  </span>
                </>
              )}
            </div>
          </div>

          {sparkSeries.length > 1 && (
            <div className="w-16 h-9 shrink-0" dir="ltr" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sparkSeries}>
                  <Area
                    type="monotone"
                    dataKey={access.canViewNetProfit ? "net" : "revenue"}
                    stroke={access.canViewNetProfit ? greenColor : revColor}
                    strokeWidth={2}
                    fill={access.canViewNetProfit ? greenColor : revColor}
                    fillOpacity={0.14}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="pt-2 border-t text-[11px] flex flex-wrap items-center justify-between gap-1" style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}>
          {access.canViewNetProfit ? (
            <>
              <span>{t("إجمالي المبيعات:", "CA :")}</span>
              <span dir="ltr" className="font-mono font-semibold tabular-nums whitespace-nowrap text-[var(--v14-ink)]">
                {formatDzdPrecise(revenue, lang)}
              </span>
              {cogsSourceNote && <span className="w-full text-[10px] opacity-80">{cogsSourceNote}</span>}
            </>
          ) : (
            <>
              <span>{t("معدل التحصيل:", "Encaissement :")}</span>
              <span className="font-mono font-semibold tabular-nums" style={{ color: greenColor }}>
                {collectionRate}%
              </span>
            </>
          )}
        </div>
      </motion.div>

      {/* KPI 2 — Net Cash Flow (Finance/Owner) OR Collected Cash (Sales) */}
      {access.canViewCashFlow ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...FLUID_SPRING, delay: 0.04 }}
          className="afa-v15-surface rounded-2xl p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
              {t("السيولة النقدية الصافية", "Trésorerie nette")}
            </span>
            <Icon3DMedallion icon="Wallet" tone={netCashFlow >= 0 ? "positive" : "alert"} size={42} />
          </div>
          <div className="space-y-1.5">
            <div
              dir="ltr"
              className="afa-num-kpi text-base sm:text-lg font-bold font-mono whitespace-nowrap"
              style={{
                textAlign: isAr ? "right" : "left",
                color: netCashFlow < 0 ? roseColor : "var(--v14-ink)",
              }}
            >
              <CountUp value={netCashFlow} formatter={(v) => formatDzdPrecise(v, lang)} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <DeltaPill value={cashFlowDelta} isDark={isDark} />
              <span className="text-[11px]" style={{ color: "var(--v14-ink-muted)" }}>
                {t("تحصيل:", "Entrées:")}{" "}
                <span dir="ltr" className="font-mono tabular-nums whitespace-nowrap">{formatDzdPrecise(collected, lang)}</span>
              </span>
            </div>
          </div>
          <div className="pt-2 border-t text-[11px] flex items-center justify-between gap-2" style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}>
            <span>{t("مصاريف مدفوعة:", "Sorties / Charges :")}</span>
            <span dir="ltr" className="font-mono font-semibold tabular-nums whitespace-nowrap" style={{ color: roseColor }}>
              {formatDzdPrecise(totalExpenses, lang)}
            </span>
          </div>
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...FLUID_SPRING, delay: 0.04 }}
          className="afa-v15-surface rounded-2xl p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
              {t("المبالغ المحصّلة", "Montants encaissés")}
            </span>
            <Icon3DMedallion icon="Wallet" tone="positive" size={42} />
          </div>
          <div className="space-y-1.5">
            <div dir="ltr" className="afa-num-kpi text-base sm:text-lg font-bold font-mono whitespace-nowrap" style={{ textAlign: isAr ? "right" : "left" }}>
              <CountUp value={collected} formatter={(v) => formatDzdPrecise(v, lang)} />
            </div>
            <div className="text-[11px]" style={{ color: greenColor }}>
              {collectionRate}% {t("من مبيعات الفترة", "des ventes")}
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
            <div
              className="h-full rounded-full"
              style={{
                backgroundColor: greenColor,
                transformOrigin: isAr ? "right" : "left",
                transform: `scaleX(${Math.max(0.03, collectionRate / 100)})`,
              }}
            />
          </div>
        </motion.div>
      )}

      {/* KPI 3 — Inventory Valuation Split (Raw + Finished) */}
      <motion.button
        type="button"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...FLUID_SPRING, delay: 0.08 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => onNavigate(access.canViewInventory ? "inventory" : "models")}
        className="afa-v15-surface afa-fluid-press rounded-2xl p-5 flex flex-col justify-between gap-3 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
            {t("تقييم المخزون", "Valeur du stock")}
          </span>
          <Icon3DMedallion icon="Boxes" tone="champagne" size={42} />
        </div>
        <div className="space-y-1.5 w-full">
          <div dir="ltr" className="afa-num-kpi text-base sm:text-lg font-bold font-mono whitespace-nowrap" style={{ textAlign: isAr ? "right" : "left" }}>
            <CountUp value={totalStockValue} formatter={(v) => formatDzdPrecise(v, lang)} />
          </div>
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
            style={{
              backgroundColor: lowStockCount > 0 ? "rgba(225,29,72,0.1)" : "rgba(5,150,105,0.11)",
              color: lowStockCount > 0 ? roseColor : greenColor,
            }}
          >
            {lowStockCount > 0
              ? t(`${lowStockCount} مادة تحت الحد الأدنى`, `${lowStockCount} alerte(s) stock`)
              : t("المخزون مستقر", "Stock sain")}
          </span>
        </div>
        <div className="pt-2 border-t w-full space-y-1 text-[11px]" style={{ borderColor: "var(--afa-v15-border)" }}>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="shrink-0" style={{ color: "var(--v14-ink-muted)" }}>{t("خامات", "Matières")}</span>
            <span dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap" style={{ color: violetColor }}>
              {formatDzdPrecise(rawStockValue, lang)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="shrink-0" style={{ color: "var(--v14-ink-muted)" }}>{t("جاهز", "Produits finis")}</span>
            <span dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap" style={{ color: amberColor }}>
              {formatDzdPrecise(finishedStockValue, lang)}
            </span>
          </div>
        </div>
      </motion.button>

      {/* KPI 4 — Active Production Orders + Overdue Badge */}
      <motion.button
        type="button"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...FLUID_SPRING, delay: 0.12 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => onNavigate(access.canViewProductionFloor ? "production" : "models")}
        className="afa-v15-surface afa-fluid-press rounded-2xl p-5 flex flex-col justify-between gap-3 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
            {t("أوامر الإنتاج النشطة", "Ordres actifs")}
          </span>
          <Icon3DMedallion icon="Factory" tone={overdueOrdersCount > 0 ? "alert" : "warning"} size={42} />
        </div>
        <div className="space-y-1.5 w-full">
          <div className="flex items-baseline justify-between gap-2">
            <div className="afa-num-kpi text-2xl font-bold font-mono">
              <CountUp value={activeOrdersCount} />
            </div>
            <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
              {completionRate}% {t("إنجاز", "terminés")}
            </span>
          </div>
          {overdueOrdersCount > 0 ? (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
              style={{ backgroundColor: "rgba(225,29,72,0.12)", color: roseColor }}
            >
              {t(`${overdueOrdersCount} متأخر عن الموعد`, `${overdueOrdersCount} en retard`)}
            </span>
          ) : (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
              style={{ backgroundColor: "rgba(5,150,105,0.11)", color: greenColor }}
            >
              {t("ضمن الجدول الزمني", "Dans les délais")}
            </span>
          )}
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
          <div
            className="h-full rounded-full"
            style={{
              backgroundColor: overdueOrdersCount > 0 ? roseColor : violetColor,
              transformOrigin: isAr ? "right" : "left",
              transform: `scaleX(${Math.max(0.04, completionRate / 100)})`,
            }}
          />
        </div>
      </motion.button>
    </section>
  );
}
