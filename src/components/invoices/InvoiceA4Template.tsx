"use client";

import React from "react";
import {
  formatInvoiceDate,
  formatInvoiceDesignation,
  formatInvoiceDZD,
  getInvoiceStatusLabel,
} from "@/lib/invoice-format";

export interface InvoiceA4LineItem {
  name?: string | null;
  color?: string | null;
  size?: string | null;
  qty: number;
  unitPrice: number;
  lineDiscount?: number;
}

export interface InvoiceA4Data {
  invoiceNumber: string;
  date: string | Date;
  status: string;
  clientName?: string | null;
  clientPhone?: string | null;
  clientWilaya?: string | null;
  clientAddress?: string | null;
  items: InvoiceA4LineItem[];
  discount?: number;
  total: number;
  qrDataUrl?: string | null;
  logoSrc?: string;
}

export const A4_LOGO_SRC = "/images/afaf-logo-gold.png";

/**
 * Official finalized AFAF EL ASSLI A4 French minimal luxury invoice sheet.
 * Strict LTR layout, 210mm × 297mm, flat #FFFFFF canvas.
 * Deliberately excludes unrequested headers, Arabic blocks, Échéance, PAIEMENT,
 * TVA/HT breakdowns (only shows Remise if non-zero), signatures, and legal footers.
 */
export function InvoiceA4Template({
  data,
  isPrint = false,
}: {
  data: InvoiceA4Data;
  isPrint?: boolean;
}) {
  const statusMeta = getInvoiceStatusLabel(data.status);
  const formattedDate = formatInvoiceDate(data.date);
  const clientName = String(data.clientName || "").trim() || "Cliente Atelier";
  const clientPhone = String(data.clientPhone || "").trim() || "—";
  const clientWilaya = String(data.clientWilaya || "").trim() || "—";
  const clientAddress = String(data.clientAddress || "").trim() || "—";
  const discountVal = Math.max(0, Number(data.discount || 0));
  const totalVal = Number.isFinite(Number(data.total)) ? Number(data.total) : 0;
  const logoSrc = data.logoSrc || A4_LOGO_SRC;

  return (
    <div
      dir="ltr"
      lang="fr"
      className={isPrint ? "invoice-a4-sheet invoice-a4-print" : "invoice-a4-sheet"}
      style={{
        boxSizing: "border-box",
        width: "210mm",
        minHeight: isPrint ? "296mm" : "297mm",
        padding: "16mm 14mm",
        backgroundColor: "#FFFFFF",
        color: "#1A1A1A",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        fontFamily: '"Plus Jakarta Sans", "IBM Plex Sans Arabic", Arial, Helvetica, sans-serif',
        fontVariantNumeric: "tabular-nums",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {/* Top & Main Content */}
      <div>
        {/* 1. Header Row (1fr auto 1fr) */}
        <header
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "center",
            columnGap: "12px",
          }}
        >
          <div aria-hidden="true" />
          <div
            style={{
              fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, serif',
              fontSize: "20pt",
              fontWeight: 700,
              letterSpacing: "0.08em",
              lineHeight: 1,
              color: "#1A1A1A",
              textTransform: "uppercase",
              whiteSpace: "nowrap",
              textAlign: "center",
            }}
          >
            AFAF EL ASSLI
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
            }}
          >
            <img
              src={logoSrc}
              alt="AF"
              style={{
                height: "46px",
                width: "auto",
                objectFit: "contain",
                display: "block",
              }}
            />
          </div>
        </header>

        {/* 2. Gold Accent Divider */}
        <div
          style={{
            width: "100%",
            height: "1px",
            backgroundColor: "#C5A059",
            marginTop: "10px",
            marginBottom: "18px",
          }}
        />

        {/* 3. Metadata & Client Row */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "16px",
            alignItems: "stretch",
            marginBottom: "20px",
          }}
        >
          {/* Left Metadata Card */}
          <div
            className="invoice-card"
            style={{
              boxSizing: "border-box",
              border: "1px solid #E2E2E2",
              borderRadius: "8px",
              padding: "14px 16px",
              backgroundColor: "#FFFFFF",
              fontSize: "9.5pt",
              lineHeight: 1.55,
              color: "#1A1A1A",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "10px",
            }}
          >
            <div>
              <div style={{ fontWeight: 700, color: "#1A1A1A" }}>
                N° Facture : {data.invoiceNumber}
              </div>
              <div style={{ color: "#1A1A1A" }}>Date : {formattedDate}</div>
            </div>
            <div>
              <span
                style={{
                  display: "inline-block",
                  padding: "3px 12px",
                  borderRadius: "9999px",
                  backgroundColor: statusMeta.bg,
                  border: `1px solid ${statusMeta.border}`,
                  color: statusMeta.text,
                  fontSize: "8pt",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  lineHeight: 1.2,
                }}
              >
                {statusMeta.label}
              </span>
            </div>
          </div>

          {/* Right Client Card */}
          <div
            className="invoice-card"
            style={{
              boxSizing: "border-box",
              border: "1px solid #E2E2E2",
              borderRadius: "8px",
              padding: "14px 16px",
              backgroundColor: "#FFFFFF",
              fontSize: "9.5pt",
              lineHeight: 1.55,
              color: "#1A1A1A",
            }}
          >
            <div>Nom : {clientName}</div>
            <div>Téléphone : {clientPhone}</div>
            <div>Wilaya : {clientWilaya}</div>
            <div>Adresse : {clientAddress}</div>
          </div>
        </section>

        {/* 4. Items Table */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontVariantNumeric: "tabular-nums",
            fontSize: "9.5pt",
            color: "#1A1A1A",
          }}
        >
          <colgroup>
            <col style={{ width: "8%" }} />
            <col style={{ width: "46%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "18%" }} />
          </colgroup>
          <thead>
            <tr style={{ backgroundColor: "#1A1A1A", color: "#FFFFFF" }}>
              <th
                style={{
                  padding: "10px 12px",
                  fontSize: "9.5pt",
                  fontWeight: 700,
                  textAlign: "center",
                  borderBottom: "2px solid #C5A059",
                  whiteSpace: "nowrap",
                }}
              >
                N°
              </th>
              <th
                style={{
                  padding: "10px 12px",
                  fontSize: "9.5pt",
                  fontWeight: 700,
                  textAlign: "left",
                  borderBottom: "2px solid #C5A059",
                }}
              >
                Désignation (Modèle • Couleur • Taille)
              </th>
              <th
                style={{
                  padding: "10px 12px",
                  fontSize: "9.5pt",
                  fontWeight: 700,
                  textAlign: "center",
                  borderBottom: "2px solid #C5A059",
                  whiteSpace: "nowrap",
                }}
              >
                Qté
              </th>
              <th
                style={{
                  padding: "10px 12px",
                  fontSize: "9.5pt",
                  fontWeight: 700,
                  textAlign: "right",
                  borderBottom: "2px solid #C5A059",
                  whiteSpace: "nowrap",
                }}
              >
                P.U (DZD)
              </th>
              <th
                style={{
                  padding: "10px 12px",
                  fontSize: "9.5pt",
                  fontWeight: 700,
                  textAlign: "right",
                  borderBottom: "2px solid #C5A059",
                  whiteSpace: "nowrap",
                }}
              >
                Total (DZD)
              </th>
            </tr>
          </thead>
          <tbody>
            {data.items.length === 0 ? (
              <tr style={{ backgroundColor: "#FFFFFF", borderBottom: "1px solid #EAEAEA" }}>
                <td
                  colSpan={5}
                  style={{
                    padding: "14px 12px",
                    textAlign: "center",
                    color: "#6B6B6B",
                    fontSize: "9.5pt",
                  }}
                >
                  Aucun article
                </td>
              </tr>
            ) : (
              data.items.map((item, idx) => {
                const qty = Number(item.qty || 0);
                const unitPrice = Number(item.unitPrice || 0);
                const lineDisc = Math.max(0, Number(item.lineDiscount || 0));
                const lineTotal = Math.max(0, unitPrice * qty - lineDisc);
                return (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: "#FFFFFF",
                      borderBottom: "1px solid #EAEAEA",
                    }}
                  >
                    <td
                      style={{
                        padding: "10px 12px",
                        textAlign: "center",
                        fontSize: "9.5pt",
                        verticalAlign: "middle",
                      }}
                    >
                      {idx + 1}
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        textAlign: "left",
                        fontSize: "9.5pt",
                        verticalAlign: "middle",
                      }}
                    >
                      {formatInvoiceDesignation(item)}
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        textAlign: "center",
                        fontSize: "9.5pt",
                        verticalAlign: "middle",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {qty}
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        textAlign: "right",
                        fontSize: "9.5pt",
                        verticalAlign: "middle",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatInvoiceDZD(unitPrice)}
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        textAlign: "right",
                        fontSize: "9.5pt",
                        verticalAlign: "middle",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatInvoiceDZD(lineTotal)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            {discountVal > 0 && (
              <tr style={{ backgroundColor: "#FFFFFF", borderBottom: "1px solid #EAEAEA" }}>
                <td
                  colSpan={3}
                  style={{
                    padding: "9px 12px",
                    textAlign: "left",
                    fontSize: "9.5pt",
                    color: "#555555",
                  }}
                >
                  Remise
                </td>
                <td
                  colSpan={2}
                  style={{
                    padding: "9px 12px",
                    textAlign: "right",
                    fontSize: "9.5pt",
                    color: "#555555",
                    whiteSpace: "nowrap",
                  }}
                >
                  -{formatInvoiceDZD(discountVal)} DZD
                </td>
              </tr>
            )}
            <tr
              style={{
                backgroundColor: "#FAF7F0",
                borderTop: "2px solid #C5A059",
                borderBottom: "1px solid #E5DFD0",
              }}
            >
              <td
                colSpan={3}
                style={{
                  padding: "12px",
                  textAlign: "left",
                  fontSize: "10.5pt",
                  fontWeight: 700,
                  color: "#1A1A1A",
                }}
              >
                Total
              </td>
              <td
                colSpan={2}
                style={{
                  padding: "12px",
                  textAlign: "right",
                  fontSize: "10.5pt",
                  fontWeight: 700,
                  color: "#1A1A1A",
                  whiteSpace: "nowrap",
                }}
              >
                {formatInvoiceDZD(totalVal)} DZD
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* 5. Footer pinned to bottom with divider & bottom-left QR */}
      <footer style={{ marginTop: "24px" }}>
        <div
          style={{
            width: "100%",
            borderTop: "1px solid #E8E8E8",
            marginBottom: "14px",
          }}
        />
        <div style={{ display: "flex", justifyContent: "flex-start" }}>
          {data.qrDataUrl ? (
            <img
              src={data.qrDataUrl}
              alt={`QR ${data.invoiceNumber}`}
              style={{
                width: "72px",
                height: "72px",
                display: "block",
                imageRendering: "pixelated",
              }}
            />
          ) : (
            <div
              aria-hidden="true"
              style={{
                width: "72px",
                height: "72px",
                border: "1px solid #E8E8E8",
              }}
            />
          )}
        </div>
      </footer>
    </div>
  );
}
