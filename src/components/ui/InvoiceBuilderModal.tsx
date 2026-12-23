"use client";

import React, { useEffect, useMemo, useState } from "react";
import { formatDZD, Language } from "@/context/AtelierStoreContext";
import { AtelierModal } from "@/components/ui/AtelierModal";
import { LucideIcon } from "@/components/icons/LucideIcons";

export const PAYMENT_METHOD_OPTIONS = [
  { value: "CASH", ar: "نقداً (Espèces)", fr: "Espèces" },
  { value: "BARIDIMOB", ar: "بريدي موب (BaridiMob)", fr: "BaridiMob" },
  { value: "CCP", ar: "بريد الجزائر (CCP)", fr: "CCP" },
  { value: "CIB", ar: "بطاقة CIB", fr: "Carte CIB" },
  { value: "EDAHABIA", ar: "الذهبية Edahabia", fr: "Edahabia" },
  { value: "BANK_TRANSFER", ar: "تحويل بنكي", fr: "Virement bancaire" },
  { value: "COD", ar: "الدفع عند الاستلام (COD)", fr: "Paiement à la livraison" },
] as const;

export function getPaymentMethodLabel(method: string, isAr: boolean): string {
  const found = PAYMENT_METHOD_OPTIONS.find((m) => m.value === (method || "CASH").toUpperCase());
  return found ? (isAr ? found.ar : found.fr) : method || "CASH";
}

interface InvoiceDraftLine {
  variantId: string;
  code: string;
  nameAr: string;
  nameFr: string;
  size: string;
  color: string;
  colorHex?: string;
  stock: number;
  qty: number;
  unitPrice: number;
  lineDiscount: number;
}

function getTodayIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Algiers" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function InvoiceBuilderModal({
  open,
  onClose,
  state,
  lang,
  t,
  onCreateSale,
  onAddCustomer,
  onCreatedInvoice,
}: {
  open: boolean;
  onClose: () => void;
  state: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
  onCreateSale: (payload: {
    customerId: string;
    items: Array<{
      variantId: string;
      code: string;
      nameAr: string;
      nameFr: string;
      size: string;
      color: string;
      qty: number;
      unitPrice: number;
      lineDiscount?: number;
    }>;
    discount: number;
    paidAmount: number;
    method: string;
    dueDate?: string;
    notes?: string;
  }) => Promise<{ ok: boolean; data?: any } | void>;
  onAddCustomer?: (cust: { name: string; city: string; phone: string }) => Promise<{ ok: boolean; data?: any } | void>;
  onCreatedInvoice?: (invoiceId: string) => void;
}) {
  const isAr = lang === "ar";
  const finishedProducts: any[] = useMemo(() => state?.finishedProducts || [], [state?.finishedProducts]);
  const customers: any[] = useMemo(() => state?.customers || [], [state?.customers]);

  const [productQuery, setProductQuery] = useState("");
  const [lines, setLines] = useState<InvoiceDraftLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerCity, setNewCustomerCity] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paymentMode, setPaymentMode] = useState<"FULL" | "PARTIAL" | "UNPAID">("FULL");
  const [partialPaid, setPartialPaid] = useState(0);
  const [orderDiscount, setOrderDiscount] = useState(0);
  const [dueDate, setDueDate] = useState(getTodayIso());
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    setProductQuery("");
    setLines([]);
    setCustomerId("");
    setNewCustomerOpen(false);
    setNewCustomerName("");
    setNewCustomerPhone("");
    setNewCustomerCity("");
    setPaymentMethod("CASH");
    setPaymentMode("FULL");
    setPartialPaid(0);
    setOrderDiscount(0);
    setDueDate(getTodayIso());
    setNotes("");
    setErrorMsg("");
  }, [open]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return finishedProducts.filter((fp) => {
      if (!q) return true;
      return (
        String(fp.nameAr || "").toLowerCase().includes(q) ||
        String(fp.nameFr || "").toLowerCase().includes(q) ||
        String(fp.code || "").toLowerCase().includes(q) ||
        String(fp.barcode || "").toLowerCase().includes(q) ||
        String(fp.color || "").toLowerCase().includes(q) ||
        String(fp.size || "").toLowerCase().includes(q)
      );
    });
  }, [finishedProducts, productQuery]);

  const addProductLine = (fp: any) => {
    if (Number(fp.stock || 0) <= 0) return;
    setErrorMsg("");
    setLines((prev) => {
      const existing = prev.find((l) => l.variantId === fp.id);
      if (existing) {
        if (existing.qty >= fp.stock) {
          setErrorMsg(
            t(
              `الكمية المتوفرة من (${fp.size} • ${fp.color}) هي ${fp.stock} قطعة فقط.`,
              `Stock disponible limité à ${fp.stock} pièce(s).`
            )
          );
          return prev;
        }
        return prev.map((l) => (l.variantId === fp.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          variantId: fp.id,
          code: fp.code,
          nameAr: fp.nameAr,
          nameFr: fp.nameFr,
          size: fp.size,
          color: fp.color,
          colorHex: fp.colorHex,
          stock: Number(fp.stock || 0),
          qty: 1,
          unitPrice: Number(fp.price || 0),
          lineDiscount: 0,
        },
      ];
    });
  };

  const updateLineQty = (variantId: string, nextQty: number) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.variantId !== variantId) return l;
        const clamped = Math.max(1, Math.min(l.stock, Math.round(nextQty || 1)));
        return { ...l, qty: clamped };
      })
    );
  };

  const updateLineDiscount = (variantId: string, nextDisc: number) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.variantId !== variantId) return l;
        const gross = l.qty * l.unitPrice;
        return { ...l, lineDiscount: Math.max(0, Math.min(gross, Number(nextDisc) || 0)) };
      })
    );
  };

  const subtotal = lines.reduce((sum, l) => sum + Math.max(0, l.qty * l.unitPrice - l.lineDiscount), 0);
  const safeOrderDiscount = Math.max(0, Math.min(subtotal, Number(orderDiscount) || 0));
  const netTotal = Math.max(0, subtotal - safeOrderDiscount);
  const paidAmount =
    paymentMode === "FULL"
      ? netTotal
      : paymentMode === "UNPAID"
        ? 0
        : Math.max(0, Math.min(netTotal, Number(partialPaid) || 0));
  const remaining = Math.max(0, netTotal - paidAmount);

  const handleQuickAddCustomer = async () => {
    if (!onAddCustomer || !newCustomerName.trim()) return;
    setSavingCustomer(true);
    setErrorMsg("");
    try {
      const res = await onAddCustomer({
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim(),
        city: newCustomerCity.trim(),
      });
      if (res?.ok) {
        const newId = res?.data?.result?.id;
        if (typeof newId === "string" && newId) setCustomerId(newId);
        setNewCustomerOpen(false);
        setNewCustomerName("");
        setNewCustomerPhone("");
        setNewCustomerCity("");
      } else {
        setErrorMsg(t("تعذر إضافة الزبونة الجديدة.", "Impossible d'ajouter la cliente."));
      }
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) {
      setErrorMsg(t("أضف منتجاً واحداً على الأقل إلى الفاتورة.", "Ajoutez au moins un article à la facture."));
      return;
    }
    setSaving(true);
    setErrorMsg("");
    try {
      const res = await onCreateSale({
        customerId: customerId || "WALKIN",
        items: lines.map((l) => ({
          variantId: l.variantId,
          code: l.code,
          nameAr: l.nameAr,
          nameFr: l.nameFr,
          size: l.size,
          color: l.color,
          qty: l.qty,
          unitPrice: l.unitPrice,
          lineDiscount: l.lineDiscount,
        })),
        discount: safeOrderDiscount,
        paidAmount,
        method: paymentMethod,
        dueDate: dueDate || getTodayIso(),
        notes: notes.trim() || undefined,
      });
      if (res?.ok) {
        const invId = res?.data?.result?.invoice?.id;
        onClose();
        if (typeof invId === "string" && invId && onCreatedInvoice) {
          onCreatedInvoice(invId);
        }
      } else {
        const errCode = res?.data?.error?.code;
        setErrorMsg(
          errCode === "INSUFFICIENT_STOCK"
            ? t("الكمية المطلوبة غير متوفرة في المستودع.", "Stock insuffisant pour un article.")
            : errCode === "INVALID_DISCOUNT"
              ? t("التخفيض أكبر من إجمالي السطر أو الفاتورة.", "La remise dépasse le montant total.")
              : t(
                  `تعذر إصدار الفاتورة${errCode ? ` (${errCode})` : ""}. تحقق من البيانات أو الصلاحيات.`,
                  `Échec d'émission de la facture${errCode ? ` (${errCode})` : ""}.`
                )
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const nextInvoicePreview = `${state?.workshop?.invoicePrefix || "INV"}-${getTodayIso().slice(0, 4)}-${String(state?.workshop?.nextInvoiceNumber || 1).padStart(4, "0")}`;

  return (
    <AtelierModal
      open={open}
      onClose={onClose}
      title={t("إنشاء فاتورة بيع جديدة", "Nouvelle facture de vente")}
      subtitle={t(
        `الرقم المتوقع: ${nextInvoicePreview} • ${state?.workshop?.nameAr || state?.workshop?.name || "AFAF EL ASLI"}`,
        `N° estimé : ${nextInvoicePreview}`
      )}
      maxWidthClass="max-w-4xl"
    >
      <form dir={isAr ? "rtl" : "ltr"} onSubmit={handleSubmit} className="space-y-5 text-xs">
        {/* House Identity Top Strip */}
        <div className="rounded-2xl bg-[#64283E] text-[#F4EEE7] px-4 py-3 flex items-center justify-between gap-3 border-b-2 border-[#B18B56]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#4E1F30] border border-[#E4D0AE]/40 p-1.5 flex items-center justify-center shrink-0">
              <img
                src={state?.workshop?.logoUrl || "/assets/logo_af_crest.webp"}
                alt="Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{state?.workshop?.nameAr || state?.workshop?.name}</div>
              <div className="text-[10px] text-[#E4D0AE] truncate tracking-wide">{state?.workshop?.nameFr}</div>
            </div>
          </div>
          <div className="text-end font-mono shrink-0">
            <div className="text-[10px] text-[#E4D0AE]">{t("فاتورة", "FACTURE")}</div>
            <div className="text-xs font-bold">{nextInvoicePreview}</div>
          </div>
        </div>

        {/* Customer Selection + Quick Add */}
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="inv-builder-customer" className="font-bold flex items-center gap-1.5">
              <LucideIcon name="Users" size={14} className="text-[var(--accent)]" />
              <span>{t("بيانات الزبونة", "Cliente")}</span>
            </label>
            {onAddCustomer && (
              <button
                type="button"
                onClick={() => setNewCustomerOpen((v) => !v)}
                className="px-2.5 py-1 rounded-lg border border-[var(--v14-border)] text-[11px] font-semibold hover:bg-[var(--afa-champagne-soft)]/60 transition-colors"
              >
                {newCustomerOpen ? t("إغلاق", "Fermer") : t("+ زبونة جديدة", "+ Nouvelle cliente")}
              </button>
            )}
          </div>

          <select
            id="inv-builder-customer"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
          >
            <option value="">{t("زبونة عابرة (بدون ملف)", "Cliente de passage")}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `— ${c.phone}` : ""} {c.city ? `(${c.city})` : ""}
              </option>
            ))}
          </select>

          {newCustomerOpen && onAddCustomer && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[var(--v14-border-subtle)]">
              <input
                value={newCustomerName}
                onChange={(e) => setNewCustomerName(e.target.value)}
                placeholder={t("اسم الزبونة *", "Nom *")}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
              />
              <input
                value={newCustomerPhone}
                onChange={(e) => setNewCustomerPhone(e.target.value)}
                placeholder={t("الهاتف", "Téléphone")}
                dir="ltr"
                className="min-h-[38px] px-3 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono"
              />
              <div className="flex gap-2">
                <input
                  value={newCustomerCity}
                  onChange={(e) => setNewCustomerCity(e.target.value)}
                  placeholder={t("الولاية / المدينة", "Wilaya")}
                  className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
                />
                <button
                  type="button"
                  disabled={savingCustomer || !newCustomerName.trim()}
                  onClick={handleQuickAddCustomer}
                  className="min-h-[38px] px-3 rounded-xl bg-[#64283E] text-[#F4EEE7] font-semibold disabled:opacity-45 shrink-0"
                >
                  {savingCustomer ? "..." : t("حفظ", "OK")}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Product Picker */}
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold flex items-center gap-1.5">
              <LucideIcon name="Plus" size={14} className="text-[var(--accent)]" />
              <span>{t("إضافة منتجات إلى الفاتورة", "Ajouter des articles à la facture")}</span>
            </span>
            <span className="text-[11px] font-mono text-[var(--v14-ink-muted)]">
              {filteredProducts.length} {t("منتج متاح", "article(s)")}
            </span>
          </div>

          <div className="relative">
            <LucideIcon
              name="Search"
              size={14}
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 text-[var(--v14-ink-muted)]"
            />
            <input
              type="search"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
              placeholder={t("ابحث باسم الموديل، اللون، المقاس أو الباركود...", "Rechercher modèle, couleur, taille, SKU...")}
              className="w-full min-h-[40px] ps-9 pe-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pe-1">
            {filteredProducts.length === 0 ? (
              <div className="sm:col-span-2 p-4 text-center text-[var(--v14-ink-muted)] border border-dashed border-[var(--v14-border)] rounded-xl">
                {t("لا توجد منتجات جاهزة مطابقة. أضف مخزوناً من صفحة المنتجات الجاهزة.", "Aucun produit fini trouvé.")}
              </div>
            ) : (
              filteredProducts.map((fp) => {
                const inCart = lines.find((l) => l.variantId === fp.id);
                const out = Number(fp.stock || 0) <= 0;
                return (
                  <button
                    key={fp.id}
                    type="button"
                    disabled={out}
                    onClick={() => addProductLine(fp)}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-start transition-colors disabled:opacity-45 ${
                      inCart
                        ? "border-[#64283E] bg-[#64283E]/[0.07]"
                        : "border-[var(--v14-border)] bg-[var(--color-background)] hover:bg-[var(--afa-champagne-soft)]/50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={fp.image || "/assets/abaya_black.webp"}
                        alt={fp.nameFr}
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold truncate">{isAr ? fp.nameAr : fp.nameFr}</div>
                        <div className="text-[10px] text-[var(--v14-ink-muted)] flex items-center gap-1.5 flex-wrap">
                          {fp.colorHex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: fp.colorHex }}
                            />
                          )}
                          <span>{fp.color} • {fp.size}</span>
                          <span className="font-mono">({fp.stock})</span>
                        </div>
                        <div className="text-[11px] font-mono font-bold text-[var(--accent)] tabular-nums">
                          {formatDZD(fp.price, lang)}
                        </div>
                      </div>
                    </div>
                    <span className="min-w-[32px] h-8 px-2 rounded-lg bg-[#64283E] text-[#F4EEE7] font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                      {inCart ? `+ (${inCart.qty})` : "+"}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Invoice Lines */}
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-4 space-y-3">
          <div className="font-bold flex items-center gap-1.5">
            <LucideIcon name="FileText" size={14} className="text-[var(--accent)]" />
            <span>{t(`المنتجات المضافة للفاتورة (${lines.length})`, `Lignes de facture (${lines.length})`)}</span>
          </div>

          {lines.length === 0 ? (
            <p className="text-center py-4 text-[var(--v14-ink-muted)] border border-dashed border-[var(--v14-border)] rounded-xl">
              {t("اضغط على أي منتج بالأعلى لإضافته إلى الفاتورة.", "Cliquez sur un produit ci-dessus pour l'ajouter.")}
            </p>
          ) : (
            <div className="space-y-2.5">
              {lines.map((line) => {
                const lineTotal = Math.max(0, line.qty * line.unitPrice - line.lineDiscount);
                return (
                  <div
                    key={line.variantId}
                    className="rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold flex items-center gap-1.5">
                          {line.colorHex && (
                            <span className="w-3 h-3 rounded-full border border-black/20 shrink-0" style={{ backgroundColor: line.colorHex }} />
                          )}
                          <span className="truncate">{isAr ? line.nameAr : line.nameFr}</span>
                        </div>
                        <div className="text-[10px] font-mono text-[var(--v14-ink-muted)]">
                          {line.color} • {t("مقاس", "Taille")} {line.size} • {line.code}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((l) => l.variantId !== line.variantId))}
                        aria-label={t("حذف السطر", "Supprimer")}
                        className="p-1.5 rounded-lg text-[var(--v14-alert)] hover:bg-[var(--v14-alert-soft)] shrink-0"
                      >
                        <LucideIcon name="Trash2" size={14} />
                      </button>
                    </div>

                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-5 sm:col-span-4">
                        <label className="block text-[10px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                          {t(`الكمية (متاح ${line.stock})`, `Qté (max ${line.stock})`)}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateLineQty(line.variantId, line.qty - 1)}
                            className="w-8 h-9 rounded-lg border border-[var(--v14-border)] bg-[var(--v14-card)] font-bold"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={line.stock}
                            value={line.qty}
                            onChange={(e) => updateLineQty(line.variantId, Number(e.target.value))}
                            className="w-12 h-9 rounded-lg border border-[var(--v14-border)] bg-[var(--v14-card)] text-center font-mono tabular-nums font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => updateLineQty(line.variantId, line.qty + 1)}
                            className="w-8 h-9 rounded-lg border border-[var(--v14-border)] bg-[var(--v14-card)] font-bold"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="col-span-4 sm:col-span-4">
                        <label className="block text-[10px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                          {t("تخفيض السطر (د.ج)", "Remise ligne")}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={line.qty * line.unitPrice}
                          value={line.lineDiscount}
                          onChange={(e) => updateLineDiscount(line.variantId, Number(e.target.value))}
                          className="w-full h-9 px-2.5 rounded-lg border border-[var(--v14-border)] bg-[var(--v14-card)] font-mono tabular-nums"
                        />
                      </div>

                      <div className="col-span-3 sm:col-span-4 text-end">
                        <div className="text-[10px] text-[var(--v14-ink-muted)]">{formatDZD(line.unitPrice, lang)}</div>
                        <div className="font-mono font-bold text-sm text-[var(--accent)] tabular-nums">
                          {formatDZD(lineTotal, lang)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Payment, Discount, Due Date & Notes */}
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">{t("طريقة الدفع", "Mode de paiement")}</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
              >
                {PAYMENT_METHOD_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {isAr ? m.ar : m.fr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("تخفيض عام (د.ج)", "Remise globale (DZD)")}</label>
              <input
                type="number"
                min={0}
                max={subtotal}
                value={orderDiscount}
                onChange={(e) => setOrderDiscount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{t("تاريخ الاستحقاق", "Date d'échéance")}</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block font-semibold">{t("حالة الدفع عند الإصدار", "Règlement")}</span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { k: "FULL", ar: "دفع كامل", fr: "Payée" },
                  { k: "PARTIAL", ar: "عربون / دفع جزئي", fr: "Acompte / Partiel" },
                  { k: "UNPAID", ar: "آجل / غير مدفوعة", fr: "À crédit / Impayée" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => {
                    setPaymentMode(opt.k);
                    if (opt.k === "PARTIAL" && partialPaid === 0) {
                      setPartialPaid(Math.round(netTotal / 2));
                    }
                  }}
                  className={`px-3.5 py-2 rounded-xl border font-semibold transition-colors ${
                    paymentMode === opt.k
                      ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                      : "bg-[var(--color-background)] border-[var(--v14-border)]"
                  }`}
                >
                  {isAr ? opt.ar : opt.fr}
                </button>
              ))}
            </div>
            {paymentMode === "PARTIAL" && (
              <div className="max-w-xs">
                <label className="block text-[11px] font-semibold mb-1 text-[var(--v14-ink-muted)]">
                  {t("المبلغ المدفوع الآن (د.ج)", "Montant reçu (DZD)")}
                </label>
                <input
                  type="number"
                  min={0}
                  max={netTotal}
                  value={partialPaid}
                  onChange={(e) => setPartialPaid(Math.max(0, Math.min(netTotal, Number(e.target.value) || 0)))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono tabular-nums"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold mb-1">{t("ملاحظات الفاتورة (اختياري)", "Notes (opt.)")}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("تفاصيل التسليم، التعديلات أو شروط الاستبدال...", "Livraison, retouches, conditions...")}
              className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
            />
          </div>
        </div>

        {/* Summary & Error */}
        <div className="rounded-2xl border border-[#B18B56]/45 bg-[var(--afa-champagne-soft)]/60 p-4 space-y-1.5 font-mono tabular-nums">
          <div className="flex justify-between">
            <span>{t("المجموع الفرعي:", "Sous-total :")}</span>
            <span>{formatDZD(subtotal, lang)}</span>
          </div>
          {safeOrderDiscount > 0 && (
            <div className="flex justify-between text-[var(--v14-alert)]">
              <span>{t("التخفيض:", "Remise :")}</span>
              <span>-{formatDZD(safeOrderDiscount, lang)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-bold text-[var(--accent)] pt-1 border-t border-[#B18B56]/35">
            <span>{t("الصافي للدفع:", "Net à payer :")}</span>
            <span>{formatDZD(netTotal, lang)}</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>{t("المدفوع:", "Payé :")} {formatDZD(paidAmount, lang)}</span>
            <span className={remaining > 0 ? "text-[var(--v14-alert)] font-bold" : "text-[var(--v14-positive)]"}>
              {t("المتبقي:", "Reste :")} {formatDZD(remaining, lang)}
            </span>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[var(--v14-alert)]/35 bg-[var(--v14-alert-soft)] px-4 py-2.5 text-[var(--v14-alert)] font-semibold flex items-center gap-2"
          >
            <LucideIcon name="AlertTriangle" size={15} />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl border border-[var(--v14-border)] font-semibold"
          >
            {t("إلغاء", "Annuler")}
          </button>
          <button
            type="submit"
            disabled={saving || lines.length === 0}
            className="min-h-[42px] px-6 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-45 text-[#F4EEE7] font-bold flex items-center gap-2 transition-colors"
          >
            <LucideIcon name="Check" size={16} />
            <span>{saving ? t("جاري إصدار الفاتورة...", "Émission...") : t("إصدار الفاتورة ومعاينتها", "Émettre la facture")}</span>
          </button>
        </div>
      </form>
    </AtelierModal>
  );
}
