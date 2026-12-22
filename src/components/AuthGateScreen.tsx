"use client";

import React, { useState } from "react";
import { useAtelierStore } from "@/context/AtelierStoreContext";
import { LucideIcon } from "@/components/icons/LucideIcons";

export function AuthGateScreen({ loading = false }: { loading?: boolean }) {
  const { lang, setLang, theme, setTheme, setAuthUser, refreshFromServer } = useAtelierStore();
  const isDark = theme === "dark";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaStep, setMfaStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);

    try {
      const payload: Record<string, string> = {
        username: username.trim(),
        password,
      };
      if (mfaStep && totpCode.trim()) {
        payload.totpCode = totpCode.trim();
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        const code = json?.error?.code;
        if (json?.mfaRequired || code === "MFA_REQUIRED") {
          setMfaStep(true);
          setErrorMsg(
            lang === "ar"
              ? "أدخل رمز التحقق الثنائي (6 أرقام) من تطبيق Google Authenticator."
              : "Saisissez le code à 6 chiffres depuis Google Authenticator."
          );
          return;
        }
        if (code === "INVALID_MFA_CODE") {
          setMfaStep(true);
          setErrorMsg(
            lang === "ar"
              ? "رمز التحقق الثنائي غير صحيح أو منتهي الصلاحية."
              : "Code d'authentification à deux facteurs invalide ou expiré."
          );
          return;
        }
        if (res.status === 429 || code === "RATE_LIMITED") {
          setErrorMsg(
            lang === "ar"
              ? "محاولات كثيرة جداً. يرجى الانتظار 15 دقيقة قبل إعادة المحاولة."
              : "Trop de tentatives. Veuillez patienter 15 minutes."
          );
          return;
        }
        if (res.status === 422 || code === "INVALID_INPUT") {
          setErrorMsg(
            lang === "ar"
              ? "صيغة اسم المستخدم أو البريد الإلكتروني أو كلمة المرور غير صالحة."
              : "Format d'identifiant, d'e-mail ou de mot de passe invalide."
          );
          return;
        }
        if (res.status === 403 || code === "MEMBERSHIP_SUSPENDED") {
          setErrorMsg(
            lang === "ar"
              ? "عضوية هذا الحساب في الدار موقوفة. تواصل مع المالكة."
              : "L'adhésion de ce compte est suspendue. Contactez la direction."
          );
          return;
        }
        if (res.status >= 500 || code === "AUTH_CONFIG_ERROR" || code === "DB_ERROR" || code === "AUTH_UPSTREAM_ERROR" || code === "AUTH_ERROR" || code === "SESSION_STAMP_FAILED") {
          setErrorMsg(
            lang === "ar"
              ? "خطأ في إعدادات أو خادم المصادقة. يرجى التحقق من حالة الخادم (\u2066/api/auth/health\u2069)."
              : "Erreur serveur ou de configuration d'authentification (/api/auth/health)."
          );
          return;
        }
        setErrorMsg(
          lang === "ar"
            ? "اسم المستخدم/البريد الإلكتروني أو كلمة المرور غير صحيحة أو الحساب معطل."
            : "Identifiants incorrects ou compte désactivé."
        );
        return;
      }

      if (json?.ok && json?.user) {
        setAuthUser(json.user);
        await refreshFromServer();
      }
    } catch {
      setErrorMsg(
        lang === "ar"
          ? "تعذر الاتصال بخادم المصادقة. تحقق من الاتصال بالإنترنت."
          : "Impossible de contacter le serveur d'authentification."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div
        dir={lang === "ar" ? "rtl" : "ltr"}
        className={`min-h-screen flex items-center justify-center p-6 ${
          isDark ? "bg-[#0B0B0D] text-[#F6F2EB]" : "bg-[#FAF7F2] text-[#141210]"
        }`}
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl border border-[#D4AF37]/40 bg-[#121110] flex items-center justify-center">
            <span className="text-[#D4AF37] font-bold text-lg tracking-wider">AE</span>
          </div>
          <p className="text-xs tracking-wide opacity-70">
            {lang === "ar" ? "جاري التحقق من الجلسة الآمنة..." : "Vérification de la session sécurisée..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={`min-h-screen grid grid-cols-1 lg:grid-cols-12 ${
        isDark ? "bg-[#0B0B0D] text-[#F6F2EB]" : "bg-[#FAF7F2] text-[#141210]"
      }`}
    >
      {/* Editorial Brand Column */}
      <aside className="lg:col-span-5 bg-[#121110] text-[#F6F2EB] p-8 sm:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-e border-[#262320]">
        <div>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl border border-[#D4AF37]/40 bg-[#1B1917] flex items-center justify-center shrink-0">
              <span className="text-[#D4AF37] font-bold text-base tracking-widest">AE</span>
            </div>
            <div>
              <p className="text-sm font-bold tracking-wider text-[#F6F2EB]">AFAF EL ASSLI</p>
              <p className="text-[11px] text-[#D4AF37]">
                {lang === "ar" ? "دار الأزياء الراقية • ATELIER OS" : "Maison de Haute Couture • ATELIER OS"}
              </p>
            </div>
          </div>

          <div className="mt-12 lg:mt-20 max-w-md">
            <p className="text-xs font-semibold text-[#D4AF37] mb-3">
              {lang === "ar" ? "النظام المركزي المحمي للدار" : "Système ERP privé et sécurisé"}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold leading-snug text-white">
              {lang === "ar"
                ? "إدارة الإنتاج، المخزون، والمبيعات بمعيار دور الأزياء الراقية."
                : "Pilotez l'atelier, les stocks et les ventes avec la rigueur haute couture."}
            </h1>
            <p className="mt-4 text-sm text-[#A9A093] leading-relaxed">
              {lang === "ar"
                ? "وصول حصري للمالكة وفريق العمل المخوّل مع مصادقة ثنائية (MFA) وعزل كامل للصلاحيات عبر 27 إذناً دقيقاً."
                : "Accès réservé à la direction et aux équipes autorisées avec double authentification (MFA) et contrôle RBAC sur 27 permissions."}
            </p>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#262320] flex items-center justify-between text-[11px] text-[#8A8278]">
          <span>Maison AFAF EL ASSLI • Alger</span>
          <span className="text-[#D4AF37]/90">PostgreSQL RLS • MFA</span>
        </div>
      </aside>

      {/* Authentication Form Column */}
      <main className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === "ar" ? "fr" : "ar")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
              isDark
                ? "border-[#272529] bg-[#141315] hover:bg-[#1B1A1D]"
                : "border-[#E8E0D2] bg-white hover:bg-[#F4EFE6]"
            }`}
          >
            <LucideIcon name="Languages" size={14} />
            <span>{lang === "ar" ? "FR" : "عربي"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            aria-label={isDark ? "Light mode" : "Dark mode"}
            className={`p-2 rounded-xl border transition-colors ${
              isDark
                ? "border-[#272529] bg-[#141315] hover:bg-[#1B1A1D]"
                : "border-[#E8E0D2] bg-white hover:bg-[#F4EFE6]"
            }`}
          >
            <LucideIcon name={isDark ? "Sun" : "Moon"} size={15} />
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8">
          <div
            className={`rounded-2xl border p-6 sm:p-8 ${
              isDark ? "bg-[#141315] border-[#272529]" : "bg-white border-[#E8E0D2]"
            }`}
          >
            <div className="mb-6">
              <h2 className="text-xl font-bold">
                {mfaStep
                  ? lang === "ar"
                    ? "التحقق الثنائي (MFA)"
                    : "Vérification en deux étapes (MFA)"
                  : lang === "ar"
                    ? "تسجيل الدخول إلى ATELIER OS"
                    : "Connexion à ATELIER OS"}
              </h2>
              <p className={`text-xs mt-1.5 ${isDark ? "text-[#A0978B]" : "text-[#5C5349]"}`}>
                {mfaStep
                  ? lang === "ar"
                    ? "أدخل الرمز المكون من 6 أرقام الظاهر في تطبيق المصادقة."
                    : "Entrez le code à 6 chiffres affiché dans votre application Authenticator."
                  : lang === "ar"
                    ? "أدخل اسم المستخدم وكلمة المرور للوصول إلى لوحة إدارة الدار."
                    : "Saisissez votre identifiant et mot de passe pour accéder à l'atelier."}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400 flex items-start gap-2"
              >
                <LucideIcon name="AlertTriangle" size={15} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {!mfaStep ? (
                <>
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-xs font-semibold mb-1.5"
                    >
                      {lang === "ar" ? "اسم المستخدم أو البريد الإلكتروني" : "Identifiant ou e-mail"}
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      required
                      dir="ltr"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="afaf_owner / user@example.com"
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                        isDark
                          ? "bg-[#0B0B0D] border-[#272529] text-white placeholder:text-[#666]"
                          : "bg-[#FAF7F2] border-[#E8E0D2] text-[#141210] placeholder:text-[#9A8F82]"
                      }`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold mb-1.5"
                    >
                      {lang === "ar" ? "كلمة المرور" : "Mot de passe"}
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                        isDark
                          ? "bg-[#0B0B0D] border-[#272529] text-white placeholder:text-[#666]"
                          : "bg-[#FAF7F2] border-[#E8E0D2] text-[#141210] placeholder:text-[#9A8F82]"
                      }`}
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label
                    htmlFor="login-totp"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    {lang === "ar" ? "رمز التحقق (6 أرقام)" : "Code TOTP (6 chiffres)"}
                  </label>
                  <input
                    id="login-totp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    dir="ltr"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    className={`w-full rounded-xl border px-4 py-3 text-center text-xl tracking-[0.45em] font-mono tabular-nums ${
                      isDark
                        ? "bg-[#0B0B0D] border-[#D4AF37]/50 text-[#D4AF37]"
                        : "bg-[#FAF7F2] border-[#A67C37]/50 text-[#141210]"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMfaStep(false);
                      setTotpCode("");
                      setErrorMsg("");
                    }}
                    className="mt-2.5 text-xs text-[#A67C37] hover:underline"
                  >
                    {lang === "ar" ? "العودة لتغيير الحساب" : "Revenir aux identifiants"}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#A67C37] hover:bg-[#8F682B] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <span>{lang === "ar" ? "جاري التحقق..." : "Authentification..."}</span>
                ) : mfaStep ? (
                  <>
                    <LucideIcon name="Check" size={16} />
                    <span>{lang === "ar" ? "تأكيد الدخول" : "Valider le code"}</span>
                  </>
                ) : (
                  <span>{lang === "ar" ? "دخول آمن" : "Se connecter"}</span>
                )}
              </button>
            </form>
          </div>
        </div>

        <p className={`text-center text-[11px] ${isDark ? "text-[#6D665E]" : "text-[#8A7F72]"}`}>
          {lang === "ar"
            ? "جميع الجلسات والعمليات مسجلة في سجل التدقيق الأمني لدار عفاف الأصلي."
            : "Toutes les sessions et actions sont enregistrées dans le journal d'audit."}
        </p>
      </main>
    </div>
  );
}
