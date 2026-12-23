import React from "react";
import { notFound } from "next/navigation";
import { createSupabaseServiceRoleClient, inspectSupabaseEnv } from "@/lib/supabase/server";
import { PublicProductCardClient, PublicProductData } from "@/components/PublicProductCardClient";

export const dynamic = "force-dynamic";

const SAFE_CODE_RE = /^[A-Za-z0-9._-]{2,64}$/;

function safePublicUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export async function generateMetadata({ params }: { params: { code: string } }) {
  const code = decodeURIComponent(params.code || "").trim();
  if (!SAFE_CODE_RE.test(code)) {
    return { title: "AFAF EL ASLI" };
  }
  return {
    title: `${code} — Maison AFAF EL ASLI | دار عفاف الأصلي`,
    description: "بطاقة القطعة الرسمية من دار عفاف الأصلي للأزياء الراقية",
  };
}

export default async function PublicProductPage({ params }: { params: { code: string } }) {
  const rawCode = decodeURIComponent(params.code || "").trim();
  if (!SAFE_CODE_RE.test(rawCode)) {
    notFound();
  }

  const envCheck = inspectSupabaseEnv();
  if (!envCheck.supabaseUrl || !envCheck.serviceRoleKey) {
    notFound();
  }

  const admin = createSupabaseServiceRoleClient();
  const upperCode = rawCode.toUpperCase();

  // Separate parameterized lookups (never .or() string interpolation)
  // Strict explicit public allowlist: ZERO internal costs, BOM, stock counts, tax IDs, or notes.
  let modelRow: {
    id: string;
    organization_id: string;
    code: string;
    name_ar: string;
    name_fr: string;
    description_ar: string | null;
    description_fr: string | null;
    cover_image_url: string | null;
    front_image_url: string | null;
    back_image_url: string | null;
    side_image_url: string | null;
    detail_image_url: string | null;
    colors_available: string[] | null;
    sizes_available: string[] | null;
    suggested_selling_price: number;
    status: string;
  } | null = null;

  let highlightedVariant: {
    sku: string;
    colorLabel: string;
    colorHex: string | null;
    sizeLabel: string;
    price: number;
  } | null = null;

  const { data: fpBySku } = await admin
    .from("finished_products")
    .select("model_id, sku, color_label, variant_color_hex, size_label, selling_price")
    .eq("sku", upperCode)
    .maybeSingle();

  const fpMatch =
    fpBySku ||
    (
      await admin
        .from("finished_products")
        .select("model_id, sku, color_label, variant_color_hex, size_label, selling_price")
        .eq("barcode", rawCode)
        .maybeSingle()
    ).data;

  if (fpMatch) {
    highlightedVariant = {
      sku: fpMatch.sku,
      colorLabel: fpMatch.color_label,
      colorHex: fpMatch.variant_color_hex,
      sizeLabel: fpMatch.size_label,
      price: Number(fpMatch.selling_price || 0),
    };
    const { data: parentModel } = await admin
      .from("models")
      .select(
        "id, organization_id, code, name_ar, name_fr, description_ar, description_fr, cover_image_url, front_image_url, back_image_url, side_image_url, detail_image_url, colors_available, sizes_available, suggested_selling_price, status"
      )
      .eq("id", fpMatch.model_id)
      .eq("status", "ACTIVE")
      .maybeSingle();
    modelRow = parentModel;
  } else {
    const { data: directModel } = await admin
      .from("models")
      .select(
        "id, organization_id, code, name_ar, name_fr, description_ar, description_fr, cover_image_url, front_image_url, back_image_url, side_image_url, detail_image_url, colors_available, sizes_available, suggested_selling_price, status"
      )
      .eq("code", upperCode)
      .eq("status", "ACTIVE")
      .maybeSingle();
    modelRow = directModel;
  }

  if (!modelRow) {
    notFound();
  }

  const [{ data: publicSettings }, { data: publicVariants }] = await Promise.all([
    admin
      .from("workshop_settings")
      .select("workshop_name_ar, workshop_name_fr, phone, address_ar, address_fr, currency_display")
      .eq("organization_id", modelRow.organization_id)
      .maybeSingle(),
    admin
      .from("finished_products")
      .select("sku, color_label, variant_color_hex, size_label, selling_price")
      .eq("organization_id", modelRow.organization_id)
      .eq("model_id", modelRow.id),
  ]);

  const rawImages: Array<{ labelAr: string; labelFr: string; url: string | null }> = [
    { labelAr: "الغلاف", labelFr: "Principale", url: safePublicUrl(modelRow.cover_image_url) },
    { labelAr: "أمامي", labelFr: "Face", url: safePublicUrl(modelRow.front_image_url) },
    { labelAr: "خلفي", labelFr: "Dos", url: safePublicUrl(modelRow.back_image_url) },
    { labelAr: "جانبي", labelFr: "Profil", url: safePublicUrl(modelRow.side_image_url) },
    { labelAr: "تفاصيل", labelFr: "Détails", url: safePublicUrl(modelRow.detail_image_url) },
  ];
  const images = rawImages
    .filter((img): img is { labelAr: string; labelFr: string; url: string } => Boolean(img.url))
    .map((img) => ({ labelAr: img.labelAr, labelFr: img.labelFr, url: img.url }));

  if (images.length === 0) {
    images.push({ labelAr: "الغلاف", labelFr: "Principale", url: "/assets/abaya_black.webp" });
  }

  const safeData: PublicProductData = {
    code: highlightedVariant?.sku || modelRow.code,
    modelCode: modelRow.code,
    nameAr: modelRow.name_ar,
    nameFr: modelRow.name_fr,
    descriptionAr: modelRow.description_ar || "",
    descriptionFr: modelRow.description_fr || "",
    price: highlightedVariant?.price || Number(modelRow.suggested_selling_price || 0),
    currency: publicSettings?.currency_display || "DZD",
    colors: Array.isArray(modelRow.colors_available) ? modelRow.colors_available : [],
    sizes: Array.isArray(modelRow.sizes_available) ? modelRow.sizes_available : [],
    variants: (publicVariants || []).map((v) => ({
      sku: v.sku,
      colorLabel: v.color_label,
      colorHex: v.variant_color_hex,
      sizeLabel: v.size_label,
      price: Number(v.selling_price || modelRow.suggested_selling_price || 0),
    })),
    selectedColor: highlightedVariant?.colorLabel || null,
    selectedSize: highlightedVariant?.sizeLabel || null,
    images,
    houseNameAr: publicSettings?.workshop_name_ar || "دار عفاف الأصلي للأزياء الراقية",
    houseNameFr: publicSettings?.workshop_name_fr || "Maison AFAF EL ASLI",
    houseAddressAr: publicSettings?.address_ar || "الجزائر العاصمة",
    houseAddressFr: publicSettings?.address_fr || "Alger, Algérie",
    whatsappPhone: publicSettings?.phone || null,
  };

  return <PublicProductCardClient product={safeData} />;
}
