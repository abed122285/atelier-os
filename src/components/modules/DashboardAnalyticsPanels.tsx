"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
  ProductionOrderItem,
} from "@/context/AtelierStoreContext";
import type { ProductionStage } from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";

// Corporate Multi-Accent BI Palette (Atelier Wine reserved for brand buttons)
export const BI_COLORS = {
  blue: "#2563EB",
  blueDark: "#60A5FA",
  indigo: "#7C3AED",
  indigoDark: "#A78BFA",
  emerald: "#059669",
  emeraldDark: "#34D399",
  amber: "#D97706",
  amberDark: "#FBBF24",
  cyan: "#0891B2",
  cyanDark: "#22D3EE",
  rose: "#E11D48",
  roseDark: "#FB7185",
  slate: "#64748B",
  slateDark: "#94A3B8",
} as const;

export const BI_PALETTE_LIGHT = [
  "#2563EB",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#0891B2",
  "#E11D48",
];

export const BI_PALETTE_DARK = [
  "#60A5FA",
  "#A78BFA",
  "#34D399",
  "#FBBF24",
  "#22D3EE",
  "#FB7185",
];

export function formatCompactTick(val: number): string {
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    return `${sign}${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    return `${sign}${abs >= 10_000 || k % 1 === 0 ? Math.round(k) : k.toFixed(1)}K`;
  }
  return String(Math.round(n));
}

type DimensionKey = "model" | "color" | "size" | "wilaya";

interface SharedPanelProps {
  lang: Language;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  tooltipStyle: React.CSSProperties;
  gridStroke: string;
  tickFill: string;
}

export function ProfitAndSalesBreakdownRow({
  invoices,
  expenses,
  finishedProducts,
  models,
  customers,
  onNavigate,
  lang,
  isDark,
  t,
  tooltipStyle,
  gridStroke,
  tickFill,
}: SharedPanelProps & {
  invoices: InvoiceItemRecord[];
  expenses: ExpenseItem[];
  finishedProducts: FinishedProductItem[];
  models: ModelItem[];
  customers: CustomerItem[];
  onNavigate: (tab: "inventory" | "production" | "pos" | "invoices" | "models" | "finance" | "customers") => void;
}) {
  const isAr = lang === "ar";
  const [dimension, setDimension] = useState<DimensionKey>("model");
  const palette = isDark ? BI_PALETTE_DARK : BI_PALETTE_LIGHT;

  // Real profit & cost calculation derived from live invoices, unit costs, models & expenses
  const profitMetrics = useMemo(() => {
    const revenue = invoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
    const totalExpenses = expenses.reduce((sum, ex) => sum + Number(ex.amount || 0), 0);

    let estimatedCogs = 0;
    let itemsWithCost = 0;
    let totalItems = 0;

    for (const inv of invoices) {
      for (const it of inv.items || []) {
        const qty = Number(it.qty || 0);
        totalItems += 1;
        const fp = finishedProducts.find(
          (x) => x.id === it.variantId || (it.code && x.code === it.code)
        );
        if (fp && Number(fp.cost || 0) > 0) {
          estimatedCogs += Number(fp.cost) * qty;
          itemsWithCost += 1;
          continue;
        }
        const mod = fp ? models.find((m) => m.id === fp.modelId) : undefined;
        const fallbackUnit = mod ? Number(mod.laborCost || 0) + Number(mod.overheadCost || 0) : 0;
        if (fallbackUnit > 0) {
          estimatedCogs += fallbackUnit * qty;
          itemsWithCost += 1;
        }
      }
    }

    const grossProfit = revenue - estimatedCogs;
    const netProfit = grossProfit - totalExpenses;
    const grossMarginPct = revenue > 0 ? Math.round((grossProfit / revenue) * 100) : 0;
    const netMarginPct = revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;

    const bars = [
      {
        name: t("المبيعات", "Ventes"),
        value: Math.round(revenue),
        color: isDark ? BI_COLORS.blueDark : BI_COLORS.blue,
      },
      {
        name: t("تكلفة الإنتاج", "COGS"),
        value: Math.round(estimatedCogs),
        color: isDark ? BI_COLORS.slateDark : BI_COLORS.slate,
      },
      {
        name: t("المصاريف", "Charges"),
        value: Math.round(totalExpenses),
        color: isDark ? BI_COLORS.amberDark : BI_COLORS.amber,
      },
      {
        name: t("صافي الربح", "Net"),
        value: Math.round(netProfit),
        color:
          netProfit >= 0
            ? isDark
              ? BI_COLORS.emeraldDark
              : BI_COLORS.emerald
            : isDark
              ? BI_COLORS.roseDark
              : BI_COLORS.rose,
      },
    ];

    return {
      revenue,
      estimatedCogs,
      totalExpenses,
      grossProfit,
      netProfit,
      grossMarginPct,
      netMarginPct,
      hasPartialCost: totalItems > 0 && itemsWithCost < totalItems,
      hasAnyData: revenue > 0 || totalExpenses > 0,
      bars,
    };
  }, [invoices, expenses, finishedProducts, models, isDark, t]);

  // Multi-dimension sales breakdown (Model / Color / Size / Wilaya)
  const dimensionData = useMemo(() => {
    const map = new Map<string, { label: string; revenue: number; units: number; count: number; colorHex?: string }>();

    const add = (rawKey: string, label: string, rev: number, qty: number, colorHex?: string) => {
      const k = rawKey || "UNKNOWN";
      const existing = map.get(k) || { label, revenue: 0, units: 0, count: 0, colorHex };
      existing.revenue += rev;
      existing.units += qty;
      existing.count += 1;
      if (!existing.colorHex && colorHex) existing.colorHex = colorHex;
      map.set(k, existing);
    };

    if (dimension === "wilaya") {
      for (const inv of invoices) {
        const cust = customers.find((c) => c.id === inv.customerId);
        const wilaya = (cust?.wilaya || cust?.city || "").trim() || t("غير محددة", "Non définie");
        const qtySum = (inv.items || []).reduce((s, it) => s + Number(it.qty || 0), 0);
        add(wilaya, wilaya, Number(inv.total || 0), qtySum);
      }
    } else {
      for (const inv of invoices) {
        for (const it of inv.items || []) {
          const lineRev = Math.max(
            0,
            Number(it.qty || 0) * Number(it.unitPrice || 0) - Number(it.lineDiscount || 0)
          );
          const qty = Number(it.qty || 0);
          if (dimension === "model") {
            const label = (isAr ? it.nameAr || it.nameFr : it.nameFr || it.nameAr) || it.code || "—";
            add(label, label, lineRev, qty);
          } else if (dimension === "color") {
            const colorLabel = (it.color || "").trim() || t("غير محدد", "Sans couleur");
            const fp = finishedProducts.find((x) => x.id === it.variantId || x.code === it.code);
            add(colorLabel, colorLabel, lineRev, qty, fp?.colorHex || undefined);
          } else {
            const sizeLabel = (it.size || "").trim() || t("موحد", "Standard");
            add(sizeLabel, sizeLabel, lineRev, qty);
          }
        }
      }
    }

    const sorted = Array.from(map.values())
      .filter((x) => x.revenue > 0 || x.units > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
    const totalRev = sorted.reduce((s, x) => s + x.revenue, 0);
    const maxRev = sorted[0]?.revenue || 1;
    return { rows: sorted, totalRev, maxRev };
  }, [dimension, invoices, customers, finishedProducts, isAr, t]);

  const dimTabs: Array<{ key: DimensionKey; ar: string; fr: string }> = [
    { key: "model", ar: "الموديل", fr: "Modèle" },
    { key: "color", ar: "اللون", fr: "Couleur" },
    { key: "size", ar: "المقاس", fr: "Taille" },
    { key: "wilaya", ar: "الولاية", fr: "Wilaya" },
  ];

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Profit Margin & Cost Structure */}
      <div className="afa-glass-card xl:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold">
              {t("تحليل الربحية والتكاليف", "Marges & structure des coûts")}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
              {t(
                "الإيرادات مقابل تكلفة البضاعة والمصاريف التشغيلية",
                "Chiffre d'affaires, coût direct, charges et résultat net"
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("finance")}
            className="text-xs font-semibold hover:underline shrink-0"
            style={{ color: isDark ? BI_COLORS.blueDark : BI_COLORS.blue }}
          >
            {t("المالية", "Finance")}
          </button>
        </div>

        {/* Margin KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 p-3 min-w-0">
            <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
              {t("هامش الربح الإجمالي", "Marge brute")}
            </div>
            <div
              className="font-mono font-bold text-base tabular-nums mt-0.5"
              style={{ color: profitMetrics.grossProfit >= 0 ? (isDark ? BI_COLORS.emeraldDark : BI_COLORS.emerald) : (isDark ? BI_COLORS.roseDark : BI_COLORS.rose) }}
            >
              {profitMetrics.grossMarginPct}%
            </div>
            <div dir="ltr" className="text-[10px] font-mono tabular-nums mt-0.5 whitespace-nowrap" style={{ color: "var(--v14-ink-muted)", textAlign: isAr ? "right" : "left" }}>
              {formatDZD(profitMetrics.grossProfit, lang)}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 p-3 min-w-0">
            <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
              {t("هامش صافي الربح", "Marge nette")}
            </div>
            <div
              className="font-mono font-bold text-base tabular-nums mt-0.5"
              style={{ color: profitMetrics.netProfit >= 0 ? (isDark ? BI_COLORS.indigoDark : BI_COLORS.indigo) : (isDark ? BI_COLORS.roseDark : BI_COLORS.rose) }}
            >
              {profitMetrics.netMarginPct}%
            </div>
            <div dir="ltr" className="text-[10px] font-mono tabular-nums mt-0.5 whitespace-nowrap" style={{ color: "var(--v14-ink-muted)", textAlign: isAr ? "right" : "left" }}>
              {formatDZD(profitMetrics.netProfit, lang)}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 p-3 min-w-0">
            <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
              {t("تكلفة البضاعة والمصاريف", "COGS + Charges")}
            </div>
            <div dir="ltr" className="font-mono font-bold text-sm tabular-nums mt-1 whitespace-nowrap" style={{ color: isDark ? BI_COLORS.amberDark : BI_COLORS.amber, textAlign: isAr ? "right" : "left" }}>
              {formatDZD(profitMetrics.estimatedCogs + profitMetrics.totalExpenses, lang)}
            </div>
            {profitMetrics.hasPartialCost && (
              <div className="text-[10px] mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
                {t("*حسب التكلفة المسجّلة", "*Selon coûts saisis")}
              </div>
            )}
          </div>
        </div>

        {!profitMetrics.hasAnyData ? (
          <div
            className="h-[220px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
            style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
          >
            <LucideIcon name="ChartNoAxesCombined" size={22} className="opacity-45" />
            <p className="text-xs">
              {t("لا توجد بيانات إيرادات أو مصاريف في هذه الفترة.", "Aucune donnée de marge sur cette période.")}
            </p>
          </div>
        ) : (
          <div className="h-[225px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={profitMetrics.bars} margin={{ top: 12, right: 12, left: 0, bottom: 2 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: tickFill }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: tickFill }}
                  tickFormatter={formatCompactTick}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: number) => [formatDZD(Number(val), lang), t("القيمة", "Montant")]}
                />
                <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={52}>
                  {profitMetrics.bars.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Multi-Dimension Sales Breakdown (Zero clipping on mobile!) */}
      <div className="afa-glass-card xl:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h3 className="text-sm font-bold">
              {t("تفصيل المبيعات المتعدد", "Ventes par dimension")}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
              {t(
                "ترتيب الأداء حسب الموديل، اللون، المقاس أو الولاية",
                "Classement détaillé sans troncature"
              )}
            </p>
          </div>

          <div
            className="inline-flex p-1 rounded-xl border text-[11px] font-semibold overflow-x-auto max-w-full"
            style={{ backgroundColor: "var(--v14-pill-bg)", borderColor: "var(--v14-border)" }}
            role="tablist"
          >
            {dimTabs.map((tab) => {
              const active = dimension === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDimension(tab.key)}
                  className="px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? "var(--v14-card)" : "transparent",
                    color: active ? "var(--v14-ink)" : "var(--v14-ink-muted)",
                    boxShadow: active ? "var(--v14-shadow)" : "none",
                  }}
                >
                  {isAr ? tab.ar : tab.fr}
                </button>
              );
            })}
          </div>
        </div>

        {dimensionData.rows.length === 0 ? (
          <div
            className="flex-1 min-h-[240px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
            style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
          >
            <LucideIcon name="Shirt" size={22} className="opacity-45" />
            <p className="text-xs">
              {t("لا توجد مبيعات مطابقة في هذه الفترة.", "Aucune vente sur cette période.")}
            </p>
          </div>
        ) : (
          <div className="space-y-3.5 flex-1">
            {dimensionData.rows.map((row, idx) => {
              const sharePct =
                dimensionData.totalRev > 0
                  ? Math.round((row.revenue / dimensionData.totalRev) * 100)
                  : 0;
              const barRatio = Math.max(0.05, row.revenue / dimensionData.maxRev);
              const barColor =
                dimension === "color" && row.colorHex
                  ? row.colorHex
                  : palette[idx % palette.length];
              return (
                <div key={`${dimension}-${row.label}-${idx}`} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className="w-5 h-5 rounded-md font-mono text-[10px] font-bold flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${palette[idx % palette.length]}1A`,
                          color: palette[idx % palette.length],
                        }}
                      >
                        {idx + 1}
                      </span>
                      {dimension === "color" && row.colorHex && (
                        <span
                          className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: row.colorHex }}
                        />
                      )}
                      <span className="font-semibold text-[var(--v14-ink)] break-words">
                        {row.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded-full tabular-nums"
                        style={{
                          backgroundColor: "var(--v14-pill-bg)",
                          color: "var(--v14-ink-muted)",
                        }}
                      >
                        {row.units} {t("ق", "pcs")} • {sharePct}%
                      </span>
                      <span dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap">
                        {formatDZD(row.revenue, lang)}
                      </span>
                    </div>
                  </div>
                  <div
                    className="h-2.5 w-full rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--v14-pill-bg)" }}
                  >
                    <div
                      className="h-full rounded-full transition-transform duration-500"
                      style={{
                        backgroundColor: barColor,
                        transformOrigin: isAr ? "right" : "left",
                        transform: `scaleX(${barRatio})`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function InventoryAndProductionHealthRow({
  materials,
  productionOrders,
  stages,
  onNavigate,
  lang,
  isDark,
  t,
}: Omit<SharedPanelProps, "tooltipStyle" | "gridStroke" | "tickFill"> & {
  materials: MaterialItem[];
  productionOrders: ProductionOrderItem[];
  stages: ProductionStage[];
  onNavigate: (tab: "inventory" | "production" | "pos" | "invoices" | "models" | "finance" | "customers") => void;
}) {
  const isAr = lang === "ar";
  const palette = isDark ? BI_PALETTE_DARK : BI_PALETTE_LIGHT;

  // Material health vs reorder threshold (sorted most urgent first)
  const stockHealth = useMemo(() => {
    const healthyCount = materials.filter(
      (m) => Number(m.stock || 0) > Number(m.minStock || 0)
    ).length;
    const healthPct =
      materials.length > 0 ? Math.round((healthyCount / materials.length) * 100) : 100;

    const ranked = [...materials]
      .map((m) => {
        const stock = Math.max(0, Number(m.stock || 0));
        const min = Math.max(0, Number(m.minStock || 0));
        const ratio = min > 0 ? stock / min : stock > 0 ? 2 : 0;
        const status: "critical" | "low" | "ok" =
          stock <= 0 || (min > 0 && stock < min * 0.5)
            ? "critical"
            : stock <= min
              ? "low"
              : "ok";
        return { ...m, stock, min, ratio, status };
      })
      .sort((a, b) => a.ratio - b.ratio)
      .slice(0, 6);

    return { total: materials.length, healthyCount, healthPct, rows: ranked };
  }, [materials]);

  // Production pipeline funnel driven dynamically by production_stages
  const productionFunnel = useMemo(() => {
    const active = productionOrders.filter((po) => po.status !== "COMPLETED");
    const completed = productionOrders.filter((po) => po.status === "COMPLETED");
    const totalPiecesWip = active.reduce((s, po) => s + Number(po.qty || 0), 0);
    const totalPiecesDone = completed.reduce((s, po) => s + Number(po.acceptedQty || po.qty || 0), 0);

    const rows = stages.map((st, idx) => {
      const ordersInStage = active.filter((po) => po.stageCode === st.code);
      const pieces = ordersInStage.reduce((s, po) => s + Number(po.qty || 0), 0);
      return {
        code: st.code,
        name: isAr ? st.nameAr : st.nameFr,
        orders: ordersInStage.length,
        pieces,
        color: st.colorHex || palette[idx % palette.length],
        isQc: Boolean(st.isQcGate),
      };
    });

    const maxPieces = Math.max(1, ...rows.map((r) => Math.max(r.pieces, r.orders)));
    return { activeCount: active.length, completedCount: completed.length, totalPiecesWip, totalPiecesDone, rows, maxPieces };
  }, [productionOrders, stages, isAr, palette]);

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Material Stock Health vs Reorder Threshold */}
      <div className="afa-glass-card xl:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold">
              {t("صحة المخزون مقابل الحد الأدنى", "Santé du stock vs seuil min.")}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
              {t(
                "أكثر المواد الخام قرباً من النفاد ومؤشر الأمان",
                "Matières prioritaires et niveau de couverture"
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold tabular-nums"
              style={{
                backgroundColor:
                  stockHealth.healthPct >= 80
                    ? isDark
                      ? "rgba(52,211,153,0.16)"
                      : "rgba(5,150,105,0.12)"
                    : stockHealth.healthPct >= 50
                      ? isDark
                        ? "rgba(251,191,36,0.16)"
                        : "rgba(217,119,6,0.12)"
                      : isDark
                        ? "rgba(251,113,133,0.16)"
                        : "rgba(225,29,72,0.12)",
                color:
                  stockHealth.healthPct >= 80
                    ? isDark
                      ? BI_COLORS.emeraldDark
                      : BI_COLORS.emerald
                    : stockHealth.healthPct >= 50
                      ? isDark
                        ? BI_COLORS.amberDark
                        : BI_COLORS.amber
                      : isDark
                        ? BI_COLORS.roseDark
                        : BI_COLORS.rose,
              }}
            >
              {stockHealth.healthPct}% {t("آمن", "sain")}
            </span>
            <button
              type="button"
              onClick={() => onNavigate("inventory")}
              className="text-xs font-semibold hover:underline"
              style={{ color: isDark ? BI_COLORS.blueDark : BI_COLORS.blue }}
            >
              {t("المخزون", "Stock")}
            </button>
          </div>
        </div>

        {stockHealth.rows.length === 0 ? (
          <div
            className="flex-1 min-h-[210px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
            style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
          >
            <LucideIcon name="Boxes" size={22} className="opacity-45" />
            <p className="text-xs">
              {t("لا توجد مواد أولية مسجّلة في المخزون بعد.", "Aucune matière première enregistrée.")}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {stockHealth.rows.map((m) => {
              const barColor =
                m.status === "critical"
                  ? isDark
                    ? BI_COLORS.roseDark
                    : BI_COLORS.rose
                  : m.status === "low"
                    ? isDark
                      ? BI_COLORS.amberDark
                      : BI_COLORS.amber
                    : isDark
                      ? BI_COLORS.emeraldDark
                      : BI_COLORS.emerald;
              const maxRef = Math.max(m.stock, m.min * 1.5, 1);
              const stockScale = Math.min(1, Math.max(0.03, m.stock / maxRef));
              const minMarkerPct = m.min > 0 ? Math.min(96, Math.round((m.min / maxRef) * 100)) : 0;

              return (
                <div key={m.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: barColor }} />
                      <span className="font-semibold truncate">{isAr ? m.nameAr : m.nameFr}</span>
                    </div>
                    <span dir="ltr" className="font-mono text-[11px] font-semibold tabular-nums shrink-0 whitespace-nowrap" style={{ color: barColor }}>
                      {m.stock} / {m.min} {m.unit}
                    </span>
                  </div>
                  <div
                    className="relative h-2.5 w-full rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--v14-pill-bg)" }}
                  >
                    <div
                      className="h-full rounded-full transition-transform duration-500"
                      style={{
                        backgroundColor: barColor,
                        transformOrigin: isAr ? "right" : "left",
                        transform: `scaleX(${stockScale})`,
                      }}
                    />
                    {minMarkerPct > 0 && (
                      <div
                        title={`${t("الحد الأدنى", "Seuil min.")}: ${m.min}`}
                        className="absolute top-0 bottom-0 w-0.5 bg-[#1E293B] dark:bg-white/80"
                        style={isAr ? { right: `${minMarkerPct}%` } : { left: `${minMarkerPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
            <div className="pt-1 flex items-center gap-3 text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: isDark ? BI_COLORS.emeraldDark : BI_COLORS.emerald }} />
                {t("مستقر", "Sain")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: isDark ? BI_COLORS.amberDark : BI_COLORS.amber }} />
                {t("منخفض", "Bas")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: isDark ? BI_COLORS.roseDark : BI_COLORS.rose }} />
                {t("حرج", "Critique")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-0.5 h-2.5 bg-[#1E293B] dark:bg-white/80 inline-block" />
                {t("الحد الأدنى", "Seuil")}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Dynamic Production Stage Funnel */}
      <div className="afa-glass-card xl:col-span-6 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold">
              {t("قمع مراحل الإنتاج (WIP)", "Pipeline des étapes de production")}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
              {t(
                "توزيع أوامر التصنيع والقطع على مراحل الورشة الحية",
                "Répartition en direct des ordres et pièces par étape"
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("production")}
            className="text-xs font-semibold hover:underline shrink-0"
            style={{ color: isDark ? BI_COLORS.indigoDark : BI_COLORS.indigo }}
          >
            {t("الإنتاج", "Production")}
          </button>
        </div>

        {/* Mini WIP Summary Strip */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2">
            <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("قيد التنفيذ", "En cours")}</div>
            <div className="font-mono font-bold text-sm tabular-nums" style={{ color: isDark ? BI_COLORS.indigoDark : BI_COLORS.indigo }}>
              {productionFunnel.activeCount} {t("أمر", "OF")}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2">
            <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("قطع بالورشة", "Pièces WIP")}</div>
            <div className="font-mono font-bold text-sm tabular-nums" style={{ color: isDark ? BI_COLORS.blueDark : BI_COLORS.blue }}>
              {productionFunnel.totalPiecesWip}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--v14-border-subtle)] bg-[var(--v14-pill-bg)]/45 px-3 py-2">
            <div className="text-[10px]" style={{ color: "var(--v14-ink-muted)" }}>{t("مكتملة", "Terminées")}</div>
            <div className="font-mono font-bold text-sm tabular-nums" style={{ color: isDark ? BI_COLORS.emeraldDark : BI_COLORS.emerald }}>
              {productionFunnel.totalPiecesDone}
            </div>
          </div>
        </div>

        {productionFunnel.rows.length === 0 ? (
          <div
            className="flex-1 min-h-[160px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center p-4"
            style={{ borderColor: "var(--v14-border)", color: "var(--v14-ink-muted)" }}
          >
            <LucideIcon name="Factory" size={22} className="opacity-45" />
            <p className="text-xs">{t("لا توجد مراحل إنتاج مفعّلة بعد.", "Aucune étape active.")}</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {productionFunnel.rows.map((st) => {
              const ratio =
                st.pieces > 0 || st.orders > 0
                  ? Math.max(0.08, Math.max(st.pieces, st.orders) / productionFunnel.maxPieces)
                  : 0.02;
              return (
                <div key={st.code} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: st.color }} />
                      <span className="font-semibold truncate">{st.name}</span>
                      {st.isQc && (
                        <span
                          className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#059669]/15 text-[#059669] dark:text-[#34D399] shrink-0"
                        >
                          QC
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: "var(--v14-ink-muted)" }}>
                      {st.orders} {t("أمر", "OF")} • {st.pieces} {t("ق", "pcs")}
                    </span>
                  </div>
                  <div
                    className="h-2.5 w-full rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--v14-pill-bg)" }}
                  >
                    <div
                      className="h-full rounded-full transition-transform duration-500"
                      style={{
                        backgroundColor: st.color,
                        opacity: st.orders > 0 ? 1 : 0.25,
                        transformOrigin: isAr ? "right" : "left",
                        transform: `scaleX(${ratio})`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
