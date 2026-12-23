"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LucideIcon, LucideIconName } from "@/components/icons/LucideIcons";
import { formatDZD, Language } from "@/context/AtelierStoreContext";

interface CommandActionItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: LucideIconName;
  onSelect: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  navItems,
  state,
  lang,
  onNavigate,
  onOpenScanner,
  onViewInvoice,
  onToggleLang,
  onToggleTheme,
}: {
  open: boolean;
  onClose: () => void;
  navItems: Array<{ key: string; icon: LucideIconName; ar: string; fr: string }>;
  state: any;
  lang: Language;
  onNavigate: (key: any) => void;
  onOpenScanner: () => void;
  onViewInvoice: (invoiceId: string) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
}) {
  const isAr = lang === "ar";
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
    }
  }, [open]);

  const items = useMemo<CommandActionItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandActionItem[] = [];

    const navLabel = isAr ? "صفحات النظام" : "Navigation";
    for (const nav of navItems) {
      list.push({
        id: `nav-${nav.key}`,
        group: navLabel,
        label: isAr ? nav.ar : nav.fr,
        subtitle: nav.key,
        icon: nav.icon,
        onSelect: () => onNavigate(nav.key),
      });
    }

    const toolsLabel = isAr ? "إجراءات سريعة" : "Actions rapides";
    list.push(
      {
        id: "act-scan",
        group: toolsLabel,
        label: isAr ? "مسح رمز QR أو الباركود بالكاميرا" : "Scanner un code QR / code-barres",
        icon: "ScanLine",
        onSelect: onOpenScanner,
      },
      {
        id: "act-lang",
        group: toolsLabel,
        label: isAr ? "التبديل إلى اللغة الفرنسية (FR)" : "Passer en arabe (AR)",
        icon: "Languages",
        onSelect: onToggleLang,
      },
      {
        id: "act-theme",
        group: toolsLabel,
        label: isAr ? "تبديل الوضع الفاتح / الداكن" : "Basculer mode clair / sombre",
        icon: "Sun",
        onSelect: onToggleTheme,
      }
    );

    const modelLabel = isAr ? "الموديلات" : "Modèles";
    for (const m of (state.models || []).slice(0, 60)) {
      list.push({
        id: `mod-${m.id}`,
        group: modelLabel,
        label: isAr ? m.nameAr : m.nameFr,
        subtitle: `${m.code} • ${formatDZD(m.retailPrice, lang)}`,
        icon: "Shirt",
        onSelect: () => onNavigate("models"),
      });
    }

    const fpLabel = isAr ? "المنتجات الجاهزة (SKU)" : "Produits finis (SKU)";
    for (const fp of (state.finishedProducts || []).slice(0, 80)) {
      list.push({
        id: `fp-${fp.id}`,
        group: fpLabel,
        label: `${isAr ? fp.nameAr : fp.nameFr} (${fp.color}/${fp.size})`,
        subtitle: `${fp.code} • ${fp.stock} ${isAr ? "متوفر" : "dispo"}`,
        icon: "PackageCheck",
        onSelect: () => onNavigate("finished"),
      });
    }

    const invLabel = isAr ? "الفواتير" : "Factures";
    for (const inv of (state.invoices || []).slice(0, 40)) {
      list.push({
        id: `inv-${inv.id}`,
        group: invLabel,
        label: inv.invoiceNumber || inv.id,
        subtitle: `${inv.date} • ${formatDZD(inv.total, lang)}`,
        icon: "FileText",
        onSelect: () => onViewInvoice(inv.id),
      });
    }

    const custLabel = isAr ? "الزبائن" : "Clientes";
    for (const c of (state.customers || []).slice(0, 40)) {
      list.push({
        id: `cust-${c.id}`,
        group: custLabel,
        label: c.name,
        subtitle: `${c.city || ""} ${c.phone || ""}`.trim(),
        icon: "Users",
        onSelect: () => onNavigate("customers"),
      });
    }

    if (!q) return list.slice(0, 14);
    return list
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.subtitle || "").toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [query, navItems, state, lang, isAr, onNavigate, onOpenScanner, onViewInvoice, onToggleLang, onToggleTheme]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(items.length - 1, i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && items[selectedIdx]) {
        e.preventDefault();
        items[selectedIdx].onSelect();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items, selectedIdx, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[70] bg-[#1B0F14]/60 flex items-start justify-center p-4 pt-16 sm:pt-24"
          onClick={onClose}
        >
          <motion.div
            dir={isAr ? "rtl" : "ltr"}
            role="dialog"
            aria-modal="true"
            aria-label={isAr ? "البحث السريع" : "Recherche rapide"}
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--v14-border)]">
              <LucideIcon name="Search" size={18} className="text-[var(--accent)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isAr
                    ? "ابحث عن موديل، SKU، فاتورة، زبونة، أو صفحة..."
                    : "Rechercher modèle, SKU, facture, cliente ou page..."
                }
                className="flex-1 bg-transparent text-sm text-[var(--color-text)] placeholder:text-[var(--v14-ink-muted)]/75 outline-none"
              />
              <kbd className="px-2 py-0.5 rounded-md border border-[var(--v14-border)] text-[10px] font-mono text-[var(--v14-ink-muted)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-[360px] overflow-y-auto p-2 space-y-1">
              {items.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--v14-ink-muted)]">
                  {isAr ? "لا توجد نتائج مطابقة." : "Aucun résultat trouvé."}
                </div>
              ) : (
                items.map((item, idx) => {
                  const active = idx === selectedIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => {
                        item.onSelect();
                        onClose();
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-start text-xs transition-colors ${
                        active
                          ? "bg-[#64283E] text-[#F4EEE7]"
                          : "text-[var(--color-text)] hover:bg-[var(--v14-pill-bg)]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <LucideIcon
                          name={item.icon}
                          size={16}
                          className={active ? "text-[#E4D0AE]" : "text-[var(--accent)]"}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{item.label}</div>
                          {item.subtitle && (
                            <div
                              className={`text-[11px] font-mono truncate ${
                                active ? "text-[#E4D0AE]/90" : "text-[var(--v14-ink-muted)]"
                              }`}
                            >
                              {item.subtitle}
                            </div>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 ${
                          active
                            ? "bg-[#4E1F30] text-[#E4D0AE]"
                            : "bg-[var(--v14-pill-bg)] text-[var(--v14-ink-muted)]"
                        }`}
                      >
                        {item.group}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
