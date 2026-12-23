"use client";

import React, { useMemo, useState } from "react";
import { AtelierColor } from "@/lib/catalog";
import { Language } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";

const PRADA_COLOR_PRESETS: Array<{ code: string; ar: string; fr: string; hex: string }> = [
  { code: "BLK", ar: "أسود", fr: "Noir", hex: "#161515" },
  { code: "IVR", ar: "أبيض عاجي", fr: "Ivoire", hex: "#F3EDE2" },
  { code: "BGE", ar: "بيج رملي", fr: "Beige Sable", hex: "#CDB79E" },
  { code: "BRN", ar: "بني شوكولاتة", fr: "Marron Chocolat", hex: "#5A392B" },
  { code: "WIN", ar: "عنابي / قرونا", fr: "Bordeaux / Grenat", hex: "#64283E" },
  { code: "KAK", ar: "أخضر عسكري", fr: "Vert Kaki", hex: "#4E5A3E" },
  { code: "NVY", ar: "كحلي ليلي", fr: "Bleu Nuit", hex: "#1D2D4C" },
  { code: "GRY", ar: "رمادي أنثراسيت", fr: "Gris Anthracite", hex: "#6E7176" },
  { code: "ROS", ar: "وردي بودري", fr: "Rose Poudré", hex: "#C9929B" },
  { code: "BRQ", ar: "بريك / تيراكوتا", fr: "Brique / Terracotta", hex: "#A85442" },
  { code: "EMR", ar: "أخضر زمردي", fr: "Vert Émeraude", hex: "#1D4D4A" },
  { code: "PLM", ar: "برقوقي / موف", fr: "Prune", hex: "#4F2B42" },
];

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return (r * 299 + g * 587 + b * 114) / 1000 > 158;
}

function makeColorCode(nameFr: string, hex: string): string {
  const cleaned = nameFr
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 6);
  if (cleaned.length >= 2) return cleaned;
  return `C${hex.replace("#", "").toUpperCase().slice(0, 5)}`;
}

interface LuxuryColorPickerProps {
  colors: AtelierColor[];
  selectedCodes: string[];
  onChangeSelected: (codes: string[]) => void;
  onUpsertColor?: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  lang: Language;
  t: (ar: string, fr: string) => string;
}

export function LuxuryColorPicker({
  colors,
  selectedCodes,
  onChangeSelected,
  onUpsertColor,
  lang,
  t,
}: LuxuryColorPickerProps) {
  const isAr = lang === "ar";
  const [search, setSearch] = useState("");
  const [drawerMode, setDrawerMode] = useState<"closed" | "add" | "edit">("closed");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ code: "", nameAr: "", nameFr: "", hexCode: "#64283E" });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const filteredColors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return colors;
    return colors.filter(
      (c) =>
        c.nameAr.toLowerCase().includes(q) ||
        c.nameFr.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.hexCode.toLowerCase().includes(q)
    );
  }, [colors, search]);

  const selectedObjects = useMemo(
    () => selectedCodes.map((code) => colors.find((c) => c.code === code)).filter(Boolean) as AtelierColor[],
    [colors, selectedCodes]
  );

  const toggleColor = (code: string) => {
    onChangeSelected(
      selectedCodes.includes(code)
        ? selectedCodes.filter((x) => x !== code)
        : [...selectedCodes, code]
    );
  };

  const openAdd = () => {
    setErrorMsg("");
    setEditingId(null);
    setForm({ code: "", nameAr: "", nameFr: "", hexCode: "#64283E" });
    setDrawerMode((m) => (m === "add" ? "closed" : "add"));
  };

  const openEdit = (c: AtelierColor, e: React.MouseEvent) => {
    e.stopPropagation();
    setErrorMsg("");
    setEditingId(c.id);
    setForm({ code: c.code, nameAr: c.nameAr, nameFr: c.nameFr, hexCode: c.hexCode });
    setDrawerMode("edit");
  };

  const handleSaveColor = async () => {
    if (!onUpsertColor) return;
    const ar = form.nameAr.trim();
    if (!ar) {
      setErrorMsg(t("يرجى كتابة اسم اللون بالعربية.", "Veuillez saisir le nom du coloris."));
      return;
    }
    const cleanHex = /^#[0-9A-Fa-f]{6}$/.test(form.hexCode.trim()) ? form.hexCode.trim().toUpperCase() : "#64283E";
    const fr = form.nameFr.trim() || ar;
    const finalCode =
      form.code.trim() && /^[A-Za-z0-9_-]{1,32}$/.test(form.code.trim())
        ? form.code.trim().toUpperCase()
        : makeColorCode(fr, cleanHex);

    setSaving(true);
    setErrorMsg("");
    try {
      const res = await onUpsertColor({
        ...(drawerMode === "edit" && editingId ? { id: editingId } : {}),
        code: finalCode,
        nameAr: ar,
        nameFr: fr,
        hexCode: cleanHex,
        isActive: true,
        sortOrder: colors.length + 1,
      });
      if (res?.ok) {
        if (!selectedCodes.includes(finalCode)) {
          onChangeSelected([...selectedCodes, finalCode]);
        }
        setDrawerMode("closed");
        setEditingId(null);
        setForm({ code: "", nameAr: "", nameFr: "", hexCode: "#64283E" });
      } else {
        setErrorMsg(
          t(
            "تعذر حفظ اللون. تحقق من عدم تكرار الكود ومن صلاحية الإعدادات.",
            "Impossible d'enregistrer cette couleur."
          )
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[var(--color-text)]">
            {t("ألوان المنتج", "Couleurs du produit")}
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#64283E] text-[#F4EEE7]">
            {selectedCodes.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {colors.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onChangeSelected(
                  selectedCodes.length === colors.length ? [] : colors.map((c) => c.code)
                )
              }
              className="px-2.5 py-1.5 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] text-[11px] font-medium hover:bg-[var(--afa-champagne-soft)] transition-colors"
            >
              {selectedCodes.length === colors.length
                ? t("إلغاء الكل", "Tout effacer")
                : t("تحديد الكل", "Tout choisir")}
            </button>
          )}
          {onUpsertColor && (
            <button
              type="button"
              onClick={openAdd}
              className="px-3 py-1.5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] text-[11px] font-semibold flex items-center gap-1 transition-colors"
            >
              <LucideIcon name={drawerMode === "add" ? "X" : "Plus"} size={13} />
              <span>{t("لون جديد", "Nouvelle couleur")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Selected Summary Strip */}
      {selectedObjects.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl border border-[#B18B56]/35 bg-[var(--v14-card)]">
          <span className="text-[10px] font-semibold text-[var(--v14-ink-muted)] pe-1">
            {t("المختار:", "Choisies :")}
          </span>
          {selectedObjects.map((c) => (
            <button
              key={`sel-${c.code}`}
              type="button"
              onClick={() => toggleColor(c.code)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E4D0AE]/65 text-[#382B29] text-[11px] font-semibold hover:bg-[#E4D0AE] transition-colors"
              title={t("انقر للإزالة", "Cliquer pour retirer")}
            >
              <span
                className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                style={{ backgroundColor: c.hexCode }}
              />
              <span>{isAr ? c.nameAr : c.nameFr}</span>
              <LucideIcon name="X" size={11} className="opacity-70" />
            </button>
          ))}
        </div>
      )}

      {/* Quick Add / Edit Color Studio */}
      {drawerMode !== "closed" && onUpsertColor && (
        <div className="rounded-2xl border border-[#B18B56]/50 bg-[var(--v14-card)] p-4 space-y-3 shadow-[var(--v14-shadow)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--accent)]">
              {drawerMode === "add"
                ? t("إضافة لون مخصص أو اختيار درجة فاخرة", "Ajouter une couleur sur mesure")
                : t(`تعديل اللون: ${form.nameAr}`, `Modifier : ${form.nameFr}`)}
            </span>
            <button
              type="button"
              onClick={() => {
                setDrawerMode("closed");
                setErrorMsg("");
              }}
              aria-label="Close"
              className="p-1 text-[var(--v14-ink-muted)] hover:text-[var(--color-text)]"
            >
              <LucideIcon name="X" size={14} />
            </button>
          </div>

          {/* One-tap Couture Presets */}
          {drawerMode === "add" && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-medium text-[var(--v14-ink-muted)] block">
                {t("درجات قماش برادا الجاهزة (نقرة واحدة):", "Nuances tissu Prada prêtes :")}
              </span>
              <div className="flex flex-wrap gap-2">
                {PRADA_COLOR_PRESETS.map((preset) => {
                  const chosen = form.hexCode.toUpperCase() === preset.hex.toUpperCase();
                  return (
                    <button
                      key={preset.code}
                      type="button"
                      title={isAr ? preset.ar : preset.fr}
                      onClick={() =>
                        setForm({
                          code: preset.code,
                          nameAr: preset.ar,
                          nameFr: preset.fr,
                          hexCode: preset.hex,
                        })
                      }
                      className={`w-8 h-8 rounded-full border-2 transition-transform hover:scale-110 flex items-center justify-center ${
                        chosen ? "border-[#64283E] ring-2 ring-[#E4D0AE]" : "border-black/15"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {chosen && (
                        <LucideIcon
                          name="Check"
                          size={13}
                          className={isLightHex(preset.hex) ? "text-[#382B29]" : "text-[#FFFDFB]"}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Color Preview + Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <div className="sm:col-span-3 flex items-center gap-2">
              <label className="relative w-11 h-11 rounded-full overflow-hidden border-2 border-[#B18B56]/60 cursor-pointer shrink-0 shadow-inner">
                <input
                  type="color"
                  value={/^#[0-9A-Fa-f]{6}$/.test(form.hexCode) ? form.hexCode : "#64283E"}
                  onChange={(e) => setForm({ ...form, hexCode: e.target.value.toUpperCase() })}
                  className="absolute inset-0 w-16 h-16 -top-2 -start-2 cursor-pointer opacity-0"
                  aria-label={t("اختيار درجة اللون", "Choisir la nuance")}
                />
                <span className="block w-full h-full" style={{ backgroundColor: form.hexCode }} />
              </label>
              <input
                value={form.hexCode}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setForm({ ...form, hexCode: val.startsWith("#") ? val.slice(0, 7) : `#${val}`.slice(0, 7) });
                }}
                dir="ltr"
                placeholder="#64283E"
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono text-xs"
              />
            </div>

            <input
              value={form.nameAr}
              onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
              placeholder={t("اسم اللون بالعربية *", "Nom AR *")}
              className="sm:col-span-4 px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-xs"
            />
            <input
              value={form.nameFr}
              onChange={(e) => setForm({ ...form, nameFr: e.target.value })}
              placeholder={t("الاسم بالفرنسية (اختياري)", "Nom FR (opt.)")}
              className="sm:col-span-3 px-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] text-xs"
            />
            <input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })}
              dir="ltr"
              placeholder={t("كود تلقائي", "Code auto")}
              className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] font-mono text-xs"
            />
          </div>

          {errorMsg && (
            <p className="text-[11px] font-medium text-[var(--v14-alert)]" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDrawerMode("closed")}
              className="px-3.5 py-2 rounded-xl border border-[var(--v14-border)] text-xs font-medium"
            >
              {t("إلغاء", "Annuler")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveColor}
              className="px-4 py-2 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-50 text-[#F4EEE7] text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <LucideIcon name="Check" size={14} />
              <span>
                {saving
                  ? t("جاري الحفظ...", "Enregistrement...")
                  : drawerMode === "add"
                    ? t("حفظ وتحديد اللون", "Ajouter & choisir")
                    : t("حفظ التعديل", "Mettre à jour")}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Search Bar (for larger libraries) */}
      {colors.length >= 6 && (
        <div className="relative">
          <LucideIcon
            name="Search"
            size={14}
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 text-[var(--v14-ink-muted)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("ابحث باسم اللون أو الكود...", "Rechercher une couleur...")}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] text-xs"
          />
        </div>
      )}

      {/* Visual Color Swatch Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {filteredColors.map((c) => {
          const active = selectedCodes.includes(c.code);
          const lightSwatch = isLightHex(c.hexCode);
          return (
            <button
              key={c.code}
              type="button"
              aria-pressed={active}
              onClick={() => toggleColor(c.code)}
              className={`group/swatch relative min-h-[96px] p-3 rounded-2xl border flex flex-col justify-between gap-2.5 text-start transition-colors ${
                active
                  ? "border-[#64283E] bg-[#64283E]/[0.08] ring-1 ring-[#64283E]/40"
                  : "border-[var(--v14-border)] bg-[var(--v14-card)] hover:bg-[var(--afa-champagne-soft)]/50"
              }`}
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <span
                  className="w-9 h-9 rounded-full border shrink-0 flex items-center justify-center shadow-inner"
                  style={{
                    backgroundColor: c.hexCode,
                    borderColor: lightSwatch ? "rgba(56, 43, 41, 0.25)" : "rgba(255, 255, 255, 0.25)",
                  }}
                >
                  {active && (
                    <LucideIcon
                      name="Check"
                      size={16}
                      className={lightSwatch ? "text-[#382B29]" : "text-[#FFFDFB]"}
                    />
                  )}
                </span>

                {onUpsertColor && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => openEdit(c, e)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openEdit(c, e as unknown as React.MouseEvent);
                      }
                    }}
                    title={t("تعديل اللون", "Modifier")}
                    className="p-1.5 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 shrink-0 transition-opacity"
                  >
                    <LucideIcon name="Pencil" size={12} />
                  </span>
                )}
              </div>

              <div className="w-full min-w-0 space-y-0.5">
                <div className="text-xs font-bold leading-snug whitespace-normal break-words text-[var(--color-text)]">
                  {isAr ? c.nameAr : c.nameFr}
                </div>
                <div dir="ltr" className="text-[10px] font-mono text-[var(--v14-ink-muted)] inline-block">
                  {c.hexCode.toUpperCase()}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {filteredColors.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--v14-border)] p-4 text-center text-xs text-[var(--v14-ink-muted)]">
          {t("لا يوجد لون مطابق للبحث.", "Aucune couleur trouvée.")}
        </div>
      )}
    </div>
  );
}
