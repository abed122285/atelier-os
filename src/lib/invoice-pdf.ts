/**
 * Generates and downloads a crisp, vector-sharp single-page A4 French PDF
 * (`Facture_<FAC-NUMBER>.pdf`) matching InvoiceA4Template.tsx pixel-for-pixel.
 * Uses dynamic import("jspdf") so initial route bundles remain lean.
 */

import {
  A4_LOGO_SRC,
  type InvoiceA4Data,
} from "@/components/invoices/InvoiceA4Template";
import {
  buildInvoicePdfFilename,
  formatInvoiceDate,
  formatInvoiceDesignation,
  formatInvoiceDZD,
  getInvoiceStatusLabel,
} from "@/lib/invoice-format";
import { generateQrDataUrl } from "@/lib/qr";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

async function loadImageAsPngDataUrl(
  src: string,
  maxWidth = 480
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof window === "undefined") return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        const ratio = natW > maxWidth ? maxWidth / natW : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(natW * ratio));
        canvas.height = Math.max(1, Math.round(natH * ratio));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({
          dataUrl: canvas.toDataURL("image/png"),
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawTableHeader(
  doc: import("jspdf").jsPDF,
  x: number,
  y: number,
  contentW: number,
  cols: { n: number; des: number; qty: number; pu: number; tot: number }
): number {
  const headerH = 9.5;
  doc.setFillColor(26, 26, 26); // #1A1A1A
  doc.rect(x, y, contentW, headerH, "F");

  // 2px (~0.55mm) solid gold bottom border
  doc.setFillColor(197, 160, 89); // #C5A059
  doc.rect(x, y + headerH - 0.55, contentW, 0.55, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.2);
  doc.setTextColor(255, 255, 255);

  const textY = y + headerH / 2 + 1.1;
  const cxN = x + cols.n / 2;
  const xDes = x + cols.n + 3;
  const cxQty = x + cols.n + cols.des + cols.qty / 2;
  const rxPu = x + cols.n + cols.des + cols.qty + cols.pu - 3;
  const rxTot = x + contentW - 3;

  doc.text("N°", cxN, textY, { align: "center" });
  doc.text("Désignation (Modèle • Couleur • Taille)", xDes, textY, { align: "left" });
  doc.text("Qté", cxQty, textY, { align: "center" });
  doc.text("P.U (DZD)", rxPu, textY, { align: "right" });
  doc.text("Total (DZD)", rxTot, textY, { align: "right" });

  return y + headerH;
}

export async function downloadInvoiceA4Pdf(
  data: InvoiceA4Data,
  opts?: { qrPayload?: string }
): Promise<string> {
  const { jsPDF } = await import("jspdf");

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const padX = 14;
  const padY = 16;
  const contentW = pageW - padX * 2; // 182mm

  // Pure white background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, "F");

  // Load logo and QR in parallel
  const qrPromise = data.qrDataUrl
    ? Promise.resolve(data.qrDataUrl)
    : generateQrDataUrl(opts?.qrPayload || data.invoiceNumber || "AFAF-EL-ASSLI", {
        size: 320,
        darkColor: "#000000",
        lightColor: "#FFFFFF",
        margin: 0,
      });

  const [logoImg, qrDataUrl] = await Promise.all([
    loadImageAsPngDataUrl(data.logoSrc || A4_LOGO_SRC),
    qrPromise,
  ]);

  // 1. Header Row (centered serif title + flush-right AF monogram on same midline)
  const logoH = 12.2; // ~46px at 96dpi
  const headerCenterY = padY + logoH / 2;

  doc.setFont("times", "bold");
  doc.setFontSize(20);
  doc.setTextColor(26, 26, 26);
  const title = "AFAF EL ASSLI";
  const charSpaceMm = 0.6;
  // jsPDF align:"center" ignores charSpace, so compute exact left X manually
  const titleWidthMm = doc.getTextWidth(title) + (title.length - 1) * charSpaceMm;
  doc.text(title, pageW / 2 - titleWidthMm / 2, headerCenterY + 2.3, {
    align: "left",
    charSpace: charSpaceMm,
  });

  if (logoImg && logoImg.height > 0) {
    const logoW = logoH * (logoImg.width / logoImg.height);
    doc.addImage(
      logoImg.dataUrl,
      "PNG",
      pageW - padX - logoW,
      headerCenterY - logoH / 2,
      logoW,
      logoH,
      undefined,
      "FAST"
    );
  }

  // 2. Gold Accent Divider (1px ~ 0.3mm solid #C5A059)
  let cursorY = padY + logoH + 3.2;
  doc.setDrawColor(197, 160, 89);
  doc.setLineWidth(0.32);
  doc.line(padX, cursorY, pageW - padX, cursorY);
  cursorY += 5.2;

  // 3. Metadata & Client Row (2 equal-height cards)
  const gap = 4.5;
  const cardW = (contentW - gap) / 2;
  const cardPadX = 4.4;
  const cardPadY = 4.2;

  const clientName = String(data.clientName || "").trim() || "Cliente Atelier";
  const clientPhone = String(data.clientPhone || "").trim() || "—";
  const clientWilaya = String(data.clientWilaya || "").trim() || "—";
  const clientAddress = String(data.clientAddress || "").trim() || "—";
  const formattedDate = formatInvoiceDate(data.date);
  const statusMeta = getInvoiceStatusLabel(data.status);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.2);
  const innerCardW = cardW - cardPadX * 2;
  const nameLines = doc.splitTextToSize(`Nom : ${clientName}`, innerCardW) as string[];
  const phoneLines = doc.splitTextToSize(`Téléphone : ${clientPhone}`, innerCardW) as string[];
  const wilayaLines = doc.splitTextToSize(`Wilaya : ${clientWilaya}`, innerCardW) as string[];
  const addressLines = doc.splitTextToSize(`Adresse : ${clientAddress}`, innerCardW) as string[];
  const rightLines = [...nameLines, ...phoneLines, ...wilayaLines, ...addressLines];

  const lineH = 4.7;
  const rightContentH = rightLines.length * lineH;
  const leftContentH = 2 * lineH + 9.2;
  const cardH = Math.max(25.5, Math.max(rightContentH, leftContentH) + cardPadY * 2);

  // Left card border
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 226, 226); // #E2E2E2
  doc.setLineWidth(0.3);
  doc.roundedRect(padX, cursorY, cardW, cardH, 2.2, 2.2, "FD");

  // Right card border
  const rightCardX = padX + cardW + gap;
  doc.roundedRect(rightCardX, cursorY, cardW, cardH, 2.2, 2.2, "FD");

  // Left card content
  doc.setTextColor(26, 26, 26);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.3);
  doc.text(`N° Facture : ${data.invoiceNumber}`, padX + cardPadX, cursorY + cardPadY + 3.2);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.2);
  doc.text(`Date : ${formattedDate}`, padX + cardPadX, cursorY + cardPadY + 3.2 + lineH);

  // Status pill badge
  const pillText = statusMeta.label;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.6);
  const pillW = Math.max(18, doc.getTextWidth(pillText) + 7);
  const pillH = 5.8;
  const pillX = padX + cardPadX;
  const pillY = cursorY + cardH - cardPadY - pillH;
  const [bgR, bgG, bgB] = hexToRgb(statusMeta.bg);
  const [bdR, bdG, bdB] = hexToRgb(statusMeta.border);
  const [txR, txG, txB] = hexToRgb(statusMeta.text);

  doc.setFillColor(bgR, bgG, bgB);
  doc.setDrawColor(bdR, bdG, bdB);
  doc.setLineWidth(0.28);
  doc.roundedRect(pillX, pillY, pillW, pillH, pillH / 2, pillH / 2, "FD");
  doc.setTextColor(txR, txG, txB);
  doc.text(pillText, pillX + pillW / 2, pillY + pillH / 2 + 0.95, { align: "center" });

  // Right card content
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.2);
  doc.setTextColor(26, 26, 26);
  let rLineY = cursorY + cardPadY + 3.2;
  for (const line of rightLines) {
    doc.text(line, rightCardX + cardPadX, rLineY);
    rLineY += lineH;
  }

  cursorY += cardH + 5.6;

  // 4. Items Table
  const cols = {
    n: contentW * 0.08,
    des: contentW * 0.46,
    qty: contentW * 0.1,
    pu: contentW * 0.18,
    tot: contentW * 0.18,
  };

  cursorY = drawTableHeader(doc, padX, cursorY, contentW, cols);

  const footerReserveTop = pageH - padY - 19 - 4.5 - 6; // space above footer divider
  const cxN = padX + cols.n / 2;
  const xDes = padX + cols.n + 3;
  const cxQty = padX + cols.n + cols.des + cols.qty / 2;
  const rxPu = padX + cols.n + cols.des + cols.qty + cols.pu - 3;
  const rxTot = padX + contentW - 3;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.2);

  if (data.items.length === 0) {
    const rowH = 10;
    doc.setDrawColor(234, 234, 234);
    doc.setLineWidth(0.25);
    doc.line(padX, cursorY + rowH, pageW - padX, cursorY + rowH);
    doc.setTextColor(107, 107, 107);
    doc.text("Aucun article", pageW / 2, cursorY + rowH / 2 + 1.1, { align: "center" });
    cursorY += rowH;
  } else {
    data.items.forEach((item, idx) => {
      const designation = formatInvoiceDesignation(item);
      const wrapped = doc.splitTextToSize(designation, cols.des - 6) as string[];
      const rowH = Math.max(9.2, wrapped.length * 4.4 + 4.4);

      if (cursorY + rowH > footerReserveTop) {
        doc.addPage();
        doc.setFillColor(255, 255, 255);
        doc.rect(0, 0, pageW, pageH, "F");
        cursorY = padY;
        cursorY = drawTableHeader(doc, padX, cursorY, contentW, cols);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.2);
      }

      doc.setFillColor(255, 255, 255);
      doc.rect(padX, cursorY, contentW, rowH, "F");

      doc.setTextColor(26, 26, 26);
      const midY = cursorY + rowH / 2 + 1.1;
      const qty = Number(item.qty || 0);
      const unitPrice = Number(item.unitPrice || 0);
      const lineDisc = Math.max(0, Number(item.lineDiscount || 0));
      const lineTotal = Math.max(0, unitPrice * qty - lineDisc);

      doc.text(String(idx + 1), cxN, midY, { align: "center" });
      if (wrapped.length === 1) {
        doc.text(wrapped[0], xDes, midY, { align: "left" });
      } else {
        const startTextY = cursorY + (rowH - (wrapped.length - 1) * 4.4) / 2 + 1.1;
        wrapped.forEach((ln, lIdx) => {
          doc.text(ln, xDes, startTextY + lIdx * 4.4, { align: "left" });
        });
      }
      doc.text(String(qty), cxQty, midY, { align: "center" });
      doc.text(formatInvoiceDZD(unitPrice, { asciiSpace: true }), rxPu, midY, { align: "right" });
      doc.text(formatInvoiceDZD(lineTotal, { asciiSpace: true }), rxTot, midY, { align: "right" });

      doc.setDrawColor(234, 234, 234); // #EAEAEA
      doc.setLineWidth(0.26);
      doc.line(padX, cursorY + rowH, pageW - padX, cursorY + rowH);
      cursorY += rowH;
    });
  }

  // Optional Remise row strictly when discount > 0
  const discountVal = Math.max(0, Number(data.discount || 0));
  if (discountVal > 0) {
    const discH = 8.4;
    if (cursorY + discH > footerReserveTop) {
      doc.addPage();
      cursorY = padY;
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(85, 85, 85);
    doc.text("Remise", padX + 3, cursorY + discH / 2 + 1.0);
    doc.text(`-${formatInvoiceDZD(discountVal, { asciiSpace: true })} DZD`, rxTot, cursorY + discH / 2 + 1.0, {
      align: "right",
    });
    cursorY += discH;
  }

  // Total Row (#FAF7F0 fill, 2px gold top border, #E5DFD0 bottom border)
  const totalH = 10.6;
  if (cursorY + totalH > footerReserveTop) {
    doc.addPage();
    cursorY = padY;
  }
  doc.setFillColor(250, 247, 240); // #FAF7F0
  doc.rect(padX, cursorY, contentW, totalH, "F");

  doc.setFillColor(197, 160, 89); // #C5A059 top accent border
  doc.rect(padX, cursorY, contentW, 0.55, "F");

  doc.setDrawColor(229, 223, 208); // #E5DFD0 bottom border
  doc.setLineWidth(0.3);
  doc.line(padX, cursorY + totalH, pageW - padX, cursorY + totalH);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.3);
  doc.setTextColor(26, 26, 26);
  const totalVal = Number.isFinite(Number(data.total)) ? Number(data.total) : 0;
  doc.text("Total", padX + 3, cursorY + totalH / 2 + 1.2, { align: "left" });
  doc.text(`${formatInvoiceDZD(totalVal, { asciiSpace: true })} DZD`, rxTot, cursorY + totalH / 2 + 1.2, {
    align: "right",
  });

  // 5. Footer pinned to bottom (thin #E8E8E8 divider + 72px/19mm B&W QR bottom-left)
  const qrSize = 19; // ~72px at 96dpi
  const qrY = pageH - padY - qrSize;
  const dividerY = qrY - 4.2;

  doc.setDrawColor(232, 232, 232); // #E8E8E8
  doc.setLineWidth(0.3);
  doc.line(padX, dividerY, pageW - padX, dividerY);

  if (qrDataUrl) {
    doc.addImage(qrDataUrl, "PNG", padX, qrY, qrSize, qrSize, undefined, "FAST");
  }

  const filename = buildInvoicePdfFilename(data.invoiceNumber);
  doc.save(filename);
  return filename;
}
