"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import type {
  CustomerItem,
  InvoiceItemRecord,
  Language,
  PurchaseItemRecord,
  SupplierItem,
  SupplierPaymentRecord,
} from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import {
  DashboardAccess,
  DashboardNavTarget,
  FLUID_SPRING,
  formatDzdPrecise,
  V15_ACCENTS,
} from "./dashboardTypes";

interface ReceivablesPayablesCardProps {
  invoices: InvoiceItemRecord[];
  customers: CustomerItem[];
  purchases: PurchaseItemRecord[];
  suppliers: SupplierItem[];
  supplierPayments: SupplierPaymentRecord[];
  lang: Language;
  isAr: boolean;
  isDark: boolean;
  t: (ar: string, fr: string) => string;
  access: DashboardAccess;
  onNavigate: (tab: DashboardNavTarget) => void;
}

export function ReceivablesPayablesCard({
  invoices,
  customers,
  purchases,
  suppliers,
  supplierPayments,
  lang,
  isAr,
  isDark,
  t,
  access,
  onNavigate,
}: ReceivablesPayablesCardProps) {
  const balances = useMemo(() => {
    const openInvoices = invoices.filter((inv) => {
      const s = inv.status.toUpperCase();
      if (s === "CANCELLED" || s === "REFUNDED") return false;
      const rem = Math.max(0, Number(inv.total || 0) - Number(inv.paid || 0));
      return rem > 0;
    });

    const totalReceivables = openInvoices.reduce(
      (sum, inv) => sum + Math.max(0, Number(inv.total || 0) - Number(inv.paid || 0)),
      0
    );

    // Aggregate top 5 open client balances with oldest open invoice date
    const byCust = new Map<string, { name: string; remaining: number; count: number; oldestDate: string }>();
    for (const inv of openInvoices) {
      const cid = inv.customerId || "WALKIN";
      const cust = customers.find((c) => c.id === cid);
      const name = cust?.name || t("زبونة عابرة", "Cliente de passage");
      const rem = Math.max(0, Number(inv.total || 0) - Number(inv.paid || 0));
      const invDate = (inv.date || "").slice(0, 10);
      const prev = byCust.get(cid) || { name, remaining: 0, count: 0, oldestDate: invDate };
      prev.remaining += rem;
      prev.count += 1;
      if (invDate && (!prev.oldestDate || invDate < prev.oldestDate)) {
        prev.oldestDate = invDate;
      }
      byCust.set(cid, prev);
    }
    const topClients = Array.from(byCust.entries())
      .map(([id, val]) => ({ id, ...val }))
      .sort((a, b) => b.remaining - a.remaining)
      .slice(0, 5);

    // Supplier payables: purchase totals minus recorded payments (cross-checked with supplier.balance)
    const purchaseTotal = purchases.reduce((sum, p) => sum + Number(p.total || 0), 0);
    const purchasePaid = purchases.reduce((sum, p) => sum + Number(p.paid || 0), 0);
    const extraSupplierPaid = supplierPayments.reduce((sum, sp) => sum + Number(sp.amount || 0), 0);
    const payableFromPurchases = Math.max(0, purchaseTotal - Math.max(purchasePaid, extraSupplierPaid));
    const payableFromSuppliers = suppliers.reduce((sum, s) => sum + Math.max(0, Number(s.balance || 0)), 0);
    const totalPayables = Math.max(payableFromPurchases, payableFromSuppliers);

    return {
      totalReceivables,
      openInvoicesCount: openInvoices.length,
      topClients,
      totalPayables,
    };
  }, [invoices, customers, purchases, suppliers, supplierPayments, t]);

  const greenColor = isDark ? V15_ACCENTS.emeraldDark : V15_ACCENTS.emerald;
  const roseColor = isDark ? V15_ACCENTS.roseDark : V15_ACCENTS.rose;

  return (
    <section className="afa-v15-surface rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="afa-ar-heading text-sm font-bold text-[var(--v14-ink)] flex items-center gap-2">
            <LucideIcon name="Wallet" size={16} />
            <span>
              {access.canViewSupplierDebt
                ? t("الذمم والديون (الزبائن والموردون)", "Créances clients & dettes fournisseurs")
                : t("أرصدة الزبائن المفتوحة", "Soldes clients à encaisser")}
            </span>
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--v14-ink-muted)" }}>
            {t("المبالغ المستحقة مع تحصيل فوري بنقرة واحدة", "Suivi des impayés et encaissement rapide")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("payments")}
          className="afa-fluid-press text-xs font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
          style={{ color: isDark ? "#D8B878" : V15_ACCENTS.wine }}
        >
          {t("إدارة المدفوعات", "Paiements")}
        </button>
      </div>

      {/* Balance Summary Columns */}
      <div className={`grid gap-3 ${access.canViewSupplierDebt ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
        {access.canViewClientReceivables && (
          <div
            className="rounded-xl border p-4 space-y-1"
            style={{
              borderColor: isDark ? "rgba(52,211,153,0.28)" : "rgba(5,150,105,0.24)",
              backgroundColor: isDark ? "rgba(52,211,153,0.08)" : "rgba(236,253,245,0.6)",
            }}
          >
            <div className="text-xs font-semibold" style={{ color: greenColor }}>
              {t("لك عند الزبائن (Créances Clients)", "Créances Clients")}
            </div>
            <div dir="ltr" className="afa-num-kpi text-xl font-bold font-mono whitespace-nowrap" style={{ color: "var(--v14-ink)", textAlign: isAr ? "right" : "left" }}>
              {formatDzdPrecise(balances.totalReceivables, lang)}
            </div>
            <div className="text-[11px]" style={{ color: "var(--v14-ink-muted)" }}>
              {balances.openInvoicesCount} {t("فاتورة غير مسددة بالكامل", "facture(s) ouverte(s)")}
            </div>
          </div>
        )}

        {access.canViewSupplierDebt && (
          <div
            className="rounded-xl border p-4 space-y-1"
            style={{
              borderColor: isDark ? "rgba(251,113,133,0.28)" : "rgba(225,29,72,0.22)",
              backgroundColor: isDark ? "rgba(251,113,133,0.08)" : "rgba(255,241,242,0.6)",
            }}
          >
            <div className="text-xs font-semibold" style={{ color: roseColor }}>
              {t("عليك للموردين (Dettes Fournisseurs)", "Dettes Fournisseurs")}
            </div>
            <div dir="ltr" className="afa-num-kpi text-xl font-bold font-mono whitespace-nowrap" style={{ color: "var(--v14-ink)", textAlign: isAr ? "right" : "left" }}>
              {formatDzdPrecise(balances.totalPayables, lang)}
            </div>
            <button
              type="button"
              onClick={() => onNavigate("suppliers")}
              className="text-[11px] font-semibold hover:underline"
              style={{ color: roseColor }}
            >
              {t("عرض حسابات الموردين", "Voir fournisseurs")}
            </button>
          </div>
        )}
      </div>

      {/* Top 5 Open Client Balances */}
      {access.canViewClientReceivables && (
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-[var(--v14-ink)]">
            {t("أعلى 5 أرصدة مفتوحة للزبائن", "Top 5 soldes clients ouverts")}
          </div>

          {balances.topClients.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-5 text-center text-xs flex flex-col items-center gap-1.5"
              style={{ borderColor: "var(--afa-v15-border)", color: "var(--v14-ink-muted)" }}
            >
              <LucideIcon name="ShieldCheck" size={20} className="opacity-55 text-[#059669]" />
              <p>{t("جميع فواتير الزبائن مسددة بالكامل.", "Aucune créance client en attente.")}</p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--afa-v15-border)" }}>
              {balances.topClients.map((client) => (
                <div
                  key={client.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  style={{ borderColor: "var(--afa-v15-border)" }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[var(--v14-ink)] truncate">{client.name}</div>
                    <div className="text-[11px] mt-0.5 flex flex-wrap items-center gap-2" style={{ color: "var(--v14-ink-muted)" }}>
                      <span>{client.count} {t("فاتورة", "fact.")}</span>
                      {client.oldestDate && (
                        <span dir="ltr" className="font-mono tabular-nums">
                          {t("أقدمها:", "Plus anc. :")} {client.oldestDate}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span dir="ltr" className="font-mono font-bold tabular-nums whitespace-nowrap" style={{ color: roseColor }}>
                      {formatDzdPrecise(client.remaining, lang)}
                    </span>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={FLUID_SPRING}
                      onClick={() => onNavigate("payments")}
                      className="afa-fluid-press min-h-[34px] px-3 rounded-xl text-[11px] font-bold text-[#FAF9F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059]"
                      style={{ backgroundColor: isDark ? "#7B324C" : V15_ACCENTS.wine }}
                    >
                      {t("تحصيل دفعة", "Encaisser")}
                    </motion.button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
