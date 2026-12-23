"use client";

import React, { useMemo, useState } from "react";
import { LucideIcon } from "@/components/icons/LucideIcons";

export interface PublicProductData {
  code: string;
  modelCode: string;
  nameAr: string;
  nameFr: string;
  descriptionAr: string;
  descriptionFr: string;
  price: number;
  currency: string;
  colors: string[];
  sizes: string[];
  variants: Array<{
    sku: string;
    colorLabel: string;
    colorHex: string | null;
    sizeLabel: string;
    price: number;
  }>;
  selectedColor: string | null;
  selectedSize: string | null;
  images: Array<{ labelAr: string; labelFr: string; url: string }>;
  houseNameAr: string;
  houseNameFr: string;
  houseAddressAr: string;
  houseAddressFr: string;
  whatsappPhone: string | null;
}

function buildWhatsappHref(phone: string | null, message: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const normalized = digits.startsWith("0") ? `213${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function formatPrice(val: number, isAr: boolean): string {
  const formatted = new Intl.NumberFormat(isAr ? "fr-DZ" : "fr-DZ", {
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
  return isAr ? `${formatted} د.ج` : `${formatted} DZD`;
}

export function PublicProductCardClient({ product }: { product: PublicProductData }) {
  const [lang, setLang] = useState<"ar" | "fr">("ar");
  const isAr = lang === "ar";
  const [activeImg, setActiveImg] = useState(0);

  const uniqueColors = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const v of product.variants) {
      if (v.colorLabel && !map.has(v.colorLabel)) map.set(v.colorLabel, v.colorHex);
    }
    for (const c of product.colors) {
      if (c && !map.has(c)) map.set(c, null);
    }
    return Array.from(map.entries()).map(([label, hex]) => ({ label, hex }));
  }, [product.variants, product.colors]);

  const uniqueSizes = useMemo(() => {
    const set = new Set<string>();
    for (const v of product.variants) if (v.sizeLabel) set.add(v.sizeLabel);
    for (const s of product.sizes) if (s) set.add(s);
    return Array.from(set);
  }, [product.variants, product.sizes]);

  const [color, setColor] = useState(product.selectedColor || uniqueColors[0]?.label || "");
  const [size, setSize] = useState(product.selectedSize || uniqueSizes[0] || "");

  const matchedVariant = useMemo(
    () => product.variants.find((v) => v.colorLabel === color && v.sizeLabel === size),
    [product.variants, color, size]
  );

  const displayPrice = matchedVariant?.price || product.price;
  const displaySku = matchedVariant?.sku || product.code;

  const waMessage = isAr
    ? `السلام عليكم، أرغب في الاستفسار أو طلب القطعة:\n${product.nameAr} (${displaySku})\nاللون: ${color || "-"}\nالمقاس: ${size || "-"}\nالسعر: ${formatPrice(displayPrice, true)}`
    : `Bonjour, je souhaite commander la pièce :\n${product.nameFr} (${displaySku})\nCouleur : ${color || "-"}\nTaille : ${size || "-"}\nPrix : ${formatPrice(displayPrice, false)}`;

  const waHref = buildWhatsappHref(product.whatsappPhone, waMessage);
  const currentSlide = product.images[activeImg] || product.images[0];

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="min-h-screen bg-[#F4EEE7] text-[#382B29]">
      {/* Luxury Deep Bordeaux Header */}
      <header className="bg-[#64283E] text-[#F4EEE7] border-b border-[#B18B56]/35">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#4E1F30] border border-[#B18B56]/45 p-1.5 flex items-center justify-center shrink-0">
              <img src="/assets/logo_af_crest.webp" alt="AFAF EL ASLI" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-lg font-semibold tracking-[0.12em] truncate">
                AFAF EL ASLI
              </div>
              <div className="text-[11px] text-[#E4D0AE] truncate">
                {isAr ? product.houseNameAr : product.houseNameFr}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLang(isAr ? "fr" : "ar")}
            className="min-h-[38px] px-3 rounded-xl bg-[#4E1F30] border border-[#E4D0AE]/30 text-[#F4EEE7] text-xs font-semibold flex items-center gap-1.5"
          >
            <LucideIcon name="Languages" size={14} />
            <span>{isAr ? "FR" : "عربي"}</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* 5-Angle Editorial Gallery */}
          <div className="lg:col-span-7 space-y-3">
            <div className="aspect-[4/5] sm:aspect-[4/4] rounded-3xl overflow-hidden border border-[#C5B2A7]/60 bg-[#2E141F] shadow-[0_12px_32px_rgba(56,43,41,0.12)] relative">
              <img
                src={currentSlide?.url || "/assets/abaya_black.webp"}
                alt={isAr ? product.nameAr : product.nameFr}
                className="w-full h-full object-cover"
              />
              <span className="absolute top-4 start-4 px-3 py-1 rounded-full text-[11px] font-mono bg-[#64283E]/90 text-[#E4D0AE] border border-[#B18B56]/40">
                {displaySku}
              </span>
            </div>

            {product.images.length > 1 && (
              <div className="grid grid-cols-5 gap-2.5">
                {product.images.map((slide, idx) => (
                  <button
                    key={`${slide.url}-${idx}`}
                    type="button"
                    onClick={() => setActiveImg(idx)}
                    className={`rounded-2xl overflow-hidden aspect-square border-2 transition-transform hover:-translate-y-0.5 ${
                      idx === activeImg ? "border-[#64283E]" : "border-[#C5B2A7]/50 opacity-80 hover:opacity-100"
                    }`}
                    aria-label={isAr ? slide.labelAr : slide.labelFr}
                  >
                    <img src={slide.url} alt={isAr ? slide.labelAr : slide.labelFr} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Details Panel */}
          <div className="lg:col-span-5 space-y-6 rounded-3xl border border-[#C5B2A7]/60 bg-[#FFFDFB] p-6 sm:p-8 shadow-[0_2px_10px_rgba(56,43,41,0.06)]">
            <div className="space-y-2 border-b border-[#C5B2A7]/35 pb-5">
              <div className="flex items-center gap-2 text-[11px] font-medium text-[#6B5A56]">
                <span className="w-6 h-px bg-[#B18B56]" aria-hidden="true" />
                <span>{isAr ? "قطعة أصلية موثّقة" : "Pièce authentique"}</span>
              </div>
              <h1 className="text-2xl font-bold text-[#382B29] leading-snug">
                {isAr ? product.nameAr : product.nameFr}
              </h1>
              <div className="text-2xl font-mono font-bold text-[#64283E] tabular-nums pt-1">
                {formatPrice(displayPrice, isAr)}
              </div>
            </div>

            {(isAr ? product.descriptionAr : product.descriptionFr) && (
              <p className="text-sm text-[#6B5A56] leading-relaxed">
                {isAr ? product.descriptionAr : product.descriptionFr}
              </p>
            )}

            {uniqueColors.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#382B29]">
                  {isAr ? "الألوان المتوفرة" : "Couleurs"}
                </div>
                <div className="flex flex-wrap gap-2">
                  {uniqueColors.map((c) => {
                    const active = color === c.label;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() => setColor(c.label)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-2 transition-colors ${
                          active
                            ? "bg-[#64283E] text-[#F4EEE7] border-[#64283E]"
                            : "bg-[#F4EEE7] text-[#382B29] border-[#C5B2A7]/60 hover:bg-[#E4D0AE]/60"
                        }`}
                      >
                        {c.hex && (
                          <span
                            className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: c.hex }}
                          />
                        )}
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {uniqueSizes.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#382B29]">
                  {isAr ? "المقاسات" : "Tailles"}
                </div>
                <div className="flex flex-wrap gap-2">
                  {uniqueSizes.map((s) => {
                    const active = size === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSize(s)}
                        className={`min-w-[44px] min-h-[38px] px-3 rounded-xl text-xs font-mono font-semibold border transition-colors ${
                          active
                            ? "bg-[#E4D0AE] text-[#382B29] border-[#B18B56]"
                            : "bg-[#F4EEE7] text-[#382B29] border-[#C5B2A7]/60 hover:bg-[#E4D0AE]/40"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-5 rounded-2xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <LucideIcon name="MessageCircle" size={18} />
                <span>{isAr ? "اطلبي هذه القطعة عبر WhatsApp" : "Commander via WhatsApp"}</span>
              </a>
            ) : (
              <div className="rounded-2xl bg-[#F4EEE7] border border-[#C5B2A7]/50 p-3.5 text-center text-xs text-[#6B5A56]">
                {isAr ? product.houseAddressAr : product.houseAddressFr}
              </div>
            )}

            <div className="rounded-2xl bg-[#F4EEE7]/80 border border-[#C5B2A7]/40 p-4 space-y-2 text-xs text-[#6B5A56]">
              <div className="font-semibold text-[#382B29] flex items-center gap-1.5">
                <LucideIcon name="ShieldCheck" size={15} className="text-[#64283E]" />
                <span>{isAr ? "العناية بالقطعة والأصالة" : "Entretien & Authenticité"}</span>
              </div>
              <p className="leading-relaxed">
                {isAr
                  ? "تنظيف جاف لطيف أو غسيل يدوي بارد للحفاظ على نعومة القماش ودقة التطريز. الكيّ بدرجة منخفضة من الجهة الداخلية."
                  : "Nettoyage à sec doux ou lavage à la main à froid. Repassage délicat sur l'envers pour préserver les broderies."}
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#C5B2A7]/40 py-6 px-4 text-center text-[11px] text-[#6B5A56]">
        {isAr ? `${product.houseNameAr} • ${product.houseAddressAr}` : `${product.houseNameFr} • ${product.houseAddressFr}`}
      </footer>
    </div>
  );
}
