import { AtelierColor } from "./catalog";

export type MaterialProfileKey =
  | "FABRIC"
  | "GALON"
  | "STRASS"
  | "THREAD"
  | "CHAINS"
  | "LACE"
  | "OTHER";

export interface MaterialProfileDef {
  key: MaterialProfileKey;
  ar: string;
  fr: string;
  hintAr: string;
  hintFr: string;
  defaultUnit: string;
  qtyLabelAr: string;
  qtyLabelFr: string;
  skuPrefix: string;
  subTypes: string[];
  sizes?: string[];
  packTypes?: string[];
}

export const MATERIAL_PROFILES: MaterialProfileDef[] = [
  {
    key: "FABRIC",
    ar: "الأقمشة",
    fr: "Tissus",
    hintAr: "اسم القماش، الألوان، الطول، العرض",
    hintFr: "Nom, couleurs, métrage, laize",
    defaultUnit: "m",
    qtyLabelAr: "طول القماش (متر)",
    qtyLabelFr: "Longueur du tissu (m)",
    skuPrefix: "FAB",
    subTypes: ["كريب كوري", "ساتان دو شيس", "موسلين", "حرير طبيعي", "مخمل ملكي", "تول ناعم", "أورجانزا", "قطيفة"],
    sizes: ["110 cm", "140 cm", "150 cm", "160 cm"],
  },
  {
    key: "GALON",
    ar: "الجيلاتين والقالون",
    fr: "Galons & Gélatine",
    hintAr: "النوع، العرض، الألوان، الطول",
    hintFr: "Type, largeur, couleurs, métrage",
    defaultUnit: "m",
    qtyLabelAr: "الطول / الكمية (متر)",
    qtyLabelFr: "Longueur (m)",
    skuPrefix: "GLN",
    subTypes: ["جيلاتين", "قالون مطرز", "سفيفة", "شريط ساتان", "عقّاد", "فراشة / هدب"],
    sizes: ["8 mm", "12 mm", "20 mm", "30 mm", "40 mm"],
  },
  {
    key: "STRASS",
    ar: "الستراس والأحجار",
    fr: "Strass & Pierres",
    hintAr: "النوع، المقاس SS، اللون، التعبئة",
    hintFr: "Type, taille SS, couleur, paquet",
    defaultUnit: "pkg",
    qtyLabelAr: "عدد العلب / الباكيات",
    qtyLabelFr: "Nb paquets / boîtes",
    skuPrefix: "STR",
    subTypes: ["ستراس كريستال", "ستراس حراري", "أحجار خياطة", "لؤلؤ", "خرز / سيكان"],
    sizes: ["SS6", "SS10", "SS16", "SS20", "SS30", "مختلط"],
    packTypes: ["علبة (Boîte)", "كيس (Sachet)", "شريط (Bande)", "قطعة (Pièce)"],
  },
  {
    key: "THREAD",
    ar: "الخيط",
    fr: "Fils",
    hintAr: "نوع الخيط، السمك، اللون، طول البكرة",
    hintFr: "Type, épaisseur, couleur, bobine",
    defaultUnit: "roll",
    qtyLabelAr: "عدد البكرات",
    qtyLabelFr: "Nb bobines",
    skuPrefix: "THD",
    subTypes: ["خيط خياطة", "حرير تطريز", "فتلة ذهبية / مجبود", "أوفرلوك", "خيط شفاف"],
    sizes: ["40/2", "120D/2", "سميك", "متوسط", "رفيع"],
    packTypes: ["500 m", "1000 m", "3000 m", "5000 m"],
  },
  {
    key: "CHAINS",
    ar: "السناسل والسحابات",
    fr: "Chaînes & Fermetures",
    hintAr: "النوع، الطول، الخامة، اللون",
    hintFr: "Type, longueur, matière, couleur",
    defaultUnit: "pcs",
    qtyLabelAr: "عدد القطع",
    qtyLabelFr: "Quantité (pcs)",
    skuPrefix: "CHN",
    subTypes: ["سنسال مخفي", "سنسال معدني", "سنسال بلاستيك", "سلسلة ديكورية", "أزرار / مشابك"],
    sizes: ["18 cm", "20 cm", "40 cm", "50 cm", "60 cm", "1 m"],
    packTypes: ["نايلون", "نحاسي", "ذهبي", "فضي"],
  },
  {
    key: "LACE",
    ar: "الدونتال والكيبور",
    fr: "Dentelle & Guipure",
    hintAr: "النوع، العرض، الطول، الألوان",
    hintFr: "Type, largeur, métrage, couleurs",
    defaultUnit: "m",
    qtyLabelAr: "الطول بالمتر (m)",
    qtyLabelFr: "Longueur (m)",
    skuPrefix: "LCE",
    subTypes: ["دونتال فرنسي", "كيبور", "تول مطرز", "شانتيي", "حاشية دونتال"],
    sizes: ["5 cm", "10 cm", "15 cm", "25 cm", "130 cm"],
  },
  {
    key: "OTHER",
    ar: "فئة أخرى / مخصصة",
    fr: "Autre / Personnalisé",
    hintAr: "بطانة، حشوة، تغليف، أو فئة خاصة",
    hintFr: "Doublure, emballage ou autre",
    defaultUnit: "pcs",
    qtyLabelAr: "الكمية الافتتاحية",
    qtyLabelFr: "Quantité initiale",
    skuPrefix: "MAT",
    subTypes: [],
  },
];

export interface MaterialCustomSpecs {
  profile: MaterialProfileKey;
  subType?: string;
  specSize?: string; // width cm/mm, SS16, 40/2, length cm
  packOrFinish?: string; // pack type, spool length, metal finish
  fabricWeight?: string; // خفيف / متوسط / ثقيل
  rollsCount?: number;
  piecesPerPack?: number;
  factoryRef?: string;
  colorCodes?: string[];
  colorHexes?: Record<string, string>;
  colorLabels?: string[];
  notes?: string;
}

const SPEC_PREFIX = "__ATELIER_SPEC__:";

export function detectMaterialProfile(categoryNameOrCode: string): MaterialProfileKey {
  const s = (categoryNameOrCode || "").toLowerCase();
  if (/قماش|أقمشة|اقمشة|كريب|ساتان|مخمل|tissu|fabric|satin|soie|crepe/.test(s)) return "FABRIC";
  if (/جيلاتين|قالون|سفيفة|galon|gelatin|ruban/.test(s)) return "GALON";
  if (/ستراس|أحجار|احجار|لؤلؤ|كريستال|strass|pierre|perle/.test(s)) return "STRASS";
  if (/خيط|خيوط|فتلة|مجبود|بكرة|fil|thread/.test(s)) return "THREAD";
  if (/سنسال|سناسل|سحاب|سلسلة|زرار|أزرار|chain|fermeture|zip/.test(s)) return "CHAINS";
  if (/دونتال|كيبور|شانتيي|تول|dentelle|guipure|lace/.test(s)) return "LACE";
  return "OTHER";
}

export function serializeMaterialSpecs(specs: MaterialCustomSpecs): string {
  const cleaned: MaterialCustomSpecs = {
    profile: specs.profile,
    ...(specs.subType ? { subType: specs.subType.trim() } : {}),
    ...(specs.specSize ? { specSize: specs.specSize.trim() } : {}),
    ...(specs.packOrFinish ? { packOrFinish: specs.packOrFinish.trim() } : {}),
    ...(specs.fabricWeight ? { fabricWeight: specs.fabricWeight.trim() } : {}),
    ...(specs.rollsCount && specs.rollsCount > 0 ? { rollsCount: Number(specs.rollsCount) } : {}),
    ...(specs.piecesPerPack && specs.piecesPerPack > 0 ? { piecesPerPack: Number(specs.piecesPerPack) } : {}),
    ...(specs.factoryRef ? { factoryRef: specs.factoryRef.trim() } : {}),
    ...(specs.colorCodes && specs.colorCodes.length > 0 ? { colorCodes: specs.colorCodes } : {}),
    ...(specs.colorHexes && Object.keys(specs.colorHexes).length > 0 ? { colorHexes: specs.colorHexes } : {}),
    ...(specs.colorLabels && specs.colorLabels.length > 0 ? { colorLabels: specs.colorLabels } : {}),
    ...(specs.notes ? { notes: specs.notes.trim() } : {}),
  };
  return `${SPEC_PREFIX}${JSON.stringify(cleaned)}`;
}

export function parseMaterialSpecs(raw: string | null | undefined): MaterialCustomSpecs | null {
  if (!raw || typeof raw !== "string") return null;
  if (!raw.startsWith(SPEC_PREFIX)) {
    return raw.trim() ? { profile: "OTHER", notes: raw.trim() } : null;
  }
  try {
    const parsed = JSON.parse(raw.slice(SPEC_PREFIX.length));
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as MaterialCustomSpecs;
  } catch {
    return null;
  }
}

export function buildMaterialBadges(
  specs: MaterialCustomSpecs | null,
  isAr: boolean
): Array<{ label: string; isGold?: boolean }> {
  if (!specs) return [];
  const badges: Array<{ label: string; isGold?: boolean }> = [];
  if (specs.subType) badges.push({ label: specs.subType, isGold: true });
  if (specs.specSize) badges.push({ label: specs.specSize });
  if (specs.fabricWeight) badges.push({ label: specs.fabricWeight });
  if (specs.packOrFinish) badges.push({ label: specs.packOrFinish });
  if (specs.rollsCount && specs.rollsCount > 0) {
    badges.push({ label: `${specs.rollsCount} ${isAr ? "رول" : "roul."}` });
  }
  if (specs.piecesPerPack && specs.piecesPerPack > 0) {
    badges.push({ label: `${specs.piecesPerPack} ${isAr ? "حبة/عبوة" : "pcs/pkg"}` });
  }
  if (specs.factoryRef) badges.push({ label: `#${specs.factoryRef}` });
  return badges;
}

export function buildColorSummaryText(selectedCodes: string[], colors: AtelierColor[], isAr: boolean): string {
  const labels = selectedCodes
    .map((code) => colors.find((c) => c.code === code))
    .filter(Boolean)
    .map((c) => (isAr ? c!.nameAr : c!.nameFr));
  if (labels.length === 0) return "";
  // Respect MaterialCreateSchema.color max(64) safely
  const joined = labels.join("، ");
  return joined.length <= 64 ? joined : `${labels[0]} (+${labels.length - 1})`.slice(0, 64);
}
