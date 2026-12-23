export interface AtelierColor {
  id: string;
  code: string;
  nameAr: string;
  nameFr: string;
  hexCode: string;
  isActive: boolean;
  sortOrder: number;
}

export interface AtelierSize {
  id: string;
  scaleName: string;
  code: string;
  labelAr: string;
  labelFr: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AtelierUnit {
  id: string;
  code: string;
  nameAr: string;
  nameFr: string;
  precision: number;
  isActive: boolean;
}

export interface ProductionStage {
  id: string;
  code: string;
  nameAr: string;
  nameFr: string;
  sortOrder: number;
  colorHex: string;
  isQcGate: boolean;
  isActive: boolean;
}

export interface WarehouseItem {
  id: string;
  code: string;
  nameAr: string;
  nameFr: string;
  isDefault: boolean;
  locationAddress: string;
}

export interface VariantMatrixRow {
  key: string;
  include: boolean;
  colorCode: string;
  colorLabel: string;
  colorHex: string;
  sizeCode: string;
  sizeLabel: string;
  sku: string;
  barcode: string;
  sellingPrice: number;
  unitCost: number;
  openingStock: number;
  reorderLevel: number;
}

export const MODEL_IMAGE_SLOTS = [
  { key: "coverImageUrl", dbCol: "cover_image_url", ar: "صورة الغلاف", fr: "Couverture" },
  { key: "frontImageUrl", dbCol: "front_image_url", ar: "الجهة الأمامية", fr: "Face avant" },
  { key: "backImageUrl", dbCol: "back_image_url", ar: "الجهة الخلفية", fr: "Dos" },
  { key: "sideImageUrl", dbCol: "side_image_url", ar: "الجانب", fr: "Profil" },
  { key: "detailImageUrl", dbCol: "detail_image_url", ar: "تفاصيل القماش والتطريز", fr: "Détails" },
] as const;

export type ModelImageSlotKey = (typeof MODEL_IMAGE_SLOTS)[number]["key"];

export const DEFAULT_ATELIER_COLORS: AtelierColor[] = [
  { id: "default-blk", code: "BLK", nameAr: "أسود", nameFr: "Noir", hexCode: "#161515", isActive: true, sortOrder: 1 },
  { id: "default-ivr", code: "IVR", nameAr: "أبيض عاجي", nameFr: "Ivoire", hexCode: "#F3EDE2", isActive: true, sortOrder: 2 },
  { id: "default-bge", code: "BGE", nameAr: "بيج رملي", nameFr: "Beige Sable", hexCode: "#CDB79E", isActive: true, sortOrder: 3 },
  { id: "default-brn", code: "BRN", nameAr: "بني شوكولاتة", nameFr: "Marron Chocolat", hexCode: "#5A392B", isActive: true, sortOrder: 4 },
  { id: "default-win", code: "WIN", nameAr: "عنابي / قرونا", nameFr: "Bordeaux / Grenat", hexCode: "#64283E", isActive: true, sortOrder: 5 },
  { id: "default-kak", code: "KAK", nameAr: "أخضر عسكري", nameFr: "Vert Kaki", hexCode: "#4E5A3E", isActive: true, sortOrder: 6 },
  { id: "default-nvy", code: "NVY", nameAr: "كحلي ليلي", nameFr: "Bleu Nuit", hexCode: "#1D2D4C", isActive: true, sortOrder: 7 },
  { id: "default-gry", code: "GRY", nameAr: "رمادي أنثراسيت", nameFr: "Gris Anthracite", hexCode: "#6E7176", isActive: true, sortOrder: 8 },
  { id: "default-ros", code: "ROS", nameAr: "وردي بودري", nameFr: "Rose Poudré", hexCode: "#C9929B", isActive: true, sortOrder: 9 },
  { id: "default-brq", code: "BRQ", nameAr: "بريك / تيراكوتا", nameFr: "Brique / Terracotta", hexCode: "#A85442", isActive: true, sortOrder: 10 },
  { id: "default-emr", code: "EMR", nameAr: "أخضر زمردي", nameFr: "Vert Émeraude", hexCode: "#1D4D4A", isActive: true, sortOrder: 11 },
  { id: "default-plm", code: "PLM", nameAr: "برقوقي / موف", nameFr: "Prune", hexCode: "#4F2B42", isActive: true, sortOrder: 12 },
];

export const DEFAULT_ATELIER_SIZES: AtelierSize[] = [
  { id: "default-xs", scaleName: "LETTER", code: "XS", labelAr: "XS", labelFr: "XS", sortOrder: 1, isActive: true },
  { id: "default-s", scaleName: "LETTER", code: "S", labelAr: "S", labelFr: "S", sortOrder: 2, isActive: true },
  { id: "default-m", scaleName: "LETTER", code: "M", labelAr: "M", labelFr: "M", sortOrder: 3, isActive: true },
  { id: "default-l", scaleName: "LETTER", code: "L", labelAr: "L", labelFr: "L", sortOrder: 4, isActive: true },
  { id: "default-xl", scaleName: "LETTER", code: "XL", labelAr: "XL", labelFr: "XL", sortOrder: 5, isActive: true },
  { id: "default-xxl", scaleName: "LETTER", code: "XXL", labelAr: "XXL", labelFr: "XXL", sortOrder: 6, isActive: true },
  { id: "default-36", scaleName: "NUMERIC", code: "36", labelAr: "36", labelFr: "36", sortOrder: 10, isActive: true },
  { id: "default-38", scaleName: "NUMERIC", code: "38", labelAr: "38", labelFr: "38", sortOrder: 11, isActive: true },
  { id: "default-40", scaleName: "NUMERIC", code: "40", labelAr: "40", labelFr: "40", sortOrder: 12, isActive: true },
  { id: "default-42", scaleName: "NUMERIC", code: "42", labelAr: "42", labelFr: "42", sortOrder: 13, isActive: true },
  { id: "default-44", scaleName: "NUMERIC", code: "44", labelAr: "44", labelFr: "44", sortOrder: 14, isActive: true },
  { id: "default-46", scaleName: "NUMERIC", code: "46", labelAr: "46", labelFr: "46", sortOrder: 15, isActive: true },
  { id: "default-std", scaleName: "COUTURE", code: "STD", labelAr: "مقاس موحّد", labelFr: "Standard", sortOrder: 20, isActive: true },
  { id: "default-csm", scaleName: "COUTURE", code: "CSM", labelAr: "تفصيل خاص", labelFr: "Sur-mesure", sortOrder: 21, isActive: true },
];

export const DEFAULT_ATELIER_UNITS: AtelierUnit[] = [
  { id: "default-m", code: "m", nameAr: "متر", nameFr: "Mètre", precision: 2, isActive: true },
  { id: "default-cm", code: "cm", nameAr: "سنتيمتر", nameFr: "Centimètre", precision: 1, isActive: true },
  { id: "default-pcs", code: "pcs", nameAr: "قطعة", nameFr: "Pièce", precision: 0, isActive: true },
  { id: "default-kg", code: "kg", nameAr: "كيلوغرام", nameFr: "Kilogramme", precision: 3, isActive: true },
  { id: "default-g", code: "g", nameAr: "غرام", nameFr: "Gramme", precision: 1, isActive: true },
  { id: "default-roll", code: "roll", nameAr: "رول / لفة", nameFr: "Rouleau", precision: 1, isActive: true },
  { id: "default-pkg", code: "pkg", nameAr: "عبوة / رزمة", nameFr: "Paquet", precision: 0, isActive: true },
];

export const DEFAULT_PRODUCTION_STAGES: ProductionStage[] = [
  { id: "default-cut", code: "CUTTING", nameAr: "القص والتفصيل", nameFr: "Coupe", sortOrder: 1, colorHex: "#A67C37", isQcGate: false, isActive: true },
  { id: "default-sew", code: "SEWING", nameAr: "الخياطة", nameFr: "Couture", sortOrder: 2, colorHex: "#6D5BD0", isQcGate: false, isActive: true },
  { id: "default-emb", code: "EMBROIDERY", nameAr: "التطريز", nameFr: "Broderie", sortOrder: 3, colorHex: "#B45309", isQcGate: false, isActive: true },
  { id: "default-fin", code: "FINISHING", nameAr: "التشطيب والكي", nameFr: "Finitions", sortOrder: 4, colorHex: "#0E7490", isQcGate: false, isActive: true },
  { id: "default-qc", code: "QC", nameAr: "مراقبة الجودة", nameFr: "Contrôle Qualité", sortOrder: 5, colorHex: "#B42318", isQcGate: true, isActive: true },
  { id: "default-rdy", code: "READY", nameAr: "جاهز للمخزون", nameFr: "Prêt / Stock", sortOrder: 6, colorHex: "#047857", isQcGate: false, isActive: true },
];

export function sanitizeSkuSegment(raw: string, maxLen = 12): string {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
  return cleaned || "STD";
}

export function generateVariantSku(modelCode: string, colorCode: string, sizeCode: string): string {
  const m = sanitizeSkuSegment(modelCode, 18);
  const c = sanitizeSkuSegment(colorCode, 6);
  const s = sanitizeSkuSegment(sizeCode, 8);
  return `${m}-${c}-${s}`;
}

/**
 * Generates a deterministic 13-digit EAN-13-compatible numeric barcode from an SKU string
 * using internal GS1 prefix 200 (reserved for in-store / atelier labeling).
 */
export function generateVariantBarcode(sku: string): string {
  const normalized = sku.trim().toUpperCase();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const body = `200${String(hash % 1_000_000_000).padStart(9, "0")}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(body[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${body}${checkDigit}`;
}

export function buildVariantMatrix(params: {
  modelCode: string;
  colors: Array<{ code: string; label: string; hexCode: string }>;
  sizes: Array<{ code: string; label: string }>;
  defaultSellingPrice: number;
  defaultUnitCost: number;
  defaultReorderLevel?: number;
  existingByKey?: Record<string, Partial<VariantMatrixRow>>;
}): VariantMatrixRow[] {
  const {
    modelCode,
    colors,
    sizes,
    defaultSellingPrice,
    defaultUnitCost,
    defaultReorderLevel = 2,
    existingByKey = {},
  } = params;

  const seenSkus = new Set<string>();
  const rows: VariantMatrixRow[] = [];

  for (const color of colors) {
    for (const size of sizes) {
      const key = `${color.code}__${size.code}`;
      const baseSku = generateVariantSku(modelCode, color.code, size.code);
      let sku = existingByKey[key]?.sku || baseSku;
      if (seenSkus.has(sku)) {
        let suffix = 2;
        while (seenSkus.has(`${sku}-${suffix}`)) suffix++;
        sku = `${sku}-${suffix}`;
      }
      seenSkus.add(sku);
      const prev = existingByKey[key];
      rows.push({
        key,
        include: prev?.include ?? true,
        colorCode: color.code,
        colorLabel: color.label,
        colorHex: color.hexCode,
        sizeCode: size.code,
        sizeLabel: size.label,
        sku,
        barcode: prev?.barcode || generateVariantBarcode(sku),
        sellingPrice: prev?.sellingPrice ?? Math.max(0, Number(defaultSellingPrice) || 0),
        unitCost: prev?.unitCost ?? Math.max(0, Number(defaultUnitCost) || 0),
        openingStock: prev?.openingStock ?? 0,
        reorderLevel: prev?.reorderLevel ?? defaultReorderLevel,
      });
    }
  }

  return rows;
}

/** Full 5-entity HTML escaping for standalone print templates (prevents XSS). */
export function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates deterministic bar pattern widths for inline SVG barcode rendering
 * (no external network requests or untrusted SVG injection).
 */
export function computeBarcodeBars(code: string): Array<{ x: number; w: number }> {
  const safe = code.trim() || "2000000000000";
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 0;

  // Start guard
  bars.push({ x: cursor, w: 2 });
  cursor += 4;
  bars.push({ x: cursor, w: 2 });
  cursor += 4;

  for (let i = 0; i < safe.length; i++) {
    const c = safe.charCodeAt(i);
    for (let b = 0; b < 4; b++) {
      const bit = (c >> b) & 1;
      const barW = bit ? 2 : 1;
      const gapW = ((c >> (b + 1)) & 1) ? 2 : 1;
      bars.push({ x: cursor, w: barW });
      cursor += barW + gapW;
    }
  }

  // End guard
  bars.push({ x: cursor, w: 2 });
  cursor += 4;
  bars.push({ x: cursor, w: 2 });

  return bars;
}

export function computeBarcodeSvgMarkup(code: string, width = 180, height = 42): string {
  const bars = computeBarcodeBars(code);
  const last = bars[bars.length - 1];
  const viewW = last ? last.x + last.w : 100;
  const rects = bars.map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="32" fill="#141210" />`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewW} 32" width="${width}" height="${height}" preserveAspectRatio="none">${rects}</svg>`;
}

export async function openPrintableBarcodeLabels(params: {
  houseName: string;
  widthMm: number;
  heightMm: number;
  includeQr?: boolean;
  logoUrl?: string;
  labels: Array<{
    title: string;
    sku: string;
    barcode: string;
    meta: string;
    price?: string;
    qrDataUrl?: string;
  }>;
}) {
  if (typeof window === "undefined" || params.labels.length === 0) return;
  const w = Math.max(34, Math.min(120, Math.round(params.widthMm || 50)));
  const h = Math.max(24, Math.min(100, Math.round(params.heightMm || 35)));
  const logoSrc = params.logoUrl || `${window.location.origin}/assets/logo_af_crest.webp`;
  const cards = params.labels
    .map((lbl) => {
      const safeQr =
        lbl.qrDataUrl && lbl.qrDataUrl.startsWith("data:image/")
          ? `<img class="qr" src="${escapeHtml(lbl.qrDataUrl)}" alt="QR" />`
          : "";
      return `
      <div class="label">
        <div class="brand-bar">
          ${safeQr ? `<img class="crest" src="${escapeHtml(logoSrc)}" alt="AF" />` : ""}
          <span class="house">${escapeHtml(params.houseName)}</span>
        </div>
        <div class="title">${escapeHtml(lbl.title)}</div>
        <div class="meta">${escapeHtml(lbl.meta)}</div>
        <div class="visual">
          ${safeQr}
          <div class="bar-col">
            <div class="bars">${computeBarcodeSvgMarkup(lbl.barcode || lbl.sku, safeQr ? 115 : 160, safeQr ? 26 : 34)}</div>
            <div class="code">${escapeHtml(lbl.barcode || lbl.sku)}</div>
          </div>
        </div>
        <div class="foot"><span>${escapeHtml(lbl.sku)}</span>${lbl.price ? `<strong>${escapeHtml(lbl.price)}</strong>` : ""}</div>
      </div>`;
    })
    .join("");

  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>Atelier Wine Tags</title>
  <style>
    @page { margin: 4mm; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; color: #382B29; }
    .grid { display: flex; flex-wrap: wrap; gap: 4mm; }
    .label { width: ${w}mm; min-height: ${h}mm; border: 1px dashed #C5B2A7; padding: 2mm 2.5mm; box-sizing: border-box; page-break-inside: avoid; display: flex; flex-direction: column; justify-content: space-between; text-align: center; background: #FFFDFB; }
    .brand-bar { display: flex; align-items: center; justify-content: center; gap: 1.5mm; border-bottom: 0.4mm solid #B18B56; padding-bottom: 0.8mm; margin-bottom: 0.8mm; }
    .crest { width: 4.5mm; height: 4.5mm; object-fit: contain; background: #64283E; border-radius: 1mm; padding: 0.4mm; }
    .house { font-size: 6.5px; letter-spacing: 0.08em; font-weight: 700; color: #64283E; }
    .title { font-size: 8.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta { font-size: 7px; color: #6B5A56; }
    .visual { display: flex; align-items: center; justify-content: center; gap: 1.5mm; margin: 1mm 0; }
    .qr { width: 14mm; height: 14mm; object-fit: contain; flex-shrink: 0; }
    .bar-col { display: flex; flex-direction: column; align-items: center; min-width: 0; }
    .bars { display: flex; justify-content: center; }
    .code { font-family: monospace; font-size: 6.5px; letter-spacing: 0.05em; }
    .foot { display: flex; justify-content: space-between; font-size: 7.5px; font-family: monospace; border-top: 0.3mm solid #C5B2A7; padding-top: 0.8mm; margin-top: 0.8mm; color: #64283E; }
  </style></head><body><div class="grid">${cards}</div><script>window.onload=()=>setTimeout(()=>window.print(),150);</script></body></html>`;

  const win = window.open("", "_blank", "noopener,noreferrer,width=780,height=640");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function openPrintableWorkOrder(params: {
  houseName: string;
  orderCode: string;
  modelName: string;
  modelCode: string;
  color: string;
  size: string;
  qty: number;
  artisan: string;
  stage: string;
  dueDate: string;
  qrDataUrl?: string;
  bomLines: Array<{ name: string; qty: string; note?: string }>;
  notes?: string;
}) {
  if (typeof window === "undefined") return;
  const rows = params.bomLines
    .map(
      (b) => `<tr><td>${escapeHtml(b.name)}</td><td style="font-family:monospace">${escapeHtml(b.qty)}</td><td>${escapeHtml(b.note || "-")}</td></tr>`
    )
    .join("");
  const safeQr =
    params.qrDataUrl && params.qrDataUrl.startsWith("data:image/")
      ? `<img src="${escapeHtml(params.qrDataUrl)}" style="width:68px;height:68px;border:1px solid #C5B2A7;border-radius:8px;padding:3px" alt="QR" />`
      : "";
  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${escapeHtml(params.orderCode)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 20px; color: #382B29; background: #FFFDFB; }
    .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #64283E; padding-bottom: 12px; margin-bottom: 16px; gap: 12px; }
    h1 { margin: 0; font-size: 18px; color: #64283E; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; font-size: 12px; }
    .box { border: 1px solid #C5B2A7; border-radius: 8px; padding: 8px; background: #F4EEE7; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
    th, td { border: 1px solid #C5B2A7; padding: 7px; text-align: right; }
    th { background: #64283E; color: #F4EEE7; }
    .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-top: 32px; font-size: 11px; }
    .sig div { border-top: 1px solid #64283E; padding-top: 6px; text-align: center; }
  </style></head><body>
    <div class="head">
      <div><h1>${escapeHtml(params.houseName)}</h1><div>بطاقة أمر إنتاج — Fiche d'Ordre de Production</div></div>
      <div style="display:flex;align-items:center;gap:12px">
        ${safeQr}
        <div style="text-align:left;font-family:monospace"><strong>${escapeHtml(params.orderCode)}</strong><div>${escapeHtml(params.dueDate)}</div></div>
      </div>
    </div>
    <div class="grid">
      <div class="box"><strong>الموديل:</strong> ${escapeHtml(params.modelName)} (${escapeHtml(params.modelCode)})</div>
      <div class="box"><strong>اللون / المقاس:</strong> ${escapeHtml(params.color)} • ${escapeHtml(params.size)}</div>
      <div class="box"><strong>الكمية:</strong> ${escapeHtml(params.qty)} قطعة</div>
      <div class="box"><strong>الحرفية:</strong> ${escapeHtml(params.artisan || "-")}</div>
      <div class="box"><strong>المرحلة:</strong> ${escapeHtml(params.stage)}</div>
      <div class="box"><strong>الباركود:</strong> ${computeBarcodeSvgMarkup(params.orderCode, 140, 26)}</div>
    </div>
    <table><thead><tr><th>المادة الأولية / المادة</th><th>الكمية المطلوبة</th><th>ملاحظة</th></tr></thead><tbody>${rows || '<tr><td colspan="3">—</td></tr>'}</tbody></table>
    ${params.notes ? `<p style="font-size:12px;margin-top:12px"><strong>ملاحظات:</strong> ${escapeHtml(params.notes)}</p>` : ""}
    <div class="sig"><div>القص والتفصيل</div><div>الخياطة والتطريز</div><div>مراقبة الجودة (QC)</div></div>
    <script>window.onload=()=>setTimeout(()=>window.print(),150);</script>
  </body></html>`;
  const win = window.open("", "_blank", "noopener,noreferrer,width=820,height=640");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

function safeInvoiceAssetUrl(raw: string | null | undefined, origin: string): string {
  const fallback = `${origin}/assets/logo_af_crest.webp`;
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return `${origin}${trimmed}`;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return fallback;
}

export function openPrintableInvoice(params: {
  format: "a4" | "thermal";
  lang: "ar" | "fr";
  logoUrl?: string | null;
  houseNameAr: string;
  houseNameFr: string;
  address?: string;
  phone?: string;
  taxIds?: { nif?: string; nis?: string; rc?: string; ai?: string };
  invoiceNumber: string;
  issueDate: string;
  dueDate?: string;
  statusLabel: string;
  paymentMethodLabel: string;
  customerName: string;
  customerPhone?: string;
  customerCity?: string;
  items: Array<{
    name: string;
    sku?: string;
    color?: string;
    size?: string;
    qty: number;
    unitPrice: string;
    lineDiscount?: string;
    lineTotal: string;
  }>;
  subtotal: string;
  discount?: string;
  total: string;
  paid: string;
  remaining: string;
  notes?: string;
  footer?: string;
  qrDataUrl?: string;
}) {
  if (typeof window === "undefined") return;
  const isAr = params.lang === "ar";
  const isThermal = params.format === "thermal";
  const dir = isAr ? "rtl" : "ltr";
  const align = isAr ? "right" : "left";
  const alignOpp = isAr ? "left" : "right";
  const logoSrc = safeInvoiceAssetUrl(params.logoUrl, window.location.origin);

  const taxParts = [
    params.taxIds?.nif ? `NIF: ${escapeHtml(params.taxIds.nif)}` : "",
    params.taxIds?.nis ? `NIS: ${escapeHtml(params.taxIds.nis)}` : "",
    params.taxIds?.rc ? `RC: ${escapeHtml(params.taxIds.rc)}` : "",
    params.taxIds?.ai ? `AI: ${escapeHtml(params.taxIds.ai)}` : "",
  ].filter(Boolean);

  const safeQr =
    params.qrDataUrl && params.qrDataUrl.startsWith("data:image/")
      ? `<img class="qr" src="${escapeHtml(params.qrDataUrl)}" alt="QR" />`
      : "";

  const rowsHtml = params.items
    .map((it, idx) => {
      const meta = [it.color, it.size, it.sku].filter(Boolean).map(escapeHtml).join(" • ");
      if (isThermal) {
        return `<tr>
          <td>
            <div class="it-name">${escapeHtml(it.name)}</div>
            ${meta ? `<div class="it-meta">${meta}</div>` : ""}
            <div class="it-meta">${escapeHtml(it.qty)} × ${escapeHtml(it.unitPrice)}${it.lineDiscount ? ` (-${escapeHtml(it.lineDiscount)})` : ""}</div>
          </td>
          <td class="num">${escapeHtml(it.lineTotal)}</td>
        </tr>`;
      }
      return `<tr>
        <td class="idx">${idx + 1}</td>
        <td>
          <div class="it-name">${escapeHtml(it.name)}</div>
          ${meta ? `<div class="it-meta">${meta}</div>` : ""}
        </td>
        <td class="ctr num">${escapeHtml(it.qty)}</td>
        <td class="opp num">${escapeHtml(it.unitPrice)}</td>
        <td class="opp num">${escapeHtml(it.lineDiscount || "—")}</td>
        <td class="opp num bold">${escapeHtml(it.lineTotal)}</td>
      </tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html dir="${dir}" lang="${params.lang}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.invoiceNumber)} — ${escapeHtml(params.houseNameFr || params.houseNameAr)}</title>
  <style>
    @page { size: ${isThermal ? "80mm auto" : "A4 portrait"}; margin: ${isThermal ? "3mm" : "12mm"}; }
    * { box-sizing: border-box; }
    body {
      font-family: "IBM Plex Sans Arabic", system-ui, -apple-system, sans-serif;
      margin: 0;
      padding: ${isThermal ? "4px" : "0"};
      color: #382B29;
      background: #FFFDFB;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: ${isThermal ? "72mm" : "100%"};
      margin: 0 auto;
      background: #FFFDFB;
      border: ${isThermal ? "none" : "1px solid #C5B2A7"};
      border-radius: ${isThermal ? "0" : "12px"};
      overflow: hidden;
    }
    .header {
      background: #64283E;
      color: #F4EEE7;
      padding: ${isThermal ? "10px 8px" : "20px 24px"};
      display: flex;
      flex-direction: ${isThermal ? "column" : "row"};
      align-items: center;
      justify-content: space-between;
      gap: ${isThermal ? "6px" : "16px"};
      text-align: ${isThermal ? "center" : align};
      border-bottom: 3px solid #B18B56;
    }
    .brand { display: flex; flex-direction: ${isThermal ? "column" : "row"}; align-items: center; gap: ${isThermal ? "6px" : "14px"}; }
    .logo-box {
      width: ${isThermal ? "44px" : "58px"};
      height: ${isThermal ? "44px" : "58px"};
      border-radius: 12px;
      background: #4E1F30;
      border: 1px solid rgba(228, 208, 174, 0.45);
      display: flex; align-items: center; justify-content: center;
      padding: 5px;
      flex-shrink: 0;
    }
    .logo-box img { width: 100%; height: 100%; object-fit: contain; }
    .house-ar { font-size: ${isThermal ? "13px" : "19px"}; font-weight: 700; color: #FFFDFB; }
    .house-fr { font-size: ${isThermal ? "10px" : "12px"}; letter-spacing: 0.08em; color: #E4D0AE; text-transform: uppercase; }
    .house-contact { font-size: ${isThermal ? "9px" : "11px"}; color: #F4EEE7; opacity: 0.9; margin-top: 2px; }
    .inv-badge {
      text-align: ${isThermal ? "center" : alignOpp};
      font-family: ui-monospace, monospace;
    }
    .inv-title { font-size: ${isThermal ? "11px" : "14px"}; font-weight: 700; color: #E4D0AE; letter-spacing: 0.06em; }
    .inv-num { font-size: ${isThermal ? "12px" : "16px"}; font-weight: 700; color: #FFFDFB; margin-top: 2px; }
    .body { padding: ${isThermal ? "8px 4px" : "20px 24px"}; }
    .tax-strip {
      display: flex; flex-wrap: wrap; justify-content: center; gap: 12px;
      font-family: ui-monospace, monospace;
      font-size: ${isThermal ? "8.5px" : "10.5px"};
      color: #6B5A56;
      background: #F4EEE7;
      border-bottom: 1px solid #C5B2A7;
      padding: 6px 10px;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: ${isThermal ? "1fr" : "1fr 1fr"};
      gap: ${isThermal ? "8px" : "14px"};
      margin-bottom: ${isThermal ? "10px" : "18px"};
      font-size: ${isThermal ? "10px" : "12px"};
    }
    .box {
      border: 1px solid #C5B2A7;
      border-radius: 8px;
      padding: ${isThermal ? "7px 8px" : "10px 12px"};
      background: #F4EEE7;
    }
    .box-title { font-size: ${isThermal ? "9px" : "10px"}; font-weight: 700; color: #64283E; margin-bottom: 4px; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; font-size: ${isThermal ? "10px" : "12px"}; }
    th {
      background: #64283E;
      color: #F4EEE7;
      padding: ${isThermal ? "5px 4px" : "9px 10px"};
      font-weight: 600;
      text-align: ${align};
    }
    td {
      border-bottom: 1px solid rgba(197, 178, 167, 0.6);
      padding: ${isThermal ? "6px 4px" : "9px 10px"};
      vertical-align: top;
    }
    .it-name { font-weight: 700; color: #382B29; }
    .it-meta { font-size: ${isThermal ? "8.5px" : "10.5px"}; color: #6B5A56; font-family: ui-monospace, monospace; margin-top: 2px; }
    .idx { width: 28px; text-align: center; color: #6B5A56; font-family: ui-monospace, monospace; }
    .ctr { text-align: center; }
    .opp { text-align: ${alignOpp}; }
    .num { font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .bold { font-weight: 700; color: #64283E; }
    .totals {
      margin-top: 14px;
      margin-${align}: ${isThermal ? "0" : "auto"};
      width: ${isThermal ? "100%" : "290px"};
      font-size: ${isThermal ? "10.5px" : "12.5px"};
    }
    .tot-row { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed rgba(197, 178, 167, 0.6); }
    .tot-net {
      display: flex; justify-content: space-between; padding: 8px 10px; margin-top: 4px;
      background: #64283E; color: #F4EEE7; border-radius: 6px; font-weight: 700; font-size: ${isThermal ? "12px" : "14px"};
    }
    .tot-rem { color: #991B1B; font-weight: 700; }
    .notes {
      margin-top: 14px; padding: 9px 12px; border: 1px dashed #B18B56; border-radius: 8px;
      font-size: ${isThermal ? "9.5px" : "11.5px"}; background: #FFFDFB;
    }
    .footer {
      margin-top: 18px; padding-top: 12px; border-top: 1px solid #C5B2A7;
      display: flex; flex-direction: ${isThermal ? "column" : "row"};
      align-items: center; justify-content: space-between; gap: 12px;
      font-size: ${isThermal ? "9px" : "11px"}; color: #6B5A56;
      text-align: ${isThermal ? "center" : align};
    }
    .qr { width: ${isThermal ? "58px" : "70px"}; height: ${isThermal ? "58px" : "70px"}; border: 1px solid #C5B2A7; border-radius: 8px; padding: 3px; background: #FFF; }
    .sig-row {
      margin-top: 28px; display: grid; grid-template-columns: 1fr 1fr; gap: 40px; font-size: 11px; color: #6B5A56;
    }
    .sig-box { border-top: 1px solid #64283E; padding-top: 6px; text-align: center; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <div class="logo-box"><img src="${escapeHtml(logoSrc)}" alt="Logo" /></div>
        <div>
          <div class="house-ar">${escapeHtml(params.houseNameAr)}</div>
          <div class="house-fr">${escapeHtml(params.houseNameFr)}</div>
          ${params.address || params.phone ? `<div class="house-contact">${escapeHtml([params.address, params.phone].filter(Boolean).join(" • "))}</div>` : ""}
        </div>
      </div>
      <div class="inv-badge">
        <div class="inv-title">${isAr ? "فاتورة بيع — FACTURE" : "FACTURE"}</div>
        <div class="inv-num">${escapeHtml(params.invoiceNumber)}</div>
      </div>
    </div>

    ${taxParts.length > 0 ? `<div class="tax-strip">${taxParts.map((p) => `<span>${p}</span>`).join("")}</div>` : ""}

    <div class="body">
      <div class="meta-grid">
        <div class="box">
          <div class="box-title">${isAr ? "بيانات الزبونة / Client" : "Client"}</div>
          <div><strong>${escapeHtml(params.customerName)}</strong></div>
          ${params.customerPhone ? `<div class="num">${escapeHtml(params.customerPhone)}</div>` : ""}
          ${params.customerCity ? `<div>${escapeHtml(params.customerCity)}</div>` : ""}
        </div>
        <div class="box">
          <div class="box-title">${isAr ? "تفاصيل الفاتورة / Détails" : "Détails Facture"}</div>
          <div>${isAr ? "تاريخ الإصدار:" : "Date :"} <strong class="num">${escapeHtml(params.issueDate)}</strong></div>
          ${params.dueDate ? `<div>${isAr ? "تاريخ الاستحقاق:" : "Échéance :"} <span class="num">${escapeHtml(params.dueDate)}</span></div>` : ""}
          <div>${isAr ? "طريقة الدفع:" : "Paiement :"} <strong>${escapeHtml(params.paymentMethodLabel)}</strong> • ${escapeHtml(params.statusLabel)}</div>
        </div>
      </div>

      <table>
        <thead>
          ${
            isThermal
              ? `<tr><th>${isAr ? "المنتج" : "Article"}</th><th class="opp">${isAr ? "المجموع" : "Total"}</th></tr>`
              : `<tr>
                  <th class="ctr">#</th>
                  <th>${isAr ? "المنتج / المواصفات" : "Article / Détails"}</th>
                  <th class="ctr">${isAr ? "الكمية" : "Qté"}</th>
                  <th class="opp">${isAr ? "سعر الوحدة" : "P.U."}</th>
                  <th class="opp">${isAr ? "التخفيض" : "Remise"}</th>
                  <th class="opp">${isAr ? "الإجمالي" : "Total"}</th>
                </tr>`
          }
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="totals">
        <div class="tot-row"><span>${isAr ? "المجموع الفرعي:" : "Sous-total :"}</span><span class="num">${escapeHtml(params.subtotal)}</span></div>
        ${params.discount ? `<div class="tot-row"><span>${isAr ? "التخفيض:" : "Remise :"}</span><span class="num">-${escapeHtml(params.discount)}</span></div>` : ""}
        <div class="tot-net"><span>${isAr ? "الصافي للدفع:" : "Net à payer :"}</span><span class="num">${escapeHtml(params.total)}</span></div>
        <div class="tot-row"><span>${isAr ? "المدفوع:" : "Payé :"}</span><span class="num">${escapeHtml(params.paid)}</span></div>
        <div class="tot-row tot-rem"><span>${isAr ? "المتبقي:" : "Reste à payer :"}</span><span class="num">${escapeHtml(params.remaining)}</span></div>
      </div>

      ${params.notes ? `<div class="notes"><strong>${isAr ? "ملاحظات:" : "Notes :"}</strong> ${escapeHtml(params.notes)}</div>` : ""}

      ${!isThermal ? `<div class="sig-row"><div class="sig-box">${isAr ? "توقيع الدار / Cachet" : "Signature Maison"}</div><div class="sig-box">${isAr ? "توقيع الزبونة / Client" : "Signature Client"}</div></div>` : ""}

      <div class="footer">
        <div>${escapeHtml(params.footer || (isAr ? "شكراً لثقتكم بدار عفاف الأصلي للأزياء الراقية" : "Merci pour votre confiance — Maison AFAF EL ASLI"))}</div>
        ${safeQr}
      </div>
    </div>
  </div>
  <script>window.onload=()=>setTimeout(()=>window.print(),200);</script>
</body>
</html>`;

  const win = window.open("", "_blank", "noopener,noreferrer,width=860,height=760");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
