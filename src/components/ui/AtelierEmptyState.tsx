"use client";

import React from "react";
import { LucideIcon, LucideIconName } from "@/components/icons/LucideIcons";
import { Language } from "@/context/AtelierStoreContext";

interface AtelierEmptyStateProps {
  icon: LucideIconName;
  titleAr: string;
  titleFr: string;
  descriptionAr: string;
  descriptionFr: string;
  lang: Language;
  isDark: boolean;
  actionLabelAr?: string;
  actionLabelFr?: string;
  onAction?: () => void;
  isSearchEmpty?: boolean;
  onResetSearch?: () => void;
}

export function AtelierEmptyState({
  icon,
  titleAr,
  titleFr,
  descriptionAr,
  descriptionFr,
  lang,
  actionLabelAr,
  actionLabelFr,
  onAction,
  isSearchEmpty = false,
  onResetSearch,
}: AtelierEmptyStateProps) {
  return (
    <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-[var(--v14-shadow)] p-8 sm:p-10 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-2xl border border-[#B18B56]/35 bg-[var(--afa-champagne-soft)] text-[var(--color-text)] flex items-center justify-center mb-4">
        <LucideIcon name={isSearchEmpty ? "Search" : icon} size={22} />
      </div>
      <h3 className="text-base font-bold mb-1.5 text-[var(--color-text)]">
        {isSearchEmpty
          ? lang === "ar"
            ? "لا توجد نتائج مطابقة للبحث"
            : "Aucun résultat pour cette recherche"
          : lang === "ar"
            ? titleAr
            : titleFr}
      </h3>
      <p className="text-xs sm:text-sm max-w-md leading-relaxed text-[var(--v14-ink-muted)]">
        {isSearchEmpty
          ? lang === "ar"
            ? "جرّب كلمة بحث أخرى أو أعد ضبط الفلتر لعرض جميع السجلات."
            : "Essayez un autre mot-clé ou réinitialisez le filtre pour afficher tous les éléments."
          : lang === "ar"
            ? descriptionAr
            : descriptionFr}
      </p>

      {isSearchEmpty && onResetSearch ? (
        <button
          type="button"
          onClick={onResetSearch}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#E4D0AE] hover:bg-[#d8c199] text-[#382B29] transition-colors"
        >
          <LucideIcon name="RotateCcw" size={14} />
          <span>{lang === "ar" ? "إعادة ضبط البحث" : "Réinitialiser la recherche"}</span>
        </button>
      ) : onAction && (actionLabelAr || actionLabelFr) ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] transition-colors"
        >
          <LucideIcon name="Plus" size={15} />
          <span>{lang === "ar" ? actionLabelAr : actionLabelFr}</span>
        </button>
      ) : null}
    </div>
  );
}
