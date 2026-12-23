"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
import { AtelierModal } from "@/components/ui/AtelierModal";
import { getPaymentMethodLabel, InvoiceBuilderModal } from "@/components/ui/InvoiceBuilderModal";
import {
  InvoiceA4Template,
  type InvoiceA4Data,
} from "@/components/invoices/InvoiceA4Template";
import { openPrintableInvoice } from "@/lib/catalog";
import { formatInvoiceDate } from "@/lib/invoice-format";
import { downloadInvoiceA4Pdf } from "@/lib/invoice-pdf";
import { buildPublicProductUrl, generateQrDataUrl } from "@/lib/qr";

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

const A4_PX_WIDTH = 794; // 210mm at 96dpi
const A4_PX_MIN_HEIGHT = 1123; // 297mm at 96dpi

function ScaledA4Preview({ data }: { data: InvoiceA4Data }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(A4_PX_MIN_HEIGHT);

  useEffect(() => {
    const update = () => {
      const containerW = wrapRef.current?.clientWidth || A4_PX_WIDTH;
      setScale(Math.min(1, containerW / A4_PX_WIDTH));
      const measuredH = sheetRef.current?.offsetHeight || A4_PX_MIN_HEIGHT;
      setSheetHeight(Math.max(A4_PX_MIN_HEIGHT, measuredH));
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const ro = new ResizeObserver(update);
    if (wrapRef.current) ro.observe(wrapRef.current);
    if (sheetRef.current) ro.observe(sheetRef.current);
    return () => ro.disconnect();
  }, [data]);

  return (
    <div
      ref={wrapRef}
      dir="ltr"
      className="w-full overflow-hidden rounded-xl border border-[#E2E2E2] bg-[#F3F3F1] flex justify-center py-2 sm:py-4"
    >
      <div
        style={{
          width: `${Math.round(A4_PX_WIDTH * scale)}px`,
          height: `${Math.round(sheetHeight * scale)}px`,
          position: "relative",
          flexShrink: 0,
        }}
      >
        <div
          ref={sheetRef}
          className="shadow-md"
          style={{
            width: `${A4_PX_WIDTH}px`,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          <InvoiceA4Template data={data} />
        </div>
      </div>
    </div>
  );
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
  onCreateSale,
  onAddCustomer,
}: CommercialSharedProps & {
  previewInvoiceId: string | null;
  setPreviewInvoiceId: (id: string | null) => void;
  printFormat: "a4" | "thermal";
  setPrintFormat: (fmt: "a4" | "thermal") => void;
  onCancelSale?: (saleId: string) => Promise<{ ok: boolean } | void>;
  onUpdateSaleNotes?: (saleId: string, notes: string) => Promise<{ ok: boolean } | void>;
  onCreateSale?: (payload: any) => Promise<{ ok: boolean; data?: any } | void>;
  onAddCustomer?: (cust: { name: string; city: string; phone: string }) => Promise<{ ok: boolean; data?: any } | void>;
}) {
  const isAr = lang === "ar";
  const previewInv = state.invoices.find((i: any) => i.id === previewInvoiceId);
  const [editNoteTarget, setEditNoteTarget] = useState<{ saleId: string; code: string } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [searchInv, setSearchInv] = useState("");
  const [mounted, setMounted] = useState(false);
  const [previewQrDataUrl, setPreviewQrDataUrl] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const getCustomerDisplay = (custId: string) => {
    const found = (state.customers || []).find((c: any) => c.id === custId);
    if (found) return found;
    return null;
  };

  const resolveModelCodeForItem = (it: any): string => {
    if (!it) return "";
    const fp = (state.finishedProducts || []).find((x: any) => x.id === it.variantId || x.code === it.code);
    if (fp?.modelCode) return fp.modelCode;
    const mod = (state.models || []).find((m: any) => m.id === fp?.modelId);
    return mod?.code || it.code || "";
  };

  const filteredInvoices = useMemo(() => {
    const q = searchInv.trim().toLowerCase();
    if (!q) return state.invoices || [];
    return (state.invoices || []).filter((inv: any) => {
      const cust = getCustomerDisplay(inv.customerId);
      return (
        String(inv.invoiceNumber || inv.id || "").toLowerCase().includes(q) ||
        String(cust?.name || "").toLowerCase().includes(q) ||
        String(cust?.phone || "").toLowerCase().includes(q) ||
        (inv.items || []).some(
          (it: any) =>
            String(it.nameAr || "").toLowerCase().includes(q) ||
            String(it.nameFr || "").toLowerCase().includes(q) ||
            String(it.code || "").toLowerCase().includes(q)
        )
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.invoices, state.customers, searchInv]);

  const previewCustomer = previewInv ? getCustomerDisplay(previewInv.customerId) : null;
  const previewQrCode = previewInv
    ? resolveModelCodeForItem(previewInv.items?.[0]) || previewInv.invoiceNumber || previewInv.id
    : "";
  const previewQrPath =
    previewInv && typeof previewInv.qrVerifyPath === "string" ? previewInv.qrVerifyPath : "";
  const previewQrPayload = previewQrPath
    ? typeof window !== "undefined"
      ? `${window.location.origin}${previewQrPath}`
      : previewQrPath
    : previewQrCode
      ? buildPublicProductUrl(previewQrCode)
      : "";

  useEffect(() => {
    let active = true;
    setPdfError(null);
    if (!previewInv || !previewQrPayload) {
      setPreviewQrDataUrl(null);
      return;
    }
    generateQrDataUrl(previewQrPayload, {
      size: 320,
      darkColor: "#000000",
      lightColor: "#FFFFFF",
      margin: 0,
    })
      .then((url) => {
        if (active) setPreviewQrDataUrl(url);
      })
      .catch(() => {
        if (active) setPreviewQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [previewInv, previewQrPayload]);

  useEffect(() => {
    if (!previewInv || printFormat !== "a4") {
      if (typeof document !== "undefined") {
        delete document.body.dataset.invoicePrint;
      }
      return;
    }
    document.body.dataset.invoicePrint = "a4";
    return () => {
      delete document.body.dataset.invoicePrint;
    };
  }, [previewInv, printFormat]);

  const previewA4Data: InvoiceA4Data | null = previewInv
    ? {
        invoiceNumber: previewInv.invoiceNumber || previewInv.id,
        date: previewInv.date || "",
        status: previewInv.status || "UNPAID",
        clientName: previewCustomer?.name || "Cliente Atelier",
        clientPhone: previewCustomer?.phone || "",
        clientWilaya:
          previewCustomer?.wilaya || (!previewCustomer?.address ? previewCustomer?.city || "" : ""),
        clientAddress: previewCustomer?.address || "",
        items: (previewInv.items || []).map((it: any) => ({
          name: it.nameFr || it.nameAr || "Article Couture",
          color: it.color || "",
          size: it.size || "",
          qty: Number(it.qty || 1),
          unitPrice: Number(it.unitPrice || 0),
          lineDiscount: Math.max(0, Number(it.lineDiscount || 0)),
        })),
        discount: Number(previewInv.discount || 0),
        total: Number(previewInv.total || 0),
        qrDataUrl: previewQrDataUrl,
      }
    : null;

  const handlePrintThermalInvoice = async (inv: any) => {
    const cust = getCustomerDisplay(inv.customerId);
    const pill = getStatusPill(inv.status, t);
    const firstModelCode = resolveModelCodeForItem(inv.items?.[0]) || inv.invoiceNumber || inv.id;
    const thermalQrTarget =
      typeof inv.qrVerifyPath === "string" && inv.qrVerifyPath
        ? `${window.location.origin}${inv.qrVerifyPath}`
        : buildPublicProductUrl(firstModelCode);
    const qrDataUrl = await generateQrDataUrl(thermalQrTarget, {
      size: 240,
      darkColor: "#000000",
      lightColor: "#FFFFFF",
      margin: 1,
    });
    const remaining = Math.max(0, Number(inv.total || 0) - Number(inv.paid || 0));

    openPrintableInvoice({
      format: "thermal",
      lang,
      logoUrl: state.workshop.logoUrl || "/assets/logo_af_crest.webp",
      houseNameAr: state.workshop.nameAr || state.workshop.name || "دار عفاف الأصلي للأزياء الراقية",
      houseNameFr: state.workshop.nameFr || "Maison AFAF EL ASLI",
      address: isAr ? state.workshop.addressAr || state.workshop.address : state.workshop.addressFr || state.workshop.address,
      phone: state.workshop.phone || "",
      taxIds: {
        nif: state.workshop.taxIdNif || state.workshop.taxId || "",
        nis: state.workshop.taxIdNis || "",
        rc: state.workshop.rcNumber || "",
        ai: state.workshop.taxIdAi || "",
      },
      invoiceNumber: inv.invoiceNumber || inv.id,
      issueDate: inv.date || "",
      dueDate: inv.dueDate || "",
      statusLabel: pill.label,
      paymentMethodLabel: getPaymentMethodLabel(inv.method, isAr),
      customerName: cust?.name || t("زبونة عابرة (بدون ملف)", "Cliente de passage"),
      customerPhone: cust?.phone || "",
      customerCity: cust?.city || "",
      items: (inv.items || []).map((it: any) => {
        const lineDisc = Math.max(0, Number(it.lineDiscount || 0));
        const lineTotal = Math.max(0, Number(it.unitPrice || 0) * Number(it.qty || 1) - lineDisc);
        return {
          name: isAr ? it.nameAr : it.nameFr,
          sku: it.code || "",
          color: it.color || "",
          size: it.size || "",
          qty: Number(it.qty || 1),
          unitPrice: formatDZD(Number(it.unitPrice || 0), lang),
          lineDiscount: lineDisc > 0 ? formatDZD(lineDisc, lang) : undefined,
          lineTotal: formatDZD(lineTotal, lang),
        };
      }),
      subtotal: formatDZD(Number(inv.subtotal || inv.total || 0), lang),
      discount: Number(inv.discount || 0) > 0 ? formatDZD(Number(inv.discount || 0), lang) : undefined,
      total: formatDZD(Number(inv.total || 0), lang),
      paid: formatDZD(Number(inv.paid || 0), lang),
      remaining: formatDZD(remaining, lang),
      notes: inv.notes || undefined,
      footer: isAr ? state.workshop.invoiceFooterAr : state.workshop.invoiceFooterFr,
      qrDataUrl,
    });
  };

  const handlePrintInvoice = async (inv: any) => {
    if (printFormat === "thermal") {
      await handlePrintThermalInvoice(inv);
      return;
    }
    setPdfError(null);
    if (!previewQrDataUrl && previewQrPayload) {
      try {
        const url = await generateQrDataUrl(previewQrPayload, {
          size: 320,
          darkColor: "#000000",
          lightColor: "#FFFFFF",
          margin: 0,
        });
        setPreviewQrDataUrl(url);
      } catch {
        // Proceed printing without QR if browser canvas fails
      }
    }
    document.body.dataset.invoicePrint = "a4";
    requestAnimationFrame(() => {
      setTimeout(() => window.print(), 60);
    });
  };

  const handleDownloadA4Pdf = async () => {
    if (!previewA4Data || pdfBusy) return;
    setPdfBusy(true);
    setPdfError(null);
    try {
      await downloadInvoiceA4Pdf(previewA4Data, { qrPayload: previewQrPayload });
    } catch (err) {
      console.error("Failed to generate A4 PDF:", err);
      setPdfError(
        t(
          "تعذر إنشاء ملف PDF. يرجى المحاولة مرة أخرى أو استخدام زر الطباعة.",
          "Échec de la génération du PDF. Réessayez ou utilisez Imprimer."
        )
      );
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] p-4 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <LucideIcon
            name="Search"
            size={14}
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 text-[var(--v14-ink-muted)]"
          />
          <input
            type="search"
            value={searchInv}
            onChange={(e) => setSearchInv(e.target.value)}
            placeholder={t("بحث برقم الفاتورة، الزبونة أو SKU...", "Rechercher facture, cliente, SKU...")}
            className="w-full min-h-[40px] ps-9 pe-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)]"
          />
        </div>
        {onCreateSale && (
          <button
            type="button"
            onClick={() => setBuilderOpen(true)}
            className="min-h-[40px] px-4 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-bold flex items-center gap-1.5 transition-colors"
          >
            <LucideIcon name="Plus" size={15} />
            <span>{t("إنشاء فاتورة جديدة", "Nouvelle facture")}</span>
          </button>
        )}
      </div>

      {/* Empty State */}
      {filteredInvoices.length === 0 ? (
        <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] p-10 text-center text-xs text-[var(--v14-ink-muted)] space-y-3">
          <LucideIcon name="FileText" size={28} className="mx-auto opacity-45" />
          <p>{t("لا توجد فواتير مطابقة حالياً.", "Aucune facture enregistrée.")}</p>
          {onCreateSale && (
            <button
              type="button"
              onClick={() => setBuilderOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#64283E] text-[#F4EEE7] font-semibold"
            >
              <LucideIcon name="Plus" size={14} />
              <span>{t("إنشاء أول فاتورة", "Créer une facture")}</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {filteredInvoices.map((inv: any) => {
              const cust = getCustomerDisplay(inv.customerId);
              const pill = getStatusPill(inv.status, t);
              return (
                <div
                  key={inv.id}
                  className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-[var(--accent)] truncate">{inv.invoiceNumber || inv.id}</div>
                      <div className="font-semibold text-[var(--color-text)] truncate mt-0.5">
                        {cust?.name || t("زبونة عابرة", "Cliente de passage")}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--v14-ink-muted)] mt-0.5">{inv.date}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0" style={pill.style}>
                      {pill.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--v14-border-subtle)] pt-2.5 font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] text-[var(--v14-ink-muted)]">{t("الإجمالي", "Total")}</div>
                      <div className="font-bold text-sm">{formatDZD(inv.total, lang)}</div>
                    </div>
                    <div className="text-end">
                      <div className="text-[10px] text-[var(--v14-ink-muted)]">{t("المدفوع", "Payé")}</div>
                      <div>{formatDZD(inv.paid, lang)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewInvoiceId(inv.id)}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#E4D0AE] text-[#382B29] font-semibold flex items-center justify-center gap-1.5"
                    >
                      <LucideIcon name="Printer" size={14} />
                      <span>{t("معاينة وطباعة", "Aperçu / Imprimer")}</span>
                    </button>
                    {onUpdateSaleNotes && inv.saleId && inv.status !== "CANCELLED" && (
                      <button
                        type="button"
                        aria-label={t("تعديل ملاحظات الفاتورة", "Modifier notes")}
                        onClick={() => {
                          setNoteText(inv.notes || "");
                          setEditNoteTarget({ saleId: inv.saleId, code: inv.invoiceNumber || inv.id });
                        }}
                        className="min-w-[38px] min-h-[38px] rounded-xl border border-[var(--v14-border)] flex items-center justify-center"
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
                        className="min-w-[38px] min-h-[38px] rounded-xl border border-[var(--v14-alert)]/35 text-[var(--v14-alert)] flex items-center justify-center disabled:opacity-40"
                      >
                        <LucideIcon name="Ban" size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Data Table */}
          <div className="hidden md:block rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--v14-border)] text-[var(--v14-ink-muted)]">
                <tr>
                  <th className="p-3.5 text-start font-semibold">{t("رقم الفاتورة", "Facture")}</th>
                  <th className="p-3.5 text-start font-semibold">{t("الزبونة", "Client")}</th>
                  <th className="p-3.5 text-start font-semibold">{t("التاريخ", "Date")}</th>
                  <th className="p-3.5 text-start font-semibold">{t("الإجمالي", "Total")}</th>
                  <th className="p-3.5 text-start font-semibold">{t("المدفوع", "Payé")}</th>
                  <th className="p-3.5 text-start font-semibold">{t("الحالة", "Statut")}</th>
                  <th className="p-3.5 text-end font-semibold">{t("إجراءات", "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((inv: any) => {
                  const cust = getCustomerDisplay(inv.customerId);
                  const pill = getStatusPill(inv.status, t);
                  return (
                    <tr key={inv.id} className="border-t border-[var(--v14-border-subtle)] hover:bg-[var(--v14-pill-bg)]/50 transition-colors">
                      <td className="p-3.5 font-mono font-semibold text-[var(--accent)] whitespace-nowrap">
                        {inv.invoiceNumber || inv.id}
                      </td>
                      <td className="p-3.5 font-semibold text-[var(--color-text)]">
                        {cust?.name || t("زبونة عابرة", "Cliente de passage")}
                      </td>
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
                            <span>{t("معاينة وطباعة", "Aperçu")}</span>
                          </button>
                          {onUpdateSaleNotes && inv.saleId && inv.status !== "CANCELLED" && (
                            <button
                              type="button"
                              aria-label={t("تعديل ملاحظات الفاتورة", "Modifier notes")}
                              onClick={() => {
                                setNoteText(inv.notes || "");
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
          </div>
        </>
      )}

      {/* Luxury Invoice Preview Modal (Portal-safe, Isolated A4 / 80mm Print) */}
      <AtelierModal
        open={Boolean(previewInv)}
        onClose={() => setPreviewInvoiceId(null)}
        title={previewInv ? `${t("فاتورة بيع", "Facture")} — ${previewInv.invoiceNumber || previewInv.id}` : ""}
        subtitle={
          previewInv
            ? `${formatInvoiceDate(previewInv.date)} • ${getPaymentMethodLabel(previewInv.method, isAr)}`
            : ""
        }
        maxWidthClass={printFormat === "thermal" ? "max-w-sm" : "max-w-4xl"}
      >
        {previewInv && (
          <div dir={isAr ? "rtl" : "ltr"} className="space-y-4">
            {/* Format + PDF / Print Controls */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPrintFormat("a4")}
                  className={`px-3 py-1.5 rounded-xl border font-mono font-semibold ${
                    printFormat === "a4"
                      ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                      : "border-[var(--v14-border)]"
                  }`}
                >
                  A4
                </button>
                <button
                  type="button"
                  onClick={() => setPrintFormat("thermal")}
                  className={`px-3 py-1.5 rounded-xl border font-mono font-semibold ${
                    printFormat === "thermal"
                      ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                      : "border-[var(--v14-border)]"
                  }`}
                >
                  80mm Thermal
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {previewQrPath && (
                  <a
                    href={previewQrPayload}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl border border-[var(--v14-border)] hover:bg-[var(--v14-pill-bg)] font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <LucideIcon name="ExternalLink" size={14} />
                    <span>{t("رابط الفاتورة", "Lien QR")}</span>
                  </a>
                )}
                {printFormat === "a4" && (
                  <button
                    type="button"
                    disabled={pdfBusy}
                    onClick={() => void handleDownloadA4Pdf()}
                    className="min-h-[38px] px-4 rounded-xl border border-[#C5A059] bg-[#FAF7F0] hover:bg-[#F3ECE0] text-[#1A1A1A] font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
                  >
                    <LucideIcon name="Download" size={14} />
                    <span>
                      {pdfBusy
                        ? t("جارٍ إنشاء PDF...", "Génération...")
                        : "Télécharger PDF (A4)"}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handlePrintInvoice(previewInv)}
                  className="min-h-[38px] px-4 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] font-bold flex items-center gap-1.5 transition-colors"
                >
                  <LucideIcon name="Printer" size={14} />
                  <span>
                    {printFormat === "thermal"
                      ? t("طباعة الفاتورة (80mm)", "Imprimer (80mm)")
                      : t("طباعة الفاتورة (A4)", "Imprimer")}
                  </span>
                </button>
              </div>
            </div>

            {pdfError && (
              <div
                role="alert"
                className="no-print rounded-xl border border-[#E5B9B9] bg-[#FBECEC] px-3.5 py-2.5 text-xs text-[#912F2F] font-medium"
              >
                {pdfError}
              </div>
            )}

            {/* Paper Sheet */}
            {printFormat === "a4" && previewA4Data ? (
              <ScaledA4Preview data={previewA4Data} />
            ) : (
              <div className="bg-[#FFFDFB] text-[#382B29] rounded-2xl border border-[#C5B2A7] overflow-hidden mx-auto shadow-md max-w-[300px]">
                {/* Top Luxury Header with Logo & Bilingual House Name (80mm Thermal) */}
                <div className="bg-[#64283E] text-[#F4EEE7] px-5 py-4 border-b-[3px] border-[#B18B56] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-[#4E1F30] border border-[#E4D0AE]/45 p-1.5 flex items-center justify-center shrink-0">
                      <img
                        src={state.workshop.logoUrl || "/assets/logo_af_crest.webp"}
                        alt="Logo"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-base leading-tight text-[#FFFDFB]">
                        {state.workshop.nameAr || state.workshop.name}
                      </div>
                      <div className="font-display text-xs tracking-wider uppercase text-[#E4D0AE] truncate">
                        {state.workshop.nameFr || "Maison AFAF EL ASLI"}
                      </div>
                      {(state.workshop.address || state.workshop.phone) && (
                        <div className="text-[10px] text-[#F4EEE7]/85 mt-0.5 truncate">
                          {[
                            isAr ? state.workshop.addressAr || state.workshop.address : state.workshop.addressFr || state.workshop.address,
                            state.workshop.phone,
                          ]
                            .filter(Boolean)
                            .join(" • ")}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-end font-mono shrink-0">
                    <div className="text-[10px] text-[#E4D0AE] font-semibold">
                      {t("فاتورة بيع — FACTURE", "FACTURE")}
                    </div>
                    <div className="text-sm font-bold text-[#FFFDFB]">{previewInv.invoiceNumber || previewInv.id}</div>
                  </div>
                </div>

                {/* Tax IDs Strip */}
                {(state.workshop.taxIdNif || state.workshop.taxIdNis || state.workshop.rcNumber || state.workshop.taxIdAi) && (
                  <div className="bg-[#F4EEE7] border-b border-[#C5B2A7]/60 px-5 py-1.5 flex flex-wrap justify-center gap-x-4 gap-y-0.5 text-[10px] font-mono text-[#6B5A56]">
                    {(state.workshop.taxIdNif || state.workshop.taxId) && <span>NIF: {state.workshop.taxIdNif || state.workshop.taxId}</span>}
                    {state.workshop.taxIdNis && <span>NIS: {state.workshop.taxIdNis}</span>}
                    {state.workshop.rcNumber && <span>RC: {state.workshop.rcNumber}</span>}
                    {state.workshop.taxIdAi && <span>AI: {state.workshop.taxIdAi}</span>}
                  </div>
                )}

                <div className="p-5 space-y-4 text-xs">
                  {/* Customer & Invoice Metadata */}
                  <div className="grid gap-3 grid-cols-1">
                    <div className="rounded-xl border border-[#C5B2A7]/70 bg-[#F4EEE7]/70 p-3 space-y-0.5">
                      <div className="text-[10px] font-bold text-[#64283E]">{t("بيانات الزبونة", "Cliente")}</div>
                      <div className="font-bold">{previewCustomer?.name || t("زبونة عابرة (بدون ملف)", "Cliente de passage")}</div>
                      {previewCustomer?.phone && <div className="font-mono text-[11px] text-[#6B5A56]" dir="ltr">{previewCustomer.phone}</div>}
                      {previewCustomer?.city && <div className="text-[11px] text-[#6B5A56]">{previewCustomer.city}</div>}
                    </div>
                    <div className="rounded-xl border border-[#C5B2A7]/70 bg-[#F4EEE7]/70 p-3 space-y-0.5">
                      <div className="text-[10px] font-bold text-[#64283E]">{t("تفاصيل الفاتورة", "Détails")}</div>
                      <div>{t("تاريخ الإصدار:", "Émise le :")} <strong className="font-mono">{previewInv.date}</strong></div>
                      {previewInv.dueDate && (
                        <div>{t("الاستحقاق:", "Échéance :")} <span className="font-mono">{previewInv.dueDate}</span></div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span>{getPaymentMethodLabel(previewInv.method, isAr)}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold" style={getStatusPill(previewInv.status, t).style}>
                          {getStatusPill(previewInv.status, t).label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Line Items Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border border-[#C5B2A7]/50 rounded-xl overflow-hidden">
                      <thead className="bg-[#64283E] text-[#F4EEE7]">
                        <tr>
                          <th className="p-2.5 text-start font-semibold">{t("المنتج والمواصفات", "Article")}</th>
                          <th className="p-2.5 text-center font-semibold">{t("الكمية", "Qté")}</th>
                          <th className="p-2.5 text-end font-semibold">{t("الإجمالي", "Total")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(previewInv.items || []).map((it: any, idx: number) => {
                          const lineDisc = Math.max(0, Number(it.lineDiscount || 0));
                          const lineTotal = Math.max(0, Number(it.unitPrice || 0) * Number(it.qty || 1) - lineDisc);
                          return (
                            <tr key={idx} className="border-t border-[#C5B2A7]/35">
                              <td className="p-2.5">
                                <div className="font-bold">{isAr ? it.nameAr : it.nameFr}</div>
                                <div className="text-[10px] font-mono text-[#6B5A56]">
                                  {[it.color, it.size, it.code].filter(Boolean).join(" • ")}
                                </div>
                                {lineDisc > 0 && (
                                  <div className="text-[10px] text-[#991B1B] font-mono">
                                    {t("تخفيض:", "Remise :")} -{formatDZD(lineDisc, lang)}
                                  </div>
                                )}
                              </td>
                              <td className="p-2.5 text-center font-mono tabular-nums">{it.qty}</td>
                              <td className="p-2.5 text-end font-mono font-bold tabular-nums">{formatDZD(lineTotal, lang)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Totals */}
                  <div className="space-y-1 text-xs font-mono tabular-nums w-full">
                    <div className="flex justify-between">
                      <span className="text-[#6B5A56]">{t("المجموع الفرعي:", "Sous-total :")}</span>
                      <span>{formatDZD(previewInv.subtotal || previewInv.total, lang)}</span>
                    </div>
                    {Number(previewInv.discount || 0) > 0 && (
                      <div className="flex justify-between text-[#991B1B]">
                        <span>{t("التخفيض:", "Remise :")}</span>
                        <span>-{formatDZD(previewInv.discount, lang)}</span>
                      </div>
                    )}
                    <div className="flex justify-between bg-[#64283E] text-[#F4EEE7] px-3 py-2 rounded-lg font-bold text-sm">
                      <span>{t("الصافي للدفع:", "Net :")}</span>
                      <span>{formatDZD(previewInv.total, lang)}</span>
                    </div>
                    <div className="flex justify-between pt-0.5">
                      <span className="text-[#6B5A56]">{t("المدفوع:", "Payé :")}</span>
                      <span>{formatDZD(previewInv.paid, lang)}</span>
                    </div>
                    <div className="flex justify-between text-[#991B1B] font-bold">
                      <span>{t("المتبقي:", "Reste :")}</span>
                      <span>{formatDZD(Math.max(0, previewInv.total - previewInv.paid), lang)}</span>
                    </div>
                  </div>

                  {previewInv.notes && (
                    <div className="rounded-xl border border-dashed border-[#B18B56] px-3 py-2 text-[11px] bg-[#FFFDFB]">
                      <strong>{t("ملاحظات:", "Notes :")}</strong> {previewInv.notes}
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#C5B2A7]/45 flex items-center justify-between gap-3">
                    <div className="text-[11px] text-[#6B5A56] text-start">
                      {isAr ? state.workshop.invoiceFooterAr : state.workshop.invoiceFooterFr}
                    </div>
                    {previewQrDataUrl ? (
                      <img
                        src={previewQrDataUrl}
                        alt={`QR ${previewInv.invoiceNumber || previewInv.id}`}
                        style={{ width: "56px", height: "56px", imageRendering: "pixelated" }}
                        className="shrink-0 bg-white p-0.5 rounded border border-[#C5B2A7]/50"
                      />
                    ) : (
                      previewQrCode && <ProductQrThumb code={previewQrCode} size={56} />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </AtelierModal>

      {/* Isolated A4 Print Portal (direct child of body, hidden on screen) */}
      {mounted && previewInv && printFormat === "a4" && previewA4Data &&
        createPortal(
          <div id="invoice-print-root" className="hidden print:block" aria-hidden="true">
            <InvoiceA4Template data={previewA4Data} isPrint />
          </div>,
          document.body
        )}

      {/* Edit Sale Notes Modal */}
      {editNoteTarget && onUpdateSaleNotes && (
        <AtelierModal
          open={Boolean(editNoteTarget)}
          onClose={() => setEditNoteTarget(null)}
          title={t(`تحديث ملاحظات ${editNoteTarget.code}`, `Notes — ${editNoteTarget.code}`)}
          maxWidthClass="max-w-md"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onUpdateSaleNotes(editNoteTarget.saleId, noteText.trim());
              setEditNoteTarget(null);
            }}
            className="space-y-4 text-xs"
          >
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
        </AtelierModal>
      )}

      {/* Full Invoice Builder Modal */}
      {onCreateSale && (
        <InvoiceBuilderModal
          open={builderOpen}
          onClose={() => setBuilderOpen(false)}
          state={state}
          lang={lang}
          t={t}
          onCreateSale={onCreateSale}
          onAddCustomer={onAddCustomer}
          onCreatedInvoice={(id) => setPreviewInvoiceId(id)}
        />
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
