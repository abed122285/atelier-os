/**
 * ATELIER OS V17.1 — Apparel Core Engineering Math & Label Printing
 * Pure, deterministic helpers grounded in Karpan ERP / Online Clothing Study formulas:
 * - Woven marker consumption (m/garment)
 * - Knit GSM consumption (g/garment)
 * - Net-to-buy MRP helper
 * - Shade Group 555 consistency validator
 * - Bundle split generator (Ticket de Paquet)
 * - Hardened 45x35mm QR thermal label HTML print template (all 5 XSS entities escaped)
 */

import { escapeHtml } from "@/lib/catalog";

export function calcWovenBomGrossMeters(params: {
  markerLengthM: number;
  garmentsInMarker: number;
  shrinkagePct?: number;
  wastagePct?: number;
}): number {
  const marker = Math.max(0, Number(params.markerLengthM || 0));
  const garments = Math.max(1, Math.floor(Number(params.garmentsInMarker || 1)));
  const shrink = Math.max(0, Number(params.shrinkagePct || 0));
  const waste = Math.max(0, Number(params.wastagePct || 0));
  return Number(((marker / garments) * (1 + (shrink + waste) / 100)).toFixed(3));
}

export function calcKnitBomGrossGrams(params: {
  markerAreaM2: number;
  gsm: number;
  processLossPct?: number;
}): number {
  const area = Math.max(0, Number(params.markerAreaM2 || 0));
  const gsm = Math.max(0, Number(params.gsm || 0));
  const loss = Math.max(0, Number(params.processLossPct || 0));
  return Number((area * gsm * (1 + loss / 100)).toFixed(2));
}

export function calcNetToBuy(params: {
  bomQtyPerUnit: number;
  orderQty: number;
  excessPct?: number;
  freeUnreservedStock: number;
}): number {
  const required =
    Math.max(0, Number(params.bomQtyPerUnit || 0)) *
    Math.max(0, Number(params.orderQty || 0)) *
    (1 + Math.max(0, Number(params.excessPct || 0)) / 100);
  return Number(Math.max(0, required - Math.max(0, Number(params.freeUnreservedStock || 0))).toFixed(3));
}

export function calcCuttingPlannedPieces(
  sizeRatio: Record<string, number>,
  totalPlies: number
): { totalRatio: number; plannedPieces: number; perSize: Record<string, number> } {
  const plies = Math.max(1, Math.floor(Number(totalPlies || 1)));
  const perSize: Record<string, number> = {};
  let totalRatio = 0;
  for (const [size, rawRatio] of Object.entries(sizeRatio || {})) {
    const r = Math.max(0, Math.floor(Number(rawRatio || 0)));
    if (r <= 0) continue;
    perSize[size] = r * plies;
    totalRatio += r;
  }
  return { totalRatio, plannedPieces: totalRatio * plies, perSize };
}

/**
 * Shade Group 555 Consistency Check:
 * Returns unique shade groups across selected rolls and whether all match.
 */
export function checkShadeGroupConsistency(
  rolls: Array<{ shadeGroup: string; dyeLot?: string }>,
  expectedShadeGroup?: string
): { consistent: boolean; shadeGroups: string[]; dyeLots: string[] } {
  const shadeSet = new Set<string>();
  const lotSet = new Set<string>();
  if (expectedShadeGroup && expectedShadeGroup.trim()) {
    shadeSet.add(expectedShadeGroup.trim().toUpperCase());
  }
  for (const r of rolls) {
    if (r.shadeGroup && r.shadeGroup.trim()) {
      shadeSet.add(r.shadeGroup.trim().toUpperCase());
    }
    if (r.dyeLot && r.dyeLot.trim()) {
      lotSet.add(r.dyeLot.trim().toUpperCase());
    }
  }
  return {
    consistent: shadeSet.size <= 1,
    shadeGroups: Array.from(shadeSet),
    dyeLots: Array.from(lotSet),
  };
}

export function computeBundleSplits(
  orderCode: string,
  size: string,
  totalPieces: number,
  bundleSize: number,
  startIndex = 1
): Array<{ bundleCode: string; size: string; qtyPieces: number; index: number }> {
  const qty = Math.max(0, Math.floor(Number(totalPieces || 0)));
  const maxPerBundle = Math.max(1, Math.floor(Number(bundleSize || qty || 1)));
  const safeOrder = orderCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const safeSize = size.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "") || "STD";
  const result: Array<{ bundleCode: string; size: string; qtyPieces: number; index: number }> = [];
  let remaining = qty;
  let idx = startIndex;
  while (remaining > 0) {
    const take = Math.min(remaining, maxPerBundle);
    result.push({
      bundleCode: `${safeOrder}-${safeSize}-B${String(idx).padStart(2, "0")}`,
      size,
      qtyPieces: take,
      index: idx,
    });
    remaining -= take;
    idx += 1;
  }
  return result;
}

export interface PrintableBundleLabel {
  bundleCode: string;
  orderCode: string;
  modelName: string;
  color: string;
  size: string;
  qtyPieces: number;
  partCount: number;
  plyRange?: string;
  rollCode?: string;
  dyeLot?: string;
  shadeGroup?: string;
  status: string;
  qrDataUrl?: string;
  isRecut?: boolean;
}

/**
 * Opens an isolated print window for 45x35mm (default) or custom-size thermal Bundle QR labels.
 * Every interpolated field passes through 5-entity escapeHtml to prevent stored XSS.
 */
export function openPrintableBundleLabels(params: {
  houseName: string;
  widthMm?: number;
  heightMm?: number;
  labels: PrintableBundleLabel[];
}): boolean {
  if (typeof window === "undefined") return false;
  const w = Math.max(30, Math.min(100, Number(params.widthMm) || 45));
  const h = Math.max(25, Math.min(100, Number(params.heightMm) || 35));
  const cards = params.labels
    .map((lbl) => {
      const safeQr =
        lbl.qrDataUrl && /^data:image\/(png|jpeg|webp);base64,/i.test(lbl.qrDataUrl)
          ? `<img class="qr" src="${escapeHtml(lbl.qrDataUrl)}" alt="QR" />`
          : `<div class="qr-ph">QR</div>`;
      const lotInfo = [
        lbl.rollCode ? `R:${lbl.rollCode}` : "",
        lbl.dyeLot ? `L:${lbl.dyeLot}` : "",
        lbl.shadeGroup ? `SG:${lbl.shadeGroup}` : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<div class="lbl">
        <div class="top">
          <span class="house">${escapeHtml(params.houseName)}</span>
          <span class="badge">${escapeHtml(lbl.isRecut ? "RECUT" : lbl.status === "RELEASED" ? "QC OK" : "WAIT QC")}</span>
        </div>
        <div class="main">
          <div class="info">
            <div class="code">${escapeHtml(lbl.bundleCode)}</div>
            <div class="model">${escapeHtml(lbl.modelName)}</div>
            <div class="meta">${escapeHtml(lbl.orderCode)} • ${escapeHtml(lbl.color)} • <strong>${escapeHtml(lbl.size)}</strong></div>
            <div class="meta">${escapeHtml(lbl.qtyPieces)} pcs • ${escapeHtml(lbl.partCount)} pts${lbl.plyRange ? ` • Plies ${escapeHtml(lbl.plyRange)}` : ""}</div>
            ${lotInfo ? `<div class="lot">${escapeHtml(lotInfo)}</div>` : ""}
          </div>
          ${safeQr}
        </div>
        <div class="qc-line"><span>QC: [ ] OK  [ ] HOLD</span><span>Sign: ________</span></div>
      </div>`;
    })
    .join("");

  const html = `<!doctype html><html dir="ltr" lang="fr"><head><meta charset="utf-8"><title>Bundle QR ${escapeHtml(w)}x${escapeHtml(h)}mm</title>
<style>
  @page { size: ${w}mm ${h}mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, system-ui, sans-serif; background: #fff; color: #111; }
  .lbl { width: ${w}mm; height: ${h}mm; padding: 1.8mm 2mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; border: 0.2mm dashed #ccc; overflow: hidden; }
  .lbl:last-child { page-break-after: auto; }
  .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 0.25mm solid #111; padding-bottom: 0.6mm; }
  .house { font-size: 6pt; font-weight: 700; letter-spacing: 0.04em; max-width: 72%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .badge { font-size: 5pt; font-weight: 700; padding: 0.3mm 1mm; border: 0.25mm solid #111; border-radius: 1mm; }
  .main { display: flex; align-items: center; justify-content: space-between; gap: 1.5mm; flex: 1; padding: 0.8mm 0; }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.45mm; }
  .code { font-family: monospace; font-size: 6.8pt; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .model { font-size: 5.8pt; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { font-size: 5.2pt; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lot { font-family: monospace; font-size: 4.8pt; background: #f2f2f2; padding: 0.25mm 0.8mm; border-radius: 0.6mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .qr { width: 14.5mm; height: 14.5mm; object-fit: contain; flex-shrink: 0; }
  .qr-ph { width: 14.5mm; height: 14.5mm; border: 0.2mm solid #999; display: flex; align-items: center; justify-content: center; font-size: 6pt; flex-shrink: 0; }
  .qc-line { display: flex; justify-content: space-between; font-size: 4.6pt; border-top: 0.2mm dotted #888; padding-top: 0.5mm; font-family: monospace; }
  @media print { .lbl { border: none; } }
</style></head><body>${cards}<script>window.onload=function(){setTimeout(function(){window.print();},180);};</script></body></html>`;

  const win = window.open("", "_blank", "width=560,height=480,noopener,noreferrer");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
