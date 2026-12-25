"use client";

import React, { useMemo, useState } from "react";
import type {
  FabricRemnantItem,
  FabricRollItem,
  Language,
  MaterialItem,
} from "@/context/AtelierStoreContext";
import type { WarehouseItem } from "@/lib/catalog";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { AtelierModal } from "@/components/ui/AtelierModal";

interface FabricRollsRemnantsModalProps {
  open: boolean;
  onClose: () => void;
  materials: MaterialItem[];
  warehouses: WarehouseItem[];
  fabricRolls: FabricRollItem[];
  fabricRemnants: FabricRemnantItem[];
  lang: Language;
  t: (ar: string, fr: string) => string;
  onUpsertRoll: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
  onRecordRemnant: (payload: Record<string, any>) => Promise<{ ok: boolean; data?: any } | void>;
}

const ROLL_STATUS_BADGE: Record<string, { ar: string; fr: string; color: string; bg: string }> = {
  AVAILABLE: { ar: "متاح", fr: "Disponible", color: "#0F766E", bg: "rgba(15,118,110,0.12)" },
  IN_USE: { ar: "قيد القص", fr: "En cours", color: "#B45309", bg: "rgba(197,160,89,0.18)" },
  EXHAUSTED: { ar: "مستنفد", fr: "Épuisé", color: "#64748B", bg: "rgba(100,116,139,0.14)" },
  QUARANTINED: { ar: "محجور", fr: "Quarantaine", color: "#BE123C", bg: "rgba(190,18,60,0.12)" },
};

export function FabricRollsRemnantsModal({
  open,
  onClose,
  materials,
  warehouses,
  fabricRolls,
  fabricRemnants,
  lang,
  t,
  onUpsertRoll,
  onRecordRemnant,
}: FabricRollsRemnantsModalProps) {
  const isAr = lang === "ar";
  const [subTab, setSubTab] = useState<"rolls" | "remnants">("rolls");
  const [shadeFilter, setShadeFilter] = useState("");
  const [lotFilter, setLotFilter] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [rollForm, setRollForm] = useState({
    materialId: materials[0]?.id || "",
    warehouseId: warehouses[0]?.id || "",
    rollCode: "",
    dyeLot: "",
    shadeGroup: "A",
    fabricWidthCm: "150",
    initialLengthM: "50",
    unitCost: "0",
    notes: "",
  });

  const [remForm, setRemForm] = useState({
    materialId: materials[0]?.id || "",
    sourceRollId: "",
    warehouseId: warehouses[0]?.id || "",
    dyeLot: "",
    shadeGroup: "A",
    clearLengthM: "0.9",
    clearWidthCm: "145",
    notes: "",
  });

  const matNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of materials) {
      map.set(m.id, isAr ? m.nameAr || m.nameFr : m.nameFr || m.nameAr);
    }
    return map;
  }, [materials, isAr]);

  const filteredRolls = useMemo(() => {
    const sf = shadeFilter.trim().toUpperCase();
    const lf = lotFilter.trim().toUpperCase();
    return fabricRolls.filter((r) => {
      if (sf && !r.shadeGroup.toUpperCase().includes(sf)) return false;
      if (lf && !r.dyeLot.toUpperCase().includes(lf)) return false;
      return true;
    });
  }, [fabricRolls, shadeFilter, lotFilter]);

  const filteredRemnants = useMemo(() => {
    const sf = shadeFilter.trim().toUpperCase();
    const lf = lotFilter.trim().toUpperCase();
    return fabricRemnants.filter((rm) => {
      if (sf && !rm.shadeGroup.toUpperCase().includes(sf)) return false;
      if (lf && !rm.dyeLot.toUpperCase().includes(lf)) return false;
      return true;
    });
  }, [fabricRemnants, shadeFilter, lotFilter]);

  const handleSaveRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rollForm.materialId || !rollForm.rollCode.trim() || !rollForm.dyeLot.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await onUpsertRoll({
        materialId: rollForm.materialId,
        warehouseId: rollForm.warehouseId || null,
        rollCode: rollForm.rollCode.trim(),
        dyeLot: rollForm.dyeLot.trim(),
        shadeGroup: rollForm.shadeGroup.trim() || "STD",
        fabricWidthCm: Number(rollForm.fabricWidthCm) > 0 ? Number(rollForm.fabricWidthCm) : null,
        initialLengthM: Number(rollForm.initialLengthM),
        unitCost: Number(rollForm.unitCost) || 0,
        status: "AVAILABLE",
        notes: rollForm.notes.trim() || null,
      });
      if (res && res.ok) {
        setFeedback({ type: "ok", text: t("تم تسجيل الثوب بنجاح.", "Rouleau enregistré.") });
        setRollForm((prev) => ({ ...prev, rollCode: "", notes: "" }));
      } else {
        const code = res?.data?.error?.code;
        setFeedback({
          type: "err",
          text:
            code === "MIGRATION_REQUIRED"
              ? t("يرجى تطبيق ملف الترحيل 20261226000000 أولاً في Supabase.", "Appliquez d'abord la migration V17.1.")
              : t(`تعذر الحفظ (${code || "ERROR"}).`, `Échec (${code || "ERROR"}).`),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRemnant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remForm.materialId || !remForm.dyeLot.trim() || !remForm.shadeGroup.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await onRecordRemnant({
        materialId: remForm.materialId,
        sourceRollId: remForm.sourceRollId || null,
        warehouseId: remForm.warehouseId || null,
        dyeLot: remForm.dyeLot.trim(),
        shadeGroup: remForm.shadeGroup.trim(),
        clearLengthM: Number(remForm.clearLengthM),
        clearWidthCm: Number(remForm.clearWidthCm),
        status: "AVAILABLE",
        notes: remForm.notes.trim() || null,
      });
      if (res && res.ok) {
        setFeedback({ type: "ok", text: t("تم تسجيل بقية القماش بنجاح.", "Chute enregistrée.") });
        setRemForm((prev) => ({ ...prev, notes: "" }));
      } else {
        const code = res?.data?.error?.code;
        setFeedback({
          type: "err",
          text:
            code === "MIGRATION_REQUIRED"
              ? t("يرجى تطبيق ملف الترحيل 20261226000000 أولاً في Supabase.", "Appliquez d'abord la migration V17.1.")
              : t(`تعذر الحفظ (${code || "ERROR"}).`, `Échec (${code || "ERROR"}).`),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AtelierModal
      open={open}
      onClose={onClose}
      title={t("الأثواب، الأحواض اللونية (Shade Group 555) والبقايا", "Rouleaux, lots de teinture & chutes")}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4 text-xs">
        {/* Sub-tab switch */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-xl border" style={{ borderColor: "var(--afa-v15-border)", backgroundColor: "var(--v14-pill-bg)" }}>
            <button
              type="button"
              onClick={() => setSubTab("rolls")}
              className="afa-fluid-press px-3 py-1.5 rounded-lg font-semibold"
              style={{
                backgroundColor: subTab === "rolls" ? "var(--afa-v15-wine)" : "transparent",
                color: subTab === "rolls" ? "#FAF9F7" : "var(--v14-ink-muted)",
              }}
            >
              {t(`الأثواب (${fabricRolls.length})`, `Rouleaux (${fabricRolls.length})`)}
            </button>
            <button
              type="button"
              onClick={() => setSubTab("remnants")}
              className="afa-fluid-press px-3 py-1.5 rounded-lg font-semibold"
              style={{
                backgroundColor: subTab === "remnants" ? "var(--afa-v15-wine)" : "transparent",
                color: subTab === "remnants" ? "#FAF9F7" : "var(--v14-ink-muted)",
              }}
            >
              {t(`البقايا (${fabricRemnants.length})`, `Chutes (${fabricRemnants.length})`)}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              value={lotFilter}
              onChange={(e) => setLotFilter(e.target.value)}
              placeholder={t("تصفية بالحوض...", "Filtrer lot...")}
              className="w-32 px-2.5 py-1.5 rounded-lg border bg-transparent"
              style={{ borderColor: "var(--afa-v15-border)" }}
            />
            <input
              value={shadeFilter}
              onChange={(e) => setShadeFilter(e.target.value)}
              placeholder={t("Shade...", "Nuance...")}
              className="w-24 px-2.5 py-1.5 rounded-lg border bg-transparent"
              style={{ borderColor: "var(--afa-v15-border)" }}
            />
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className="rounded-xl border px-3 py-2 font-semibold"
            style={{
              borderColor: feedback.type === "ok" ? "rgba(15,118,110,0.35)" : "rgba(190,18,60,0.35)",
              backgroundColor: feedback.type === "ok" ? "rgba(15,118,110,0.1)" : "rgba(190,18,60,0.1)",
              color: feedback.type === "ok" ? "#0F766E" : "#BE123C",
            }}
          >
            {feedback.text}
          </div>
        )}

        {subTab === "rolls" ? (
          <div className="space-y-4">
            <form onSubmit={handleSaveRoll} className="rounded-xl border p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5" style={{ borderColor: "var(--afa-v15-border)" }}>
              <select
                required
                value={rollForm.materialId}
                onChange={(e) => setRollForm({ ...rollForm, materialId: e.target.value })}
                className="px-2.5 py-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--afa-v15-border)" }}
              >
                <option value="">{t("اختر القماش...", "Choisir matière...")}</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {isAr ? m.nameAr : m.nameFr}
                  </option>
                ))}
              </select>
              <input
                required
                value={rollForm.rollCode}
                onChange={(e) => setRollForm({ ...rollForm, rollCode: e.target.value })}
                placeholder={t("رمز الثوب (R01)", "Code rouleau (R01)")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <input
                required
                value={rollForm.dyeLot}
                onChange={(e) => setRollForm({ ...rollForm, dyeLot: e.target.value })}
                placeholder={t("رقم الحوض (LOT-24)", "Lot teinture (LOT-24)")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <input
                required
                value={rollForm.shadeGroup}
                onChange={(e) => setRollForm({ ...rollForm, shadeGroup: e.target.value })}
                placeholder={t("Shade (A / B / 555)", "Nuance (A / 555)")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <input
                required
                type="number"
                step="0.01"
                min="0.1"
                value={rollForm.initialLengthM}
                onChange={(e) => setRollForm({ ...rollForm, initialLengthM: e.target.value })}
                placeholder={t("الطول (م)", "Longueur (m)")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <input
                type="number"
                step="0.5"
                min="1"
                value={rollForm.fabricWidthCm}
                onChange={(e) => setRollForm({ ...rollForm, fabricWidthCm: e.target.value })}
                placeholder={t("العرض / Laize (سم)", "Laize (cm)")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <select
                value={rollForm.warehouseId}
                onChange={(e) => setRollForm({ ...rollForm, warehouseId: e.target.value })}
                className="px-2.5 py-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--afa-v15-border)" }}
              >
                <option value="">{t("المخزن الافتراضي", "Entrepôt par défaut")}</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {isAr ? w.nameAr : w.nameFr}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={saving}
                className="afa-fluid-press min-h-[38px] rounded-xl font-bold text-[#FAF9F7] disabled:opacity-50"
                style={{ backgroundColor: "var(--afa-v15-wine)" }}
              >
                {saving ? "..." : t("+ تسجيل ثوب", "+ Ajouter rouleau")}
              </button>
            </form>

            {filteredRolls.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center opacity-70" style={{ borderColor: "var(--afa-v15-border)" }}>
                {t("لا توجد أثواب مسجّلة مطابقة بعد.", "Aucun rouleau enregistré.")}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "var(--afa-v15-border)" }}>
                <table className="w-full text-start">
                  <thead className="text-[11px] uppercase" style={{ backgroundColor: "var(--v14-pill-bg)" }}>
                    <tr>
                      <th className="p-2.5 text-start">{t("الثوب", "Code")}</th>
                      <th className="p-2.5 text-start">{t("المادة", "Matière")}</th>
                      <th className="p-2.5 text-start">{t("الحوض / Shade", "Lot / Nuance")}</th>
                      <th className="p-2.5 text-start">{t("المتبقي", "Restant")}</th>
                      <th className="p-2.5 text-start">{t("العرض", "Laize")}</th>
                      <th className="p-2.5 text-start">{t("الحالة", "Statut")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--afa-v15-border)" }}>
                    {filteredRolls.map((r) => {
                      const badge = ROLL_STATUS_BADGE[r.status] || ROLL_STATUS_BADGE.AVAILABLE;
                      return (
                        <tr key={r.id}>
                          <td className="p-2.5 font-mono font-bold">{r.rollCode}</td>
                          <td className="p-2.5 truncate max-w-[160px]">{matNameById.get(r.materialId) || r.materialId}</td>
                          <td className="p-2.5 font-mono">
                            <span>{r.dyeLot}</span>
                            <span className="ms-1.5 px-1.5 py-0.5 rounded bg-[#C5A059]/18 text-[#926925] dark:text-[#E5C17B] font-bold">
                              {r.shadeGroup}
                            </span>
                          </td>
                          <td className="p-2.5 font-mono tabular-nums whitespace-nowrap">
                            {r.remainingLengthM} / {r.initialLengthM} m
                          </td>
                          <td className="p-2.5 font-mono tabular-nums">{r.fabricWidthCm ? `${r.fabricWidthCm} cm` : "—"}</td>
                          <td className="p-2.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ color: badge.color, backgroundColor: badge.bg }}>
                              {isAr ? badge.ar : badge.fr}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleSaveRemnant} className="rounded-xl border p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5" style={{ borderColor: "var(--afa-v15-border)" }}>
              <select
                required
                value={remForm.materialId}
                onChange={(e) => setRemForm({ ...remForm, materialId: e.target.value })}
                className="px-2.5 py-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--afa-v15-border)" }}
              >
                <option value="">{t("اختر القماش...", "Choisir matière...")}</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {isAr ? m.nameAr : m.nameFr}
                  </option>
                ))}
              </select>
              <select
                value={remForm.sourceRollId}
                onChange={(e) => {
                  const found = fabricRolls.find((r) => r.id === e.target.value);
                  setRemForm({
                    ...remForm,
                    sourceRollId: e.target.value,
                    materialId: found?.materialId || remForm.materialId,
                    dyeLot: found?.dyeLot || remForm.dyeLot,
                    shadeGroup: found?.shadeGroup || remForm.shadeGroup,
                  });
                }}
                className="px-2.5 py-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--afa-v15-border)" }}
              >
                <option value="">{t("من ثوب (اختياري)...", "Rouleau source (opt.)")}</option>
                {fabricRolls.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.rollCode} ({r.dyeLot}/{r.shadeGroup})
                  </option>
                ))}
              </select>
              <input
                required
                value={remForm.dyeLot}
                onChange={(e) => setRemForm({ ...remForm, dyeLot: e.target.value })}
                placeholder={t("الحوض (LOT)", "Lot teinture")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <input
                required
                value={remForm.shadeGroup}
                onChange={(e) => setRemForm({ ...remForm, shadeGroup: e.target.value })}
                placeholder={t("Shade Group", "Nuance")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <input
                required
                type="number"
                step="0.01"
                min="0.05"
                value={remForm.clearLengthM}
                onChange={(e) => setRemForm({ ...remForm, clearLengthM: e.target.value })}
                placeholder={t("الطول الصافي (م)", "Longueur nette (m)")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <input
                required
                type="number"
                step="0.5"
                min="1"
                value={remForm.clearWidthCm}
                onChange={(e) => setRemForm({ ...remForm, clearWidthCm: e.target.value })}
                placeholder={t("العرض الصافي (سم)", "Largeur nette (cm)")}
                className="px-2.5 py-2 rounded-lg border bg-transparent font-mono"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <input
                value={remForm.notes}
                onChange={(e) => setRemForm({ ...remForm, notes: e.target.value })}
                placeholder={t("ملاحظة (كم، ياقة...)", "Note usage...")}
                className="px-2.5 py-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--afa-v15-border)" }}
              />
              <button
                type="submit"
                disabled={saving}
                className="afa-fluid-press min-h-[38px] rounded-xl font-bold text-[#FAF9F7] disabled:opacity-50"
                style={{ backgroundColor: "var(--afa-v15-wine)" }}
              >
                {saving ? "..." : t("+ تسجيل بقية", "+ Ajouter chute")}
              </button>
            </form>

            {filteredRemnants.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center opacity-70 flex flex-col items-center gap-1.5" style={{ borderColor: "var(--afa-v15-border)" }}>
                <LucideIcon name="Scissors" size={20} className="opacity-45" />
                <span>{t("لا توجد بقايا أقمشة مسجّلة.", "Aucune chute enregistrée.")}</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredRemnants.map((rm) => (
                  <div key={rm.id} className="rounded-xl border p-3 space-y-1.5" style={{ borderColor: "var(--afa-v15-border)" }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold">{rm.remnantCode}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#C5A059]/18 text-[#926925] dark:text-[#E5C17B]">
                        {rm.dyeLot} • {rm.shadeGroup}
                      </span>
                    </div>
                    <div className="font-semibold truncate">{matNameById.get(rm.materialId) || rm.materialId}</div>
                    <div className="font-mono text-[11px] tabular-nums" style={{ color: "var(--v14-ink-muted)" }}>
                      {rm.clearLengthM} m × {rm.clearWidthCm} cm
                    </div>
                    {rm.notes && <div className="text-[11px] opacity-75">{rm.notes}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AtelierModal>
  );
}
