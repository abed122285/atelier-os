"use client";

import React, { useState } from "react";
import { AuthUserSession, formatDZD, Language } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";

interface CommercialSharedProps {
  state: any;
  kpis: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
}

export function InvoicesView({
  state,
  lang,
  t,
  previewInvoiceId,
  setPreviewInvoiceId,
  printFormat,
  setPrintFormat,
}: CommercialSharedProps & {
  previewInvoiceId: string | null;
  setPreviewInvoiceId: (id: string | null) => void;
  printFormat: "a4" | "thermal";
  setPrintFormat: (fmt: "a4" | "thermal") => void;
}) {
  const isAr = lang === "ar";
  const previewInv = state.invoices.find((i: any) => i.id === previewInvoiceId);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#C8A45D]/25 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-[#C8A45D]/20">
            <tr>
              <th className="p-3 text-start">{t("رقم الفاتورة", "Facture")}</th>
              <th className="p-3 text-start">{t("الزبونة", "Client")}</th>
              <th className="p-3 text-start">{t("التاريخ", "Date")}</th>
              <th className="p-3 text-start">{t("الإجمالي", "Total")}</th>
              <th className="p-3 text-start">{t("المدفوع", "Payé")}</th>
              <th className="p-3 text-start">{t("الحالة", "Statut")}</th>
              <th className="p-3 text-end">{t("طباعة", "Impression")}</th>
            </tr>
          </thead>
          <tbody>
            {state.invoices.map((inv: any) => {
              const cust = state.customers.find((c: any) => c.id === inv.customerId);
              return (
                <tr key={inv.id} className="border-t border-[#C8A45D]/10">
                  <td className="p-3 font-mono font-bold text-[#9E772F]">{inv.id}</td>
                  <td className="p-3 font-semibold">{cust?.name || inv.customerId}</td>
                  <td className="p-3 font-mono">{inv.date}</td>
                  <td className="p-3 font-mono font-bold">{formatDZD(inv.total, lang)}</td>
                  <td className="p-3 font-mono">{formatDZD(inv.paid, lang)}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${inv.status === "PAID" ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700"}`}>
                      {inv.status}
                    </span>
                  </td>
                  <td className="p-3 text-end">
                    <button type="button" onClick={() => setPreviewInvoiceId(inv.id)} className="px-3 py-1.5 rounded-xl border border-[#C8A45D]/40 inline-flex items-center gap-1.5">
                      <LucideIcon name="Printer" size={14} />
                      <span>{t("معاينة / PDF", "Aperçu / PDF")}</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {previewInv && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className={`bg-white text-[#141416] rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto ${printFormat === "thermal" ? "w-full max-w-xs" : "w-full max-w-2xl"}`}>
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <div className="font-bold text-sm">{state.workshop.name}</div>
                <div className="text-xs opacity-70">{state.workshop.address} • {state.workshop.taxId}</div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setPrintFormat(printFormat === "a4" ? "thermal" : "a4")} className="px-2.5 py-1 rounded-lg border text-xs">
                  {printFormat === "a4" ? "80mm" : "A4"}
                </button>
                <button type="button" onClick={() => window.print()} className="px-3 py-1 rounded-lg bg-[#9E772F] text-white text-xs font-bold">
                  {t("طباعة", "Imprimer")}
                </button>
                <button type="button" onClick={() => setPreviewInvoiceId(null)} className="p-1">
                  <LucideIcon name="X" size={18} />
                </button>
              </div>
            </div>
            <div className="flex justify-between text-xs font-mono">
              <span>{previewInv.id}</span>
              <span>{previewInv.date}</span>
            </div>
            <table className="w-full text-xs border-t border-b">
              <thead>
                <tr className="border-b">
                  <th className="py-2 text-start">{t("المنتج", "Article")}</th>
                  <th className="py-2 text-center">{t("الكمية", "Qté")}</th>
                  <th className="py-2 text-end">{t("السعر", "Prix")}</th>
                </tr>
              </thead>
              <tbody>
                {(previewInv.items || []).map((it: any, idx: number) => (
                  <tr key={idx} className="border-t">
                    <td className="py-2">{isAr ? it.nameAr : it.nameFr} ({it.size})</td>
                    <td className="py-2 text-center font-mono">{it.qty}</td>
                    <td className="py-2 text-end font-mono">{formatDZD(it.unitPrice * it.qty, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="space-y-1 text-xs font-mono text-end">
              <div>{t("الإجمالي:", "Total:")} <strong>{formatDZD(previewInv.total, lang)}</strong></div>
              <div>{t("المدفوع:", "Payé:")} {formatDZD(previewInv.paid, lang)}</div>
              <div>{t("المتبقي:", "Reste:")} {formatDZD(Math.max(0, previewInv.total - previewInv.paid), lang)}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PaymentsView({
  state,
  lang,
  t,
  recordInvoicePayment,
}: CommercialSharedProps & {
  recordInvoicePayment: (invoiceId: string, amount: number, method: string) => void;
}) {
  const [payAmount, setPayAmount] = useState<Record<string, number>>({});
  const [methods, setMethods] = useState<Record<string, string>>({});

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.invoices.map((inv: any) => {
          const remaining = Math.max(0, inv.total - inv.paid);
          const cust = state.customers.find((c: any) => c.id === inv.customerId);
          return (
            <div key={inv.id} className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-xs font-mono font-bold text-[#9E772F]">{inv.id}</div>
                  <div className="text-sm font-bold">{cust?.name || inv.customerId}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${remaining === 0 ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700"}`}>
                  {remaining === 0 ? t("مدفوعة بالكامل", "Soldée") : `${t("متبقي", "Reste")} ${formatDZD(remaining, lang)}`}
                </span>
              </div>
              <div className="flex justify-between text-xs font-mono opacity-80">
                <span>{t("الإجمالي:", "Total:")} {formatDZD(inv.total, lang)}</span>
                <span>{t("المدفوع:", "Payé:")} {formatDZD(inv.paid, lang)}</span>
              </div>
              {remaining > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#C8A45D]/15 text-xs">
                  <input
                    type="number"
                    min={1}
                    max={remaining}
                    value={payAmount[inv.id] ?? remaining}
                    onChange={(e) => setPayAmount({ ...payAmount, [inv.id]: Number(e.target.value) })}
                    className="w-28 px-2.5 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono"
                  />
                  <select value={methods[inv.id] || "CASH"} onChange={(e) => setMethods((m) => ({ ...m, [inv.id]: e.target.value }))} className="px-2.5 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent">
                    <option value="CASH">CASH</option>
                    <option value="CIB">CIB</option>
                    <option value="BARIDIMOB">BaridiMob</option>
                    <option value="BANK_TRANSFER">Virement</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => recordInvoicePayment(inv.id, payAmount[inv.id] ?? remaining, methods[inv.id] || "CASH")}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#9E772F] text-white font-bold"
                  >
                    {t("تسجيل دفعة", "Encaisser")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CustomersView({
  state,
  lang,
  t,
  addCustomer,
}: CommercialSharedProps & { addCustomer: (c: any) => Promise<{ ok: boolean } | void> }) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", city: "", phone: "", tier: "VIP Couture", measurements: "" });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const res = await addCustomer(form);
    if (res?.ok) {
      setForm({ name: "", city: "", phone: "", tier: "VIP Couture", measurements: "" });
      setShowAdd(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs opacity-75">{t(`الزبائن ودفتر القياسات: ${state.customers.length}`, `Clients & carnet de mesures: ${state.customers.length}`)}</div>
        <button type="button" onClick={() => setShowAdd((v) => !v)} className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9E772F] text-white text-xs font-semibold flex items-center gap-1.5">
          <LucideIcon name="Plus" size={15} />
          <span>{t("إضافة زبونة جديدة", "Nouvelle Cliente")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleSave} className="p-4 rounded-2xl border border-[#C8A45D]/35 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <input required placeholder={t("الاسم الكامل *", "Nom complet *")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input placeholder={t("الهاتف", "Téléphone")} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
          <input placeholder={t("المدينة / الولاية", "Ville / Wilaya")} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <input placeholder={t("القياسات (الصدر، الخصر، الطول...)", "Mesures (Poitrine, Taille, Longueur...)")} value={form.measurements} onChange={(e) => setForm({ ...form, measurements: e.target.value })} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
          <button type="submit" className="sm:col-span-2 py-2 rounded-xl bg-[#9E772F] text-white font-bold">{t("حفظ بطاقة الزبونة", "Enregistrer la cliente")}</button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.customers.map((c: any) => (
          <div key={c.id} className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-2.5">
            <div className="flex justify-between items-start">
              <div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#C8A45D]/20 text-[#9E772F]">{c.tier}</span>
                <h3 className="text-sm font-bold mt-1">{c.name}</h3>
                <p className="text-xs opacity-75">{c.city} • <span className="font-mono">{c.phone}</span></p>
              </div>
              <div className="text-end text-xs">
                <div className="opacity-70">{t("إجمالي المشتريات", "Total achats")}</div>
                <div className="font-mono font-bold text-[#9E772F]">{formatDZD(c.totalSpent, lang)}</div>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#C8A45D]/10 text-xs">
              <strong>{t("دفتر القياسات:", "Mesures:")}</strong> {c.measurements || t("غير مسجّلة بعد", "Non renseignées")}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FinanceView({
  state,
  kpis,
  lang,
  t,
  addExpense,
}: CommercialSharedProps & { addExpense: (e: any) => Promise<{ ok: boolean } | void> }) {
  const isAr = lang === "ar";
  const [labelAr, setLabelAr] = useState("");
  const [category, setCategory] = useState("Atelier");
  const [amount, setAmount] = useState(15000);
  const [method, setMethod] = useState("CASH");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labelAr.trim()) return;
    const res = await addExpense({ category, labelAr: labelAr.trim(), labelFr: labelAr.trim(), amount: Number(amount) || 0, method });
    if (res?.ok) {
      setLabelAr("");
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-[#C8A45D]/25">
          <div className="text-xs opacity-70">{t("التحصيلات النقدية", "Encaissements")}</div>
          <div className="text-lg font-mono font-bold text-emerald-600">{formatDZD(kpis.totalCollected, lang)}</div>
        </div>
        <div className="p-4 rounded-2xl border border-[#C8A45D]/25">
          <div className="text-xs opacity-70">{t("إجمالي المصاريف", "Total Charges")}</div>
          <div className="text-lg font-mono font-bold text-rose-600">{formatDZD(kpis.totalExpenses, lang)}</div>
        </div>
        <div className="p-4 rounded-2xl border border-[#C8A45D]/25">
          <div className="text-xs opacity-70">{t("الصافي", "Solde Net")}</div>
          <div className="text-lg font-mono font-bold text-[#9E772F]">{formatDZD(kpis.netProfit, lang)}</div>
        </div>
      </div>

      <form onSubmit={handleAdd} className="p-4 rounded-2xl border border-[#C8A45D]/35 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <input required placeholder={t("بيان المصروف *", "Libellé charge *")} value={labelAr} onChange={(e) => setLabelAr(e.target.value)} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
        <input placeholder={t("الفئة", "Catégorie")} value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
        <input type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
        <div className="flex gap-2">
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="px-2 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent">
            <option value="CASH">CASH</option>
            <option value="BANK_TRANSFER">BANK</option>
          </select>
          <button type="submit" className="flex-1 py-2 rounded-xl bg-[#9E772F] text-white font-bold">{t("تسجيل", "Ajouter")}</button>
        </div>
      </form>

      <div className="rounded-2xl border border-[#C8A45D]/25 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-[#C8A45D]/20">
            <tr>
              <th className="p-3 text-start">{t("التاريخ", "Date")}</th>
              <th className="p-3 text-start">{t("الفئة", "Catégorie")}</th>
              <th className="p-3 text-start">{t("البيان", "Libellé")}</th>
              <th className="p-3 text-start">{t("الطريقة", "Mode")}</th>
              <th className="p-3 text-end">{t("المبلغ", "Montant")}</th>
            </tr>
          </thead>
          <tbody>
            {state.expenses.map((ex: any) => (
              <tr key={ex.id} className="border-t border-[#C8A45D]/10">
                <td className="p-3 font-mono">{ex.date}</td>
                <td className="p-3">{ex.category}</td>
                <td className="p-3 font-semibold">{isAr ? ex.labelAr : ex.labelFr}</td>
                <td className="p-3 font-mono">{ex.method}</td>
                <td className="p-3 text-end font-mono font-bold text-rose-600">{formatDZD(ex.amount, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ReportsView({ state, kpis, lang, t }: CommercialSharedProps) {
  const isAr = lang === "ar";
  const maxRetail = Math.max(1, ...state.models.map((m: any) => m.retailPrice));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-4">
        <h2 className="text-sm font-bold">{t("مقارنة أسعار بيع الموديلات", "Comparatif Prix des Modèles")}</h2>
        <div className="space-y-3">
          {state.models.map((m: any) => (
            <div key={m.id} className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-semibold">{isAr ? m.nameAr : m.nameFr}</span>
                <span className="font-mono text-[#9E772F]">{formatDZD(m.retailPrice, lang)}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#C8A45D]/15 overflow-hidden">
                <div className="h-full bg-[#9E772F]" style={{ width: `${Math.round((m.retailPrice / maxRetail) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-3 text-xs">
        <h2 className="text-sm font-bold">{t("الملخص المالي والتشغيلي", "Synthèse Financière & Stock")}</h2>
        <div className="flex justify-between py-2 border-b border-[#C8A45D]/15">
          <span>{t("قيمة المواد الخام بالمخزون", "Valeur stock matières")}</span>
          <strong className="font-mono">{formatDZD(kpis.rawStockValue, lang)}</strong>
        </div>
        <div className="flex justify-between py-2 border-b border-[#C8A45D]/15">
          <span>{t("قيمة المنتجات الجاهزة للبيع", "Valeur produits finis")}</span>
          <strong className="font-mono">{formatDZD(kpis.finishedStockRetailValue, lang)}</strong>
        </div>
        <div className="flex justify-between py-2 border-b border-[#C8A45D]/15">
          <span>{t("مستحقات غير محصّلة لدى الزبائن", "Créances clients")}</span>
          <strong className="font-mono text-amber-600">{formatDZD(Math.max(0, kpis.totalSales - kpis.totalCollected), lang)}</strong>
        </div>
        <div className="flex justify-between py-2">
          <span>{t("إجمالي المصاريف التشغيلية", "Charges d'exploitation")}</span>
          <strong className="font-mono text-rose-600">{formatDZD(kpis.totalExpenses, lang)}</strong>
        </div>
      </div>
    </div>
  );
}

export function SettingsView({
  state,
  lang,
  t,
  syncStatus,
  authUser,
  onOpenLogin,
  onLogout,
  updateWorkshopSettings,
}: CommercialSharedProps & {
  syncStatus: string;
  authUser: AuthUserSession | null;
  onOpenLogin: () => void;
  onLogout: () => void;
  updateWorkshopSettings: (patch: any) => Promise<{ ok: boolean } | void>;
}) {
  const [name, setName] = useState(state.workshop.name);
  const [address, setAddress] = useState(state.workshop.address);
  const [taxId, setTaxId] = useState(state.workshop.taxId);
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateWorkshopSettings({ name, address, taxId });
    if (res?.ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form onSubmit={handleSave} className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-4 text-xs">
        <h2 className="text-sm font-bold">{t("بيانات الورشة والفواتير", "Identité de l'Atelier")}</h2>
        <div className="space-y-1">
          <label className="opacity-75">{t("اسم الدار / الورشة", "Nom de la Maison")}</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
        </div>
        <div className="space-y-1">
          <label className="opacity-75">{t("العنوان", "Adresse")}</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent" />
        </div>
        <div className="space-y-1">
          <label className="opacity-75">{t("الرقم الجبائي NIF", "Identifiant Fiscal NIF")}</label>
          <input value={taxId} onChange={(e) => setTaxId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#C8A45D]/30 bg-transparent font-mono" />
        </div>
        <button type="submit" className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9E772F] text-white font-bold">
          {saved ? t("تم الحفظ ✓", "Enregistré ✓") : t("حفظ الإعدادات", "Enregistrer")}
        </button>
      </form>

      <div className="p-5 rounded-2xl border border-[#C8A45D]/25 space-y-4 text-xs">
        <h2 className="text-sm font-bold">{t("اتصال Supabase والمصادقة", "Connexion Supabase & Auth")}</h2>
        <div className="space-y-2">
          <div className="flex justify-between py-1.5 border-b border-[#C8A45D]/15">
            <span>{t("حالة الاتصال", "Statut Sync")}</span>
            <strong className="font-mono text-[#9E772F]">{syncStatus}</strong>
          </div>
          <div className="flex justify-between py-1.5 border-b border-[#C8A45D]/15">
            <span>{t("المستخدم الحالي", "Utilisateur")}</span>
            <strong>{authUser ? `${authUser.fullName} (${authUser.roleCode})` : t("وضع المعاينة المحلي", "Mode Démo Local")}</strong>
          </div>
        </div>
        {authUser ? (
          <button type="button" onClick={onLogout} className="w-full min-h-[42px] rounded-xl border border-rose-500/40 text-rose-600 font-bold">
            {t("تسجيل الخروج الآمن", "Se déconnecter")}
          </button>
        ) : (
          <button type="button" onClick={onOpenLogin} className="w-full min-h-[42px] rounded-xl bg-[#9E772F] text-white font-bold">
            {t("تسجيل الدخول بحساب Supabase", "Se connecter avec Supabase")}
          </button>
        )}
      </div>
    </div>
  );
}
