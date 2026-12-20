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
  isDark,
  actionLabelAr,
  actionLabelFr,
  onAction,
  isSearchEmpty = false,
  onResetSearch,
}: AtelierEmptyStateProps) {
  const cardBg = isDark
    ? "bg-[#141315] border-[#272529]"
    : "bg-white border-[#E8E0D2]";
  const iconBg = isDark
    ? "bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25"
    : "bg-[#A67C37]/10 text-[#A67C37] border-[#A67C37]/25";
  const mutedText = isDark ? "text-[#A0978B]" : "text-[#5C5349]";

  return (
    <div
      className={`rounded-2xl border p-8 sm:p-10 text-center flex flex-col items-center justify-center ${cardBg}`}
    >
      <div
        className={`w-12 h-12 rounded-2xl border flex items-center justify-center mb-4 ${iconBg}`}
      >
        <LucideIcon name={isSearchEmpty ? "Search" : icon} size={22} />
      </div>
      <h3 className="text-base font-bold mb-1.5">
        {isSearchEmpty
          ? lang === "ar"
            ? "لا توجد نتائج مطابقة للبحث"
            : "Aucun résultat pour cette recherche"
          : lang === "ar"
            ? titleAr
            : titleFr}
      </h3>
      <p className={`text-xs sm:text-sm max-w-md leading-relaxed ${mutedText}`}>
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
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-[#A67C37]/40 text-[#A67C37] hover:bg-[#A67C37]/10 transition-colors"
        >
          <LucideIcon name="RotateCcw" size={14} />
          <span>{lang === "ar" ? "إعادة ضبط البحث" : "Réinitialiser la recherche"}</span>
        </button>
      ) : onAction && (actionLabelAr || actionLabelFr) ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#A67C37] hover:bg-[#8F682B] text-white transition-colors"
        >
          <LucideIcon name="Plus" size={15} />
          <span>{lang === "ar" ? actionLabelAr : actionLabelFr}</span>
        </button>
      ) : null}
    </div>
  );
}
