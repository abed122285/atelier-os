"use client";

import React, { useEffect, useState } from "react";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { AtelierModal } from "@/components/ui/AtelierModal";
import {
  buildPublicProductUrl,
  downloadQrPng,
  downloadQrSvg,
  generateQrDataUrl,
} from "@/lib/qr";
import { openPrintableBarcodeLabels } from "@/lib/catalog";

export function ProductQrThumb({
  code,
  size = 44,
  className = "",
}: {
  code: string;
  size?: number;
  className?: string;
}) {
  const [src, setSrc] = useState<string>("");

  useEffect(() => {
    let alive = true;
    const url = buildPublicProductUrl(code);
    generateQrDataUrl(url, { size: Math.max(96, size * 2), margin: 1 })
      .then((res) => {
        if (alive) setSrc(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [code, size]);

  if (!src) {
    return (
      <div
        className={`rounded-lg border border-[var(--v14-border)] bg-[var(--v14-pill-bg)] animate-pulse shrink-0 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={src}
      alt={`QR ${code}`}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={`rounded-lg border border-[var(--v14-border)] bg-[#FFFDFB] p-0.5 shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function ProductQrModal({
  open,
  onClose,
  code,
  skuLabel,
  barcode,
  title,
  subtitle,
  meta,
  price,
  houseName,
  widthMm = 50,
  heightMm = 35,
  isAr,
}: {
  open: boolean;
  onClose: () => void;
  code: string;
  skuLabel?: string;
  barcode?: string;
  title: string;
  subtitle?: string;
  meta?: string;
  price?: string;
  houseName: string;
  widthMm?: number;
  heightMm?: number;
  isAr: boolean;
}) {
  const [qrUrl, setQrUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const publicUrl = buildPublicProductUrl(code);
  const tagSku = skuLabel || code;

  useEffect(() => {
    if (!open || !code) return;
    let alive = true;
    generateQrDataUrl(publicUrl, { size: 320, margin: 2 })
      .then((res) => {
        if (alive) setQrUrl(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, code, publicUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handlePrintTag = async () => {
    await openPrintableBarcodeLabels({
      houseName,
      widthMm,
      heightMm,
      includeQr: true,
      logoUrl: `${window.location.origin}/assets/logo_af_crest.webp`,
      labels: [
        {
          title,
          sku: tagSku,
          barcode: barcode || tagSku,
          meta: meta || subtitle || "",
          price,
          qrDataUrl: qrUrl || (await generateQrDataUrl(publicUrl, { size: 220, margin: 1 })),
        },
      ],
    });
  };

  return (
    <AtelierModal
      open={open}
      onClose={onClose}
      title={isAr ? "رمز QR الموحّد للموديل" : "Code QR du modèle"}
      subtitle={skuLabel && skuLabel !== code ? `${code} • ${skuLabel}` : code}
      maxWidthClass="max-w-md"
    >
      <div dir={isAr ? "rtl" : "ltr"} className="space-y-5 text-center">
        <div className="rounded-2xl border border-[#B18B56]/40 bg-[#FFFDFB] text-[#382B29] p-6 space-y-3 mx-auto max-w-[300px] shadow-[var(--v14-shadow)]">
          <div className="flex items-center justify-center gap-2 border-b border-[#C5B2A7]/40 pb-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#64283E] flex items-center justify-center p-1">
              <img src="/assets/logo_af_crest.webp" alt="AF" className="w-full h-full object-contain" />
            </div>
            <span className="font-display text-sm font-semibold tracking-wider text-[#64283E]">
              AFAF EL ASLI
            </span>
          </div>

          {qrUrl ? (
            <img
              src={qrUrl}
              alt={`QR ${code}`}
              className="w-48 h-48 mx-auto rounded-xl"
            />
          ) : (
            <div className="w-48 h-48 mx-auto rounded-xl bg-[#F4EEE7] animate-pulse" />
          )}

          <div className="space-y-0.5">
            <div className="text-sm font-bold text-[#382B29] truncate">{title}</div>
            {(meta || subtitle) && (
              <div className="text-[11px] text-[#6B5A56] truncate">{meta || subtitle}</div>
            )}
            <div className="text-xs font-mono font-semibold text-[#64283E] pt-1">
              {code}
            </div>
            {skuLabel && skuLabel !== code && (
              <div className="text-[10px] font-mono text-[#6B5A56]">
                {isAr ? `باركود المقاس: ${skuLabel}` : `SKU taille : ${skuLabel}`}
              </div>
            )}
            {price && (
              <div className="text-sm font-mono font-bold text-[#382B29] tabular-nums">{price}</div>
            )}
          </div>
        </div>

        <p className="text-[11px] text-[var(--v14-ink-muted)] leading-relaxed">
          {isAr
            ? "رمز QR واحد يفتح صفحة الموديل كاملة (5 صور، جميع الألوان والمقاسات، السعر، وزر WhatsApp)، بينما يبقى الباركود الخطي خاصاً بكل مقاس لنقطة البيع."
            : "Un seul QR ouvre la fiche complète du modèle (5 photos, toutes couleurs/tailles, prix et WhatsApp) ; le code-barres 1D reste dédié à chaque SKU pour la caisse POS."}
        </p>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => downloadQrPng(publicUrl, `QR-${code}`)}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--afa-champagne-soft)] transition-colors"
          >
            <LucideIcon name="Download" size={14} />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={() => downloadQrSvg(publicUrl, `QR-${code}`)}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--afa-champagne-soft)] transition-colors"
          >
            <LucideIcon name="Download" size={14} />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--afa-champagne-soft)] transition-colors"
          >
            <LucideIcon name={copied ? "Check" : "Copy"} size={14} />
            <span>{copied ? (isAr ? "تم النسخ" : "Copié") : (isAr ? "نسخ الرابط" : "Copier lien")}</span>
          </button>
          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--afa-champagne-soft)] transition-colors"
          >
            <LucideIcon name="ExternalLink" size={14} />
            <span>{isAr ? "معاينة الصفحة" : "Ouvrir page"}</span>
          </a>
        </div>

        <button
          type="button"
          onClick={handlePrintTag}
          className="w-full min-h-[42px] px-4 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <LucideIcon name="Printer" size={15} />
          <span>{isAr ? "طباعة ملصق التغليف (AF + QR + باركود)" : "Imprimer étiquette (AF + QR + Code-barres)"}</span>
        </button>
      </div>
    </AtelierModal>
  );
}
