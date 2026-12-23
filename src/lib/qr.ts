import QRCode from "qrcode";

export interface QrRenderOptions {
  size?: number;
  darkColor?: string;
  lightColor?: string;
  margin?: number;
}

const DEFAULT_DARK = "#64283E"; // Atelier Wine Deep Bordeaux
const DEFAULT_LIGHT = "#FFFDFB"; // Warm Porcelain Card

export function buildPublicProductUrl(code: string, origin?: string): string {
  const clean = encodeURIComponent(code.trim());
  const base =
    origin !== undefined
      ? origin.replace(/\/+$/, "")
      : typeof window !== "undefined"
        ? window.location.origin
        : "";
  return base ? `${base}/p/${clean}` : `/p/${clean}`;
}

export function extractProductCodeFromScan(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/p/")) {
      const url = trimmed.startsWith("http")
        ? new URL(trimmed)
        : new URL(trimmed, "https://atelier.local");
      const match = url.pathname.match(/\/p\/([^/?#]+)/i);
      if (match && match[1]) {
        return decodeURIComponent(match[1]).trim();
      }
    }
  } catch {
    // Fallback to raw scanned string
  }
  return trimmed;
}

export async function generateQrDataUrl(
  text: string,
  opts: QrRenderOptions = {}
): Promise<string> {
  const payload = text.trim() || "AFAF-EL-ASLI";
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: "M",
    margin: opts.margin ?? 1,
    width: opts.size ?? 240,
    color: {
      dark: opts.darkColor ?? DEFAULT_DARK,
      light: opts.lightColor ?? DEFAULT_LIGHT,
    },
  });
}

export async function generateQrSvgString(
  text: string,
  opts: QrRenderOptions = {}
): Promise<string> {
  const payload = text.trim() || "AFAF-EL-ASLI";
  return QRCode.toString(payload, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: opts.margin ?? 1,
    width: opts.size ?? 240,
    color: {
      dark: opts.darkColor ?? DEFAULT_DARK,
      light: opts.lightColor ?? DEFAULT_LIGHT,
    },
  });
}

function triggerDownload(href: string, filename: string) {
  if (typeof document === "undefined") return;
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadQrPng(
  text: string,
  filename: string,
  opts: QrRenderOptions = {}
): Promise<void> {
  const dataUrl = await generateQrDataUrl(text, { size: 720, margin: 2, ...opts });
  const safeName = filename.replace(/[^a-zA-Z0-9_-]/g, "-") || "product-qr";
  triggerDownload(dataUrl, `${safeName}.png`);
}

export async function downloadQrSvg(
  text: string,
  filename: string,
  opts: QrRenderOptions = {}
): Promise<void> {
  const svg = await generateQrSvgString(text, { size: 512, margin: 2, ...opts });
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const safeName = filename.replace(/[^a-zA-Z0-9_-]/g, "-") || "product-qr";
  triggerDownload(url, `${safeName}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
