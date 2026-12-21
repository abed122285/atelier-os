import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient, createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { extractVerifiedJwtSessionId, verifyRfc6238Totp } from "@/lib/auth";
import { ALL_PERMISSIONS, isPermissionCode, PermissionCode, ROLE_PERMISSION_PRESETS } from "@/lib/rbac";
import {
  checkDistributedRateLimit,
  clearDistributedRateLimitBucket,
  extractClientIp,
} from "@/lib/rateLimit";

const USERNAME_RE = /^[a-zA-Z0-9._-]+$/;
const EmailSchema = z.string().email().max(160);

const LoginInputSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(160)
    .refine(
      (val) => (val.includes("@") ? EmailSchema.safeParse(val).success : val.length <= 48 && USERNAME_RE.test(val)),
      "Must be a valid username or email address"
    ),
  password: z.string().min(8).max(128),
  totpCode: z.string().regex(/^\d{6}$/).optional(),
});

const MAX_ATTEMPTS_PER_USER_IP = 5;
const MAX_ATTEMPTS_PER_IP = 20;
const MAX_MFA_ATTEMPTS_PER_USER_IP = 10;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "AUTH_CONFIG_ERROR",
          message: "Authentication environment configuration is incomplete",
        },
      },
      { status: 500 }
    );
  }

  try {
    const ip = extractClientIp(req);

    // Global per-IP rate limit before parsing credentials
    const ipLimit = await checkDistributedRateLimit({
      namespace: "auth:login:ip",
      identifier: ip,
      maxRequests: MAX_ATTEMPTS_PER_IP,
      windowMs: WINDOW_MS,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many login attempts. Please wait 15 minutes before retrying.",
          },
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_INPUT", message: "Invalid JSON request body" } },
        { status: 422 }
      );
    }

    const parsed = LoginInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_INPUT", message: "Invalid username/email or password format" } },
        { status: 422 }
      );
    }

    const { username, password, totpCode } = parsed.data;
    const normalizedIdentifier = username.toLowerCase();
    const isEmailLogin = normalizedIdentifier.includes("@");
    const userRateKey = `${ip}:${normalizedIdentifier}`;

    // Skip password brute-force increment during MFA step 2 (use separate MFA bucket instead)
    if (!totpCode) {
      const userIpLimit = await checkDistributedRateLimit({
        namespace: "auth:login:user_ip",
        identifier: userRateKey,
        maxRequests: MAX_ATTEMPTS_PER_USER_IP,
        windowMs: WINDOW_MS,
      });
      const accountLimit = await checkDistributedRateLimit({
        namespace: "auth:login:account",
        identifier: normalizedIdentifier,
        maxRequests: MAX_ATTEMPTS_PER_USER_IP * 2,
        windowMs: WINDOW_MS,
      });

      if (!userIpLimit.allowed || !accountLimit.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "RATE_LIMITED",
              message: "Too many login attempts. Please wait 15 minutes before retrying.",
            },
          },
          { status: 429 }
        );
      }
    } else {
      const mfaLimit = await checkDistributedRateLimit({
        namespace: "auth:mfa:user_ip",
        identifier: userRateKey,
        maxRequests: MAX_MFA_ATTEMPTS_PER_USER_IP,
        windowMs: WINDOW_MS,
      });
      if (!mfaLimit.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "RATE_LIMITED",
              message: "Too many verification attempts. Please wait 15 minutes before retrying.",
            },
          },
          { status: 429 }
        );
      }
    }

    // 1. Resolve username OR email safely using separate parameterized .eq() filters (never .or())
    const adminClient = createSupabaseServiceRoleClient();
    const profileQuery = adminClient
      .from("profiles")
      .select(
        "id, organization_id, username, internal_auth_email, full_name, account_type, is_active, mfa_enabled, session_version"
      );
    const { data: profile, error: profileErr } = await (isEmailLogin
      ? profileQuery.eq("internal_auth_email", normalizedIdentifier)
      : profileQuery.eq("username", normalizedIdentifier)
    ).maybeSingle();

    if (profileErr) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "DB_ERROR", message: "Authentication directory query failed" },
        },
        { status: 500 }
      );
    }

    // Generic error message prevents account enumeration
    if (!profile || !profile.is_active) {
      return NextResponse.json(
        { ok: false, error: { code: "AUTH_FAILED", message: "Invalid credentials or inactive account" } },
        { status: 401 }
      );
    }

    // 2. Authenticate with Supabase Auth using the resolved internal email
    const supabase = createSupabaseServerClient();
    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: profile.internal_auth_email,
      password,
    });

    if (authErr) {
      const errStatus = typeof (authErr as { status?: unknown }).status === "number"
        ? (authErr as { status: number }).status
        : 401;
      if (errStatus >= 500) {
        return NextResponse.json(
          { ok: false, error: { code: "AUTH_UPSTREAM_ERROR", message: "Authentication service error" } },
          { status: 500 }
        );
      }

      await adminClient.from("audit_logs").insert({
        organization_id: profile.organization_id,
        actor_user_id: profile.id,
        actor_username: profile.username,
        actor_role: profile.account_type,
        event_category: "AUTH",
        action_code: "LOGIN_FAILED",
        entity_type: "PROFILE",
        entity_id: profile.id,
        summary_ar: `محاولة دخول فاشلة للمستخدم ${profile.username}`,
        summary_fr: `Échec de connexion pour l'utilisateur ${profile.username}`,
        ip_address: ip,
      });

      return NextResponse.json(
        { ok: false, error: { code: "AUTH_FAILED", message: "Invalid credentials or inactive account" } },
        { status: 401 }
      );
    }

    if (!authData.user) {
      return NextResponse.json(
        { ok: false, error: { code: "AUTH_FAILED", message: "Invalid credentials or inactive account" } },
        { status: 401 }
      );
    }

    // 3. Enforce active organization membership BEFORE MFA stamping or session issuance
    const { data: membership, error: membershipErr } = await adminClient
      .from("memberships")
      .select("status, is_owner")
      .eq("organization_id", profile.organization_id)
      .eq("user_id", profile.id)
      .maybeSingle();

    if (membershipErr) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { ok: false, error: { code: "DB_ERROR", message: "Unable to verify organization membership" } },
        { status: 500 }
      );
    }

    if (!membership || membership.status !== "ACTIVE") {
      await supabase.auth.signOut();
      return NextResponse.json(
        { ok: false, error: { code: "MEMBERSHIP_SUSPENDED", message: "Organization membership is not active" } },
        { status: 403 }
      );
    }

    const verifiedSessionId = extractVerifiedJwtSessionId(authData.session?.access_token);
    let mfaVerifiedByFallback = false;

    // 4. Enforce TOTP / MFA verification when mfa_enabled is true on the profile
    if (profile.mfa_enabled) {
      if (!totpCode) {
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            ok: false,
            mfaRequired: true,
            error: {
              code: "MFA_REQUIRED",
              message: "Two-factor authentication code (TOTP) is required for this account",
            },
          },
          { status: 401 }
        );
      }

      let mfaVerified = false;

      // Primary check: Supabase Auth native MFA TOTP factor challengeAndVerify
      const { data: factorsData } = await supabase.auth.mfa.listFactors();
      const verifiedTotpFactor = factorsData?.totp?.find(
        (f: { id: string; status: string }) => f.status === "verified"
      );
      if (verifiedTotpFactor) {
        const { error: mfaErr } = await supabase.auth.mfa.challengeAndVerify({
          factorId: verifiedTotpFactor.id,
          code: totpCode,
        });
        if (!mfaErr) {
          mfaVerified = true;
        }
      } else {
        // Fallback check: RFC 6238 HMAC-SHA1.
        // ATELIER_OWNER_TOTP_SECRET is strictly restricted to OWNER accounts (never employees).
        const userTotpSecret = authData.user.app_metadata?.totp_secret as string | undefined;
        const ownerEnvSecret =
          profile.account_type === "OWNER" ? process.env.ATELIER_OWNER_TOTP_SECRET : undefined;
        const totpSecret = userTotpSecret || ownerEnvSecret;
        if (totpSecret && verifiedSessionId && verifyRfc6238Totp(totpSecret, totpCode)) {
          mfaVerified = true;
          mfaVerifiedByFallback = true;
        }
      }

      if (!mfaVerified) {
        await supabase.auth.signOut();
        await adminClient.from("audit_logs").insert({
          organization_id: profile.organization_id,
          actor_user_id: profile.id,
          actor_username: profile.username,
          actor_role: profile.account_type,
          event_category: "AUTH",
          action_code: "LOGIN_MFA_FAILED",
          entity_type: "PROFILE",
          entity_id: profile.id,
          summary_ar: `فشل التحقق الثنائي (MFA) للمستخدم ${profile.username}`,
          summary_fr: `Échec de vérification MFA (TOTP) pour ${profile.username}`,
          ip_address: ip,
        });

        return NextResponse.json(
          {
            ok: false,
            mfaRequired: true,
            error: { code: "INVALID_MFA_CODE", message: "Invalid or expired two-factor authentication code" },
          },
          { status: 401 }
        );
      }
    }

    // 5. Re-derive role and permissions strictly from the server-side database
    const isOwner = profile.account_type === "OWNER" || membership.is_owner === true;
    let roleCode = isOwner ? "OWNER_ADMIN" : "EMPLOYEE";
    let customGrant: PermissionCode[] = [];
    let customDeny: PermissionCode[] = [];

    if (!isOwner) {
      const { data: assignment, error: assignErr } = await adminClient
        .from("user_role_assignments")
        .select("role_id, custom_permissions_grant, custom_permissions_deny")
        .eq("organization_id", profile.organization_id)
        .eq("user_id", profile.id)
        .maybeSingle();

      if (assignErr) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { ok: false, error: { code: "DB_ERROR", message: "Unable to load role assignment" } },
          { status: 500 }
        );
      }

      if (assignment) {
        const { data: roleRow, error: roleErr } = await adminClient
          .from("roles")
          .select("code")
          .eq("id", assignment.role_id)
          .eq("organization_id", profile.organization_id)
          .maybeSingle();

        if (roleErr) {
          await supabase.auth.signOut();
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Unable to load role definition" } },
            { status: 500 }
          );
        }

        if (roleRow?.code) {
          roleCode = roleRow.code;
        }
        customGrant = (assignment.custom_permissions_grant || []).filter(isPermissionCode);
        customDeny = (assignment.custom_permissions_deny || []).filter(isPermissionCode);
      }
    }

    const presetPermissions = isOwner
      ? [...ALL_PERMISSIONS]
      : ROLE_PERMISSION_PRESETS[roleCode] || [];
    const effectivePermissions = isOwner
      ? [...ALL_PERMISSIONS]
      : ALL_PERMISSIONS.filter(
          (perm) =>
            !customDeny.includes(perm) &&
            (presetPermissions.includes(perm) || customGrant.includes(perm))
        );

    // Stamp current session_version (and session-bound MFA verification marker) onto app_metadata
    const { error: metaErr } = await adminClient.auth.admin.updateUserById(profile.id, {
      app_metadata: {
        ...(authData.user.app_metadata || {}),
        session_version: profile.session_version,
        ...(profile.mfa_enabled && mfaVerifiedByFallback && verifiedSessionId
          ? {
              mfa_verified_session_id: verifiedSessionId,
              mfa_verified_session_version: profile.session_version,
            }
          : {
              mfa_verified_session_id: null,
              mfa_verified_session_version: null,
            }),
      },
    });
    if (metaErr) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { ok: false, error: { code: "SESSION_STAMP_FAILED", message: "Unable to finalize authenticated session" } },
        { status: 500 }
      );
    }

    // Clear rate limits on success & record login timestamp + audit log
    await Promise.all([
      clearDistributedRateLimitBucket("auth:login:user_ip", userRateKey),
      clearDistributedRateLimitBucket("auth:login:account", normalizedIdentifier),
      clearDistributedRateLimitBucket("auth:mfa:user_ip", userRateKey),
    ]);

    await adminClient
      .from("profiles")
      .update({ last_login_at: new Date().toISOString() })
      .eq("id", profile.id);

    await adminClient.from("audit_logs").insert({
      organization_id: profile.organization_id,
      actor_user_id: profile.id,
      actor_username: profile.username,
      actor_role: roleCode,
      event_category: "AUTH",
      action_code: "LOGIN_SUCCESS",
      entity_type: "PROFILE",
      entity_id: profile.id,
      summary_ar: `تسجيل دخول ناجح للمستخدم ${profile.username}`,
      summary_fr: `Connexion réussie pour ${profile.username}`,
      ip_address: ip,
    });

    // Return sanitized profile with server-derived role and permissions (without internal_auth_email)
    return NextResponse.json({
      ok: true,
      user: {
        id: profile.id,
        organizationId: profile.organization_id,
        username: profile.username,
        fullName: profile.full_name,
        accountType: profile.account_type,
        roleCode,
        permissions: effectivePermissions,
        isActive: profile.is_active,
        mfaEnabled: profile.mfa_enabled,
        sessionVersion: profile.session_version,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "AUTH_ERROR", message: "Authentication service unavailable" } },
      { status: 500 }
    );
  }
}
