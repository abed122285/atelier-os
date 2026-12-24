"use client";

import React from "react";
import { motion } from "framer-motion";
import type { Language } from "@/context/AtelierStoreContext";
import { CountUp } from "@/components/react-bits/CountUp";
import { Icon3DMedallion } from "@/components/ui/Icon3DMedallion";
import {
  DashboardAccess,
  DashboardNavTarget,
  FLUID_SPRING,
  formatDzdPrecise,
  getLuxuryChartTheme,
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
  onNavigate: (tab: DashboardNavTarget) => void;
}

function DeltaPill({ value, isDark }: { value: number | null; isDark: boolean }) {
  if (value === null) return null;
  const positive = value >= 0;
  const th = getLuxuryChartTheme(isDark);
  const color = positive ? th.emerald : th.rose;
  const bg = positive
    ? isDark
      ? "rgba(45, 212, 191, 0.14)"
      : "rgba(15, 118, 110, 0.1)"
    : isDark
      ? "rgba(251, 113, 133, 0.15)"
      : "rgba(190, 18, 60, 0.1)";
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

function MiniRadialGauge({
  pct,
  color,
  trackColor,
  label,
  sublabel,
}: {
  pct: number;
  color: string;
  trackColor: string;
  label: string;
  sublabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  return (
    <div className="relative w-14 h-14 shrink-0 flex items-center justify-center" aria-label={label}>
      <svg width="56" height="56" viewBox="0 0 60 60" className="-rotate-90">
        <circle cx="30" cy="30" r={r} fill="none" stroke={trackColor} strokeWidth="5.5" />
        <motion.circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={FLUID_SPRING}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--v14-ink)]">
          {Math.round(clamped)}%
        </span>
        {sublabel && (
          <span className="text-[8px] mt-0.5 opacity-70 text-[var(--v14-ink-muted)]">{sublabel}</span>
        )}
      </div>
    </div>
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
    onNavigate,
  } = props;

  const th = getLuxuryChartTheme(isDark);
  const trackColor = isDark ? "rgba(255,255,255,0.09)" : "rgba(74,21,37,0.08)";
  const totalStockValue = rawStockValue + finishedStockValue;
  const rawShare = totalStockValue > 0 ? Math.max(0, Math.min(100, (rawStockValue / totalStockValue) * 100)) : 50;
  const cashSum = collected + totalExpenses;
  const inShare = cashSum > 0 ? Math.max(0, Math.min(100, (collected / cashSum) * 100)) : 0;
  const outShare = cashSum > 0 ? Math.max(0, 100 - inShare) : 0;

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* KPI 1 — Net Profit & Real Gross Margin % (Finance/Owner) OR Total Revenue (Sales) */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={FLUID_SPRING}
        className="afa-v16-glass afa-fluid-card-press rounded-2xl p-5 flex flex-col justify-between gap-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
            {access.canViewNetProfit
              ? t("صافي الربح وهامش الربح", "Bénéfice net & marge")
              : t("إجمالي المبيعات", "Revenu total")}
          </span>
          <Icon3DMedallion icon="ChartNoAxesCombined" tone="bordeaux" size={38} />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div
              dir="ltr"
              className="afa-num-kpi text-base sm:text-lg font-bold font-mono whitespace-nowrap"
              style={{
                textAlign: isAr ? "right" : "left",
                color: access.canViewNetProfit && netProfit < 0 ? th.rose : "var(--v14-ink)",
              }}
            >
              <CountUp
                value={access.canViewNetProfit ? netProfit : revenue}
                formatter={(v) => formatDzdPrecise(v, lang)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {access.canViewNetProfit ? (
                <DeltaPill value={netProfitDelta} isDark={isDark} />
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

          <MiniRadialGauge
            pct={access.canViewNetProfit ? grossMarginPct : collectionRate}
            color={
              access.canViewNetProfit
                ? grossMarginPct >= 0
                  ? th.emerald
                  : th.rose
                : th.gold
            }
            trackColor={trackColor}
            label={access.canViewNetProfit ? t("هامش الربح", "Marge brute") : t("نسبة التحصيل", "Encaissement")}
            sublabel={access.canViewNetProfit ? t("هامش", "marge") : t("تحصيل", "enc.")}
          />
        </div>

        <div
          className="pt-2 border-t text-[11px] flex flex-wrap items-center justify-between gap-1"
          style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
        >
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
              <span>{t("المحصّل:", "Encaissé :")}</span>
              <span dir="ltr" className="font-mono font-semibold tabular-nums whitespace-nowrap" style={{ color: th.emerald }}>
                {formatDzdPrecise(collected, lang)}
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
          className="afa-v16-glass afa-fluid-card-press rounded-2xl p-5 flex flex-col justify-between gap-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
              {t("السيولة النقدية الصافية", "Trésorerie nette")}
            </span>
            <Icon3DMedallion icon="Wallet" tone={netCashFlow >= 0 ? "positive" : "alert"} size={38} />
          </div>

          <div className="space-y-1.5">
            <div
              dir="ltr"
              className="afa-num-kpi text-base sm:text-lg font-bold font-mono whitespace-nowrap"
              style={{
                textAlign: isAr ? "right" : "left",
                color: netCashFlow < 0 ? th.rose : "var(--v14-ink)",
              }}
            >
              <CountUp value={netCashFlow} formatter={(v) => formatDzdPrecise(v, lang)} />
            </div>
            <DeltaPill value={cashFlowDelta} isDark={isDark} />
          </div>

          {/* Dual Cashflow In/Out Micro-Bar */}
          <div className="space-y-1.5 pt-1">
            <div className="h-2 w-full rounded-full overflow-hidden flex" style={{ backgroundColor: trackColor }}>
              {cashSum > 0 && (
                <>
                  <div className="h-full" style={{ width: `${inShare}%`, backgroundColor: th.emerald }} />
                  <div className="h-full" style={{ width: `${outShare}%`, backgroundColor: th.rose }} />
                </>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
              <span className="truncate">
                {t("تحصيل", "Entrées")}{" "}
                <strong dir="ltr" className="font-mono tabular-nums" style={{ color: th.emerald }}>
                  {formatDzdPrecise(collected, lang)}
                </strong>
              </span>
              <span className="truncate">
                {t("مصاريف", "Charges")}{" "}
                <strong dir="ltr" className="font-mono tabular-nums" style={{ color: th.rose }}>
                  {formatDzdPrecise(totalExpenses, lang)}
                </strong>
              </span>
            </div>
          </div>
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...FLUID_SPRING, delay: 0.04 }}
          className="afa-v16-glass afa-fluid-card-press rounded-2xl p-5 flex flex-col justify-between gap-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
              {t("المبالغ المحصّلة", "Montants encaissés")}
            </span>
            <Icon3DMedallion icon="Wallet" tone="positive" size={38} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div dir="ltr" className="afa-num-kpi text-base sm:text-lg font-bold font-mono whitespace-nowrap" style={{ textAlign: isAr ? "right" : "left" }}>
                <CountUp value={collected} formatter={(v) => formatDzdPrecise(v, lang)} />
              </div>
              <div className="text-[11px]" style={{ color: th.emerald }}>
                {collectionRate}% {t("من مبيعات الفترة", "des ventes")}
              </div>
            </div>
            <MiniRadialGauge
              pct={collectionRate}
              color={th.emerald}
              trackColor={trackColor}
              label={t("نسبة التحصيل", "Encaissement")}
            />
          </div>
        </motion.div>
      )}

      {/* KPI 3 — Inventory Valuation Split (Raw + Finished Ratio Bar) */}
      <motion.button
        type="button"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...FLUID_SPRING, delay: 0.08 }}
        whileTap={{ scale: 0.985 }}
        onClick={() => onNavigate(access.canViewInventory ? "inventory" : "models")}
        className="afa-v16-glass afa-fluid-card-press rounded-2xl p-5 flex flex-col justify-between gap-3.5 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
            {t("تقييم المخزون", "Valeur du stock")}
          </span>
          <Icon3DMedallion icon="Boxes" tone="champagne" size={38} />
        </div>

        <div className="space-y-1.5 w-full">
          <div dir="ltr" className="afa-num-kpi text-base sm:text-lg font-bold font-mono whitespace-nowrap" style={{ textAlign: isAr ? "right" : "left" }}>
            <CountUp value={totalStockValue} formatter={(v) => formatDzdPrecise(v, lang)} />
          </div>
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
            style={{
              backgroundColor: lowStockCount > 0 ? (isDark ? "rgba(251,113,133,0.14)" : "rgba(190,18,60,0.09)") : isDark ? "rgba(45,212,191,0.14)" : "rgba(15,118,110,0.09)",
              color: lowStockCount > 0 ? th.rose : th.emerald,
            }}
          >
            {lowStockCount > 0
              ? t(`${lowStockCount} مادة تحت الحد الأدنى`, `${lowStockCount} alerte(s) stock`)
              : t("المخزون مستقر", "Stock sain")}
          </span>
        </div>

        <div className="w-full space-y-1.5">
          <div className="h-2 w-full rounded-full overflow-hidden flex" style={{ backgroundColor: trackColor }}>
            <div className="h-full" style={{ width: `${rawShare}%`, backgroundColor: th.wine }} />
            <div className="h-full" style={{ width: `${100 - rawShare}%`, backgroundColor: th.gold }} />
          </div>
          <div className="space-y-0.5 text-[11px]">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 shrink-0" style={{ color: "var(--v14-ink-muted)" }}>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: th.wine }} />
                {t("خامات", "Matières")}
              </span>
              <span dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap text-[var(--v14-ink)]">
                {formatDzdPrecise(rawStockValue, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 shrink-0" style={{ color: "var(--v14-ink-muted)" }}>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: th.gold }} />
                {t("جاهز", "Produits finis")}
              </span>
              <span dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap text-[var(--v14-ink)]">
                {formatDzdPrecise(finishedStockValue, lang)}
              </span>
            </div>
          </div>
        </div>
      </motion.button>

      {/* KPI 4 — Active Production Orders + Mini Completion Ring */}
      <motion.button
        type="button"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...FLUID_SPRING, delay: 0.12 }}
        whileTap={{ scale: 0.985 }}
        onClick={() => onNavigate(access.canViewProductionFloor ? "production" : "models")}
        className="afa-v16-glass afa-fluid-card-press rounded-2xl p-5 flex flex-col justify-between gap-3.5 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className="afa-ar-heading text-xs font-semibold" style={{ color: "var(--v14-ink-muted)" }}>
            {t("أوامر الإنتاج النشطة", "Ordres actifs")}
          </span>
          <Icon3DMedallion icon="Factory" tone={overdueOrdersCount > 0 ? "alert" : "warning"} size={38} />
        </div>

        <div className="flex items-center justify-between gap-3 w-full">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="afa-num-kpi text-2xl font-bold font-mono text-[var(--v14-ink)]">
              <CountUp value={activeOrdersCount} />
            </div>
            {overdueOrdersCount > 0 ? (
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
                style={{
                  backgroundColor: isDark ? "rgba(251,113,133,0.16)" : "rgba(190,18,60,0.1)",
                  color: th.rose,
                }}
              >
                {t(`${overdueOrdersCount} متأخر عن الموعد`, `${overdueOrdersCount} en retard`)}
              </span>
            ) : (
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
                style={{
                  backgroundColor: isDark ? "rgba(45,212,191,0.14)" : "rgba(15,118,110,0.09)",
                  color: th.emerald,
                }}
              >
                {t("ضمن الجدول الزمني", "Dans les délais")}
              </span>
            )}
          </div>

          <MiniRadialGauge
            pct={completionRate}
            color={overdueOrdersCount > 0 ? th.rose : th.gold}
            trackColor={trackColor}
            label={t("نسبة الإنجاز", "Taux de finition")}
            sublabel={t("إنجاز", "fait")}
          />
        </div>

        <div
          className="pt-2 border-t w-full text-[11px] flex items-center justify-between gap-2"
          style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
        >
          <span>{t("معدل إتمام الورشة", "Avancement atelier")}</span>
          <span className="font-mono font-semibold tabular-nums text-[var(--v14-ink)]">{completionRate}%</span>
        </div>
      </motion.button>
    </section>
  );
}
