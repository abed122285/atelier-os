import React from "react";
import { notFound } from "next/navigation";
import { createSupabaseServiceRoleClient, inspectSupabaseEnv } from "@/lib/supabase/server";
import { verifyInvoiceQrToken } from "@/lib/invoice-qr-token";
import { PublicInvoiceClient, type PublicInvoiceData } from "@/components/PublicInvoiceClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { token: string } }) {
  const rawToken = decodeURIComponent(params.token || "").trim();
  const invoiceId = verifyInvoiceQrToken(rawToken);
  if (!invoiceId) {
    return {
      title: "AFAF EL ASSLI",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: "Facture vérifiée — Maison AFAF EL ASSLI | دار عفاف الأصلي",
    description: "التحقق من الفاتورة الرسمية وعرض كامل تفاصيلها — دار عفاف الأصلي للأزياء الراقية",
    robots: { index: false, follow: false },
  };
}

export default async function PublicInvoicePage({ params }: { params: { token: string } }) {
  const rawToken = decodeURIComponent(params.token || "").trim();
  const invoiceId = verifyInvoiceQrToken(rawToken);
  if (!invoiceId) {
    notFound();
  }

  const envCheck = inspectSupabaseEnv();
  if (!envCheck.supabaseUrl || !envCheck.serviceRoleKey) {
    notFound();
  }

  const admin = createSupabaseServiceRoleClient();

  // Strict explicit public allowlist: ZERO internal costs, margins, idempotency_key, or staff IDs.
  const { data: invoice } = await admin
    .from("invoices")
    .select(
      "id, organization_id, customer_id, invoice_number, issue_date, due_date, notes, document_status, payment_status, subtotal, discount_amount, tax_percent, tax_amount, total_amount, paid_amount, refunded_amount, remaining_balance"
    )
    .eq("id", invoiceId)
    .maybeSingle();

  if (!invoice) {
    notFound();
  }

  const orgId = invoice.organization_id;

  const [
    { data: items },
    { data: payments },
    { data: settings },
    customerResult,
  ] = await Promise.all([
    admin
      .from("invoice_items")
      .select(
        "id, snapshot_sku, snapshot_name_ar, snapshot_name_fr, snapshot_color, snapshot_size, quantity, unit_price, discount_amount, line_total"
      )
      .eq("invoice_id", invoice.id)
      .order("id", { ascending: true }),
    admin
      .from("payments")
      .select("payment_number, payment_date, payment_method, amount")
      .eq("organization_id", orgId)
      .eq("invoice_id", invoice.id)
      .order("payment_date", { ascending: true }),
    admin
      .from("workshop_settings")
      .select(
        "workshop_name_ar, workshop_name_fr, phone, address_ar, address_fr, currency_display, invoice_footer_ar, invoice_footer_fr"
      )
      .eq("organization_id", orgId)
      .maybeSingle(),
    invoice.customer_id
      ? admin
          .from("customers")
          .select("full_name, phone, wilaya, address")
          .eq("organization_id", orgId)
          .eq("id", invoice.customer_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const customer = customerResult.data;
  const totalAmount = Number(invoice.total_amount ?? 0);
  const paidAmount = Number(invoice.paid_amount ?? 0);
  const refundedAmount = Number(invoice.refunded_amount ?? 0);
  const computedRemaining = Math.max(0, totalAmount - (paidAmount - refundedAmount));
  const remainingBalance =
    invoice.remaining_balance !== null && invoice.remaining_balance !== undefined
      ? Math.max(0, Number(invoice.remaining_balance))
      : computedRemaining;

  const safeData: PublicInvoiceData = {
    invoiceNumber: invoice.invoice_number,
    issueDate: invoice.issue_date || "",
    dueDate: invoice.due_date || "",
    documentStatus: invoice.document_status || "ISSUED",
    paymentStatus: invoice.payment_status || "UNPAID",
    currency: settings?.currency_display || "DZD",
    notes: invoice.notes || null,
    subtotal: Number(invoice.subtotal ?? totalAmount),
    discountAmount: Number(invoice.discount_amount ?? 0),
    taxPercent: Number(invoice.tax_percent ?? 0),
    taxAmount: Number(invoice.tax_amount ?? 0),
    totalAmount,
    paidAmount,
    refundedAmount,
    remainingBalance,
    client: {
      name: customer?.full_name || "Cliente Atelier",
      phone: customer?.phone || "",
      wilaya: customer?.wilaya || "",
      address: customer?.address || "",
    },
    items: (items || []).map((it) => {
      const qty = Number(it.quantity ?? 1);
      const unitPrice = Number(it.unit_price ?? 0);
      const lineDiscount = Math.max(0, Number(it.discount_amount ?? 0));
      const lineTotal =
        it.line_total !== null && it.line_total !== undefined
          ? Number(it.line_total)
          : Math.max(0, unitPrice * qty - lineDiscount);
      return {
        sku: it.snapshot_sku || "",
        nameAr: it.snapshot_name_ar || "",
        nameFr: it.snapshot_name_fr || "",
        color: it.snapshot_color || "",
        size: it.snapshot_size || "",
        qty,
        unitPrice,
        lineDiscount,
        lineTotal,
      };
    }),
    payments: (payments || []).map((p) => ({
      paymentNumber: p.payment_number || "",
      date: p.payment_date || "",
      method: p.payment_method || "CASH",
      amount: Number(p.amount ?? 0),
    })),
    house: {
      nameAr: settings?.workshop_name_ar || "دار عفاف الأصلي للأزياء الراقية",
      nameFr: settings?.workshop_name_fr || "Maison AFAF EL ASLI",
      phone: settings?.phone || null,
      addressAr: settings?.address_ar || "الجزائر العاصمة",
      addressFr: settings?.address_fr || "Alger, Algérie",
      footerAr: settings?.invoice_footer_ar || "شكراً لثقتكم بدار عفاف الأصلي للأزياء الراقية",
      footerFr: settings?.invoice_footer_fr || "Merci pour votre confiance — Maison AFAF EL ASLI",
    },
  };

  return <PublicInvoiceClient invoice={safeData} />;
}
