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
        className="min-h-screen flex items-center justify-center p-6 bg-[var(--afa-deep-bordeaux)] text-[var(--afa-soft-porcelain)]"
      >
        <div className="flex flex-col items-center gap-5">
          <div className="w-20 h-20 rounded-2xl border border-[#B18B56]/40 bg-[#4E1F30]/60 flex items-center justify-center p-3">
            <img
              src="/assets/logo_af_crest.webp"
              alt="AFAF EL ASLI"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="text-center space-y-1">
            <p className="font-display text-lg tracking-[0.22em] text-[#E4D0AE]">
              AFAF EL ASLI
            </p>
            <p className="text-xs text-[#F4EEE7]/75">
              {lang === "ar" ? "جاري التحقق من الجلسة الآمنة..." : "Vérification de la session sécurisée..."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--color-background)] text-[var(--color-text)]"
    >
      {/* Editorial Deep Bordeaux Brand Column */}
      <aside className="lg:col-span-5 bg-[#64283E] dark:bg-[#2E141F] text-[#F4EEE7] p-8 sm:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-e border-[#B18B56]/30">
        <div>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl border border-[#B18B56]/40 bg-[#4E1F30]/55 flex items-center justify-center p-2.5 shrink-0">
              <img
                src="/assets/logo_af_crest.webp"
                alt="AFAF EL ASLI"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="font-display text-xl font-semibold tracking-[0.14em] text-[#F4EEE7]">
                AFAF EL ASLI
              </p>
              <p className="text-xs text-[#E4D0AE]">
                {lang === "ar" ? "دار عفاف الأصلي للأزياء الراقية" : "Maison de Haute Couture"}
              </p>
            </div>
          </div>

          <div className="mt-14 lg:mt-24 max-w-md space-y-4">
            <div className="w-12 h-px bg-[#B18B56]" aria-hidden="true" />
            <h1 className="text-2xl sm:text-3xl font-semibold leading-snug text-[#F4EEE7]">
              {lang === "ar"
                ? "إدارة الإنتاج والمخزون والمبيعات بهدوء وأناقة الدار."
                : "Pilotez l'atelier, les stocks et les ventes avec la rigueur haute couture."}
            </h1>
            <p className="text-sm text-[#F4EEE7]/80 leading-relaxed">
              {lang === "ar"
                ? "منصة داخلية محمية للمالكة وفريق العمل المخوّل بمصادقة ثنائية (MFA) وعزل كامل للصلاحيات عبر 27 إذناً دقيقاً."
                : "Accès privé réservé à la direction et aux équipes autorisées avec double authentification (MFA) et contrôle RBAC sur 27 permissions."}
            </p>
          </div>
        </div>

        <div className="mt-12 pt-5 border-t border-[#E4D0AE]/20 flex items-center justify-between text-[11px] text-[#E4D0AE]/85">
          <span>Maison AFAF EL ASLI • Alger</span>
          <span className="font-mono">Atelier Wine • MFA</span>
        </div>
      </aside>

      {/* Authentication Form Column */}
      <main className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === "ar" ? "fr" : "ar")}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] text-[var(--color-text)] hover:bg-[var(--afa-champagne-soft)] text-xs font-medium transition-colors"
          >
            <LucideIcon name="Languages" size={14} />
            <span>{lang === "ar" ? "FR" : "عربي"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            aria-label={isDark ? "Light mode" : "Dark mode"}
            className="min-w-[38px] min-h-[38px] p-2 rounded-xl border border-[var(--v14-border)] bg-[var(--v14-card)] text-[var(--color-text)] hover:bg-[var(--afa-champagne-soft)] transition-colors flex items-center justify-center"
          >
            <LucideIcon name={isDark ? "Sun" : "Moon"} size={15} />
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8">
          <div className="rounded-2xl border border-[var(--v14-border)] bg-[var(--v14-card)] p-7 sm:p-9 shadow-[var(--v14-shadow)]">
            <div className="mb-7 space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[11px] font-medium text-[var(--v14-ink-muted)]">
                <span className="w-5 h-px bg-[#B18B56]" aria-hidden="true" />
                <span>ATELIER OS</span>
              </div>
              <h2 className="text-xl font-bold text-[var(--color-text)]">
                {mfaStep
                  ? lang === "ar"
                    ? "التحقق الثنائي (MFA)"
                    : "Vérification en deux étapes (MFA)"
                  : lang === "ar"
                    ? "تسجيل الدخول"
                    : "Connexion"}
              </h2>
              <p className="text-xs text-[var(--v14-ink-muted)] leading-relaxed">
                {mfaStep
                  ? lang === "ar"
                    ? "أدخل الرمز المكون من 6 أرقام الظاهر في تطبيق المصادقة."
                    : "Entrez le code à 6 chiffres affiché dans votre application Authenticator."
                  : lang === "ar"
                    ? "أدخل اسم المستخدم أو البريد الإلكتروني وكلمة المرور للوصول إلى نظام الدار."
                    : "Saisissez votre identifiant et mot de passe pour accéder à l'atelier."}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-[var(--v14-alert)]/30 bg-[var(--v14-alert-soft)] px-3.5 py-2.5 text-xs text-[var(--v14-alert)] flex items-start gap-2"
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
                      className="block text-xs font-semibold mb-1.5 text-[var(--color-text)]"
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
                      className="w-full rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--v14-ink-muted)]/70 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold mb-1.5 text-[var(--color-text)]"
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
                      className="w-full rounded-xl border border-[var(--v14-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--v14-ink-muted)]/70 transition-colors"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label
                    htmlFor="login-totp"
                    className="block text-xs font-semibold mb-1.5 text-[var(--color-text)]"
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
                    className="w-full rounded-xl border border-[#B18B56] bg-[var(--color-background)] px-4 py-3 text-center text-xl tracking-[0.45em] font-mono tabular-nums text-[var(--color-text)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMfaStep(false);
                      setTotpCode("");
                      setErrorMsg("");
                    }}
                    className="mt-2.5 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    {lang === "ar" ? "العودة لتغيير الحساب" : "Revenir aux identifiants"}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#64283E] hover:bg-[#4E1F30] disabled:opacity-60 text-[#F4EEE7] text-sm font-semibold transition-colors flex items-center justify-center gap-2"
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

        <p className="text-center text-[11px] text-[var(--v14-ink-muted)]">
          {lang === "ar"
            ? "جميع الجلسات والعمليات مسجلة في سجل التدقيق الأمني لدار عفاف الأصلي."
            : "Toutes les sessions et actions sont enregistrées dans le journal d'audit."}
        </p>
      </main>
    </div>
  );
}
