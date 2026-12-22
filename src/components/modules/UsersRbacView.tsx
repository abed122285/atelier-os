"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useAtelierStore } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";
import { AtelierEmptyState } from "@/components/ui/AtelierEmptyState";

interface EmployeeRow {
  id: string;
  username: string;
  fullName: string;
  accountType: string;
  isOwner: boolean;
  jobTitleAr: string;
  jobTitleFr: string;
  phone: string;
  isActive: boolean;
  membershipStatus: string;
  mfaEnabled: boolean;
  sessionVersion: number;
  lastLoginAt: string | null;
  roleCode: string;
  roleNameAr: string;
  roleNameFr: string;
  customPermissionsGrant: string[];
  customPermissionsDeny: string[];
  effectivePermissions: string[];
}

interface RoleDef {
  id: string;
  code: string;
  nameAr: string;
  nameFr: string;
  presetPermissions: string[];
}

const ASSIGNABLE_ROLES = [
  { code: "PRODUCTION_MANAGER", ar: "مسؤولة الورشة والإنتاج", fr: "Responsable Atelier & Production" },
  { code: "INVENTORY_PURCHASING", ar: "أمين المخزن والمشتريات", fr: "Gestionnaire Stock & Achats" },
  { code: "SALES_CASHIER", ar: "مستشارة المبيعات والفوترة (POS)", fr: "Conseillère Ventes & POS" },
  { code: "ACCOUNTANT_FINANCE", ar: "المحاسب والمراقب المالي", fr: "Comptable & Contrôleur Financier" },
];

export function UsersRbacView() {
  const { lang, theme, authUser } = useAtelierStore();
  const isDark = theme === "dark";

  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [allPermissions, setAllPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create employee form state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [roleCode, setRoleCode] = useState("SALES_CASHIER");
  const [jobTitleAr, setJobTitleAr] = useState("");
  const [phone, setPhone] = useState("");
  const [customGrant, setCustomGrant] = useState<string[]>([]);
  const [customDeny, setCustomDeny] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Edit permissions modal state
  const [editingEmp, setEditingEmp] = useState<EmployeeRow | null>(null);
  const [editRoleCode, setEditRoleCode] = useState("SALES_CASHIER");
  const [editGrant, setEditGrant] = useState<string[]>([]);
  const [editDeny, setEditDeny] = useState<string[]>([]);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/employees");
      const json = await res.json();
      if (res.ok && json?.ok) {
        setEmployees(json.employees || []);
        setRoles(json.roles || []);
        setAllPermissions(json.permissions || []);
      } else {
        setFeedback({
          type: "err",
          text:
            lang === "ar"
              ? "تعذر تحميل قائمة المستخدمين. تأكد من صلاحية إدارة الموظفين."
              : "Impossible de charger la liste des utilisateurs.",
        });
      }
    } catch {
      setFeedback({
        type: "err",
        text: lang === "ar" ? "خطأ في الاتصال بالخادم." : "Erreur réseau.",
      });
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const getRolePreset = (code: string): string[] => {
    return roles.find((r) => r.code === code)?.presetPermissions || [];
  };

  const togglePermissionState = (
    perm: string,
    preset: string[],
    grant: string[],
    deny: string[],
    setGrant: React.Dispatch<React.SetStateAction<string[]>>,
    setDeny: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    const inPreset = preset.includes(perm);
    const isGranted = grant.includes(perm);
    const isDenied = deny.includes(perm);

    if (inPreset) {
      if (isDenied) {
        setDeny((prev) => prev.filter((p) => p !== perm));
      } else {
        setDeny((prev) => [...prev, perm]);
        setGrant((prev) => prev.filter((p) => p !== perm));
      }
    } else {
      if (isGranted) {
        setGrant((prev) => prev.filter((p) => p !== perm));
      } else {
        setGrant((prev) => [...prev, perm]);
        setDeny((prev) => prev.filter((p) => p !== perm));
      }
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          fullName: fullName.trim(),
          roleCode,
          jobTitleAr: jobTitleAr.trim(),
          jobTitleFr: jobTitleAr.trim(),
          phone: phone.trim(),
          customPermissionsGrant: customGrant,
          customPermissionsDeny: customDeny,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setFeedback({
          type: "err",
          text:
            json?.error?.code === "PRIVILEGE_ESCALATION_BLOCKED"
              ? lang === "ar"
                ? "لا يمكنك منح صلاحيات تتجاوز صلاحيات حسابك."
                : "Impossible d'accorder des permissions supérieures aux vôtres."
              : lang === "ar"
                ? "تعذر إنشاء الحساب (تحقق من أن اسم المستخدم غير مكرر وكلمة المرور 10 أحرف على الأقل)."
                : "Échec de création (vérifiez l'unicité du nom et 10+ caractères pour le mot de passe).",
        });
        return;
      }

      setFeedback({
        type: "ok",
        text:
          lang === "ar"
            ? `تم إنشاء حساب الموظف (${username.trim()}) بنجاح وتفعيله في قاعدة البيانات.`
            : `Compte employé (${username.trim()}) créé avec succès.`,
      });
      setUsername("");
      setPassword("");
      setFullName("");
      setJobTitleAr("");
      setPhone("");
      setCustomGrant([]);
      setCustomDeny([]);
      setShowCreateForm(false);
      await loadRoster();
    } finally {
      setSaving(false);
    }
  };

  const handlePatch = async (payload: Record<string, unknown>, okMsgAr: string, okMsgFr: string) => {
    setFeedback(null);
    const res = await fetch("/api/employees", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) {
      setFeedback({
        type: "err",
        text:
          lang === "ar"
            ? "تعذر تحديث الحساب. حساب المالكة محمي ولا يمكن للموظف تعديل صلاحياته الذاتية."
            : "Mise à jour refusée. Le compte Propriétaire est protégé.",
      });
      return;
    }
    setFeedback({ type: "ok", text: lang === "ar" ? okMsgAr : okMsgFr });
    setEditingEmp(null);
    await loadRoster();
  };

  const cardBg = "bg-[var(--v14-card)] border-[var(--v14-border)] shadow-[var(--v14-shadow)]";
  const inputBg = isDark
    ? "bg-[#1B0F14] border-[var(--v14-border)] text-[#F4EEE7]"
    : "bg-[var(--color-background)] border-[var(--v14-border)] text-[var(--color-text)]";
  const muted = "text-[var(--v14-ink-muted)]";

  const ownersCount = employees.filter((e) => e.isOwner).length;
  const activeCount = employees.filter((e) => e.isActive).length;
  const mfaCount = employees.filter((e) => e.mfaEnabled).length;

  return (
    <div className="space-y-6">
      {/* Header & CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">
            {lang === "ar" ? "إدارة المستخدمين والأدوار والصلاحيات (RBAC)" : "Utilisateurs, Rôles & Permissions (RBAC)"}
          </h2>
          <p className={`text-xs mt-0.5 ${muted}`}>
            {lang === "ar"
              ? "حساب المالكة المحمي، حسابات فريق الورشة، ومصفوفة الصلاحيات الـ 27 المباشرة في Supabase."
              : "Compte Propriétaire protégé, comptes employés et matrice des 27 permissions en direct."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] text-xs font-semibold transition-colors"
        >
          <LucideIcon name={showCreateForm ? "X" : "Plus"} size={15} />
          <span>
            {showCreateForm
              ? lang === "ar"
                ? "إغلاق النموذج"
                : "Fermer"
              : lang === "ar"
                ? "إضافة موظف جديد"
                : "Nouvel employé"}
          </span>
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className={`rounded-2xl border p-4 ${cardBg}`}>
          <p className={`text-[11px] ${muted}`}>{lang === "ar" ? "إجمالي الحسابات" : "Total comptes"}</p>
          <p className="text-2xl font-bold mt-1 tabular-nums">{employees.length}</p>
        </div>
        <div className={`rounded-2xl border p-4 ${cardBg}`}>
          <p className={`text-[11px] ${muted}`}>{lang === "ar" ? "حسابات المالكة" : "Comptes Owner"}</p>
          <p className="text-2xl font-bold mt-1 tabular-nums text-[var(--accent)]">{ownersCount}</p>
        </div>
        <div className={`rounded-2xl border p-4 ${cardBg}`}>
          <p className={`text-[11px] ${muted}`}>{lang === "ar" ? "الحسابات النشطة" : "Comptes actifs"}</p>
          <p className="text-2xl font-bold mt-1 tabular-nums text-emerald-600 dark:text-emerald-400">{activeCount}</p>
        </div>
        <div className={`rounded-2xl border p-4 ${cardBg}`}>
          <p className={`text-[11px] ${muted}`}>{lang === "ar" ? "محمي بـ MFA" : "Protégés MFA"}</p>
          <p className="text-2xl font-bold mt-1 tabular-nums">{mfaCount}</p>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Close">
            <LucideIcon name="X" size={14} />
          </button>
        </div>
      )}

      {/* Create Employee Form */}
      {showCreateForm && (
        <form onSubmit={handleCreate} className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${cardBg}`}>
          <h3 className="text-sm font-bold">
            {lang === "ar" ? "إنشاء حساب موظف جديد (صلاحيات مضبوطة)" : "Créer un compte employé"}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="emp-username" className="block text-xs font-semibold mb-1">
                {lang === "ar" ? "اسم المستخدم (إنجليزي)" : "Identifiant (username)"}
              </label>
              <input
                id="emp-username"
                required
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="sara_pos"
                className={`w-full rounded-xl border px-3 py-2 text-xs ${inputBg}`}
              />
            </div>
            <div>
              <label htmlFor="emp-password" className="block text-xs font-semibold mb-1">
                {lang === "ar" ? "كلمة المرور (10+ أحرف)" : "Mot de passe (10+ car.)"}
              </label>
              <input
                id="emp-password"
                type="password"
                required
                minLength={10}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
                className={`w-full rounded-xl border px-3 py-2 text-xs ${inputBg}`}
              />
            </div>
            <div>
              <label htmlFor="emp-fullname" className="block text-xs font-semibold mb-1">
                {lang === "ar" ? "الاسم الكامل" : "Nom complet"}
              </label>
              <input
                id="emp-fullname"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={lang === "ar" ? "سارة بن علي" : "Sara Benali"}
                className={`w-full rounded-xl border px-3 py-2 text-xs ${inputBg}`}
              />
            </div>
            <div>
              <label htmlFor="emp-role" className="block text-xs font-semibold mb-1">
                {lang === "ar" ? "الدور الوظيفي" : "Rôle métier"}
              </label>
              <select
                id="emp-role"
                value={roleCode}
                onChange={(e) => {
                  setRoleCode(e.target.value);
                  setCustomGrant([]);
                  setCustomDeny([]);
                }}
                className={`w-full rounded-xl border px-3 py-2 text-xs ${inputBg}`}
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {lang === "ar" ? r.ar : r.fr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="emp-title" className="block text-xs font-semibold mb-1">
                {lang === "ar" ? "المسمى الوظيفي" : "Poste"}
              </label>
              <input
                id="emp-title"
                value={jobTitleAr}
                onChange={(e) => setJobTitleAr(e.target.value)}
                placeholder={lang === "ar" ? "مستشارة مبيعات" : "Conseillère vente"}
                className={`w-full rounded-xl border px-3 py-2 text-xs ${inputBg}`}
              />
            </div>
            <div>
              <label htmlFor="emp-phone" className="block text-xs font-semibold mb-1">
                {lang === "ar" ? "الهاتف" : "Téléphone"}
              </label>
              <input
                id="emp-phone"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+213 550 00 00 00"
                className={`w-full rounded-xl border px-3 py-2 text-xs ${inputBg}`}
              />
            </div>
          </div>

          {/* 27-Permission Interactive Matrix */}
          <div>
            <p className="text-xs font-semibold mb-2">
              {lang === "ar"
                ? `مصفوفة الصلاحيات (${allPermissions.length} إذناً — انقر لتخصيص المنح أو المنع)`
                : `Matrice des ${allPermissions.length} permissions (cliquez pour ajuster)`}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {allPermissions.map((perm) => {
                const preset = getRolePreset(roleCode);
                const inPreset = preset.includes(perm);
                const isGranted = customGrant.includes(perm);
                const isDenied = customDeny.includes(perm);
                const effective = !isDenied && (inPreset || isGranted);

                return (
                  <button
                    key={perm}
                    type="button"
                    onClick={() =>
                      togglePermissionState(perm, preset, customGrant, customDeny, setCustomGrant, setCustomDeny)
                    }
                    className={`text-start px-2.5 py-2 rounded-xl border text-[11px] font-mono transition-colors flex items-center justify-between gap-1.5 ${
                      isDenied
                        ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                        : isGranted
                          ? "border-[#64283E] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : effective
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : isDark
                              ? "border-[var(--v14-border)] text-[var(--v14-ink-muted)]"
                              : "border-[var(--v14-border)] text-[var(--v14-ink-muted)]"
                    }`}
                  >
                    <span className="truncate">{perm}</span>
                    <LucideIcon name={effective ? "Check" : "X"} size={12} className="shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 rounded-xl border border-[var(--v14-border)] text-xs font-medium"
            >
              {lang === "ar" ? "إلغاء" : "Annuler"}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-60 text-[#F4EEE7] text-xs font-semibold"
            >
              {saving
                ? lang === "ar"
                  ? "جاري الإنشاء..."
                  : "Création..."
                : lang === "ar"
                  ? "حفظ وتفعيل الحساب"
                  : "Créer le compte"}
            </button>
          </div>
        </form>
      )}

      {/* Employees Roster */}
      {loading ? (
        <div className={`rounded-2xl border p-8 text-center text-xs ${cardBg} ${muted}`}>
          {lang === "ar" ? "جاري تحميل قائمة الحسابات من Supabase..." : "Chargement des comptes depuis Supabase..."}
        </div>
      ) : employees.length === 0 ? (
        <AtelierEmptyState
          icon="Users"
          titleAr="لا توجد حسابات مسجلة بعد"
          titleFr="Aucun compte enregistré"
          descriptionAr="ابدأ بإضافة حسابات فريق الورشة وتوزيع الصلاحيات حسب الدور."
          descriptionFr="Ajoutez les membres de votre équipe et configurez leurs permissions."
          lang={lang}
          isDark={isDark}
          actionLabelAr="إضافة موظف جديد"
          actionLabelFr="Nouvel employé"
          onAction={() => setShowCreateForm(true)}
        />
      ) : (
        <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className={isDark ? "bg-[var(--v14-pill-bg)] text-[var(--v14-ink-muted)]" : "bg-[var(--v14-pill-bg)] text-[var(--v14-ink-muted)]"}>
                <tr>
                  <th className="py-3 px-4 text-start font-semibold">{lang === "ar" ? "المستخدم" : "Utilisateur"}</th>
                  <th className="py-3 px-4 text-start font-semibold">{lang === "ar" ? "الدور" : "Rôle"}</th>
                  <th className="py-3 px-4 text-start font-semibold">{lang === "ar" ? "الحالة و MFA" : "Statut & MFA"}</th>
                  <th className="py-3 px-4 text-start font-semibold">{lang === "ar" ? "الصلاحيات" : "Permissions"}</th>
                  <th className="py-3 px-4 text-end font-semibold">{lang === "ar" ? "إجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v14-border-subtle)]">
                {employees.map((emp) => {
                  const isSelf = authUser?.id === emp.id;
                  return (
                    <tr key={emp.id} className="hover:bg-[var(--v14-pill-bg)]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-bold">{emp.fullName}</p>
                        <p className={`text-[11px] font-mono ${muted}`}>@{emp.username}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                            emp.isOwner
                              ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[#B18B56]/40"
                              : isDark
                                ? "bg-[var(--v14-pill-bg)] text-[var(--color-text)]"
                                : "bg-[var(--v14-pill-bg)] text-[var(--color-text)]"
                          }`}
                        >
                          {lang === "ar" ? emp.roleNameAr : emp.roleNameFr}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              emp.isActive
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-red-500/15 text-red-700 dark:text-red-300"
                            }`}
                          >
                            {emp.isActive
                              ? lang === "ar"
                                ? "نشط"
                                : "Actif"
                              : lang === "ar"
                                ? "موقوف"
                                : "Suspendu"}
                          </span>
                          {emp.mfaEnabled && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
                              MFA TOTP
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-medium">
                        {emp.effectivePermissions.length} / {allPermissions.length || 27}
                      </td>
                      <td className="py-3.5 px-4 text-end">
                        {emp.isOwner ? (
                          <span className={`text-[11px] ${muted}`}>
                            {lang === "ar" ? "حساب محمي (Owner)" : "Compte protégé"}
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isSelf && authUser?.accountType !== "OWNER"}
                              onClick={() => {
                                setEditingEmp(emp);
                                setEditRoleCode(emp.roleCode);
                                setEditGrant(emp.customPermissionsGrant);
                                setEditDeny(emp.customPermissionsDeny);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-[var(--v14-border)] text-[var(--accent)] hover:bg-[var(--afa-champagne-soft)] text-[11px] font-semibold disabled:opacity-40"
                            >
                              {lang === "ar" ? "الصلاحيات" : "Droits"}
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() =>
                                handlePatch(
                                  { employeeId: emp.id, isActive: !emp.isActive },
                                  emp.isActive ? "تم تعليق حساب الموظف." : "تم إعادة تفعيل حساب الموظف.",
                                  emp.isActive ? "Compte suspendu." : "Compte réactivé."
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[var(--v14-border)] text-[11px] font-medium hover:bg-red-500/10 disabled:opacity-40"
                            >
                              {emp.isActive
                                ? lang === "ar"
                                  ? "تعليق"
                                  : "Suspendre"
                                : lang === "ar"
                                  ? "تفعيل"
                                  : "Activer"}
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() =>
                                handlePatch(
                                  { employeeId: emp.id, revokeSessions: true },
                                  "تم إنهاء جميع جلسات الموظف فوراً.",
                                  "Sessions révoquées immédiatement."
                                )
                              }
                              title={lang === "ar" ? "إنهاء الجلسات" : "Révoquer les sessions"}
                              className="p-1.5 rounded-lg border border-[var(--v14-border)] hover:bg-[var(--afa-champagne-soft)] disabled:opacity-40"
                            >
                              <LucideIcon name="RotateCcw" size={13} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Employee Role & Permissions Drawer */}
      {editingEmp && (
        <div className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">
                {lang === "ar"
                  ? `تعديل صلاحيات: ${editingEmp.fullName} (@${editingEmp.username})`
                  : `Permissions de : ${editingEmp.fullName} (@${editingEmp.username})`}
              </h3>
            </div>
            <button type="button" onClick={() => setEditingEmp(null)} aria-label="Close">
              <LucideIcon name="X" size={16} />
            </button>
          </div>

          <div className="max-w-sm">
            <label htmlFor="edit-emp-role" className="block text-xs font-semibold mb-1">
              {lang === "ar" ? "الدور الأساسي" : "Rôle principal"}
            </label>
            <select
              id="edit-emp-role"
              value={editRoleCode}
              onChange={(e) => setEditRoleCode(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2 text-xs ${inputBg}`}
            >
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r.code} value={r.code}>
                  {lang === "ar" ? r.ar : r.fr}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {allPermissions.map((perm) => {
              const preset = getRolePreset(editRoleCode);
              const inPreset = preset.includes(perm);
              const isGranted = editGrant.includes(perm);
              const isDenied = editDeny.includes(perm);
              const effective = !isDenied && (inPreset || isGranted);

              return (
                <button
                  key={perm}
                  type="button"
                  onClick={() =>
                    togglePermissionState(perm, preset, editGrant, editDeny, setEditGrant, setEditDeny)
                  }
                  className={`text-start px-2.5 py-2 rounded-xl border text-[11px] font-mono transition-colors flex items-center justify-between gap-1.5 ${
                    isDenied
                      ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                      : isGranted
                        ? "border-[#64283E] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : effective
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : isDark
                            ? "border-[var(--v14-border)] text-[var(--v14-ink-muted)]"
                            : "border-[var(--v14-border)] text-[var(--v14-ink-muted)]"
                  }`}
                >
                  <span className="truncate">{perm}</span>
                  <LucideIcon name={effective ? "Check" : "X"} size={12} className="shrink-0" />
                </button>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingEmp(null)}
              className="px-4 py-2 rounded-xl border border-[var(--v14-border)] text-xs font-medium"
            >
              {lang === "ar" ? "إلغاء" : "Annuler"}
            </button>
            <button
              type="button"
              onClick={() =>
                handlePatch(
                  {
                    employeeId: editingEmp.id,
                    roleCode: editRoleCode,
                    customPermissionsGrant: editGrant,
                    customPermissionsDeny: editDeny,
                  },
                  "تم تحديث الدور والصلاحيات وإنهاء الجلسات القديمة للموظف.",
                  "Rôle et permissions mis à jour."
                )
              }
              className="px-5 py-2 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] text-[#F4EEE7] text-xs font-semibold"
            >
              {lang === "ar" ? "حفظ التعديلات" : "Enregistrer"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
