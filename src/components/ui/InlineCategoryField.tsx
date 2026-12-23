"use client";

import React, { useMemo, useState } from "react";
import { Language } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";

export interface CategoryOption {
  id: string;
  code: string;
  domain: string;
  nameAr: string;
  nameFr: string;
}

interface InlineCategoryFieldProps {
  categories: CategoryOption[];
  domain: "MODEL" | "MATERIAL" | "EXPENSE";
  value: string;
  onChange: (categoryId: string) => void;
  lang: Language;
  t: (ar: string, fr: string) => string;
  labelAr?: string;
  labelFr?: string;
  canManage?: boolean;
  onUpsertCategory?: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  onDeleteCategory?: (id: string) => Promise<{ ok: boolean; data?: any } | void>;
}

function makeCategoryCode(nameFr: string, domain: string): string {
  const cleaned = nameFr
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 14);
  if (cleaned.length >= 2) return cleaned;
  const prefix = domain === "MODEL" ? "MOD" : domain === "MATERIAL" ? "MAT" : "EXP";
  return `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function InlineCategoryField({
  categories,
  domain,
  value,
  onChange,
  lang,
  t,
  labelAr = "الفئة",
  labelFr = "Catégorie",
  canManage = false,
  onUpsertCategory,
  onDeleteCategory,
}: InlineCategoryFieldProps) {
  const isAr = lang === "ar";
  const domainCats = useMemo(
    () => (categories || []).filter((c) => !c.domain || c.domain === domain),
    [categories, domain]
  );
  const options = domainCats.length > 0 ? domainCats : categories || [];
  const selected = options.find((c) => c.id === value) || null;

  const [mode, setMode] = useState<"closed" | "add" | "edit">("closed");
  const [nameAr, setNameAr] = useState("");
  const [nameFr, setNameFr] = useState("");
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const manageEnabled = Boolean(canManage && onUpsertCategory);

  const openAdd = () => {
    setErrorMsg("");
    setNameAr("");
    setNameFr("");
    setCode("");
    setMode((m) => (m === "add" ? "closed" : "add"));
  };

  const openEdit = () => {
    if (!selected) return;
    setErrorMsg("");
    setNameAr(selected.nameAr || "");
    setNameFr(selected.nameFr || "");
    setCode(selected.code || "");
    setMode((m) => (m === "edit" ? "closed" : "edit"));
  };

  const handleSave = async () => {
    if (!onUpsertCategory) return;
    const ar = nameAr.trim();
    if (!ar) {
      setErrorMsg(t("يرجى إدخال اسم الفئة بالعربية.", "Veuillez saisir le nom en arabe."));
      return;
    }
    const fr = nameFr.trim() || ar;
    const rawCode = code.trim().toUpperCase();
    const finalCode =
      rawCode && /^[A-Z0-9_-]{1,32}$/.test(rawCode)
        ? rawCode
        : mode === "edit" && selected?.code
          ? selected.code
          : makeCategoryCode(fr, domain);

    setSaving(true);
    setErrorMsg("");
    try {
      const res = await onUpsertCategory({
        ...(mode === "edit" && selected ? { id: selected.id } : {}),
        code: finalCode,
        domain,
        nameAr: ar,
        nameFr: fr,
      });
      if (res?.ok) {
        const savedId = res.data?.result?.id || res.data?.id;
        if (savedId) onChange(savedId);
        setMode("closed");
      } else {
        setErrorMsg(
          t(
            "تعذر حفظ الفئة. تأكد من عدم تكرار الكود ومن صلاحية إدارة الإعدادات.",
            "Impossible d'enregistrer la catégorie. Vérifiez l'unicité du code et vos droits."
          )
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selected || !onDeleteCategory) return;
    if (
      !window.confirm(
        t(
          `هل تريد حذف الفئة "${selected.nameAr}"؟`,
          `Supprimer la catégorie « ${selected.nameFr} » ?`
        )
      )
    ) {
      return;
    }
    setSaving(true);
    setErrorMsg("");
    try {
      const res = await onDeleteCategory(selected.id);
      if (res?.ok) {
        const next = options.find((c) => c.id !== selected.id);
        onChange(next?.id || "");
        setMode("closed");
      } else {
        setErrorMsg(
          t(
            "لا يمكن حذف هذه الفئة لأنها مرتبطة بعناصر حالية.",
            "Impossible de supprimer : cette catégorie est utilisée."
          )
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block font-semibold">{t(labelAr, labelFr)}</label>

      <div className="flex items-center gap-1.5">
        <select
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setErrorMsg("");
          }}
          className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border bg-[var(--color-background)] text-[var(--color-text)]"
          style={{ borderColor: "var(--v14-border)" }}
        >
          {options.length === 0 && (
            <option value={value || domain}>{t("— أضف فئة جديدة —", "— Ajouter une catégorie —")}</option>
          )}
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {isAr ? c.nameAr : c.nameFr}
            </option>
          ))}
        </select>

        {manageEnabled && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={openAdd}
              title={t("إضافة فئة جديدة", "Nouvelle catégorie")}
              aria-label={t("إضافة فئة جديدة", "Nouvelle catégorie")}
              className="min-w-[40px] min-h-[42px] rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] flex items-center justify-center transition-colors"
            >
              <LucideIcon name={mode === "add" ? "X" : "Plus"} size={15} />
            </button>
            <button
              type="button"
              disabled={!selected}
              onClick={openEdit}
              title={t("تعديل الفئة المحددة", "Modifier la catégorie")}
              aria-label={t("تعديل الفئة المحددة", "Modifier la catégorie")}
              className="min-w-[40px] min-h-[42px] rounded-xl bg-[#E4D0AE] hover:bg-[#d8c199] text-[#382B29] disabled:opacity-40 flex items-center justify-center transition-colors"
            >
              <LucideIcon name="Pencil" size={14} />
            </button>
            {onDeleteCategory && (
              <button
                type="button"
                disabled={!selected || saving}
                onClick={handleDelete}
                title={t("حذف الفئة المحددة", "Supprimer la catégorie")}
                aria-label={t("حذف الفئة المحددة", "Supprimer la catégorie")}
                className="min-w-[40px] min-h-[42px] rounded-xl border border-[var(--v14-alert)]/35 text-[var(--v14-alert)] hover:bg-[var(--v14-alert-soft)] disabled:opacity-40 flex items-center justify-center transition-colors"
              >
                <LucideIcon name="Trash2" size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      {mode !== "closed" && (
        <div
          className="rounded-xl border p-3 space-y-2.5 bg-[var(--v14-pill-bg)]/50"
          style={{ borderColor: "var(--v14-border)" }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[var(--accent)]">
            <span>
              {mode === "add"
                ? t("إضافة فئة جديدة", "Ajouter une catégorie")
                : t(`تعديل الفئة: ${selected?.nameAr || ""}`, `Modifier : ${selected?.nameFr || ""}`)}
            </span>
            <button
              type="button"
              onClick={() => {
                setMode("closed");
                setErrorMsg("");
              }}
              className="text-[var(--v14-ink-muted)] hover:text-[var(--color-text)]"
              aria-label={t("إغلاق", "Fermer")}
            >
              <LucideIcon name="X" size={14} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder={t("اسم الفئة بالعربية *", "Nom AR *")}
              className="px-3 py-2 rounded-xl border bg-[var(--v14-card)] text-[var(--color-text)] text-xs"
              style={{ borderColor: "var(--v14-border)" }}
            />
            <input
              value={nameFr}
              onChange={(e) => setNameFr(e.target.value)}
              placeholder={t("الاسم بالفرنسية (اختياري)", "Nom FR (optionnel)")}
              className="px-3 py-2 rounded-xl border bg-[var(--v14-card)] text-[var(--color-text)] text-xs"
              style={{ borderColor: "var(--v14-border)" }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
              placeholder={t("الكود اختياري (مثال: CAFTAN)", "Code opt. (ex: CAFTAN)")}
              dir="ltr"
              className="flex-1 min-w-[140px] px-3 py-2 rounded-xl border bg-[var(--v14-card)] text-[var(--color-text)] text-xs font-mono"
              style={{ borderColor: "var(--v14-border)" }}
            />
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="min-h-[36px] px-4 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-50 text-[#F4EEE7] text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <LucideIcon name="Check" size={14} />
              <span>
                {saving
                  ? t("جاري الحفظ...", "Enregistrement...")
                  : mode === "add"
                    ? t("حفظ واختيار", "Ajouter & choisir")
                    : t("حفظ التعديل", "Mettre à jour")}
              </span>
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-[11px] font-medium text-[var(--v14-alert)]" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
