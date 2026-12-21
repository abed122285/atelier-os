"use client";

import React, { useState } from "react";
import { formatDZD, Language } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";

interface ProductionSharedProps {
  state: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
}

export function ModelsView({
  state,
  lang,
  t,
  addModel,
}: ProductionSharedProps & { addModel: (m: any) => Promise<{ ok: boolean } | void> }) {
  const isAr = lang === "ar";
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ code: "", nameAr: "", nameFr: "", category: "Abaya Couture", laborCost: 15000, retailPrice: 60000 });

  const computeMaterialCost = (bom: Array<{ materialId: string; qtyPerUnit: number; wastePct: number }>) => {
    return (bom || []).reduce((sum, line) => {
      const mat = state.materials.find((m: any) => m.id === line.materialId);
      const unitCost = mat ? mat.cost : 0;
      return sum + unitCost * line.qtyPerUnit * (1 + (line.wastePct || 0) / 100);
    }, 0);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameAr.trim()) return;
    const res = await addModel({
      code: form.code.trim() || `MDL-${Date.now().toString().slice(-4)}`,
      nameAr: form.nameAr.trim(),
      nameFr: form.nameFr.trim() || form.nameAr.trim(),
      category: form.category,
      sizes: ["S", "M", "L", "XL"],
      laborCost: Number(form.laborCost) || 0,
      overheadCost: 3000,
      retailPrice: Number(form.retailPrice) || 0,
      image: "/assets/abaya_black.webp",
      bom: state.materials[0] ? [{ materialId: state.materials[0].id, qtyPerUnit: 3.5, wastePct: 5 }] : [],
    });
    if (res?.ok) {
      setShowAdd(false);
      setForm({ code: "", nameAr: "", nameFr: "", category: "Abaya Couture", laborCost: 15000, retailPrice: 60000 });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs opacity-75">{t(`الموديلات وبطاقات BOM: ${state.models.length}`, `Modèles & nomenclatures BOM: ${state.models.length}`)}</div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9E772F] text-white text-xs font-semibold flex items-center gap-1.5">
          <LucideIcon name="Plus" size={15} />
          <span>{t("إضافة موديل جديد", "Nouveau Modèle")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleSave} className="p-4 rounded-2xl border border-[#C8A45D]/35 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input required placeholder={t("اسم الموديل بالعربية *", "Nom modèle AR *")} value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input placeholder={t("الاسم بالفرنسية", "Nom FR")} value={form.nameFr} onChange={(e) => setForm({ ...form, nameFr: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input placeholder={t("الفئة (عباية، كراكو...)", "Catégorie")} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input type="number" min={0} placeholder={t("تكلفة اليد العاملة", "Main d'œuvre DZD")} value={form.laborCost} onChange={(e) => setForm({ ...form, laborCost: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <input type="number" min={0} placeholder={t("سعر البيع المقترح", "Prix vente DZD")} value={form.retailPrice} onChange={(e) => setForm({ ...form, retailPrice: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <button type="submit" className="py-2 rounded-xl bg-[#9E772F] text-white font-bold">{t("حفظ الموديل", "Enregistrer")}</button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {state.models.map((mod: any) => {
          const matCost = computeMaterialCost(mod.bom);
          const totalUnitCost = Math.round(matCost + mod.laborCost + (mod.overheadCost || 0));
          const margin = mod.retailPrice - totalUnitCost;
          return (
            <div key={mod.id} className="rounded-2xl border border-[#C8A45D]/25 overflow-hidden flex flex-col">
              <div className="h-44 bg-[#0F0F12] relative overflow-hidden">
                <img src={mod.image || "/assets/abaya_black.webp"} alt={mod.nameFr} className="w-full h-full object-cover" />
                <span className="absolute top-3 start-3 px-2.5 py-1 rounded-full text-[11px] font-mono bg-black/75 text-[#E5C882]">
                  {mod.code}
                </span>
              </div>
              <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="text-[11px] text-[#9E772F] font-semibold">{mod.category}</div>
                  <h3 className="text-sm font-bold">{isAr ? mod.nameAr : mod.nameFr}</h3>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(mod.sizes || []).map((sz: string) => (
                      <span key={sz} className="px-2 py-0.5 rounded-md border border-[#C8A45D]/30 text-[10px] font-mono">{sz}</span>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#C8A45D]/15 space-y-1 text-xs">
                  <div className="font-semibold opacity-80">{t("قائمة المواد (BOM):", "Nomenclature BOM :")}</div>
                  {(mod.bom || []).map((b: any, i: number) => {
                    const mat = state.materials.find((m: any) => m.id === b.materialId);
                    return (
                      <div key={i} className="flex justify-between opacity-75">
                        <span>{mat ? (isAr ? mat.nameAr : mat.nameFr) : b.materialId}</span>
                        <span className="font-mono">{b.qtyPerUnit} {mat?.unit || ""} (+{b.wastePct}%)</span>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-[#C8A45D]/15 grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div>
                    <div className="opacity-65">{t("التكلفة", "Coût")}</div>
                    <div className="font-mono font-bold">{formatDZD(totalUnitCost, lang)}</div>
                  </div>
                  <div>
                    <div className="opacity-65">{t("سعر البيع", "Vente")}</div>
                    <div className="font-mono font-bold text-[#9E772F]">{formatDZD(mod.retailPrice, lang)}</div>
                  </div>
                  <div>
                    <div className="opacity-65">{t("الهامش", "Marge")}</div>
                    <div className="font-mono font-bold text-emerald-600">{formatDZD(margin, lang)}</div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ProductionView({
  state,
  lang,
  t,
  createProductionOrder,
  advanceProductionStage,
}: ProductionSharedProps & {
  createProductionOrder: (payload: any) => Promise<{ ok: boolean } | void>;
  advanceProductionStage: (orderId: string) => Promise<{ ok: boolean } | void>;
}) {
  const isAr = lang === "ar";
  const [showAdd, setShowAdd] = useState(false);
  const [modelId, setModelId] = useState(state.models[0]?.id || "");
  const [size, setSize] = useState("M");
  const [color, setColor] = useState("Noir & Or");
  const [qty, setQty] = useState(3);
  const [artisan, setArtisan] = useState("فاطمة الزهراء");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createProductionOrder({ modelId, size, color, qty: Number(qty) || 1, artisan });
    if (res?.ok) {
      setShowAdd(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs opacity-75">{t(`أوامر الإنتاج: ${state.productionOrders.length}`, `Ordres de production: ${state.productionOrders.length}`)}</div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9E772F] text-white text-xs font-semibold flex items-center gap-1.5">
          <LucideIcon name="Plus" size={15} />
          <span>{t("إنشاء أمر إنتاج", "Nouvel Ordre")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="p-4 rounded-2xl border border-[#C8A45D]/35 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
          <select value={modelId} onChange={(e) => setModelId(e.target.value)} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent">
            {state.models.map((m: any) => <option key={m.id} value={m.id}>{isAr ? m.nameAr : m.nameFr}</option>)}
          </select>
          <select value={size} onChange={(e) => setSize(e.target.value)} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent">
            {["S", "M", "L", "XL"].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} placeholder={t("الكمية", "Qté")} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <input value={artisan} onChange={(e) => setArtisan(e.target.value)} placeholder={t("الحرفية المسؤولة", "Artisane")} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <button type="submit" className="py-2 rounded-xl bg-[#9E772F] text-white font-bold">{t("إطلاق الأمر", "Lancer")}</button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.productionOrders.map((po: any) => {
          const mod = state.models.find((m: any) => m.id === po.modelId);
          return (
            <div key={po.id} className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-[#9E772F] font-bold">{po.code}</div>
                  <h3 className="text-sm font-bold">{mod ? (isAr ? mod.nameAr : mod.nameFr) : po.modelId}</h3>
                  <p className="text-xs opacity-75">{t("المقاس:", "Taille:")} {po.size} • {po.color} • {po.qty} {t("قطع", "pcs")}</p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${po.progress >= 100 ? "bg-emerald-500/15 text-emerald-700" : "bg-[#C8A45D]/20 text-[#9E772F]"}`}>
                  {po.stage} ({po.progress}%)
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-[#C8A45D]/15 overflow-hidden">
                <div className="h-full bg-[#9E772F] transition-all" style={{ width: `${po.progress}%` }} />
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="opacity-75">{po.artisan} • {formatDZD(po.totalCost, lang)}</span>
                {po.progress < 100 && (
                  <button
                    type="button"
                    onClick={() => advanceProductionStage(po.id)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#9E772F] text-white font-semibold"
                  >
                    {t("المرحلة التالية", "Étape suivante")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FinishedProductsView({
  filteredFinished,
  lang,
  t,
  onAddToPos,
}: {
  filteredFinished: any[];
  lang: Language;
  t: (ar: string, fr: string) => string;
  onAddToPos: (fp: any) => void;
}) {
  const isAr = lang === "ar";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {filteredFinished.map((fp) => {
        const marginPct = fp.price > 0 ? Math.round(((fp.price - fp.cost) / fp.price) * 100) : 0;
        return (
          <div key={fp.id} className="rounded-2xl border border-[#C8A45D]/25 overflow-hidden flex flex-col">
            <div className="h-44 bg-[#0F0F12] relative">
              <img src={fp.image || "/assets/abaya_black.webp"} alt={fp.nameFr} className="w-full h-full object-cover" />
              <span className="absolute top-3 start-3 px-2.5 py-1 rounded-full text-[11px] font-mono bg-black/75 text-[#E5C882]">{fp.code}</span>
              <span className="absolute top-3 end-3 px-2.5 py-1 rounded-full text-[11px] font-mono bg-emerald-950/90 text-emerald-300">
                {fp.stock} {t("في المخزون", "en stock")}
              </span>
            </div>
            <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold">{isAr ? fp.nameAr : fp.nameFr}</h3>
                <p className="text-xs opacity-70">{t("المقاس", "Taille")} {fp.size} • {fp.color}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#C8A45D]/15">
                <div>
                  <div className="text-sm font-mono font-bold text-[#9E772F]">{formatDZD(fp.price, lang)}</div>
                  <div className="text-[11px] opacity-70">{t("التكلفة:", "Coût:")} {formatDZD(fp.cost, lang)} ({marginPct}%)</div>
                </div>
                <button
                  type="button"
                  disabled={fp.stock <= 0}
                  onClick={() => onAddToPos(fp)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#9E772F] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <LucideIcon name="ShoppingCart" size={14} />
                  <span>{t("إلى POS", "Au POS")}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
