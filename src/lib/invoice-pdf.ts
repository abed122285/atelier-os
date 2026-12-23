/**
 * Generates and downloads a crisp, single-page A4 French PDF
 * (`Facture_<FAC-NUMBER>.pdf`) matching InvoiceA4Template.tsx pixel-for-pixel.
 *
 * - Pure Latin / French text uses vector jsPDF fonts for razor sharpness.
 * - Any text containing Arabic or other non-WinAnsi glyphs (e.g. Arabic color,
 *   model, client name, wilaya, or address) is rendered through the browser's
 *   native Canvas 2D HarfBuzz + Unicode BiDi text shaper at ~406 DPI so letters
 *   join properly in RTL and mixed French/Arabic runs never turn into `þÿ` symbols.
 * - Uses dynamic import("jspdf") so initial route bundles remain lean.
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

// Matches characters outside printable ASCII, Latin-1 Supplement, and common
// WinAnsi punctuation supported by jsPDF built-in Helvetica / Times fonts.
const NON_WINANSI_RE = /[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/;

const CANVAS_PX_PER_MM = 16; // ~406 DPI crisp print quality
const PT_TO_MM = 25.4 / 72;
const CANVAS_FONT_STACK = '"Plus Jakarta Sans", "IBM Plex Sans Arabic", Arial, Helvetica, sans-serif';

export function hasNonWinAnsi(text: string): boolean {
  return NON_WINANSI_RE.test(text);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

async function ensureWebFontsLoaded(): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  try {
    const loadPromise = Promise.all([
      document.fonts.load('400 16px "IBM Plex Sans Arabic"'),
      document.fonts.load('700 16px "IBM Plex Sans Arabic"'),
      document.fonts.load('400 16px "Plus Jakarta Sans"'),
      document.fonts.load('700 16px "Plus Jakarta Sans"'),
    ]).then(() => document.fonts.ready);
    const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, 1500));
    await Promise.race([loadPromise, timeoutPromise]);
  } catch {
    // Proceed with system Arabic fallback font if webfont loading fails offline
  }
}

function makeMeasureContext(fontSizePt: number, weight: "normal" | "bold"): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const fontPx = fontSizePt * PT_TO_MM * CANVAS_PX_PER_MM;
  ctx.font = `${weight === "bold" ? "700" : "400"} ${fontPx.toFixed(2)}px ${CANVAS_FONT_STACK}`;
  try {
    (ctx as CanvasRenderingContext2D & { direction?: string }).direction = "ltr";
  } catch {
    // Ignore on browsers without CanvasRenderingContext2D.direction
  }
  return ctx;
}

/**
 * Wraps text using real browser Canvas glyph measurements (supports joined Arabic & BiDi).
 */
function wrapUnicodeText(
  text: string,
  maxWidthMm: number,
  fontSizePt: number,
  weight: "normal" | "bold" = "normal"
): string[] {
  const clean = String(text || "").trim();
  if (!clean) return [""];

  const ctx = makeMeasureContext(fontSizePt, weight);
  if (!ctx) return [clean];

  const maxWidthPx = maxWidthMm * CANVAS_PX_PER_MM;
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidthPx || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [clean];
}

/**
 * Renders a single line of mixed Latin/Arabic text onto an opaque white offscreen
 * canvas at ~406 DPI using the browser's HarfBuzz + Unicode BiDi engine.
 */
function renderUnicodeLineToPng(
  text: string,
  opts: {
    fontSizePt: number;
    weight?: "normal" | "bold";
    colorHex?: string;
    lineHeightMm?: number;
    maxWidthMm?: number;
  }
): { dataUrl: string; widthMm: number; heightMm: number } | null {
  if (typeof document === "undefined") return null;

  const weight = opts.weight ?? "normal";
  const colorHex = opts.colorHex ?? "#1A1A1A";
  const lineHeightMm = opts.lineHeightMm ?? 4.6;
  const fontPx = opts.fontSizePt * PT_TO_MM * CANVAS_PX_PER_MM;

  const measureCtx = makeMeasureContext(opts.fontSizePt, weight);
  if (!measureCtx) return null;

  const padPx = 8; // small horizontal breathing room so curved Arabic tails never clip
  const rawMeasuredPx = measureCtx.measureText(text).width;
  const maxPx = opts.maxWidthMm ? opts.maxWidthMm * CANVAS_PX_PER_MM : Infinity;
  const canvasW = Math.max(8, Math.ceil(Math.min(maxPx, rawMeasuredPx + padPx * 2)));
  const canvasH = Math.max(8, Math.ceil(lineHeightMm * CANVAS_PX_PER_MM));

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Solid white fill avoids alpha-flattening artifacts in mobile/desktop PDF viewers
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.font = `${weight === "bold" ? "700" : "400"} ${fontPx.toFixed(2)}px ${CANVAS_FONT_STACK}`;
  ctx.fillStyle = colorHex;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  try {
    (ctx as CanvasRenderingContext2D & { direction?: string }).direction = "ltr";
  } catch {
    // Ignore on browsers without direction support
  }

  ctx.fillText(text, padPx, canvasH / 2 + 1);

  return {
    dataUrl: canvas.toDataURL("image/png"),
    widthMm: canvasW / CANVAS_PX_PER_MM,
    heightMm: canvasH / CANVAS_PX_PER_MM,
  };
}

/**
 * Draws a single text line at baseline `baselineY` using vector jsPDF text when
 * WinAnsi-safe, or a crisp ~406 DPI Canvas-shaped PNG when Arabic/Unicode is present.
 */
function drawSmartLine(
  doc: import("jspdf").jsPDF,
  text: string,
  x: number,
  baselineY: number,
  opts: {
    fontSizePt: number;
    weight?: "normal" | "bold";
    colorHex?: string;
    lineHeightMm?: number;
    maxWidthMm?: number;
    align?: "left" | "center" | "right";
  }
): void {
  const weight = opts.weight ?? "normal";
  const colorHex = opts.colorHex ?? "#1A1A1A";
  const align = opts.align ?? "left";
  const [r, g, b] = hexToRgb(colorHex);

  if (!hasNonWinAnsi(text)) {
    doc.setFont("helvetica", weight);
    doc.setFontSize(opts.fontSizePt);
    doc.setTextColor(r, g, b);
    doc.text(text, x, baselineY, { align });
    return;
  }

  const lineH = opts.lineHeightMm ?? 4.6;
  const rendered = renderUnicodeLineToPng(text, {
    fontSizePt: opts.fontSizePt,
    weight,
    colorHex,
    lineHeightMm: lineH,
    maxWidthMm: opts.maxWidthMm,
  });

  if (!rendered) {
    doc.setFont("helvetica", weight);
    doc.setFontSize(opts.fontSizePt);
    doc.setTextColor(r, g, b);
    doc.text(text, x, baselineY, { align });
    return;
  }

  // Compensate for the tiny horizontal padding added inside renderUnicodeLineToPng
  const padMm = 8 / CANVAS_PX_PER_MM;
  let drawX = x - padMm;
  if (align === "center") drawX = x - rendered.widthMm / 2;
  if (align === "right") drawX = x - rendered.widthMm + padMm;

  // Match jsPDF baseline (approx. 1.1mm below visual midline for ~9.2pt text)
  const midlineOffset = (opts.fontSizePt / 9.2) * 1.1;
  const visualCenterY = baselineY - midlineOffset;
  const drawY = visualCenterY - rendered.heightMm / 2;

  doc.addImage(
    rendered.dataUrl,
    "PNG",
    drawX,
    drawY,
    rendered.widthMm,
    rendered.heightMm,
    undefined,
    "FAST"
  );
}

function splitSmartText(
  doc: import("jspdf").jsPDF,
  text: string,
  maxWidthMm: number,
  fontSizePt: number,
  weight: "normal" | "bold" = "normal"
): string[] {
  if (!hasNonWinAnsi(text)) {
    doc.setFont("helvetica", weight);
    doc.setFontSize(fontSizePt);
    return doc.splitTextToSize(text, maxWidthMm) as string[];
  }
  return wrapUnicodeText(text, maxWidthMm, fontSizePt, weight);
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
  const [{ jsPDF }] = await Promise.all([
    import("jspdf"),
    ensureWebFontsLoaded(),
  ]);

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

  const innerCardW = cardW - cardPadX * 2;
  const nameLines = splitSmartText(doc, `Nom : ${clientName}`, innerCardW, 9.2, "normal");
  const phoneLines = splitSmartText(doc, `Téléphone : ${clientPhone}`, innerCardW, 9.2, "normal");
  const wilayaLines = splitSmartText(doc, `Wilaya : ${clientWilaya}`, innerCardW, 9.2, "normal");
  const addressLines = splitSmartText(doc, `Adresse : ${clientAddress}`, innerCardW, 9.2, "normal");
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
  drawSmartLine(doc, `N° Facture : ${data.invoiceNumber}`, padX + cardPadX, cursorY + cardPadY + 3.2, {
    fontSizePt: 9.3,
    weight: "bold",
    colorHex: "#1A1A1A",
    lineHeightMm: lineH,
    maxWidthMm: innerCardW,
  });

  drawSmartLine(doc, `Date : ${formattedDate}`, padX + cardPadX, cursorY + cardPadY + 3.2 + lineH, {
    fontSizePt: 9.2,
    weight: "normal",
    colorHex: "#1A1A1A",
    lineHeightMm: lineH,
    maxWidthMm: innerCardW,
  });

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

  // Right card content (Arabic-safe HarfBuzz/BiDi per line)
  let rLineY = cursorY + cardPadY + 3.2;
  for (const line of rightLines) {
    drawSmartLine(doc, line, rightCardX + cardPadX, rLineY, {
      fontSizePt: 9.2,
      weight: "normal",
      colorHex: "#1A1A1A",
      lineHeightMm: lineH,
      maxWidthMm: innerCardW,
    });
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
  const rxPu = xDes + cols.des + cols.qty + cols.pu - 6;
  const rxTot = padX + contentW - 3;

  if (data.items.length === 0) {
    const rowH = 10;
    doc.setDrawColor(234, 234, 234);
    doc.setLineWidth(0.25);
    doc.line(padX, cursorY + rowH, pageW - padX, cursorY + rowH);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(107, 107, 107);
    doc.text("Aucun article", pageW / 2, cursorY + rowH / 2 + 1.1, { align: "center" });
    cursorY += rowH;
  } else {
    data.items.forEach((item, idx) => {
      const designation = formatInvoiceDesignation(item);
      const maxDesW = cols.des - 6;
      const wrapped = splitSmartText(doc, designation, maxDesW, 9.2, "normal");
      const rowH = Math.max(9.2, wrapped.length * 4.6 + 4.4);

      if (cursorY + rowH > footerReserveTop) {
        doc.addPage();
        doc.setFillColor(255, 255, 255);
        doc.rect(0, 0, pageW, pageH, "F");
        cursorY = padY;
        cursorY = drawTableHeader(doc, padX, cursorY, contentW, cols);
      }

      doc.setFillColor(255, 255, 255);
      doc.rect(padX, cursorY, contentW, rowH, "F");

      const midY = cursorY + rowH / 2 + 1.1;
      const qty = Number(item.qty || 0);
      const unitPrice = Number(item.unitPrice || 0);
      const lineDisc = Math.max(0, Number(item.lineDiscount || 0));
      const lineTotal = Math.max(0, unitPrice * qty - lineDisc);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.2);
      doc.setTextColor(26, 26, 26);
      doc.text(String(idx + 1), cxN, midY, { align: "center" });

      if (wrapped.length === 1) {
        drawSmartLine(doc, wrapped[0], xDes, midY, {
          fontSizePt: 9.2,
          weight: "normal",
          colorHex: "#1A1A1A",
          lineHeightMm: 4.8,
          maxWidthMm: maxDesW,
        });
      } else {
        const startTextY = cursorY + (rowH - (wrapped.length - 1) * 4.6) / 2 + 1.1;
        wrapped.forEach((ln, lIdx) => {
          drawSmartLine(doc, ln, xDes, startTextY + lIdx * 4.6, {
            fontSizePt: 9.2,
            weight: "normal",
            colorHex: "#1A1A1A",
            lineHeightMm: 4.6,
            maxWidthMm: maxDesW,
          });
        });
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.2);
      doc.setTextColor(26, 26, 26);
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
