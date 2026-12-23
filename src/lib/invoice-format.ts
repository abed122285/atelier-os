/**
 * Formatting helpers for AFAF EL ASSLI official A4 French invoices.
 * Keeps dates timezone-safe (DD/MM/YYYY) and amounts in Algerian French
 * accounting notation (e.g., "280 500,00").
 */

export interface InvoiceStatusBadgeMeta {
  label: "PAYÉE" | "PARTIELLE" | "IMPAYÉE" | "ANNULÉE";
  bg: string;
  border: string;
  text: string;
}

/**
 * Formats an ISO date string, timestamp, or Date object strictly as DD/MM/YYYY.
 * Extracts YYYY-MM-DD directly when present so timezone offsets never shift the day.
 */
export function formatInvoiceDate(input: string | Date | null | undefined): string {
  if (!input) return "—";

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return "—";

    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (isoMatch) {
      return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }

    const frMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
    if (frMatch) {
      return trimmed;
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return trimmed;
    const dd = String(parsed.getDate()).padStart(2, "0");
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const yyyy = parsed.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  if (Number.isNaN(input.getTime())) return "—";
  const dd = String(input.getDate()).padStart(2, "0");
  const mm = String(input.getMonth() + 1).padStart(2, "0");
  const yyyy = input.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Formats a numeric amount in French Algerian accounting notation with space
 * thousands separator and comma decimal (e.g., "280 500,00").
 * Pass `asciiSpace: true` when rendering with jsPDF standard built-in fonts.
 */
export function formatInvoiceDZD(
  amount: number | string | null | undefined,
  opts?: { asciiSpace?: boolean }
): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const fixed = safe.toFixed(2);
  const [intPartRaw, decPart] = fixed.split(".");
  const isNeg = intPartRaw.startsWith("-");
  const intDigits = isNeg ? intPartRaw.slice(1) : intPartRaw;
  const sep = opts?.asciiSpace ? " " : "\u00A0";
  const grouped = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return `${isNeg ? "-" : ""}${grouped},${decPart}`;
}

/**
 * Maps internal payment status enums to the official French pill badge labels and colors.
 */
export function getInvoiceStatusLabel(status: string | null | undefined): InvoiceStatusBadgeMeta {
  const normalized = String(status || "").trim().toUpperCase();

  if (normalized === "PAID" || normalized === "PAYÉE" || normalized === "PAYEE") {
    return {
      label: "PAYÉE",
      bg: "#EAF4EE",
      border: "#B7D4C2",
      text: "#2E6F40",
    };
  }

  if (
    normalized === "PARTIALLY_PAID" ||
    normalized === "PARTIAL" ||
    normalized === "PARTIELLE"
  ) {
    return {
      label: "PARTIELLE",
      bg: "#FEF5E7",
      border: "#E6C792",
      text: "#8A5A10",
    };
  }

  if (normalized === "CANCELLED" || normalized === "CANCELED" || normalized === "ANNULÉE" || normalized === "ANNULEE") {
    return {
      label: "ANNULÉE",
      bg: "#F3F4F6",
      border: "#D1D5DB",
      text: "#4B5563",
    };
  }

  return {
    label: "IMPAYÉE",
    bg: "#FBECEC",
    border: "#E5B9B9",
    text: "#912F2F",
  };
}

/**
 * Formats an invoice line item designation as:
 * "{productName} — {color} (T. {size})"
 * Gracefully omits missing color or size segments.
 */
export function formatInvoiceDesignation(item: {
  name?: string | null;
  color?: string | null;
  size?: string | null;
}): string {
  const baseName = String(item.name || "").trim() || "Article Couture";
  const color = String(item.color || "").trim();
  const size = String(item.size || "").trim();

  let out = baseName;
  if (color) out += ` — ${color}`;
  if (size) out += ` (T. ${size})`;
  return out;
}

/**
 * Sanitizes an invoice number into a safe filename fragment for PDF download.
 */
export function buildInvoicePdfFilename(invoiceNumber: string | null | undefined): string {
  const clean = String(invoiceNumber || "FAC")
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `Facture_${clean || "ATELIER"}.pdf`;
}
