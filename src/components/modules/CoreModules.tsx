"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDZD, Language, MaterialItem } from "@/context/AtelierStoreContext";
import { openPrintableBarcodeLabels, ProductionStage, WarehouseItem } from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { SpotlightCard } from "@/components/react-bits/SpotlightCard";
import { CountUp } from "@/components/react-bits/CountUp";
import { AtelierModal } from "@/components/ui/AtelierModal";
import { InlineCategoryField } from "@/components/ui/InlineCategoryField";

interface ModuleSharedProps {
  state: any;
  kpis: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
}

/**
 * Dashboard V14 — Modern & Minimal Analytics View
 * Crisp surface hierarchy, champagne-gold accents, and 3 live Recharts visualizations.
 */
export function DashboardView({
  state,
  kpis,
  lang,
  t,
  onNavigate,
}: ModuleSharedProps & { onNavigate: (tab: any) => void }) {
  const isAr = lang === "ar";
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const lowStock = (state.materials || []).filter((m: MaterialItem) => m.stock <= m.minStock);

  const salesTrend = useMemo(() => {
    const cutoff = Date.now() - rangeDays * 24 * 60 * 60 * 1000;
    const byDate = new Map<string, number>();
    for (const inv of state.invoices || []) {
      const ts = Date.parse(inv.date || "");
      if (!Number.isNaN(ts) && ts < cutoff) continue;
      const key = String(inv.date || "").slice(5, 10) || "—";
      byDate.set(key, (byDate.get(key) || 0) + Number(inv.total || 0));
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, sales]) => ({ date, sales }));
  }, [state.invoices, rangeDays]);

  const stockByCategory = useMemo(() => {
    const byCat = new Map<string, { name: string; value: number }>();
    for (const m of state.materials || []) {
      const cat = (state.categories || []).find((c: any) => c.id === m.category);
      const label = cat ? (isAr ? cat.nameAr : cat.nameFr) : isAr ? "مواد أخرى" : "Autres";
      const val = Number(m.stock || 0) * Number(m.cost || 0);
      const cur = byCat.get(label) || { name: label, value: 0 };
      cur.value += val;
      byCat.set(label, cur);
    }
    return Array.from(byCat.values()).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [state.materials, state.categories, isAr]);

  const ordersByStage = useMemo(() => {
    const stages: ProductionStage[] = [...(state.productionStages || [])].sort((a, b) => a.sortOrder - b.sortOrder);
    return stages.map((st) => ({
      name: isAr ? st.nameAr : st.nameFr,
      count: (state.productionOrders || []).filter((po: any) => po.status !== "COMPLETED" && po.stageCode === st.code).length,
      color: st.colorHex || "#64283E",
    }));
  }, [state.productionStages, state.productionOrders, isAr]);

  return (
    <div className="space-y-6">
      {/* KPI Grid (Dashboard V14 Minimal Analytics Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: t("إجمالي المبيعات", "Chiffre d'Affaires"), value: kpis.totalSales, isMoney: true, icon: "ChartNoAxesCombined" as const, accent: "var(--accent)" },
          { label: t("صافي التدفق النقدي", "Trésorerie Nette"), value: kpis.netProfit, isMoney: true, icon: "Wallet" as const, accent: "var(--success)" },
          { label: t("قيمة المخزون", "Valeur du Stock"), value: kpis.rawStockValue + kpis.finishedStockRetailValue, isMoney: true, icon: "Boxes" as const, accent: "#64283E" },
          { label: t("أوامر الإنتاج النشطة", "Ordres Actifs"), value: kpis.activeProductionCount, isMoney: false, icon: "Factory" as const, accent: "var(--warning)" },
        ].map((card) => (
          <SpotlightCard
            key={card.label}
            className="p-5 rounded-2xl border bg-[var(--surface)] border-[var(--border)] flex items-start justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                {card.label}
              </div>
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight">
                {card.isMoney ? (
                  <CountUp value={card.value} formatter={(v) => formatDZD(v, lang)} />
                ) : (
                  <CountUp value={card.value} />
                )}
              </div>
            </div>
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: "var(--surface-muted)", color: card.accent }}
            >
              <LucideIcon name={card.icon} size={18} />
            </div>
          </SpotlightCard>
        ))}
      </div>

      {/* Charts Row 1: Sales Trend + Stock Valuation */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div
          className="xl:col-span-2 rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">{t("تحليل المبيعات الزمني", "Évolution des Ventes")}</h2>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {t("إجمالي الفواتير الصادرة حسب التاريخ", "Total facturé par date")}
              </p>
            </div>
            <div className="flex gap-1 text-[11px]">
              {([7, 30, 90] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setRangeDays(d)}
                  className="px-2.5 py-1 rounded-lg border font-mono"
                  style={{
                    borderColor: rangeDays === d ? "var(--accent)" : "var(--border)",
                    backgroundColor: rangeDays === d ? "var(--accent-soft)" : "transparent",
                    color: rangeDays === d ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>
          <div className="h-[240px] w-full">
            {salesTrend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs opacity-60">
                {t("لا توجد مبيعات في هذه الفترة بعد.", "Aucune vente sur cette période.")}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={salesTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="atelierSalesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#64283E" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#64283E" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(166,124,55,0.12)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#6B5A56" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#6B5A56" }} width={58} />
                  <Tooltip formatter={(val: any) => formatDZD(Number(val), lang)} />
                  <Area type="monotone" dataKey="sales" stroke="#64283E" strokeWidth={2.2} fill="url(#atelierSalesFill)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div>
            <h2 className="text-sm font-bold">{t("أوامر الإنتاج حسب المرحلة", "Production par Étape")}</h2>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {t("مربوطة مباشرة بمراحل الإعدادات", "Dynamique selon les paramètres")}
            </p>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ordersByStage} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(166,124,55,0.1)" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#6B5A56" }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#6B5A56" }} width={86} />
                <Tooltip />
                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {ordersByStage.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Stock Valuation + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">{t("قيمة المخزون حسب الفئة", "Valeur Stock par Catégorie")}</h2>
            <button type="button" onClick={() => onNavigate("inventory")} className="text-xs underline" style={{ color: "var(--accent)" }}>
              {t("عرض المخزون", "Voir le stock")}
            </button>
          </div>
          <div className="h-[220px] w-full">
            {stockByCategory.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs opacity-60">
                {t("لا توجد مواد مسجّلة بعد.", "Aucune matière enregistrée.")}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockByCategory} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(166,124,55,0.12)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#6B5A56" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#6B5A56" }} width={58} />
                  <Tooltip formatter={(val: any) => formatDZD(Number(val), lang)} />
                  <Bar dataKey="value" fill="#64283E" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div
          className="rounded-2xl border p-5 space-y-3"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <LucideIcon name="AlertTriangle" size={16} className="text-amber-600" />
              <span>{t("تنبيهات نقص المخزون", "Alertes Stock Bas")} ({lowStock.length})</span>
            </h2>
            <button type="button" onClick={() => onNavigate("inventory")} className="text-xs underline" style={{ color: "var(--accent)" }}>
              {t("إدارة", "Gérer")}
            </button>
          </div>
          {lowStock.length === 0 ? (
            <p className="text-xs opacity-70 py-8 text-center">
              {t("جميع المواد الخام فوق الحد الأدنى الآمن.", "Toutes les matières sont au-dessus du seuil.")}
            </p>
          ) : (
            <div className="space-y-2 max-h-[210px] overflow-y-auto">
              {lowStock.map((m: MaterialItem) => (
                <div key={m.id} className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <div className="font-bold truncate">{isAr ? m.nameAr : m.nameFr}</div>
                    <div className="opacity-70 font-mono text-[11px]">{m.code} • {m.location}</div>
                  </div>
                  <div className="text-end font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                    {m.stock} / {m.minStock} {m.unit}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function InventoryView({
  filteredMaterials,
  state,
  lang,
  t,
  addMaterial,
  updateMaterial,
  adjustStock,
  upsertCategory,
  deleteCategory,
  canManageCategories = false,
}: {
  filteredMaterials: MaterialItem[];
  state?: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
  addMaterial: (m: any) => Promise<{ ok: boolean } | void>;
  updateMaterial: (m: any) => Promise<{ ok: boolean } | void>;
  upsertCategory?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  deleteCategory?: (id: string) => Promise<{ ok: boolean; data?: any } | void>;
  canManageCategories?: boolean;
  adjustStock: (
    id: string,
    delta: number,
    reason: string,
    extra?: { warehouseId?: string; lotReference?: string }
  ) => Promise<{ ok: boolean } | void>;
}) {
  const isAr = lang === "ar";
  const warehouses: WarehouseItem[] = state?.warehouses || [];
  const matCategories = (state?.categories || []).filter((c: any) => !c.domain || c.domain === "MATERIAL");
  const units = state?.units || [{ code: "m", nameAr: "متر", nameFr: "Mètre" }, { code: "pcs", nameAr: "قطعة", nameFr: "Pièce" }];

  const [catFilter, setCatFilter] = useState("ALL");
  const [whFilter, setWhFilter] = useState("ALL");
  const [stockFilter, setStockFilter] = useState<"ALL" | "LOW" | "OK">("ALL");

  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<MaterialItem | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<MaterialItem | null>(null);
  const [adjForm, setAdjForm] = useState({ direction: "IN" as "IN" | "OUT", qty: 5, reason: "", lotReference: "", warehouseId: "" });

  const [form, setForm] = useState({
    code: "",
    nameAr: "",
    nameFr: "",
    category: matCategories[0]?.id || "MATERIAL",
    unit: units[0]?.code || "m",
    stock: 10,
    minStock: state?.workshop?.lowStockDefaultThreshold ?? 5,
    cost: 3000,
    color: "Noir",
    warehouseId: warehouses[0]?.id || "",
    lotReference: "",
    location: "RACK-A1",
  });

  const visibleMaterials = useMemo(() => {
    return filteredMaterials.filter((m) => {
      if (catFilter !== "ALL" && m.category !== catFilter) return false;
      if (whFilter !== "ALL" && m.warehouseId !== whFilter) return false;
      if (stockFilter === "LOW" && m.stock > m.minStock) return false;
      if (stockFilter === "OK" && m.stock <= m.minStock) return false;
      return true;
    });
  }, [filteredMaterials, catFilter, whFilter, stockFilter]);

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameAr.trim()) return;
    const res = await addMaterial({
      code: form.code.trim() || `MAT-${Date.now().toString().slice(-4)}`,
      nameAr: form.nameAr.trim(),
      nameFr: form.nameFr.trim() || form.nameAr.trim(),
      category: form.category || "MATERIAL",
      unit: form.unit || "m",
      stock: Number(form.stock) || 0,
      minStock: Number(form.minStock) || 0,
      cost: Number(form.cost) || 0,
      color: form.color,
      supplierId: "",
      warehouseId: form.warehouseId || "",
      lotReference: form.lotReference || undefined,
      location: form.location,
    });
    if (res?.ok) {
      setShowAdd(false);
      setForm({ ...form, code: "", nameAr: "", nameFr: "", lotReference: "" });
    }
  };

  const handlePrintMaterialLabels = (items: MaterialItem[]) => {
    openPrintableBarcodeLabels({
      houseName: state?.workshop?.nameAr || "AFAF EL ASSLI",
      widthMm: state?.workshop?.barcodeWidthMm || 50,
      heightMm: state?.workshop?.barcodeHeightMm || 30,
      labels: items.map((m) => ({
        title: isAr ? m.nameAr : m.nameFr,
        sku: m.code,
        barcode: m.code,
        meta: `${m.location} • ${m.stock} ${m.unit}`,
        price: formatDZD(m.cost, lang),
      })),
    });
  };

  return (
    <div className="space-y-4">
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="flex flex-wrap gap-2">
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
            <option value="ALL">{t("كل الفئات", "Toutes catégories")}</option>
            {matCategories.map((c: any) => <option key={c.id} value={c.id}>{isAr ? c.nameAr : c.nameFr}</option>)}
          </select>
          {warehouses.length > 0 && (
            <select value={whFilter} onChange={(e) => setWhFilter(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
              <option value="ALL">{t("كل المخازن", "Tous entrepôts")}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{isAr ? w.nameAr : w.nameFr}</option>)}
            </select>
          )}
          <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value as any)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
            <option value="ALL">{t("كل الحالات", "Tout stock")}</option>
            <option value="LOW">{t("نقص مخزون", "Stock bas")}</option>
            <option value="OK">{t("متوفر", "OK")}</option>
          </select>
        </div>

        <div className="flex gap-2">
          {visibleMaterials.length > 0 && (
            <button type="button" onClick={() => handlePrintMaterialLabels(visibleMaterials)} className="min-h-[40px] px-3 rounded-xl border font-semibold flex items-center gap-1.5" style={{ borderColor: "var(--border)" }}>
              <LucideIcon name="Barcode" size={14} />
              <span className="hidden sm:inline">{t("طباعة باركود", "Étiquettes")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="min-h-[40px] px-4 rounded-xl text-white font-semibold flex items-center gap-1.5"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <LucideIcon name="Plus" size={15} />
            <span>{t("مادة جديدة", "Nouvelle Matière")}</span>
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleSaveNew} className="p-4 rounded-2xl border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <input required placeholder={t("الاسم بالعربية *", "Nom AR *")} value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
          <input placeholder={t("الاسم بالفرنسية", "Nom FR")} value={form.nameFr} onChange={(e) => setForm({ ...form, nameFr: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
          <input placeholder={t("الكود SKU", "Code SKU")} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          <div className="sm:col-span-2 lg:col-span-2">
            <InlineCategoryField
              categories={state?.categories || []}
              domain="MATERIAL"
              value={form.category}
              onChange={(catId) => setForm({ ...form, category: catId })}
              lang={lang}
              t={t}
              canManage={canManageCategories}
              onUpsertCategory={upsertCategory}
              onDeleteCategory={deleteCategory}
            />
          </div>
          <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
            {units.map((u: any) => <option key={u.code} value={u.code}>{isAr ? u.nameAr : u.nameFr} ({u.code})</option>)}
          </select>
          <input type="number" min={0} placeholder={t("الكمية الافتتاحية", "Stock init.")} value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          <input type="number" min={0} placeholder={t("حد التنبيه", "Seuil alerte")} value={form.minStock} onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          <input type="number" min={0} placeholder={t("التكلفة (د.ج)", "Coût DZD")} value={form.cost} onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          <input placeholder={t("مرجع الرول / الدفعة (Lot)", "Réf. lot / rouleau")} value={form.lotReference} onChange={(e) => setForm({ ...form, lotReference: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          {warehouses.length > 0 && (
            <select value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{isAr ? w.nameAr : w.nameFr}</option>)}
            </select>
          )}
          <input placeholder={t("الموقع / الرف", "Rayon")} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          <div className="flex gap-2">
            <button type="submit" className="flex-1 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>{t("حفظ", "Enregistrer")}</button>
            <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 rounded-xl border" style={{ borderColor: "var(--border)" }}>{t("إلغاء", "Annuler")}</button>
          </div>
        </form>
      )}

      {editing && (
        <div className="p-4 rounded-2xl border space-y-3 text-xs" style={{ backgroundColor: "var(--surface)", borderColor: "var(--accent)" }}>
          <div className="font-bold" style={{ color: "var(--accent)" }}>{t("تعديل المادة:", "Modifier:")} {editing.code}</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={editing.nameAr} onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            <input type="number" min={0} value={editing.minStock} onChange={(e) => setEditing({ ...editing, minStock: Number(e.target.value) })} placeholder={t("حد التنبيه", "Seuil")} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
            <input value={editing.location} onChange={(e) => setEditing({ ...editing, location: e.target.value })} placeholder={t("الموقع", "Rayon")} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
            <div className="flex gap-2">
              <button type="button" onClick={async () => { const res = await updateMaterial(editing); if (res?.ok) setEditing(null); }} className="flex-1 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>{t("تحديث", "Mettre à jour")}</button>
              <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 rounded-xl border" style={{ borderColor: "var(--border)" }}>{t("إغلاق", "Fermer")}</button>
            </div>
          </div>
        </div>
      )}

      <div className="hidden md:block rounded-2xl border overflow-x-auto" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
        <table className="w-full text-xs">
          <thead className="border-b" style={{ borderColor: "var(--border-subtle)" }}>
            <tr>
              <th className="p-3 text-start">{t("الكود", "Code")}</th>
              <th className="p-3 text-start">{t("المادة", "Désignation")}</th>
              <th className="p-3 text-start">{t("الموقع", "Emplacement")}</th>
              <th className="p-3 text-start">{t("الكمية", "Stock")}</th>
              <th className="p-3 text-start">{t("التكلفة", "Coût")}</th>
              <th className="p-3 text-end">{t("الإجراءات", "Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {visibleMaterials.map((m) => (
              <tr key={m.id} className="border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <td className="p-3 font-mono font-semibold" style={{ color: "var(--accent)" }}>{m.code}</td>
                <td className="p-3 font-semibold">{isAr ? m.nameAr : m.nameFr}</td>
                <td className="p-3 font-mono opacity-75">{m.location}</td>
                <td className="p-3 font-mono tabular-nums">
                  <span className={m.stock <= m.minStock ? "text-amber-600 dark:text-amber-400 font-bold" : ""}>
                    {m.stock} {m.unit}
                  </span>
                </td>
                <td className="p-3 font-mono tabular-nums">{formatDZD(m.cost, lang)}</td>
                <td className="p-3 text-end">
                  <div className="inline-flex items-center gap-1.5">
                    <button type="button" onClick={() => handlePrintMaterialLabels([m])} className="p-2 rounded-lg border" style={{ borderColor: "var(--border)" }} aria-label="Print barcode">
                      <LucideIcon name="Printer" size={13} />
                    </button>
                    <button type="button" onClick={() => setEditing(m)} className="p-2 rounded-lg border" style={{ borderColor: "var(--border)" }} aria-label="Edit material">
                      <LucideIcon name="Pencil" size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustTarget(m);
                        setAdjForm({ direction: "IN", qty: 5, reason: "", lotReference: "", warehouseId: m.warehouseId || warehouses[0]?.id || "" });
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-emerald-500/35 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold"
                    >
                      {t("تسوية", "Ajuster")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-3 md:hidden">
        {visibleMaterials.map((m) => (
          <div key={m.id} className="p-4 rounded-2xl border space-y-2" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <div className="flex justify-between items-start gap-2">
              <div>
                <div className="text-xs font-mono" style={{ color: "var(--accent)" }}>{m.code}</div>
                <div className="text-sm font-bold">{isAr ? m.nameAr : m.nameFr}</div>
                <div className="text-xs font-mono tabular-nums">{m.stock} {m.unit} • {formatDZD(m.cost, lang)}</div>
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setEditing(m)} className="min-h-[36px] px-2.5 rounded-xl border text-xs" style={{ borderColor: "var(--border)" }}>
                  {t("تعديل", "Éditer")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjustTarget(m);
                    setAdjForm({ direction: "IN", qty: 5, reason: "", lotReference: "", warehouseId: m.warehouseId || "" });
                  }}
                  className="min-h-[36px] px-2.5 rounded-xl border border-emerald-500/35 text-emerald-700 dark:text-emerald-400 text-xs"
                >
                  ±
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Stock Adjustment Modal (Mandatory Reason + Lot + Warehouse + Idempotency) */}
      <AtelierModal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={t(`تسوية المخزون — ${adjustTarget?.code || ""}`, `Ajustement Stock — ${adjustTarget?.code || ""}`)}
        maxWidthClass="max-w-md"
      >
        {adjustTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!adjForm.reason.trim() || adjForm.qty <= 0) return;
              const delta = adjForm.direction === "IN" ? Number(adjForm.qty) : -Number(adjForm.qty);
              const res = await adjustStock(adjustTarget.id, delta, adjForm.reason.trim(), {
                warehouseId: adjForm.warehouseId || undefined,
                lotReference: adjForm.lotReference || undefined,
              });
              if (res?.ok) setAdjustTarget(null);
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjForm({ ...adjForm, direction: "IN" })}
                className="py-2 rounded-xl border font-bold"
                style={{
                  borderColor: adjForm.direction === "IN" ? "var(--success)" : "var(--border)",
                  backgroundColor: adjForm.direction === "IN" ? "rgba(4,120,87,0.12)" : "transparent",
                }}
              >
                + {t("إدخال (IN)", "Entrée (IN)")}
              </button>
              <button
                type="button"
                onClick={() => setAdjForm({ ...adjForm, direction: "OUT" })}
                className="py-2 rounded-xl border font-bold"
                style={{
                  borderColor: adjForm.direction === "OUT" ? "var(--danger)" : "var(--border)",
                  backgroundColor: adjForm.direction === "OUT" ? "rgba(180,35,24,0.12)" : "transparent",
                }}
              >
                − {t("إخراج (OUT)", "Sortie (OUT)")}
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">{t(`الكمية (${adjustTarget.unit})`, `Quantité (${adjustTarget.unit})`)}</label>
              <input required type="number" step="0.01" min={0.01} value={adjForm.qty} onChange={(e) => setAdjForm({ ...adjForm, qty: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            {warehouses.length > 0 && (
              <div>
                <label className="block font-semibold mb-1">{t("المخزن", "Entrepôt")}</label>
                <select value={adjForm.warehouseId} onChange={(e) => setAdjForm({ ...adjForm, warehouseId: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{isAr ? w.nameAr : w.nameFr}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="block font-semibold mb-1">{t("مرجع الرول / الدفعة (اختياري)", "Réf. lot / rouleau")}</label>
              <input placeholder="LOT-2026-01" value={adjForm.lotReference} onChange={(e) => setAdjForm({ ...adjForm, lotReference: e.target.value })} className="w-full px-3 py-2 rounded-xl border font-mono bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("سبب التسوية (إجباري) *", "Motif obligatoire *")}</label>
              <input required minLength={3} placeholder={t("جرد / تلف / استلام إضافي...", "Inventaire / perte / réception...")} value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAdjustTarget(null)} className="px-4 py-2 rounded-xl border" style={{ borderColor: "var(--border)" }}>{t("إلغاء", "Annuler")}</button>
              <button type="submit" className="px-5 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>{t("تنفيذ التسوية", "Valider")}</button>
            </div>
          </form>
        )}
      </AtelierModal>
    </div>
  );
}

export function PurchasesView({
  state,
  lang,
  t,
  addPurchase,
}: ModuleSharedProps & { addPurchase: (p: any) => Promise<{ ok: boolean } | void> }) {
  const isAr = lang === "ar";
  const warehouses: WarehouseItem[] = state?.warehouses || [];
  const [showAdd, setShowAdd] = useState(false);
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || "");
  const [materialId, setMaterialId] = useState(state.materials[0]?.id || "");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || "");
  const [lotReference, setLotReference] = useState("");
  const [quantity, setQuantity] = useState(10);
  const [itemsSummary, setItemsSummary] = useState("");
  const [total, setTotal] = useState(50000);
  const [paid, setPaid] = useState(50000);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemsSummary.trim()) return;
    const res = await addPurchase({
      supplierId: supplierId || state.suppliers[0]?.id || "",
      materialId: materialId || state.materials[0]?.id || "",
      warehouseId: warehouseId || undefined,
      lotReference: lotReference || undefined,
      quantity: Math.max(1, Number(quantity) || 1),
      itemsSummary: itemsSummary.trim(),
      total: Number(total),
      paid: Number(paid),
    });
    if (res?.ok) {
      setItemsSummary("");
      setLotReference("");
      setShowAdd(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs opacity-75">{t(`عدد طلبيات الشراء: ${state.purchases.length}`, `Bons d'achat: ${state.purchases.length}`)}</div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="min-h-[40px] px-4 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5" style={{ backgroundColor: "var(--accent)" }}>
          <LucideIcon name="Plus" size={15} />
          <span>{t("تسجيل طلبية شراء", "Nouvel Achat")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="p-4 rounded-2xl border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <select value={supplierId || state.suppliers[0]?.id || ""} onChange={(e) => setSupplierId(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
            {state.suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={materialId || state.materials[0]?.id || ""} onChange={(e) => setMaterialId(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
            {state.materials.map((m: any) => <option key={m.id} value={m.id}>{isAr ? m.nameAr : m.nameFr} ({m.code})</option>)}
          </select>
          <input type="number" min={1} placeholder={t("الكمية", "Qté")} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          <input placeholder={t("مرجع الرول / الدفعة (Lot)", "Réf. lot")} value={lotReference} onChange={(e) => setLotReference(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          {warehouses.length > 0 && (
            <select value={warehouseId || warehouses[0]?.id || ""} onChange={(e) => setWarehouseId(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }}>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{isAr ? w.nameAr : w.nameFr}</option>)}
            </select>
          )}
          <input required placeholder={t("تفاصيل المواد المشتراة", "Détails matières")} value={itemsSummary} onChange={(e) => setItemsSummary(e.target.value)} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
          <input type="number" min={0} placeholder={t("المبلغ الإجمالي", "Total DZD")} value={total} onChange={(e) => setTotal(Number(e.target.value))} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          <div className="flex gap-2">
            <input type="number" min={0} placeholder={t("المدفوع", "Payé")} value={paid} onChange={(e) => setPaid(Number(e.target.value))} className="w-24 px-2 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
            <button type="submit" className="flex-1 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>{t("حفظ", "Valider")}</button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border overflow-x-auto" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
        <table className="w-full text-xs">
          <thead className="border-b" style={{ borderColor: "var(--border-subtle)" }}>
            <tr>
              <th className="p-3 text-start">{t("رقم الطلبية", "Référence")}</th>
              <th className="p-3 text-start">{t("المورد", "Fournisseur")}</th>
              <th className="p-3 text-start">{t("المحتوى", "Articles")}</th>
              <th className="p-3 text-start">{t("الإجمالي", "Total")}</th>
              <th className="p-3 text-start">{t("المدفوع", "Payé")}</th>
              <th className="p-3 text-start">{t("الحالة", "Statut")}</th>
            </tr>
          </thead>
          <tbody>
            {state.purchases.map((p: any) => {
              const sup = state.suppliers.find((s: any) => s.id === p.supplierId);
              return (
                <tr key={p.id} className="border-t" style={{ borderColor: "var(--border-subtle)" }}>
                  <td className="p-3 font-mono font-bold" style={{ color: "var(--accent)" }}>{p.purchaseNumber || p.id.slice(0, 8)}</td>
                  <td className="p-3 font-semibold">{sup?.name || p.supplierId}</td>
                  <td className="p-3">{p.itemsSummary}{p.lotReference ? ` • ${p.lotReference}` : ""}</td>
                  <td className="p-3 font-mono tabular-nums">{formatDZD(p.total, lang)}</td>
                  <td className="p-3 font-mono tabular-nums">{formatDZD(p.paid, lang)}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-[11px] font-semibold ${p.status === "PAID" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300"}`}>
                      {p.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SuppliersView({
  state,
  lang,
  t,
  addSupplier,
  recordSupplierPayment,
}: ModuleSharedProps & {
  addSupplier: (s: any) => Promise<{ ok: boolean } | void>;
  recordSupplierPayment?: (payload: {
    supplierId: string;
    amount: number;
    paymentMethod: string;
    notes?: string;
  }) => Promise<{ ok: boolean } | void>;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", city: "", phone: "", specialty: "" });
  const [payTarget, setPayTarget] = useState<any | null>(null);
  const [payForm, setPayForm] = useState({ amount: 0, paymentMethod: "CASH", notes: "" });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const res = await addSupplier(form);
    if (res?.ok) {
      setForm({ name: "", city: "", phone: "", specialty: "" });
      setShowAdd(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs opacity-75">{t(`الموردون المسجّلون: ${state.suppliers.length}`, `Fournisseurs actifs: ${state.suppliers.length}`)}</div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="min-h-[40px] px-4 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5" style={{ backgroundColor: "var(--accent)" }}>
          <LucideIcon name="Plus" size={15} />
          <span>{t("إضافة مورد جديد", "Nouveau Fournisseur")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleSave} className="p-4 rounded-2xl border grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <input required placeholder={t("اسم المورد *", "Nom fournisseur *")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
          <input placeholder={t("الولاية / المدينة", "Wilaya / Ville")} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
          <input placeholder={t("الهاتف", "Téléphone")} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2 rounded-xl border bg-transparent font-mono" style={{ borderColor: "var(--border)" }} />
          <div className="flex gap-2">
            <input placeholder={t("التخصص", "Spécialité")} value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} className="flex-1 px-3 py-2 rounded-xl border bg-transparent" style={{ borderColor: "var(--border)" }} />
            <button type="submit" className="px-4 py-2 rounded-xl text-white font-bold" style={{ backgroundColor: "var(--accent)" }}>{t("حفظ", "OK")}</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.suppliers.map((s: any) => (
          <div key={s.id} className="p-5 rounded-2xl border space-y-2.5" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">{s.name}</h3>
                <p className="text-xs opacity-75">{s.specialty} • {s.city}</p>
              </div>
              <div className="text-end">
                <div className="text-[11px] opacity-70">{t("الرصيد المستحق", "Solde dû")}</div>
                <div className="text-sm font-mono font-bold tabular-nums" style={{ color: "var(--accent)" }}>{formatDZD(s.balance, lang)}</div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t text-xs" style={{ borderColor: "var(--border-subtle)" }}>
              <span className="font-mono opacity-80">{s.phone}</span>
              {recordSupplierPayment && Number(s.balance || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPayForm({ amount: Number(s.balance), paymentMethod: "CASH", notes: "" });
                    setPayTarget(s);
                  }}
                  className="px-3 py-1 rounded-xl bg-[#E4D0AE] hover:bg-[#d8c199] text-[#382B29] font-semibold transition-colors"
                >
                  {t("سداد دفعة", "Payer")}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {payTarget && recordSupplierPayment && (
        <div className="fixed inset-0 z-50 bg-[#1B0F14]/65 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await recordSupplierPayment({
                supplierId: payTarget.id,
                amount: Number(payForm.amount),
                paymentMethod: payForm.paymentMethod,
                notes: payForm.notes || undefined,
              });
              if (res?.ok) setPayTarget(null);
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-6 space-y-3 text-xs shadow-2xl"
          >
            <h3 className="text-sm font-bold">{t(`سداد دفعة للمورد: ${payTarget.name}`, `Paiement fournisseur : ${payTarget.name}`)}</h3>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min={1} max={Number(payTarget.balance || 1)} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono" />
              <select value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]">
                <option value="CASH">CASH</option>
                <option value="CIB">CIB</option>
                <option value="BARIDIMOB">BaridiMob</option>
                <option value="BANK_TRANSFER">Virement</option>
              </select>
            </div>
            <input value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} placeholder={t("ملاحظة / مرجع التحويل", "Référence / note")} className="w-full px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]" />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setPayTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--v14-border)]">{t("إلغاء", "Annuler")}</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#64283E] text-[#F4EEE7] font-semibold">{t("تأكيد السداد", "Valider paiement")}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
