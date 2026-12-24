"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type {
  FinishedProductItem,
  InvoiceItemRecord,
  Language,
  MaterialItem,
  ModelItem,
  ProductionOrderItem,
} from "@/context/AtelierStoreContext";
import { LucideIcon, type LucideIconName } from "@/components/icons/LucideIcons";
import { AtelierModal } from "@/components/ui/AtelierModal";
import {
  DashboardAccess,
  DashboardNavTarget,
  detectSizeStockouts,
  FLUID_SPRING,
  formatDzdPrecise,
  isOrderOverdue,
  V15_ACCENTS,
} from "./dashboardTypes";

interface SmartAlertItem {
  id: string;
  severity: "critical" | "warning" | "info";
  icon: LucideIconName;
  title: string;
  detail: string;
  actionLabel: string;
  onAction: () => void;
}

interface ActionableAlertsRailProps {
  materials: MaterialItem[];
  finishedProducts: FinishedProductItem[];
  models: ModelItem[];
  productionOrders: ProductionOrderItem[];
  invoices: InvoiceItemRecord[];
  todayIso: string;
  lang: Language;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  access: DashboardAccess;
  onNavigate: (tab: DashboardNavTarget) => void;
  onLaunchProduction?: (modelId: string, color?: string, size?: string) => void;
}

export function ActionableAlertsRail({
  materials,
  finishedProducts,
  models,
  productionOrders,
  invoices,
  todayIso,
  lang,
  isAr,
  isDark,
  t,
  access,
  onNavigate,
  onLaunchProduction,
}: ActionableAlertsRailProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const alerts: SmartAlertItem[] = useMemo(() => {
    const list: SmartAlertItem[] = [];

    // 1. Low raw materials
    if (access.canViewInventory || access.canCreatePurchase) {
      const lowMats = materials.filter((m) => Number(m.stock || 0) <= Number(m.minStock || 0));
      for (const m of lowMats) {
        list.push({
          id: `mat-${m.id}`,
          severity: Number(m.stock || 0) <= 0 ? "critical" : "warning",
          icon: "AlertTriangle",
          title: isAr ? m.nameAr || m.nameFr : m.nameFr || m.nameAr,
          detail: t(
            `الرصيد ${m.stock} ${m.unit} (الحد الأدنى ${m.minStock})`,
            `Stock ${m.stock} ${m.unit} (seuil ${m.minStock})`
          ),
          actionLabel: t("طلب شراء", "Commander"),
          onAction: () => onNavigate(access.canCreatePurchase ? "purchases" : "inventory"),
        });
      }
    }

    // 2. Top-selling size stockouts (sibling sizes still in stock)
    const stockouts = detectSizeStockouts(invoices, finishedProducts, models);
    for (const s of stockouts) {
      list.push({
        id: `so-${s.modelId}-${s.color}`,
        severity: s.soldUnits > 0 ? "warning" : "info",
        icon: "Shirt",
        title: `${isAr ? s.modelNameAr : s.modelNameFr}${s.color ? ` — ${s.color}` : ""}`,
        detail: t(
          `نفاد المقاسات: ${s.zeroSizes.join("، ")}`,
          `Rupture taille(s) : ${s.zeroSizes.join(", ")}`
        ),
        actionLabel: t("أمر إنتاج", "Produire"),
        onAction: () => {
          if (onLaunchProduction) {
            onLaunchProduction(s.modelId, s.color || undefined, s.zeroSizes[0]);
          } else {
            onNavigate(access.canCreateProduction ? "production" : "models");
          }
        },
      });
    }

    // 3. Overdue production orders
    if (access.canViewProductionFloor) {
      const overduePos = productionOrders.filter((po) => isOrderOverdue(po, todayIso));
      for (const po of overduePos) {
        const mod = models.find((m) => m.id === po.modelId);
        list.push({
          id: `po-${po.id}`,
          severity: "critical",
          icon: "Factory",
          title: `${po.code} — ${mod ? (isAr ? mod.nameAr : mod.nameFr) : ""}`,
          detail: t(`متأخر عن الموعد (${po.dueDate})`, `En retard (échéance ${po.dueDate})`),
          actionLabel: t("فتح الإنتاج", "Ouvrir prod."),
          onAction: () => onNavigate("production"),
        });
      }
    }

    // 4. Overdue unpaid invoices (only when allowed to see receivables)
    if (access.canViewClientReceivables) {
      const overdueInvs = invoices.filter((inv) => {
        if (inv.status === "CANCELLED") return false;
        const remaining = Math.max(0, Number(inv.total || 0) - Number(inv.paid || 0));
        if (remaining <= 0) return false;
        return inv.status.toUpperCase() === "OVERDUE" || Boolean(inv.dueDate && inv.dueDate.slice(0, 10) < todayIso.slice(0, 10));
      });
      for (const inv of overdueInvs) {
        const remaining = Math.max(0, Number(inv.total || 0) - Number(inv.paid || 0));
        list.push({
          id: `inv-${inv.id}`,
          severity: "critical",
          icon: "FileText",
          title: inv.invoiceNumber || inv.id.slice(0, 8),
          detail: t(
            `متأخرة السداد • متبقي ${formatDzdPrecise(remaining, lang)}`,
            `En retard • reste ${formatDzdPrecise(remaining, lang)}`
          ),
          actionLabel: t("متابعة التحصيل", "Encaisser"),
          onAction: () => onNavigate("payments"),
        });
      }
    }

    return list.sort((a, b) => {
      const rank = { critical: 0, warning: 1, info: 2 };
      return rank[a.severity] - rank[b.severity];
    });
  }, [
    materials,
    finishedProducts,
    models,
    productionOrders,
    invoices,
    todayIso,
    lang,
    isAr,
    t,
    access,
    onNavigate,
    onLaunchProduction,
  ]);

  if (alerts.length === 0) return null;

  const visibleAlerts = alerts.slice(0, 4);

  const severityStyles = (sev: SmartAlertItem["severity"]) => {
    if (sev === "critical") {
      return {
        dot: isDark ? V15_ACCENTS.roseDark : V15_ACCENTS.rose,
        bg: isDark ? "rgba(251, 113, 133, 0.14)" : "rgba(225, 29, 72, 0.08)",
        border: isDark ? "rgba(251, 113, 133, 0.3)" : "rgba(225, 29, 72, 0.22)",
      };
    }
    if (sev === "warning") {
      return {
        dot: isDark ? V15_ACCENTS.amberDark : V15_ACCENTS.amber,
        bg: isDark ? "rgba(251, 191, 36, 0.13)" : "rgba(217, 119, 6, 0.08)",
        border: isDark ? "rgba(251, 191, 36, 0.28)" : "rgba(217, 119, 6, 0.24)",
      };
    }
    return {
      dot: isDark ? V15_ACCENTS.goldDark : V15_ACCENTS.gold,
      bg: isDark ? "rgba(229, 193, 123, 0.13)" : "rgba(197, 160, 89, 0.1)",
      border: isDark ? "rgba(229, 193, 123, 0.28)" : "rgba(197, 160, 89, 0.26)",
    };
  };

  return (
    <>
      <section className="space-y-2.5" aria-label={t("تنبيهات ذكية قابلة للتنفيذ", "Alertes exploitables")}>
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--v14-ink)]">
            <LucideIcon name="AlertTriangle" size={14} className="text-[#C5A059]" />
            <span className="afa-ar-heading">{t("تنبيهات ذكية قابلة للتنفيذ", "Alertes prioritaires")}</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-[#BE123C]/12 text-[#BE123C] dark:text-[#FB7185]">
              {alerts.length}
            </span>
          </div>
          {alerts.length > 4 && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="afa-fluid-press text-xs font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
              style={{ color: isDark ? V15_ACCENTS.goldDark : V15_ACCENTS.wine }}
            >
              {t(`عرض الكل (${alerts.length})`, `Tout voir (${alerts.length})`)}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {visibleAlerts.map((alert) => {
            const st = severityStyles(alert.severity);
            return (
              <div
                key={alert.id}
                className="afa-v16-glass rounded-2xl p-3.5 flex flex-col justify-between gap-3"
                style={{ borderColor: st.border }}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: st.bg, color: st.dot }}
                  >
                    <LucideIcon name={alert.icon} size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[var(--v14-ink)] truncate">{alert.title}</div>
                    <div className="text-[11px] mt-0.5 leading-snug" style={{ color: "var(--v14-ink-muted)" }}>
                      {alert.detail}
                    </div>
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={FLUID_SPRING}
                  onClick={alert.onAction}
                  className="afa-fluid-press w-full min-h-[34px] px-3 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                  style={{ backgroundColor: st.bg, color: st.dot }}
                >
                  <span>{alert.actionLabel}</span>
                </motion.button>
              </div>
            );
          })}
        </div>
      </section>

      <AtelierModal
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={t(`جميع التنبيهات النشطة (${alerts.length})`, `Toutes les alertes (${alerts.length})`)}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-2.5">
          {alerts.map((alert) => {
            const st = severityStyles(alert.severity);
            return (
              <div
                key={alert.id}
                className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                style={{ borderColor: st.border, backgroundColor: st.bg }}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <LucideIcon name={alert.icon} size={16} className="shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--v14-ink)]">{alert.title}</div>
                    <div className="text-[11px] mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                      {alert.detail}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    alert.onAction();
                  }}
                  className="afa-fluid-press min-h-[34px] px-3.5 rounded-xl font-bold text-[#FAF9F7] shrink-0"
                  style={{ backgroundColor: isDark ? "#7B324C" : V15_ACCENTS.wine }}
                >
                  {alert.actionLabel}
                </button>
              </div>
            );
          })}
        </div>
      </AtelierModal>
    </>
  );
}
