"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AuthUserSession, formatDZD, Language } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { ProductQrThumb } from "@/components/ui/ProductQrCard";

interface CommercialSharedProps {
  state: any;
  kpis: any;
  lang: Language;
  t: (ar: string, fr: string) => string;
}

const WINE_CHART_PALETTE = [
  "#64283E",
  "#B18B56",
  "#382B29",
  "#C5B2A7",
  "#8F3C59",
  "#E4D0AE",
];

function getStatusPill(status: string, t: (ar: string, fr: string) => string) {
  const s = (status || "").toUpperCase();
  if (s === "PAID") {
    return {
      style: { backgroundColor: "var(--v14-positive-soft)", color: "var(--v14-positive)" },
      label: t("مدفوعة", "Payée"),
    };
  }
  if (s === "PARTIALLY_PAID" || s === "PARTIAL") {
    return {
      style: { backgroundColor: "var(--v14-warning-soft)", color: "var(--warning)" },
      label: t("جزئية", "Partielle"),
    };
  }
  if (s === "CANCELLED" || s === "OVERDUE" || s === "UNPAID") {
    return {
      style: { backgroundColor: "var(--v14-alert-soft)", color: "var(--v14-alert)" },
      label: s === "CANCELLED" ? t("ملغاة", "Annulée") : s === "OVERDUE" ? t("متأخرة", "En retard") : t("غير مدفوعة", "Impayée"),
    };
  }
  return {
    style: { backgroundColor: "var(--v14-pill-bg)", color: "var(--v14-ink-muted)" },
    label: status,
  };
}

export function InvoicesView({
  state,
  lang,
  t,
  previewInvoiceId,
  setPreviewInvoiceId,
  printFormat,
  setPrintFormat,
  onCancelSale,
  onUpdateSaleNotes,
}: CommercialSharedProps & {
  previewInvoiceId: string | null;
  setPreviewInvoiceId: (id: string | null) => void;
  printFormat: "a4" | "thermal";
  setPrintFormat: (fmt: "a4" | "thermal") => void;
  onCancelSale?: (saleId: string) => Promise<{ ok: boolean } | void>;
  onUpdateSaleNotes?: (saleId: string, notes: string) => Promise<{ ok: boolean } | void>;
}) {
  const isAr = lang === "ar";
  const previewInv = state.invoices.find((i: any) => i.id === previewInvoiceId);
  const [editNoteTarget, setEditNoteTarget] = useState<{ saleId: string; code: string } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] overflow-x-auto">
        {state.invoices.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--v14-ink-muted)] space-y-2">
            <LucideIcon name="FileText" size={26} className="mx-auto opacity-45" />
            <p>{t("لا توجد فواتير مسجلة بعد.", "Aucune facture enregistrée.")}</p>
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead className="border-b border-[var(--v14-border)] text-[var(--v14-ink-muted)]">
              <tr>
                <th className="p-3.5 text-start font-semibold">{t("رقم الفاتورة", "Facture")}</th>
                <th className="p-3.5 text-start font-semibold">{t("الزبونة", "Client")}</th>
                <th className="p-3.5 text-start font-semibold">{t("التاريخ", "Date")}</th>
                <th className="p-3.5 text-start font-semibold">{t("الإجمالي", "Total")}</th>
                <th className="p-3.5 text-start font-semibold">{t("المدفوع", "Payé")}</th>
                <th className="p-3.5 text-start font-semibold">{t("الحالة", "Statut")}</th>
                <th className="p-3.5 text-end font-semibold">{t("طباعة", "Impression")}</th>
              </tr>
            </thead>
            <tbody>
              {state.invoices.map((inv: any) => {
                const cust = state.customers.find((c: any) => c.id === inv.customerId);
                const pill = getStatusPill(inv.status, t);
                return (
                  <tr key={inv.id} className="border-t border-[var(--v14-border-subtle)] hover:bg-[var(--v14-pill-bg)]/50 transition-colors">
                    <td className="p-3.5 font-mono font-semibold text-[var(--accent)] whitespace-nowrap">
                      {inv.invoiceNumber || inv.id}
                    </td>
                    <td className="p-3.5 font-semibold text-[var(--color-text)]">{cust?.name || inv.customerId}</td>
                    <td className="p-3.5 font-mono text-[var(--v14-ink-muted)] tabular-nums">{inv.date}</td>
                    <td className="p-3.5 font-mono font-bold tabular-nums">{formatDZD(inv.total, lang)}</td>
                    <td className="p-3.5 font-mono tabular-nums text-[var(--v14-ink-muted)]">{formatDZD(inv.paid, lang)}</td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap" style={pill.style}>
                        {pill.label}
                      </span>
                    </td>
                    <td className="p-3.5 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewInvoiceId(inv.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#E4D0AE] hover:bg-[#d8c199] text-[#382B29] inline-flex items-center gap-1.5 font-semibold transition-colors"
                        >
                          <LucideIcon name="Printer" size={14} />
                          <span>{t("معاينة", "Aperçu")}</span>
                        </button>
                        {onUpdateSaleNotes && inv.saleId && inv.status !== "CANCELLED" && (
                          <button
                            type="button"
                            aria-label={t("تعديل ملاحظات الفاتورة", "Modifier notes")}
                            onClick={() => {
                              setNoteText("");
                              setEditNoteTarget({ saleId: inv.saleId, code: inv.invoiceNumber || inv.id });
                            }}
                            className="p-1.5 rounded-xl border border-[var(--v14-border)] hover:bg-[var(--v14-pill-bg)] transition-colors"
                          >
                            <LucideIcon name="Pencil" size={14} />
                          </button>
                        )}
                        {onCancelSale && inv.saleId && inv.status !== "CANCELLED" && (
                          <button
                            type="button"
                            disabled={busyId === inv.saleId}
                            aria-label={t("إلغاء البيع", "Annuler la vente")}
                            onClick={async () => {
                              if (!window.confirm(t(`تأكيد إلغاء الفاتورة ${inv.invoiceNumber || inv.id}؟`, `Confirmer l'annulation de ${inv.invoiceNumber || inv.id} ?`))) return;
                              setBusyId(inv.saleId);
                              await onCancelSale(inv.saleId);
                              setBusyId(null);
                            }}
                            className="p-1.5 rounded-xl border border-[var(--v14-alert)]/35 text-[var(--v14-alert)] hover:bg-[var(--v14-alert-soft)] disabled:opacity-40 transition-colors"
                          >
                            <LucideIcon name="Ban" size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {previewInv && (
        <div className="fixed inset-0 z-50 bg-[#1B0F14]/70 flex items-center justify-center p-4">
          <div className={`bg-[#FFFDFB] text-[#382B29] rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] overflow-y-auto ${printFormat === "thermal" ? "w-full max-w-xs" : "w-full max-w-2xl"}`}>
            <div className="bg-[#64283E] text-[#F4EEE7] px-6 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img src="/assets/logo_af_crest.webp" alt="AFAF EL ASLI" className="w-10 h-10 object-contain shrink-0" />
                <div className="min-w-0">
                  <div className="font-display text-base font-semibold tracking-wider truncate">{state.workshop.name}</div>
                  <div className="text-[11px] text-[#E4D0AE] truncate">{state.workshop.address} • {state.workshop.taxId}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPrintFormat(printFormat === "a4" ? "thermal" : "a4")}
                  className="px-2.5 py-1 rounded-lg bg-[#4E1F30] border border-[#E4D0AE]/30 text-[#F4EEE7] text-xs font-mono"
                >
                  {printFormat === "a4" ? "80mm" : "A4"}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1 rounded-lg bg-[#E4D0AE] text-[#382B29] text-xs font-bold"
                >
                  {t("طباعة", "Imprimer")}
                </button>
                <button type="button" onClick={() => setPreviewInvoiceId(null)} className="p-1 text-[#E4D0AE]" aria-label="Close">
                  <LucideIcon name="X" size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex justify-between text-xs font-mono text-[#6B5A56]">
                <span className="font-semibold text-[#64283E]">{previewInv.invoiceNumber || previewInv.id}</span>
                <span className="tabular-nums">{previewInv.date}</span>
              </div>
              <table className="w-full text-xs border-t border-b border-[#C5B2A7]/50">
                <thead>
                  <tr className="border-b border-[#C5B2A7]/40 text-[#6B5A56]">
                    <th className="py-2.5 text-start font-semibold">{t("المنتج", "Article")}</th>
                    <th className="py-2.5 text-center font-semibold">{t("الكمية", "Qté")}</th>
                    <th className="py-2.5 text-end font-semibold">{t("السعر", "Prix")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(previewInv.items || []).map((it: any, idx: number) => (
                    <tr key={idx} className="border-t border-[#C5B2A7]/25">
                      <td className="py-2.5">{isAr ? it.nameAr : it.nameFr} ({it.size})</td>
                      <td className="py-2.5 text-center font-mono tabular-nums">{it.qty}</td>
                      <td className="py-2.5 text-end font-mono tabular-nums">{formatDZD(it.unitPrice * it.qty, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="space-y-1 text-xs font-mono text-end tabular-nums">
                <div>{t("الإجمالي:", "Total:")} <strong className="text-[#64283E]">{formatDZD(previewInv.total, lang)}</strong></div>
                <div className="text-[#6B5A56]">{t("المدفوع:", "Payé:")} {formatDZD(previewInv.paid, lang)}</div>
                <div className="text-[#991B1B]">{t("المتبقي:", "Reste:")} {formatDZD(Math.max(0, previewInv.total - previewInv.paid), lang)}</div>
              </div>
              <div className="pt-3 border-t border-[#C5B2A7]/35 flex items-center justify-between gap-3">
                <div className="text-[11px] text-[#6B5A56] text-start">
                  {isAr ? state.workshop.invoiceFooterAr : state.workshop.invoiceFooterFr}
                </div>
                <ProductQrThumb code={previewInv.items?.[0]?.code || previewInv.invoiceNumber || previewInv.id} size={52} />
              </div>
            </div>
          </div>
        </div>
      )}

      {editNoteTarget && onUpdateSaleNotes && (
        <div className="fixed inset-0 z-50 bg-[#1B0F14]/65 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onUpdateSaleNotes(editNoteTarget.saleId, noteText.trim());
              setEditNoteTarget(null);
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-6 space-y-4 text-xs shadow-2xl"
          >
            <h3 className="text-sm font-bold">{t(`تحديث ملاحظات ${editNoteTarget.code}`, `Notes — ${editNoteTarget.code}`)}</h3>
            <textarea
              required
              rows={3}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder={t("أضف ملاحظة تسليم أو تعديل...", "Note de livraison ou suivi...")}
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditNoteTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--v14-border)]">
                {t("إلغاء", "Annuler")}
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#64283E] text-[#F4EEE7] font-semibold">
                {t("حفظ", "Enregistrer")}
              </button>
            </div>
          </form>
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
  recordRefund,
}: CommercialSharedProps & {
  recordInvoicePayment: (invoiceId: string, amount: number, method: string) => void;
  recordRefund?: (payload: {
    invoiceId: string;
    amount: number;
    refundMethod: string;
    reason: string;
    returnCondition: "RESTOCK" | "QUARANTINE_DAMAGED" | "NO_PHYSICAL_RETURN";
  }) => Promise<{ ok: boolean } | void>;
}) {
  const [payAmount, setPayAmount] = useState<Record<string, number>>({});
  const [methods, setMethods] = useState<Record<string, string>>({});
  const [refundTarget, setRefundTarget] = useState<any | null>(null);
  const [refundForm, setRefundForm] = useState({
    amount: 0,
    refundMethod: "CASH",
    reason: "",
    returnCondition: "RESTOCK" as "RESTOCK" | "QUARANTINE_DAMAGED" | "NO_PHYSICAL_RETURN",
  });

  return (
    <div className="space-y-4">
      {state.invoices.length === 0 ? (
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-10 text-center text-xs text-[var(--v14-ink-muted)] space-y-2">
          <LucideIcon name="Wallet" size={26} className="mx-auto opacity-45" />
          <p>{t("لا توجد فواتير لمتابعة مدفوعاتها بعد.", "Aucune facture à encaisser.")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.invoices.map((inv: any) => {
            const remaining = Math.max(0, inv.total - inv.paid);
            const cust = state.customers.find((c: any) => c.id === inv.customerId);
            return (
              <div key={inv.id} className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="text-xs font-mono font-semibold text-[var(--accent)]">{inv.invoiceNumber || inv.id}</div>
                    <div className="text-sm font-bold text-[var(--color-text)]">{cust?.name || inv.customerId}</div>
                  </div>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
                    style={
                      remaining === 0
                        ? { backgroundColor: "var(--v14-positive-soft)", color: "var(--v14-positive)" }
                        : { backgroundColor: "var(--v14-warning-soft)", color: "var(--warning)" }
                    }
                  >
                    {remaining === 0 ? t("مدفوعة بالكامل", "Soldée") : `${t("متبقي", "Reste")} ${formatDZD(remaining, lang)}`}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-xs font-mono tabular-nums text-[var(--v14-ink-muted)]">
                  <span>{t("الإجمالي:", "Total:")} {formatDZD(inv.total, lang)}</span>
                  <span>{t("المدفوع:", "Payé:")} {formatDZD(inv.paid, lang)}</span>
                  {Number(inv.refunded || 0) > 0 && (
                    <span style={{ color: "var(--v14-alert)" }}>{t("مرتجع:", "Remb.:")} {formatDZD(inv.refunded, lang)}</span>
                  )}
                </div>
                {recordRefund && Number(inv.paid || 0) - Number(inv.refunded || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const netPaid = Math.max(0, Number(inv.paid || 0) - Number(inv.refunded || 0));
                      setRefundForm({ amount: netPaid, refundMethod: "CASH", reason: "", returnCondition: "RESTOCK" });
                      setRefundTarget(inv);
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--v14-alert)] hover:underline"
                  >
                    <LucideIcon name="Undo2" size={13} />
                    <span>{t("تسجيل مرتجع / استرجاع مبلغ", "Enregistrer un retour / remboursement")}</span>
                  </button>
                )}
                {remaining > 0 && (
                  <div className="flex flex-wrap gap-2 pt-3 border-t border-[var(--v14-border-subtle)] text-xs">
                    <input
                      type="number"
                      min={1}
                      max={remaining}
                      value={payAmount[inv.id] ?? remaining}
                      onChange={(e) => setPayAmount({ ...payAmount, [inv.id]: Number(e.target.value) })}
                      className="w-28 px-2.5 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono tabular-nums"
                    />
                    <select
                      value={methods[inv.id] || "CASH"}
                      onChange={(e) => setMethods((m) => ({ ...m, [inv.id]: e.target.value }))}
                      className="px-2.5 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                    >
                      <option value="CASH">CASH</option>
                      <option value="CIB">CIB</option>
                      <option value="BARIDIMOB">BaridiMob</option>
                      <option value="BANK_TRANSFER">Virement</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => recordInvoicePayment(inv.id, payAmount[inv.id] ?? remaining, methods[inv.id] || "CASH")}
                      className="flex-1 min-h-[38px] py-2 px-3 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-bold transition-colors"
                    >
                      {t("تسجيل دفعة", "Encaisser")}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {Array.isArray(state.refunds) && state.refunds.length > 0 && (
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold">{t("سجل المرتجعات والاسترجاعات", "Historique des retours")}</h3>
          <div className="divide-y divide-[var(--v14-border-subtle)]">
            {state.refunds.slice(0, 12).map((rf: any) => (
              <div key={rf.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{rf.reason || t("مرتجع", "Retour")}</span>
                  <span className="ms-2 text-[var(--v14-ink-muted)] font-mono">{rf.refund_date || ""} • {rf.refund_method || ""}</span>
                </div>
                <span className="font-mono font-bold tabular-nums" style={{ color: "var(--v14-alert)" }}>
                  -{formatDZD(Number(rf.amount ?? 0), lang)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {refundTarget && recordRefund && (
        <div className="fixed inset-0 z-50 bg-[#1B0F14]/65 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!refundForm.reason.trim()) return;
              const res = await recordRefund({
                invoiceId: refundTarget.id,
                amount: Number(refundForm.amount),
                refundMethod: refundForm.refundMethod,
                reason: refundForm.reason.trim(),
                returnCondition: refundForm.returnCondition,
              });
              if (res?.ok) setRefundTarget(null);
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-6 space-y-4 text-xs shadow-2xl"
          >
            <h3 className="text-sm font-bold">{t("تسجيل مرتجع / استرجاع", "Remboursement / Retour")} — {refundTarget.invoiceNumber || refundTarget.id}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 font-semibold">{t("المبلغ", "Montant")}</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, Number(refundTarget.paid || 0) - Number(refundTarget.refunded || 0))}
                  value={refundForm.amount}
                  onChange={(e) => setRefundForm({ ...refundForm, amount: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono"
                />
              </div>
              <div>
                <label className="block mb-1 font-semibold">{t("طريقة الإرجاع", "Mode")}</label>
                <select
                  value={refundForm.refundMethod}
                  onChange={(e) => setRefundForm({ ...refundForm, refundMethod: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
                >
                  <option value="CASH">CASH</option>
                  <option value="CIB">CIB</option>
                  <option value="BARIDIMOB">BaridiMob</option>
                  <option value="BANK_TRANSFER">Virement</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("حالة القطعة المرتجعة", "État du retour")}</label>
              <select
                value={refundForm.returnCondition}
                onChange={(e) => setRefundForm({ ...refundForm, returnCondition: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
              >
                <option value="RESTOCK">{t("إرجاع للمخزون", "Remise en stock")}</option>
                <option value="QUARANTINE_DAMAGED">{t("قطعة متضررة (حجر)", "Endommagé")}</option>
                <option value="NO_PHYSICAL_RETURN">{t("استرجاع مالي فقط", "Remboursement seul")}</option>
              </select>
            </div>
            <div>
              <label className="block mb-1 font-semibold">{t("سبب المرتجع *", "Motif *")}</label>
              <input
                required
                minLength={3}
                value={refundForm.reason}
                onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefundTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--v14-border)]">
                {t("إلغاء", "Annuler")}
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#64283E] text-[#F4EEE7] font-semibold">
                {t("تأكيد المرتجع", "Confirmer")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function CustomersView({
  state,
  lang,
  t,
  addCustomer,
  updateCustomer,
}: CommercialSharedProps & {
  addCustomer: (c: any) => Promise<{ ok: boolean } | void>;
  updateCustomer?: (payload: any) => Promise<{ ok: boolean } | void>;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", city: "", phone: "", tier: "VIP Couture", measurements: "" });
  const [editingCust, setEditingCust] = useState<any | null>(null);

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
      <div className="flex justify-between items-center gap-3">
        <div className="text-xs text-[var(--v14-ink-muted)]">
          {t(`الزبائن ودفتر القياسات: ${state.customers.length}`, `Clients & carnet de mesures: ${state.customers.length}`)}
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] text-xs font-semibold flex items-center gap-1.5 transition-colors"
        >
          <LucideIcon name="Plus" size={15} />
          <span>{t("إضافة زبونة جديدة", "Nouvelle Cliente")}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleSave} className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <input required placeholder={t("الاسم الكامل *", "Nom complet *")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]" />
          <input placeholder={t("الهاتف", "Téléphone")} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono" />
          <input placeholder={t("المدينة / الولاية", "Ville / Wilaya")} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]" />
          <input placeholder={t("القياسات (الصدر، الخصر، الطول...)", "Mesures (Poitrine, Taille, Longueur...)")} value={form.measurements} onChange={(e) => setForm({ ...form, measurements: e.target.value })} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]" />
          <button type="submit" className="sm:col-span-2 min-h-[40px] py-2 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-bold transition-colors">
            {t("حفظ بطاقة الزبونة", "Enregistrer la cliente")}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.customers.map((c: any) => (
          <div key={c.id} className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] space-y-3">
            <div className="flex justify-between items-start gap-2">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#E4D0AE] text-[#382B29]">
                  {c.tier}
                </span>
                <h3 className="text-sm font-bold mt-1.5 text-[var(--color-text)]">{c.name}</h3>
                <p className="text-xs text-[var(--v14-ink-muted)]">
                  {c.city} • <span className="font-mono">{c.phone}</span>
                </p>
              </div>
              <div className="text-end text-xs">
                <div className="text-[var(--v14-ink-muted)]">{t("إجمالي المشتريات", "Total achats")}</div>
                <div className="font-mono font-bold text-[var(--accent)] tabular-nums">{formatDZD(c.totalSpent, lang)}</div>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--v14-pill-bg)] text-xs text-[var(--color-text)] flex items-start justify-between gap-2">
              <div className="min-w-0">
                <strong className="text-[var(--accent)]">{t("دفتر القياسات:", "Mesures:")}</strong>{" "}
                {c.measurements || t("غير مسجّلة بعد", "Non renseignées")}
              </div>
              {updateCustomer && (
                <button
                  type="button"
                  aria-label={t("تعديل بيانات الزبونة", "Modifier cliente")}
                  onClick={() =>
                    setEditingCust({
                      id: c.id,
                      fullName: c.name,
                      phone: c.phone || "",
                      wilaya: c.city || "",
                      measurements: c.measurements || "",
                    })
                  }
                  className="p-1.5 rounded-lg border border-[var(--v14-border)] bg-[var(--v14-card)] hover:bg-[var(--afa-champagne-soft)] shrink-0 transition-colors"
                >
                  <LucideIcon name="Pencil" size={13} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {editingCust && updateCustomer && (
        <div className="fixed inset-0 z-50 bg-[#1B0F14]/65 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await updateCustomer({
                id: editingCust.id,
                fullName: editingCust.fullName,
                phone: editingCust.phone,
                wilaya: editingCust.wilaya,
                measurements: editingCust.measurements ? { notes: editingCust.measurements } : {},
              });
              if (res?.ok) setEditingCust(null);
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-6 space-y-3 text-xs shadow-2xl"
          >
            <h3 className="text-sm font-bold">{t("تعديل بطاقة وقياسات الزبونة", "Modifier cliente & mesures")}</h3>
            <input required value={editingCust.fullName} onChange={(e) => setEditingCust({ ...editingCust, fullName: e.target.value })} placeholder={t("الاسم الكامل", "Nom complet")} className="w-full px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]" />
            <input required value={editingCust.phone} onChange={(e) => setEditingCust({ ...editingCust, phone: e.target.value })} placeholder={t("الهاتف", "Téléphone")} className="w-full px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono" />
            <input value={editingCust.wilaya} onChange={(e) => setEditingCust({ ...editingCust, wilaya: e.target.value })} placeholder={t("الولاية", "Wilaya")} className="w-full px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]" />
            <textarea rows={3} value={editingCust.measurements} onChange={(e) => setEditingCust({ ...editingCust, measurements: e.target.value })} placeholder={t("القياسات...", "Mesures...")} className="w-full px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]" />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditingCust(null)} className="px-4 py-2 rounded-xl border border-[var(--v14-border)]">{t("إلغاء", "Annuler")}</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#64283E] text-[#F4EEE7] font-semibold">{t("حفظ التعديلات", "Enregistrer")}</button>
            </div>
          </form>
        </div>
      )}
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
        <div className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)]">
          <div className="text-xs text-[var(--v14-ink-muted)]">{t("التحصيلات النقدية", "Encaissements")}</div>
          <div className="text-xl font-mono font-bold tabular-nums mt-1" style={{ color: "var(--v14-positive)" }}>
            {formatDZD(kpis.totalCollected, lang)}
          </div>
        </div>
        <div className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)]">
          <div className="text-xs text-[var(--v14-ink-muted)]">{t("إجمالي المصاريف", "Total Charges")}</div>
          <div className="text-xl font-mono font-bold tabular-nums mt-1" style={{ color: "var(--v14-alert)" }}>
            {formatDZD(kpis.totalExpenses, lang)}
          </div>
        </div>
        <div className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)]">
          <div className="text-xs text-[var(--v14-ink-muted)]">{t("الصافي", "Solde Net")}</div>
          <div className="text-xl font-mono font-bold tabular-nums mt-1 text-[var(--accent)]">
            {formatDZD(kpis.netProfit, lang)}
          </div>
        </div>
      </div>

      <form onSubmit={handleAdd} className="p-4 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <input required placeholder={t("بيان المصروف *", "Libellé charge *")} value={labelAr} onChange={(e) => setLabelAr(e.target.value)} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]" />
        <input placeholder={t("الفئة", "Catégorie")} value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]" />
        <input type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="px-3 py-2.5 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono tabular-nums" />
        <div className="flex gap-2">
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="px-2 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-[var(--color-text)]">
            <option value="CASH">CASH</option>
            <option value="BANK_TRANSFER">BANK</option>
          </select>
          <button type="submit" className="flex-1 min-h-[40px] py-2 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-bold transition-colors">
            {t("تسجيل", "Ajouter")}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-[var(--v14-border)] text-[var(--v14-ink-muted)]">
            <tr>
              <th className="p-3.5 text-start font-semibold">{t("التاريخ", "Date")}</th>
              <th className="p-3.5 text-start font-semibold">{t("الفئة", "Catégorie")}</th>
              <th className="p-3.5 text-start font-semibold">{t("البيان", "Libellé")}</th>
              <th className="p-3.5 text-start font-semibold">{t("الطريقة", "Mode")}</th>
              <th className="p-3.5 text-end font-semibold">{t("المبلغ", "Montant")}</th>
            </tr>
          </thead>
          <tbody>
            {state.expenses.map((ex: any) => (
              <tr key={ex.id} className="border-t border-[var(--v14-border-subtle)] hover:bg-[var(--v14-pill-bg)]/50 transition-colors">
                <td className="p-3.5 font-mono text-[var(--v14-ink-muted)] tabular-nums">{ex.date}</td>
                <td className="p-3.5">{ex.category}</td>
                <td className="p-3.5 font-semibold text-[var(--color-text)]">{isAr ? ex.labelAr : ex.labelFr}</td>
                <td className="p-3.5 font-mono text-[var(--v14-ink-muted)]">{ex.method}</td>
                <td className="p-3.5 text-end font-mono font-bold tabular-nums" style={{ color: "var(--v14-alert)" }}>
                  {formatDZD(ex.amount, lang)}
                </td>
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

  const modelPricingData = useMemo(
    () =>
      (state.models || [])
        .map((m: any) => ({
          name: (isAr ? m.nameAr : m.nameFr || m.code || "").slice(0, 18),
          retail: Number(m.retailPrice || 0),
          cost: Number(m.laborCost || 0) + Number(m.overheadCost || 0),
        }))
        .sort((a: { retail: number }, b: { retail: number }) => b.retail - a.retail)
        .slice(0, 8),
    [state.models, isAr]
  );

  const expenseBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of state.expenses || []) {
      const cat = ex.category || t("أخرى", "Autre");
      map.set(cat, (map.get(cat) || 0) + Number(ex.amount || 0));
    }
    return Array.from(map.entries())
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value], idx) => ({
        name,
        value,
        color: WINE_CHART_PALETTE[idx % WINE_CHART_PALETTE.length],
      }));
  }, [state.expenses, t]);

  const totalExpCat = expenseBreakdown.reduce((s, e) => s + e.value, 0);

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: "var(--v14-card)",
    border: "1px solid var(--v14-border)",
    borderRadius: "12px",
    boxShadow: "var(--v14-shadow)",
    color: "var(--v14-ink)",
    fontSize: "12px",
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Retail vs Labor+Overhead Cost Chart */}
        <div className="xl:col-span-7 p-5 sm:p-6 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[var(--color-text)]">
              {t("مقارنة أسعار بيع الموديلات والتكلفة المباشرة", "Prix de vente vs coût direct des modèles")}
            </h2>
            <p className="text-xs text-[var(--v14-ink-muted)] mt-0.5">
              {t("أعلى 8 موديلات حسب سعر البيع بالتجزئة", "Top 8 modèles par prix de vente")}
            </p>
          </div>
          {modelPricingData.length === 0 ? (
            <div className="h-[240px] rounded-xl border border-dashed border-[var(--v14-border)] flex flex-col items-center justify-center gap-2 text-xs text-[var(--v14-ink-muted)]">
              <LucideIcon name="Shirt" size={22} className="opacity-45" />
              <span>{t("لا توجد موديلات مسجّلة بعد.", "Aucun modèle enregistré.")}</span>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={modelPricingData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--v14-border-subtle)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--v14-ink-muted)" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--v14-ink-muted)" }} axisLine={false} tickLine={false} width={56} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, name: string) => [
                      formatDZD(Number(val), lang),
                      name === "retail" ? t("سعر البيع", "Prix vente") : t("يد عاملة ومصاريف", "Main d'œuvre & frais"),
                    ]}
                  />
                  <Bar dataKey="retail" fill="#64283E" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="cost" fill="#E4D0AE" radius={[6, 6, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Expense Breakdown Donut */}
        <div className="xl:col-span-5 p-5 sm:p-6 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[var(--color-text)]">
              {t("توزيع المصاريف حسب الفئة", "Répartition des charges")}
            </h2>
            <p className="text-xs text-[var(--v14-ink-muted)] mt-0.5">
              {t("أين تذهب تكاليف تشغيل الدار", "Postes principaux d'exploitation")}
            </p>
          </div>
          {expenseBreakdown.length === 0 ? (
            <div className="h-[240px] rounded-xl border border-dashed border-[var(--v14-border)] flex flex-col items-center justify-center gap-2 text-xs text-[var(--v14-ink-muted)]">
              <LucideIcon name="ChartPie" size={22} className="opacity-45" />
              <span>{t("لا توجد مصاريف مسجّلة بعد.", "Aucune charge enregistrée.")}</span>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="relative h-[175px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={expenseBreakdown} dataKey="value" nameKey="name" innerRadius={50} outerRadius={74} paddingAngle={3} strokeWidth={0}>
                      {expenseBreakdown.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(val: number) => formatDZD(Number(val), lang)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xs font-mono font-bold tabular-nums">{expenseBreakdown.length}</span>
                  <span className="text-[10px] text-[var(--v14-ink-muted)]">{t("فئات", "catég.")}</span>
                </div>
              </div>
              <div className="space-y-2 text-xs">
                {expenseBreakdown.map((item) => {
                  const pct = totalExpCat > 0 ? Math.round((item.value / totalExpCat) * 100) : 0;
                  return (
                    <div key={item.name} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="truncate text-[var(--v14-ink-muted)]">{item.name}</span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums shrink-0">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Financial Summary Card */}
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] space-y-3 text-xs">
        <h2 className="text-sm font-bold text-[var(--color-text)]">{t("الملخص المالي والتشغيلي", "Synthèse Financière & Stock")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          <div className="p-4 rounded-xl bg-[var(--v14-pill-bg)] space-y-1">
            <span className="text-[var(--v14-ink-muted)] block">{t("قيمة المواد الخام بالمخزون", "Valeur stock matières")}</span>
            <strong className="text-sm font-mono tabular-nums text-[var(--color-text)]">{formatDZD(kpis.rawStockValue, lang)}</strong>
          </div>
          <div className="p-4 rounded-xl bg-[var(--v14-pill-bg)] space-y-1">
            <span className="text-[var(--v14-ink-muted)] block">{t("قيمة المنتجات الجاهزة للبيع", "Valeur produits finis")}</span>
            <strong className="text-sm font-mono tabular-nums text-[var(--color-text)]">{formatDZD(kpis.finishedStockRetailValue, lang)}</strong>
          </div>
          <div className="p-4 rounded-xl space-y-1" style={{ backgroundColor: "var(--v14-warning-soft)" }}>
            <span className="text-[var(--warning)] block">{t("مستحقات غير محصّلة لدى الزبائن", "Créances clients")}</span>
            <strong className="text-sm font-mono tabular-nums" style={{ color: "var(--warning)" }}>
              {formatDZD(Math.max(0, kpis.totalSales - kpis.totalCollected), lang)}
            </strong>
          </div>
          <div className="p-4 rounded-xl space-y-1" style={{ backgroundColor: "var(--v14-alert-soft)" }}>
            <span className="block" style={{ color: "var(--v14-alert)" }}>{t("إجمالي المصاريف التشغيلية", "Charges d'exploitation")}</span>
            <strong className="text-sm font-mono tabular-nums" style={{ color: "var(--v14-alert)" }}>
              {formatDZD(kpis.totalExpenses, lang)}
            </strong>
          </div>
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
      <form onSubmit={handleSave} className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] space-y-4 text-xs">
        <h2 className="text-sm font-bold">{t("بيانات الورشة والفواتير", "Identité de l'Atelier")}</h2>
        <div className="space-y-1">
          <label className="text-[var(--v14-ink-muted)]">{t("اسم الدار / الورشة", "Nom de la Maison")}</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]" />
        </div>
        <div className="space-y-1">
          <label className="text-[var(--v14-ink-muted)]">{t("العنوان", "Adresse")}</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]" />
        </div>
        <div className="space-y-1">
          <label className="text-[var(--v14-ink-muted)]">{t("الرقم الجبائي NIF", "Identifiant Fiscal NIF")}</label>
          <input value={taxId} onChange={(e) => setTaxId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono" />
        </div>
        <button type="submit" className="min-h-[40px] px-4 py-2 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-bold transition-colors">
          {saved ? t("تم الحفظ ✓", "Enregistré ✓") : t("حفظ الإعدادات", "Enregistrer")}
        </button>
      </form>

      <div className="p-5 rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] space-y-4 text-xs">
        <h2 className="text-sm font-bold">{t("اتصال Supabase والمصادقة", "Connexion Supabase & Auth")}</h2>
        <div className="space-y-2">
          <div className="flex justify-between py-1.5 border-b border-[var(--v14-border-subtle)]">
            <span>{t("حالة الاتصال", "Statut Sync")}</span>
            <strong className="font-mono text-[var(--accent)]">{syncStatus}</strong>
          </div>
          <div className="flex justify-between py-1.5 border-b border-[var(--v14-border-subtle)]">
            <span>{t("المستخدم الحالي", "Utilisateur")}</span>
            <strong>{authUser ? `${authUser.fullName} (${authUser.roleCode})` : t("وضع المعاينة المحلي", "Mode Démo Local")}</strong>
          </div>
        </div>
        {authUser ? (
          <button type="button" onClick={onLogout} className="w-full min-h-[42px] rounded-xl border border-[var(--v14-alert)]/40 text-[var(--v14-alert)] font-bold">
            {t("تسجيل الخروج الآمن", "Se déconnecter")}
          </button>
        ) : (
          <button type="button" onClick={onOpenLogin} className="w-full min-h-[42px] rounded-xl bg-[#64283E] text-[#F4EEE7] font-bold">
            {t("تسجيل الدخول بحساب Supabase", "Se connecter avec Supabase")}
          </button>
        )}
      </div>
    </div>
  );
}
