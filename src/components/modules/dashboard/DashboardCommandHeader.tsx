"use client";

import React from "react";
import { motion } from "framer-motion";
import { LucideIcon } from "@/components/icons/LucideIcons";
import {
  DashboardAccess,
  DashboardNavTarget,
  DashboardTabKey,
  FLUID_SPRING,
  PERIOD_OPTIONS,
  PeriodKey,
  V15_ACCENTS,
} from "./dashboardTypes";

interface DashboardCommandHeaderProps {
  workshopName: string;
  currentDateIso: string;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  activeTab: DashboardTabKey;
  onSelectTab: (tab: DashboardTabKey) => void;
  period: PeriodKey;
  onSelectPeriod: (period: PeriodKey) => void;
  access: DashboardAccess;
  onNavigate: (tab: DashboardNavTarget) => void;
  onOpenScanner?: () => void;
}

const TAB_LABELS: Record<DashboardTabKey, { ar: string; fr: string; icon: "LayoutDashboard" | "Factory" | "Wallet" }> = {
  overview: { ar: "نظرة تنفيذية", fr: "Vue Globale", icon: "LayoutDashboard" },
  production: { ar: "الإنتاج والجودة", fr: "Production & QC", icon: "Factory" },
  finance: { ar: "المالية والديون", fr: "Finance & Créances", icon: "Wallet" },
};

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

export function DashboardCommandHeader({
  workshopName,
  currentDateIso,
  isAr,
  isDark,
  t,
  activeTab,
  onSelectTab,
  period,
  onSelectPeriod,
  access,
  onNavigate,
  onOpenScanner,
}: DashboardCommandHeaderProps) {
  const showPeriodSelector = activeTab !== "production";

  return (
    <div className="space-y-4">
      {/* Greeting & Title Row */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium" style={{ color: "var(--v14-ink-muted)" }}>
            <span>{getAlgiersGreeting(isAr)}</span>
            <span aria-hidden="true" className="opacity-40">/</span>
            <span dir="ltr" className="font-mono tabular-nums">{currentDateIso}</span>
          </div>
          <h2 className="afa-ar-heading text-xl sm:text-2xl font-bold leading-snug text-[var(--v14-ink)] break-words">
            {t(`مركز القيادة • ${workshopName}`, `Centre de commande • ${workshopName}`)}
          </h2>
        </div>

        {/* Quick Actions Bar (4 high-frequency role-aware buttons) */}
        <div className="flex flex-wrap items-center gap-2">
          {access.canCreateSale && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={FLUID_SPRING}
              onClick={() => onNavigate("pos")}
              className="afa-fluid-press min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 text-[#FAF9F7] shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
              style={{ backgroundColor: isDark ? V15_ACCENTS.wineDark : V15_ACCENTS.wine }}
            >
              <LucideIcon name="Plus" size={14} />
              <span>{t("فاتورة / POS", "Facture / POS")}</span>
            </motion.button>
          )}

          {access.canCreateProduction && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={FLUID_SPRING}
              onClick={() => onNavigate("production")}
              className="afa-v16-glass afa-fluid-press min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 text-[var(--v14-ink)] hover:border-[#C5A059]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
            >
              <LucideIcon name="Factory" size={14} />
              <span>{t("+ أمر إنتاج", "+ Ordre prod.")}</span>
            </motion.button>
          )}

          {access.canCreatePurchase && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={FLUID_SPRING}
              onClick={() => onNavigate("purchases")}
              className="afa-v16-glass afa-fluid-press min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 text-[var(--v14-ink)] hover:border-[#C5A059]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
            >
              <LucideIcon name="ShoppingBasket" size={14} />
              <span>{t("+ شراء خامات", "+ Achat matières")}</span>
            </motion.button>
          )}

          {onOpenScanner && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={FLUID_SPRING}
              onClick={onOpenScanner}
              className="afa-v16-glass afa-fluid-press min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 text-[var(--v14-ink)] hover:border-[#C5A059]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
            >
              <LucideIcon name="ScanLine" size={14} />
              <span>{t("مسح QR", "Scan QR")}</span>
            </motion.button>
          )}
        </div>
      </div>

      {/* Floating Translucent Sticky 3-Tab Segmented Control + Period Pills */}
      <div className="afa-sticky-translucent sticky top-[62px] z-20 -mx-1 px-2.5 sm:px-3.5 py-2.5 rounded-2xl flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        {/* Role-aware 3-Tab Segmented Control */}
        <div
          role="tablist"
          aria-label={t("أقسام لوحة القيادة", "Sections du tableau de bord")}
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] overflow-x-auto max-w-full"
        >
          {access.allowedTabs.map((tabKey) => {
            const meta = TAB_LABELS[tabKey];
            const active = activeTab === tabKey;
            return (
              <motion.button
                key={tabKey}
                type="button"
                role="tab"
                aria-selected={active}
                whileTap={{ scale: 0.97 }}
                transition={FLUID_SPRING}
                onClick={() => onSelectTab(tabKey)}
                className="relative px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                style={{
                  color: active ? "#FAF9F7" : "var(--v14-ink-muted)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId="v15-tab-pill"
                    transition={FLUID_SPRING}
                    className="absolute inset-0 rounded-lg shadow-sm"
                    style={{
                      backgroundColor: isDark ? V15_ACCENTS.wineDark : V15_ACCENTS.wine,
                    }}
                  />
                )}
                <LucideIcon name={meta.icon} size={14} className="relative z-10 shrink-0" />
                <span className="relative z-10 afa-ar-heading">{isAr ? meta.ar : meta.fr}</span>
              </motion.button>
            );
          })}
        </div>

        {/* Period Filter Pills */}
        {showPeriodSelector && (
          <div
            role="tablist"
            aria-label={t("فترة التحليل", "Période d'analyse")}
            className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] overflow-x-auto max-w-full self-start md:self-auto"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.key;
              return (
                <motion.button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  whileTap={{ scale: 0.97 }}
                  transition={FLUID_SPRING}
                  onClick={() => onSelectPeriod(opt.key)}
                  className="relative px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                  style={{
                    color: active ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="v15-period-pill"
                      transition={FLUID_SPRING}
                      className="absolute inset-0 rounded-lg bg-white dark:bg-[#2B2330] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{isAr ? opt.ar : opt.fr}</span>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
