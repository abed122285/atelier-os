"use client";

import React, { useState } from "react";
import { formatDZD, Language, MaterialItem } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { SpotlightCard } from "@/components/react-bits/SpotlightCard";
import { CountUp } from "@/components/react-bits/CountUp";

interface ModuleSharedProps {
  state: any;
  kpis: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
}

export function DashboardView({
  state,
  kpis,
  lang,
  t,
  onNavigate,
}: ModuleSharedProps & { onNavigate: (tab: any) => void }) {
  const isAr = lang === "ar";
  const lowStock = state.materials.filter((m: MaterialItem) => m.stock <= m.minStock);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SpotlightCard className="p-4 rounded-2xl border border-[#C8A45D]/25">
          <div className="text-xs opacity-75 mb-1">{t("إجمالي المبيعات", "Chiffre d'Affaires")}</div>
          <div className="text-xl font-bold font-mono">
            <CountUp value={kpis.totalSales} formatter={(v) => formatDZD(v, lang)} />
          </div>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl border border-[#C8A45D]/25">
          <div className="text-xs opacity-75 mb-1">{t("صافي التدفق النقدي", "Trésorerie Nette")}</div>
          <div className="text-xl font-bold font-mono">
            <CountUp value={kpis.netProfit} formatter={(v) => formatDZD(v, lang)} />
          </div>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl border border-[#C8A45D]/25">
          <div className="text-xs opacity-75 mb-1">{t("قيمة المخزون", "Valeur du Stock")}</div>
          <div className="text-xl font-bold font-mono">
            <CountUp value={kpis.rawStockValue + kpis.finishedStockRetailValue} formatter={(v) => formatDZD(v, lang)} />
          </div>
        </SpotlightCard>
        <SpotlightCard className="p-4 rounded-2xl border border-[#C8A45D]/25">
          <div className="text-xs opacity-75 mb-1">{t("أوامر الإنتاج النشطة", "Ordres Actifs")}</div>
          <div className="text-xl font-bold">
            <CountUp value={kpis.activeProductionCount} />
          </div>
        </SpotlightCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <LucideIcon name="Boxes" size={16} className="text-[#9E772F]" />
              <span>{t("تنبيهات نقص المخزون", "Alertes Stock Bas")}</span>
            </h2>
            <button type="button" onClick={() => onNavigate("inventory")} className="text-xs text-[#9E772F] underline">
              {t("إدارة المخزون", "Gérer le stock")}
            </button>
          </div>
          {lowStock.length === 0 ? (
            <p className="text-xs opacity-70">{t("جميع المواد فوق الحد الأدنى.", "Toutes les matières sont au-dessus du seuil.")}</p>
          ) : (
            <div className="space-y-2">
              {lowStock.map((m: MaterialItem) => (
                <div key={m.id} className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold">{isAr ? m.nameAr : m.nameFr}</div>
                    <div className="opacity-70 font-mono">{m.code} • {m.location}</div>
                  </div>
                  <div className="text-end font-mono font-bold text-amber-600">
                    {m.stock} / {m.minStock} {m.unit}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <LucideIcon name="Factory" size={16} className="text-[#9E772F]" />
              <span>{t("أوامر الإنتاج الجارية", "Production en Cours")}</span>
            </h2>
            <button type="button" onClick={() => onNavigate("production")} className="text-xs text-[#9E772F] underline">
              {t("كل الأوامر", "Voir tout")}
            </button>
          </div>
          <div className="space-y-3">
            {state.productionOrders.map((po: any) => {
              const mod = state.models.find((x: any) => x.id === po.modelId);
              return (
                <div key={po.id} className="p-3 rounded-xl border border-[#C8A45D]/20 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{mod ? (isAr ? mod.nameAr : mod.nameFr) : po.code}</span>
                    <span className="font-mono text-[#9E772F]">{po.progress}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#C8A45D]/15 overflow-hidden">
                    <div className="h-full bg-[#9E772F]" style={{ width: `${po.progress}%` }} />
                  </div>
                  <div className="flex justify-between opacity-70">
                    <span>{po.stage} • {po.artisan}</span>
                    <span className="font-mono">{po.qty} {t("قطع", "pcs")}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function InventoryView({
  filteredMaterials,
  lang,
  t,
  addMaterial,
  updateMaterial,
  adjustStock,
}: {
  filteredMaterials: MaterialItem[];
  lang: Language;
  t: (ar: string, fr: string) => string;
  addMaterial: (m: any) => Promise<{ ok: boolean } | void>;
  updateMaterial: (m: any) => Promise<{ ok: boolean } | void>;
  adjustStock: (id: string, delta: number, reason: string) => Promise<{ ok: boolean } | void>;
}) {
  const isAr = lang === "ar";
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<MaterialItem | null>(null);
  const [form, setForm] = useState({
    code: "",
    nameAr: "",
    nameFr: "",
    category: "Fabric",
    unit: "m",
    stock: 10,
    minStock: 5,
    cost: 3000,
    color: "Noir",
    location: "RACK-A1",
  });

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameAr.trim()) return;
    const res = await addMaterial({
      code: form.code.trim() || `MAT-${Date.now().toString().slice(-4)}`,
      nameAr: form.nameAr.trim(),
      nameFr: form.nameFr.trim() || form.nameAr.trim(),
      category: form.category,
      unit: form.unit,
      stock: Number(form.stock) || 0,
      minStock: Number(form.minStock) || 0,
      cost: Number(form.cost) || 0,
      color: form.color,
      supplierId: "",
      location: form.location,
    });
    if (res?.ok) {
      setShowAdd(false);
      setForm({ code: "", nameAr: "", nameFr: "", category: "Fabric", unit: "m", stock: 10, minStock: 5, cost: 3000, color: "Noir", location: "RACK-A1" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs opacity-75">
          {t(`إجمالي المواد الخام: ${filteredMaterials.length}`, `Total matières: ${filteredMaterials.length}`)}
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9E772F] text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <LucideIcon name="Plus" size={15} />
          <span>{t("إضافة مادة جديدة", "Nouvelle Matière")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleSaveNew} className="p-4 rounded-2xl border border-[#C8A45D]/35 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input required placeholder={t("الاسم بالعربية *", "Nom AR *")} value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input placeholder={t("الاسم بالفرنسية", "Nom FR")} value={form.nameFr} onChange={(e) => setForm({ ...form, nameFr: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input placeholder={t("الكود (اختياري)", "Code SKU")} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <input type="number" min={0} placeholder={t("الكمية", "Stock")} value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <input type="number" min={0} placeholder={t("التكلفة (د.ج)", "Coût DZD")} value={form.cost} onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <div className="flex gap-2">
            <button type="submit" className="flex-1 py-2 rounded-xl bg-[#9E772F] text-white font-bold">{t("حفظ", "Enregistrer")}</button>
            <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30">{t("إلغاء", "Annuler")}</button>
          </div>
        </form>
      )}

      {editing && (
        <div className="p-4 rounded-2xl border border-[#C8A45D]/50 space-y-3 text-xs">
          <div className="font-bold text-[#9E772F]">{t("تعديل المادة:", "Modifier:")} {editing.code}</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={editing.nameAr} onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
            <input type="number" value={editing.cost} onChange={(e) => setEditing({ ...editing, cost: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
            <div className="flex gap-2">
              <button type="button" onClick={async () => { const res = await updateMaterial(editing); if (res?.ok) setEditing(null); }} className="flex-1 py-2 rounded-xl bg-[#9E772F] text-white font-bold">{t("تحديث", "Mettre à jour")}</button>
              <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30">{t("إغلاق", "Fermer")}</button>
            </div>
          </div>
        </div>
      )}

      <div className="hidden md:block rounded-2xl border border-[#C8A45D]/25 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-[#C8A45D]/20">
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
            {filteredMaterials.map((m) => (
              <tr key={m.id} className="border-t border-[#C8A45D]/10">
                <td className="p-3 font-mono text-[#9E772F]">{m.code}</td>
                <td className="p-3 font-semibold">{isAr ? m.nameAr : m.nameFr}</td>
                <td className="p-3 font-mono opacity-75">{m.location}</td>
                <td className="p-3 font-mono">
                  <span className={m.stock <= m.minStock ? "text-amber-600 font-bold" : ""}>
                    {m.stock} {m.unit}
                  </span>
                </td>
                <td className="p-3 font-mono">{formatDZD(m.cost, lang)}</td>
                <td className="p-3 text-end"><div className="inline-flex items-center gap-1.5">
                  <button type="button" onClick={() => setEditing(m)} className="p-2 rounded-lg border border-[#C8A45D]/30">
                    <LucideIcon name="Pencil" size={14} />
                  </button>
                  <button type="button" onClick={() => adjustStock(m.id, 5, "Entrée stock")} className="p-2 rounded-lg border border-emerald-500/30 text-emerald-600">
                    <LucideIcon name="ArrowDownToLine" size={14} />
                  </button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-3 md:hidden">
        {filteredMaterials.map((m) => (
          <div key={m.id} className="p-4 rounded-2xl border border-[#C8A45D]/25 flex justify-between items-center">
            <div>
              <div className="text-xs font-mono text-[#9E772F]">{m.code}</div>
              <div className="text-sm font-bold">{isAr ? m.nameAr : m.nameFr}</div>
              <div className="text-xs font-mono">{m.stock} {m.unit} • {formatDZD(m.cost, lang)}</div>
            </div>
            <button type="button" onClick={() => setEditing(m)} className="min-h-[40px] px-3 rounded-xl border border-[#C8A45D]/40 text-xs">
              {t("تعديل", "Éditer")}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PurchasesView({
  state,
  lang,
  t,
  addPurchase,
}: ModuleSharedProps & { addPurchase: (p: any) => Promise<{ ok: boolean } | void> }) {
  const [showAdd, setShowAdd] = useState(false);
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || "");
  const [itemsSummary, setItemsSummary] = useState("");
  const [total, setTotal] = useState(50000);
  const [paid, setPaid] = useState(50000);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemsSummary.trim()) return;
    const res = await addPurchase({ supplierId, itemsSummary: itemsSummary.trim(), total: Number(total), paid: Number(paid) });
    if (res?.ok) {
      setItemsSummary("");
      setShowAdd(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs opacity-75">{t(`عدد طلبيات الشراء: ${state.purchases.length}`, `Bons d'achat: ${state.purchases.length}`)}</div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9E772F] text-white text-xs font-semibold flex items-center gap-1.5">
          <LucideIcon name="Plus" size={15} />
          <span>{t("تسجيل طلبية شراء", "Nouvel Achat")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="p-4 rounded-2xl border border-[#C8A45D]/35 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent">
            {state.suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input required placeholder={t("تفاصيل المواد المشتراة", "Détails matières")} value={itemsSummary} onChange={(e) => setItemsSummary(e.target.value)} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input type="number" min={0} placeholder={t("المبلغ الإجمالي", "Total DZD")} value={total} onChange={(e) => setTotal(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <div className="flex gap-2">
            <input type="number" min={0} placeholder={t("المدفوع", "Payé")} value={paid} onChange={(e) => setPaid(Number(e.target.value))} className="w-24 px-2 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
            <button type="submit" className="flex-1 py-2 rounded-xl bg-[#9E772F] text-white font-bold">{t("حفظ", "Valider")}</button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-[#C8A45D]/25 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-[#C8A45D]/20">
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
                <tr key={p.id} className="border-t border-[#C8A45D]/10">
                  <td className="p-3 font-mono text-[#9E772F] font-bold">{p.id}</td>
                  <td className="p-3 font-semibold">{sup?.name || p.supplierId}</td>
                  <td className="p-3">{p.itemsSummary}</td>
                  <td className="p-3 font-mono">{formatDZD(p.total, lang)}</td>
                  <td className="p-3 font-mono">{formatDZD(p.paid, lang)}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-[11px] font-semibold ${p.status === "PAID" ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700"}`}>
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
}: ModuleSharedProps & { addSupplier: (s: any) => Promise<{ ok: boolean } | void> }) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", city: "", phone: "", specialty: "" });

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
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9E772F] text-white text-xs font-semibold flex items-center gap-1.5">
          <LucideIcon name="Plus" size={15} />
          <span>{t("إضافة مورد جديد", "Nouveau Fournisseur")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleSave} className="p-4 rounded-2xl border border-[#C8A45D]/35 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <input required placeholder={t("اسم المورد *", "Nom fournisseur *")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input placeholder={t("الولاية / المدينة", "Wilaya / Ville")} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input placeholder={t("الهاتف", "Téléphone")} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <div className="flex gap-2">
            <input placeholder={t("التخصص", "Spécialité")} value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} className="flex-1 px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#9E772F] text-white font-bold">{t("حفظ", "OK")}</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.suppliers.map((s: any) => (
          <div key={s.id} className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-[#9E772F]">{s.id}</div>
                <h3 className="text-sm font-bold">{s.name}</h3>
                <p className="text-xs opacity-75">{s.specialty} • {s.city}</p>
              </div>
              <div className="text-end">
                <div className="text-[11px] opacity-70">{t("الرصيد المستحق", "Solde dû")}</div>
                <div className="text-sm font-mono font-bold text-[#9E772F]">{formatDZD(s.balance, lang)}</div>
              </div>
            </div>
            <div className="text-xs font-mono opacity-80 pt-2 border-t border-[#C8A45D]/15">{s.phone}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
