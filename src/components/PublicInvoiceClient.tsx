"use client";

import React, { useState } from "react";
import { LucideIcon } from "@/components/icons/LucideIcons";
import {
  formatInvoiceDate,
  formatInvoiceDesignation,
  formatInvoiceDZD,
} from "@/lib/invoice-format";

export interface PublicInvoiceItem {
  sku: string;
  nameAr: string;
  nameFr: string;
  color: string;
  size: string;
  qty: number;
  unitPrice: number;
  lineDiscount: number;
  lineTotal: number;
}

export interface PublicInvoicePayment {
  paymentNumber: string;
  date: string;
  method: string;
  amount: number;
}

export interface PublicInvoiceData {
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  documentStatus: string;
  paymentStatus: string;
  currency: string;
  notes: string | null;
  subtotal: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  refundedAmount: number;
  remainingBalance: number;
  client: {
    name: string;
    phone: string;
    wilaya: string;
    address: string;
  };
  items: PublicInvoiceItem[];
  payments: PublicInvoicePayment[];
  house: {
    nameAr: string;
    nameFr: string;
    phone: string | null;
    addressAr: string;
    addressFr: string;
    footerAr: string;
    footerFr: string;
  };
}

function getPaymentStatusBadge(status: string, isAr: boolean) {
  const s = String(status || "").trim().toUpperCase();
  if (s === "PAID") {
    return {
      label: isAr ? "مدفوعة بالكامل" : "PAYÉE",
      bg: "#EAF4EE",
      border: "#B7D4C2",
      text: "#2E6F40",
    };
  }
  if (s === "PARTIALLY_PAID" || s === "PARTIAL") {
    return {
      label: isAr ? "مدفوعة جزئياً" : "PARTIELLE",
      bg: "#FEF5E7",
      border: "#E6C792",
      text: "#8A5A10",
    };
  }
  if (s === "PARTIALLY_REFUNDED") {
    return {
      label: isAr ? "مسترجعة جزئياً" : "PART. REMBOURSÉE",
      bg: "#FEF5E7",
      border: "#E6C792",
      text: "#8A5A10",
    };
  }
  if (s === "REFUNDED") {
    return {
      label: isAr ? "مسترجعة" : "REMBOURSÉE",
      bg: "#F3F4F6",
      border: "#D1D5DB",
      text: "#4B5563",
    };
  }
  if (s === "CANCELLED" || s === "CANCELED") {
    return {
      label: isAr ? "ملغاة" : "ANNULÉE",
      bg: "#F3F4F6",
      border: "#D1D5DB",
      text: "#4B5563",
    };
  }
  return {
    label: s === "OVERDUE" ? (isAr ? "متأخرة" : "EN RETARD") : isAr ? "غير مدفوعة" : "IMPAYÉE",
    bg: "#FBECEC",
    border: "#E5B9B9",
    text: "#912F2F",
  };
}

function getMethodLabel(method: string, isAr: boolean): string {
  const m = String(method || "").trim().toUpperCase();
  if (m === "CASH") return isAr ? "نقداً" : "Espèces";
  if (m === "CIB") return "CIB / Edahabia";
  if (m === "BARIDIMOB") return "BaridiMob";
  if (m === "BANK_TRANSFER") return isAr ? "تحويل بنكي" : "Virement bancaire";
  if (m === "CARD") return isAr ? "بطاقة" : "Carte";
  return method || (isAr ? "نقداً" : "Espèces");
}

function buildWhatsappHref(phone: string | null, message: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const normalized = digits.startsWith("0") ? `213${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function fmtMoney(amount: number, currency: string): string {
  return `${formatInvoiceDZD(amount)} ${currency || "DZD"}`;
}

export function PublicInvoiceClient({ invoice }: { invoice: PublicInvoiceData }) {
  const [lang, setLang] = useState<"ar" | "fr">("ar");
  const isAr = lang === "ar";
  const effectiveStatus =
    invoice.documentStatus?.toUpperCase() === "CANCELLED"
      ? "CANCELLED"
      : invoice.paymentStatus;
  const badge = getPaymentStatusBadge(effectiveStatus, isAr);

  const issueFormatted = formatInvoiceDate(invoice.issueDate);
  const dueFormatted = formatInvoiceDate(invoice.dueDate);
  const showDueDate = Boolean(
    invoice.dueDate && dueFormatted !== "—" && dueFormatted !== issueFormatted
  );

  const waHref = buildWhatsappHref(
    invoice.house.phone,
    isAr
      ? `السلام عليكم، بخصوص الفاتورة رقم ${invoice.invoiceNumber} بمبلغ ${fmtMoney(invoice.totalAmount, invoice.currency)}`
      : `Bonjour, concernant la facture N° ${invoice.invoiceNumber} d'un montant de ${fmtMoney(invoice.totalAmount, invoice.currency)}`
  );

  const totalUnits = invoice.items.reduce((sum, it) => sum + Number(it.qty || 0), 0);

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="min-h-screen bg-[#FAF7F2] text-[#1A1A1A]">
      {/* Luxury Header */}
      <header className="no-print bg-[#1A1A1A] text-[#FFFFFF] border-b-2 border-[#C5A059]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/images/afaf-logo-gold.png"
              alt="AF"
              className="h-9 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <div
                className="text-base sm:text-lg font-bold tracking-[0.08em] uppercase truncate"
                style={{ fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, serif' }}
              >
                AFAF EL ASSLI
              </div>
              <div className="text-[11px] text-[#E4D0AE] truncate">
                {isAr ? invoice.house.nameAr : invoice.house.nameFr}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              aria-label={isAr ? "طباعة الفاتورة" : "Imprimer la facture"}
              className="min-h-[38px] px-3 rounded-xl border border-[#C5A059]/60 text-[#FAF7F0] hover:bg-white/10 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <LucideIcon name="Printer" size={14} />
              <span className="hidden sm:inline">{isAr ? "طباعة" : "Imprimer"}</span>
            </button>
            <button
              type="button"
              onClick={() => setLang(isAr ? "fr" : "ar")}
              className="min-h-[38px] px-3 rounded-xl bg-[#C5A059] text-[#1A1A1A] hover:bg-[#b5914b] text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <LucideIcon name="Languages" size={14} />
              <span>{isAr ? "FR" : "عربي"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-5">
        {/* Verification Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF4EE] border border-[#B7D4C2] text-[#2E6F40] font-semibold">
            <LucideIcon name="ShieldCheck" size={14} />
            <span>{isAr ? "فاتورة إلكترونية موثّقة" : "Facture électronique vérifiée"}</span>
          </div>
          <span className="text-[#6B5A56] font-mono">
            {isAr ? `${invoice.items.length} أصناف • ${totalUnits} قطع` : `${invoice.items.length} ligne(s) • ${totalUnits} pièce(s)`}
          </span>
        </div>

        {/* Invoice Sheet Card */}
        <article className="bg-[#FFFFFF] rounded-2xl border border-[#E2E2E2] shadow-sm overflow-hidden">
          {/* Paper Header */}
          <div className="px-5 sm:px-7 pt-6 pb-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div aria-hidden="true" />
              <div
                className="text-lg sm:text-2xl font-bold tracking-[0.08em] uppercase text-[#1A1A1A] whitespace-nowrap text-center"
                style={{ fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, serif' }}
              >
                AFAF EL ASSLI
              </div>
              <div className="flex justify-end">
                <img
                  src="/images/afaf-logo-gold.png"
                  alt="AF"
                  className="h-9 sm:h-11 w-auto object-contain"
                />
              </div>
            </div>
            <div className="h-px w-full bg-[#C5A059] mt-3" />
          </div>

          <div className="px-5 sm:px-7 pb-7 space-y-5">
            {/* Metadata & Client Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-stretch text-xs sm:text-sm">
              <div className="rounded-xl border border-[#E2E2E2] p-4 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <div className="font-bold text-[#1A1A1A]" dir="ltr" style={{ textAlign: isAr ? "right" : "left" }}>
                    <span className="text-[#6B5A56] font-normal">
                      {isAr ? "رقم الفاتورة : " : "N° Facture : "}
                    </span>
                    <span className="font-mono font-bold">{invoice.invoiceNumber}</span>
                  </div>
                  <div className="text-[#1A1A1A]">
                    <span className="text-[#6B5A56]">{isAr ? "تاريخ الإصدار : " : "Date : "}</span>
                    <span className="font-mono tabular-nums">{issueFormatted}</span>
                  </div>
                  {showDueDate && (
                    <div className="text-[#1A1A1A]">
                      <span className="text-[#6B5A56]">{isAr ? "تاريخ الاستحقاق : " : "Échéance : "}</span>
                      <span className="font-mono tabular-nums">{dueFormatted}</span>
                    </div>
                  )}
                </div>
                <div>
                  <span
                    className="inline-block px-3 py-1 rounded-full text-[11px] font-bold tracking-wide"
                    style={{
                      backgroundColor: badge.bg,
                      border: `1px solid ${badge.border}`,
                      color: badge.text,
                    }}
                  >
                    {badge.label}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E2E2] p-4 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C5A059] mb-1">
                  {isAr ? "بيانات الزبونة" : "Cliente"}
                </div>
                <div className="font-semibold text-[#1A1A1A]">
                  {invoice.client.name || (isAr ? "زبونة الدار" : "Cliente Atelier")}
                </div>
                {invoice.client.phone && (
                  <div className="text-[#4B4540]">
                    <span className="text-[#6B5A56]">{isAr ? "الهاتف : " : "Tél : "}</span>
                    <a
                      href={`tel:${invoice.client.phone.replace(/\s+/g, "")}`}
                      dir="ltr"
                      className="font-mono tabular-nums underline-offset-2 hover:underline"
                    >
                      {invoice.client.phone}
                    </a>
                  </div>
                )}
                {invoice.client.wilaya && (
                  <div className="text-[#4B4540]">
                    <span className="text-[#6B5A56]">{isAr ? "الولاية : " : "Wilaya : "}</span>
                    {invoice.client.wilaya}
                  </div>
                )}
                {invoice.client.address && (
                  <div className="text-[#4B4540]">
                    <span className="text-[#6B5A56]">{isAr ? "العنوان : " : "Adresse : "}</span>
                    {invoice.client.address}
                  </div>
                )}
              </div>
            </div>

            {/* Line Items — Mobile Cards */}
            <div className="space-y-2.5 sm:hidden">
              <div className="bg-[#1A1A1A] text-[#FFFFFF] border-b-2 border-[#C5A059] px-3.5 py-2.5 rounded-t-xl text-xs font-bold">
                {isAr ? "تفاصيل المنتجات" : "Articles"}
              </div>
              {invoice.items.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#6B5A56] border border-[#EAEAEA] rounded-xl">
                  {isAr ? "لا توجد منتجات في هذه الفاتورة" : "Aucun article"}
                </div>
              ) : (
                invoice.items.map((item, idx) => {
                  const title = formatInvoiceDesignation({
                    name: isAr ? item.nameAr || item.nameFr : item.nameFr || item.nameAr,
                    color: item.color,
                    size: item.size,
                  });
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#EAEAEA] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[#1A1A1A] leading-snug">
                            <span className="text-[#6B5A56] font-mono me-1.5">#{idx + 1}</span>
                            {title}
                          </div>
                          {item.sku && (
                            <div className="text-[10px] font-mono text-[#6B5A56] mt-0.5">{item.sku}</div>
                          )}
                        </div>
                        <span dir="ltr" className="px-2 py-0.5 rounded-full bg-[#FAF7F0] border border-[#E5DFD0] font-mono font-bold shrink-0">
                          ×{item.qty}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0ECE4] text-[11px] tabular-nums">
                        <span className="text-[#6B5A56]">
                          {isAr ? "سعر الوحدة: " : "P.U: "}
                          <span dir="ltr" className="font-mono whitespace-nowrap">
                            {fmtMoney(item.unitPrice, invoice.currency)}
                          </span>
                        </span>
                        <span dir="ltr" className="font-mono font-bold text-[#1A1A1A] whitespace-nowrap">
                          {fmtMoney(item.lineTotal, invoice.currency)}
                        </span>
                      </div>
                      {item.lineDiscount > 0 && (
                        <div className="text-[11px] text-[#912F2F]">
                          {isAr ? "تخفيض الصنف: " : "Remise ligne: "}
                          <span dir="ltr" className="font-mono whitespace-nowrap">
                            -{fmtMoney(item.lineDiscount, invoice.currency)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Line Items — Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full border-collapse text-xs sm:text-sm tabular-nums">
                <thead>
                  <tr className="bg-[#1A1A1A] text-[#FFFFFF]">
                    <th className="p-3 text-center font-bold border-b-2 border-[#C5A059] w-[8%]">N°</th>
                    <th className="p-3 text-start font-bold border-b-2 border-[#C5A059] w-[46%]">
                      {isAr ? "المنتج • اللون • المقاس" : "Désignation (Modèle • Couleur • Taille)"}
                    </th>
                    <th className="p-3 text-center font-bold border-b-2 border-[#C5A059] w-[10%]">
                      {isAr ? "الكمية" : "Qté"}
                    </th>
                    <th className="p-3 text-end font-bold border-b-2 border-[#C5A059] w-[18%] whitespace-nowrap">
                      {isAr ? "السعر" : "P.U (DZD)"}
                    </th>
                    <th className="p-3 text-end font-bold border-b-2 border-[#C5A059] w-[18%] whitespace-nowrap">
                      {isAr ? "الإجمالي" : "Total (DZD)"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.length === 0 ? (
                    <tr className="border-b border-[#EAEAEA]">
                      <td colSpan={5} className="p-4 text-center text-[#6B5A56]">
                        {isAr ? "لا توجد منتجات" : "Aucun article"}
                      </td>
                    </tr>
                  ) : (
                    invoice.items.map((item, idx) => {
                      const title = formatInvoiceDesignation({
                        name: isAr ? item.nameAr || item.nameFr : item.nameFr || item.nameAr,
                        color: item.color,
                        size: item.size,
                      });
                      return (
                        <tr key={idx} className="border-b border-[#EAEAEA]">
                          <td className="p-3 text-center font-mono text-[#6B5A56]">{idx + 1}</td>
                          <td className="p-3">
                            <div className="font-medium text-[#1A1A1A]">{title}</div>
                            {item.sku && (
                              <div className="text-[11px] font-mono text-[#6B5A56] mt-0.5">{item.sku}</div>
                            )}
                            {item.lineDiscount > 0 && (
                              <div className="text-[11px] text-[#912F2F] font-mono mt-0.5">
                                {isAr ? "تخفيض: " : "Remise: "}-{fmtMoney(item.lineDiscount, invoice.currency)}
                              </div>
                            )}
                          </td>
                          <td className="p-3 text-center font-mono">{item.qty}</td>
                          <td className="p-3 text-end font-mono whitespace-nowrap">
                            {formatInvoiceDZD(item.unitPrice)}
                          </td>
                          <td className="p-3 text-end font-mono font-semibold whitespace-nowrap">
                            {formatInvoiceDZD(item.lineTotal)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Totals Summary */}
            <div className="rounded-xl bg-[#FAF7F0] border-t-2 border-[#C5A059] border-b border-[#E5DFD0] p-4 space-y-2 text-xs sm:text-sm tabular-nums">
              {(invoice.discountAmount > 0 || invoice.taxAmount > 0) && (
                <>
                  <div className="flex justify-between gap-2 text-[#4B4540]">
                    <span>{isAr ? "المجموع الفرعي" : "Sous-total"}</span>
                    <span dir="ltr" className="font-mono whitespace-nowrap">{fmtMoney(invoice.subtotal, invoice.currency)}</span>
                  </div>
                  {invoice.discountAmount > 0 && (
                    <div className="flex justify-between gap-2 text-[#912F2F]">
                      <span>{isAr ? "التخفيض" : "Remise"}</span>
                      <span dir="ltr" className="font-mono whitespace-nowrap">-{fmtMoney(invoice.discountAmount, invoice.currency)}</span>
                    </div>
                  )}
                  {invoice.taxAmount > 0 && (
                    <div className="flex justify-between gap-2 text-[#4B4540]">
                      <span>{isAr ? `الضريبة (${invoice.taxPercent}%)` : `TVA (${invoice.taxPercent}%)`}</span>
                      <span dir="ltr" className="font-mono whitespace-nowrap">{fmtMoney(invoice.taxAmount, invoice.currency)}</span>
                    </div>
                  )}
                  <div className="h-px bg-[#E5DFD0]" />
                </>
              )}
              <div className="flex justify-between items-baseline gap-2 text-base font-bold text-[#1A1A1A]">
                <span>{isAr ? "الإجمالي النهائي" : "Total"}</span>
                <span dir="ltr" className="font-mono whitespace-nowrap">{fmtMoney(invoice.totalAmount, invoice.currency)}</span>
              </div>
              <div className="flex justify-between gap-2 text-[#2E6F40] pt-1 border-t border-[#E5DFD0]">
                <span>{isAr ? "المبلغ المدفوع" : "Montant payé"}</span>
                <span dir="ltr" className="font-mono font-semibold whitespace-nowrap">{fmtMoney(invoice.paidAmount, invoice.currency)}</span>
              </div>
              {invoice.refundedAmount > 0 && (
                <div className="flex justify-between gap-2 text-[#8A5A10]">
                  <span>{isAr ? "المبلغ المسترجع" : "Montant remboursé"}</span>
                  <span dir="ltr" className="font-mono whitespace-nowrap">-{fmtMoney(invoice.refundedAmount, invoice.currency)}</span>
                </div>
              )}
              <div
                className="flex justify-between gap-2 font-bold"
                style={{ color: invoice.remainingBalance > 0 ? "#912F2F" : "#2E6F40" }}
              >
                <span>{isAr ? "المتبقي للدفع" : "Reste à payer"}</span>
                <span dir="ltr" className="font-mono whitespace-nowrap">{fmtMoney(invoice.remainingBalance, invoice.currency)}</span>
              </div>
            </div>

            {/* Recorded Payments */}
            {invoice.payments.length > 0 && (
              <div className="rounded-xl border border-[#E2E2E2] p-4 space-y-2.5 text-xs">
                <div className="font-bold text-[#1A1A1A] flex items-center gap-1.5">
                  <LucideIcon name="Wallet" size={14} />
                  <span>{isAr ? "سجل المدفوعات" : "Historique des paiements"}</span>
                </div>
                <div className="divide-y divide-[#F0ECE4]">
                  {invoice.payments.map((p, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-medium text-[#1A1A1A] truncate">{getMethodLabel(p.method, isAr)}</div>
                        <div dir="ltr" className="text-[11px] font-mono text-[#6B5A56]" style={{ textAlign: isAr ? "right" : "left" }}>
                          {formatInvoiceDate(p.date)}{p.paymentNumber ? ` • ${p.paymentNumber}` : ""}
                        </div>
                      </div>
                      <span dir="ltr" className="font-mono font-bold text-[#2E6F40] tabular-nums whitespace-nowrap shrink-0">
                        +{fmtMoney(p.amount, invoice.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Notes */}
            {invoice.notes && (
              <div className="rounded-xl border border-dashed border-[#C5A059] bg-[#FAF7F2] px-4 py-3 text-xs text-[#382B29]">
                <strong className="me-1.5">{isAr ? "ملاحظات:" : "Notes :"}</strong>
                {invoice.notes}
              </div>
            )}

            {/* House Footer */}
            <footer className="pt-4 border-t border-[#E8E8E8] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#6B5A56]">
              <div className="space-y-0.5">
                <div className="font-medium text-[#382B29]">
                  {isAr ? invoice.house.footerAr : invoice.house.footerFr}
                </div>
                <div>{isAr ? invoice.house.addressAr : invoice.house.addressFr}</div>
              </div>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="no-print min-h-[40px] px-4 rounded-xl bg-[#1A1A1A] hover:bg-[#333333] text-[#FAF7F0] font-semibold inline-flex items-center justify-center gap-2 transition-colors shrink-0"
                >
                  <LucideIcon name="MessageCircle" size={15} />
                  <span>{isAr ? "تواصل عبر واتساب" : "Contacter sur WhatsApp"}</span>
                </a>
              )}
            </footer>
          </div>
        </article>
      </main>
    </div>
  );
}
