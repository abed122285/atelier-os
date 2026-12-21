import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rateLimit";
import {
  ALL_PERMISSIONS,
  ASSIGNABLE_EMPLOYEE_ROLES,
  AtelierSessionUser,
  evaluateUserPermission,
  isPermissionCode,
  PermissionCode,
  ROLE_PERMISSION_PRESETS,
} from "@/lib/rbac";

const PermissionEnum = z.enum(ALL_PERMISSIONS);
const RoleCodeEnum = z.enum(ASSIGNABLE_EMPLOYEE_ROLES);

const CreateEmployeeSchema = z.object({
  username: z.string().trim().min(3).max(48).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(10).max(128),
  fullName: z.string().min(2).max(120),
  roleCode: RoleCodeEnum,
  jobTitleAr: z.string().max(120).optional().default(""),
  jobTitleFr: z.string().max(120).optional().default(""),
  phone: z.string().max(40).optional().default(""),
  customPermissionsGrant: z.array(PermissionEnum).optional().default([]),
  customPermissionsDeny: z.array(PermissionEnum).optional().default([]),
});

const UpdateEmployeeAccessSchema = z.object({
  employeeId: z.string().uuid(),
  isActive: z.boolean().optional(),
  revokeSessions: z.boolean().optional(),
  roleCode: RoleCodeEnum.optional(),
  customPermissionsGrant: z.array(PermissionEnum).optional(),
  customPermissionsDeny: z.array(PermissionEnum).optional(),
});

/**
 * Prevents privilege escalation: a non-Owner manager cannot assign a role,
 * grant permissions, deny permissions, or modify a peer whose permissions
 * exceed the caller's own permission set.
 */
function callerHoldsAllTargetPermissions(
  caller: AtelierSessionUser,
  roleCode?: string,
  customGrant?: PermissionCode[],
  extraPerms?: PermissionCode[]
): boolean {
  if (caller.accountType === "OWNER" || caller.roleCode === "OWNER_ADMIN") {
    return true;
  }
  const rolePerms = roleCode ? ROLE_PERMISSION_PRESETS[roleCode] || [] : [];
  const requestedPerms = [...rolePerms, ...(customGrant || []), ...(extraPerms || [])];
  return requestedPerms.every((perm) => evaluateUserPermission(caller, perm));
}

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rateLimitResponse = enforceRateLimit(req, {
    namespace: "api:employees:get",
    maxRequests: 30,
    windowMs: 10 * 60 * 1000,
  });
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const auth = await requirePermission(req, "employees.manage");
    if (!auth.ok) {
      return auth.response;
    }
    const caller = auth.user;
    const admin = createSupabaseServiceRoleClient();

    // Never select internal_auth_email
    const [profilesRes, membershipsRes, assignmentsRes, rolesRes] = await Promise.all([
      admin
        .from("profiles")
        .select("id, username, full_name, account_type, job_title_ar, job_title_fr, phone, is_active, mfa_enabled, session_version, last_login_at, created_at")
        .eq("organization_id", caller.organizationId)
        .order("created_at", { ascending: true }),
      admin
        .from("memberships")
        .select("user_id, is_owner, status")
        .eq("organization_id", caller.organizationId),
      admin
        .from("user_role_assignments")
        .select("user_id, role_id, custom_permissions_grant, custom_permissions_deny")
        .eq("organization_id", caller.organizationId),
      admin
        .from("roles")
        .select("id, code, name_ar, name_fr")
        .eq("organization_id", caller.organizationId)
        .order("code", { ascending: true }),
    ]);

    if (profilesRes.error || membershipsRes.error || assignmentsRes.error || rolesRes.error) {
      return NextResponse.json(
        { ok: false, error: { code: "DB_ERROR", message: "Failed to load employees directory" } },
        { status: 500 }
      );
    }

    const roles = rolesRes.data || [];
    const roleMap = new Map(roles.map((r) => [r.id, r]));
    const membershipMap = new Map((membershipsRes.data || []).map((m) => [m.user_id, m]));
    const assignmentMap = new Map((assignmentsRes.data || []).map((a) => [a.user_id, a]));

    const employees = (profilesRes.data || []).map((p) => {
      const membership = membershipMap.get(p.id);
      const assignment = assignmentMap.get(p.id);
      const roleRow = assignment ? roleMap.get(assignment.role_id) : undefined;
      const isOwner = p.account_type === "OWNER" || membership?.is_owner === true;
      // Match auth.ts: unassigned employees default to "EMPLOYEE" with zero permissions
      const roleCode = isOwner ? "OWNER_ADMIN" : roleRow?.code || "EMPLOYEE";
      const customGrant = (assignment?.custom_permissions_grant || []).filter(isPermissionCode);
      const customDeny = (assignment?.custom_permissions_deny || []).filter(isPermissionCode);
      const preset = isOwner ? [...ALL_PERMISSIONS] : ROLE_PERMISSION_PRESETS[roleCode] || [];
      const effectivePermissions = isOwner
        ? [...ALL_PERMISSIONS]
        : ALL_PERMISSIONS.filter(
            (perm) => !customDeny.includes(perm) && (preset.includes(perm) || customGrant.includes(perm))
          );

      return {
        id: p.id,
        username: p.username,
        fullName: p.full_name,
        accountType: p.account_type,
        isOwner,
        jobTitleAr: p.job_title_ar || "",
        jobTitleFr: p.job_title_fr || "",
        phone: p.phone || "",
        isActive: p.is_active,
        membershipStatus: membership?.status || (p.is_active ? "ACTIVE" : "SUSPENDED"),
        mfaEnabled: p.mfa_enabled,
        sessionVersion: p.session_version,
        lastLoginAt: p.last_login_at,
        createdAt: p.created_at,
        roleCode,
        roleNameAr: roleRow?.name_ar || (isOwner ? "المالكة والمديرة العامة" : roleCode),
        roleNameFr: roleRow?.name_fr || (isOwner ? "Propriétaire & Administratrice" : roleCode),
        customPermissionsGrant: customGrant,
        customPermissionsDeny: customDeny,
        effectivePermissions,
      };
    });

    return NextResponse.json({
      ok: true,
      employees,
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        nameAr: r.name_ar,
        nameFr: r.name_fr,
        presetPermissions: r.code === "OWNER_ADMIN" ? [...ALL_PERMISSIONS] : ROLE_PERMISSION_PRESETS[r.code] || [],
      })),
      permissions: [...ALL_PERMISSIONS],
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "SERVER_ERROR", message: "Failed to load employees" } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const rateLimitResponse = enforceRateLimit(req, {
    namespace: "api:employees:post",
    maxRequests: 15,
    windowMs: 10 * 60 * 1000,
  });
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const auth = await requirePermission(req, "employees.manage");
    if (!auth.ok) {
      return auth.response;
    }
    const caller = auth.user;

    const body = await req.json().catch(() => null);
    const parsed = CreateEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid employee payload" } },
        { status: 422 }
      );
    }

    const data = parsed.data;

    if (!callerHoldsAllTargetPermissions(caller, data.roleCode, data.customPermissionsGrant, data.customPermissionsDeny)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "PRIVILEGE_ESCALATION_BLOCKED",
            message: "Cannot grant permissions or roles that exceed your own permission set",
          },
        },
        { status: 403 }
      );
    }

    const uname = data.username.toLowerCase();
    const internalEmail = `${uname}@atelier.afafelassli.dz`;
    const admin = createSupabaseServiceRoleClient();

    const { data: roleRecord, error: roleLookupErr } = await admin
      .from("roles")
      .select("id")
      .eq("organization_id", caller.organizationId)
      .eq("code", data.roleCode)
      .maybeSingle();

    if (roleLookupErr) {
      return NextResponse.json(
        { ok: false, error: { code: "DB_ERROR", message: "Unable to verify role definition" } },
        { status: 500 }
      );
    }
    if (!roleRecord) {
      return NextResponse.json(
        { ok: false, error: { code: "ROLE_NOT_FOUND", message: "Specified role does not exist" } },
        { status: 400 }
      );
    }

    // 1. Create Supabase Auth user with password managed by Supabase Auth
    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email: internalEmail,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        username: uname,
        full_name: data.fullName,
      },
      app_metadata: {
        account_type: "EMPLOYEE",
        session_version: 1,
      },
    });

    if (authErr || !createdAuth.user) {
      return NextResponse.json(
        { ok: false, error: { code: "CREATE_AUTH_FAILED", message: "Failed to create employee credentials" } },
        { status: 409 }
      );
    }

    const empId = createdAuth.user.id;

    // 2. Create Profile, Membership & Role Assignment with strict error checks and rollback
    const { error: profErr } = await admin.from("profiles").insert({
      id: empId,
      organization_id: caller.organizationId,
      username: uname,
      internal_auth_email: internalEmail,
      full_name: data.fullName,
      account_type: "EMPLOYEE",
      job_title_ar: data.jobTitleAr,
      job_title_fr: data.jobTitleFr,
      phone: data.phone,
      is_active: true,
      created_by: caller.id,
    });

    if (profErr) {
      await admin.auth.admin.deleteUser(empId);
      return NextResponse.json(
        { ok: false, error: { code: "PROFILE_CREATE_FAILED", message: "Failed to create employee profile" } },
        { status: 500 }
      );
    }

    const { error: memErr } = await admin.from("memberships").insert({
      organization_id: caller.organizationId,
      user_id: empId,
      is_owner: false,
      status: "ACTIVE",
    });

    if (memErr) {
      await admin.from("profiles").delete().eq("id", empId).eq("organization_id", caller.organizationId);
      await admin.auth.admin.deleteUser(empId);
      return NextResponse.json(
        { ok: false, error: { code: "MEMBERSHIP_CREATE_FAILED", message: "Failed to create employee membership" } },
        { status: 500 }
      );
    }

    const { error: assignErr } = await admin.from("user_role_assignments").insert({
      organization_id: caller.organizationId,
      user_id: empId,
      role_id: roleRecord.id,
      custom_permissions_grant: data.customPermissionsGrant,
      custom_permissions_deny: data.customPermissionsDeny,
      assigned_by: caller.id,
    });

    if (assignErr) {
      await admin.from("memberships").delete().eq("user_id", empId).eq("organization_id", caller.organizationId);
      await admin.from("profiles").delete().eq("id", empId).eq("organization_id", caller.organizationId);
      await admin.auth.admin.deleteUser(empId);
      return NextResponse.json(
        { ok: false, error: { code: "ROLE_ASSIGN_FAILED", message: "Failed to assign employee role" } },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      organization_id: caller.organizationId,
      actor_user_id: caller.id,
      actor_username: caller.username,
      actor_role: caller.accountType,
      event_category: "RBAC",
      action_code: "EMPLOYEE_CREATED",
      entity_type: "PROFILE",
      entity_id: empId,
      summary_ar: `إنشاء حساب موظف جديد (${uname}) بدور ${data.roleCode}`,
      summary_fr: `Création du compte employé (${uname}) avec le rôle ${data.roleCode}`,
    });

    return NextResponse.json(
      { ok: true, employee: { id: empId, username: uname, fullName: data.fullName, roleCode: data.roleCode, isActive: true } },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "SERVER_ERROR", message: "Failed to create employee" } },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const rateLimitResponse = enforceRateLimit(req, {
    namespace: "api:employees:patch",
    maxRequests: 15,
    windowMs: 10 * 60 * 1000,
  });
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const auth = await requirePermission(req, "employees.manage");
    if (!auth.ok) {
      return auth.response;
    }
    const caller = auth.user;

    const body = await req.json().catch(() => null);
    const parsed = UpdateEmployeeAccessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid update payload" } },
        { status: 422 }
      );
    }

    const { employeeId, isActive, revokeSessions, roleCode, customPermissionsGrant, customPermissionsDeny } =
      parsed.data;

    // Prevent non-Owner administrators from modifying their own permissions or escalating privileges
    if (caller.accountType !== "OWNER" && employeeId === caller.id) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "SELF_MODIFICATION_FORBIDDEN",
            message: "Non-owner administrators cannot modify their own role or permission grants",
          },
        },
        { status: 403 }
      );
    }

    const admin = createSupabaseServiceRoleClient();

    // Prevent modifying Owner account status or self-lockout (check both account_type AND memberships.is_owner)
    const [targetProfileRes, targetMembershipRes, targetAssignRes] = await Promise.all([
      admin
        .from("profiles")
        .select("id, username, account_type, session_version")
        .eq("id", employeeId)
        .eq("organization_id", caller.organizationId)
        .maybeSingle(),
      admin
        .from("memberships")
        .select("is_owner, status")
        .eq("user_id", employeeId)
        .eq("organization_id", caller.organizationId)
        .maybeSingle(),
      admin
        .from("user_role_assignments")
        .select("id, role_id, custom_permissions_grant, custom_permissions_deny")
        .eq("user_id", employeeId)
        .eq("organization_id", caller.organizationId)
        .maybeSingle(),
    ]);

    if (targetProfileRes.error || targetMembershipRes.error || targetAssignRes.error) {
      return NextResponse.json(
        { ok: false, error: { code: "DB_ERROR", message: "Failed to load target employee" } },
        { status: 500 }
      );
    }

    const targetProfile = targetProfileRes.data;
    const targetMembership = targetMembershipRes.data;
    const targetAssignment = targetAssignRes.data;

    if (!targetProfile) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Employee not found" } },
        { status: 404 }
      );
    }

    if (targetProfile.account_type === "OWNER" || targetMembership?.is_owner === true) {
      return NextResponse.json(
        { ok: false, error: { code: "PROTECTED_OWNER", message: "Owner account cannot be deactivated or demoted" } },
        { status: 403 }
      );
    }

    // Check caller holds all existing permissions of the target AND all requested grants/denies
    let targetExistingRoleCode: string | undefined;
    if (targetAssignment?.role_id && caller.accountType !== "OWNER") {
      const { data: existingRole } = await admin
        .from("roles")
        .select("code")
        .eq("id", targetAssignment.role_id)
        .eq("organization_id", caller.organizationId)
        .maybeSingle();
      targetExistingRoleCode = existingRole?.code;
    }
    const existingGrants = (targetAssignment?.custom_permissions_grant || []).filter(isPermissionCode);

    if (
      !callerHoldsAllTargetPermissions(caller, targetExistingRoleCode, existingGrants) ||
      !callerHoldsAllTargetPermissions(caller, roleCode, customPermissionsGrant, customPermissionsDeny)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "PRIVILEGE_ESCALATION_BLOCKED",
            message: "Cannot modify accounts or grant/deny permissions that exceed your own permission set",
          },
        },
        { status: 403 }
      );
    }

    const shouldBumpSession = Boolean(
      revokeSessions ||
        isActive === false ||
        roleCode ||
        customPermissionsGrant !== undefined ||
        customPermissionsDeny !== undefined
    );
    const nextSessionVersion = shouldBumpSession
      ? targetProfile.session_version + 1
      : targetProfile.session_version;

    // Resolve target role BEFORE mutating tables
    let nextRoleId: string | undefined;
    if (roleCode) {
      const { data: roleRecord, error: roleErr } = await admin
        .from("roles")
        .select("id")
        .eq("organization_id", caller.organizationId)
        .eq("code", roleCode)
        .maybeSingle();
      if (roleErr) {
        return NextResponse.json(
          { ok: false, error: { code: "DB_ERROR", message: "Failed to verify role definition" } },
          { status: 500 }
        );
      }
      if (!roleRecord) {
        return NextResponse.json(
          { ok: false, error: { code: "ROLE_NOT_FOUND", message: "Specified role does not exist" } },
          { status: 400 }
        );
      }
      nextRoleId = roleRecord.id;
    }

    const { error: profUpdErr } = await admin
      .from("profiles")
      .update({
        ...(typeof isActive === "boolean" ? { is_active: isActive } : {}),
        session_version: nextSessionVersion,
        updated_at: new Date().toISOString(),
      })
      .eq("id", employeeId)
      .eq("organization_id", caller.organizationId);

    if (profUpdErr) {
      return NextResponse.json(
        { ok: false, error: { code: "DB_ERROR", message: "Failed to update employee profile" } },
        { status: 500 }
      );
    }

    if (typeof isActive === "boolean") {
      const { error: memUpdErr } = await admin
        .from("memberships")
        .update({ status: isActive ? "ACTIVE" : "SUSPENDED", updated_at: new Date().toISOString() })
        .eq("user_id", employeeId)
        .eq("organization_id", caller.organizationId);

      if (memUpdErr) {
        return NextResponse.json(
          { ok: false, error: { code: "DB_ERROR", message: "Failed to update membership status" } },
          { status: 500 }
        );
      }
    }

    if (roleCode || customPermissionsGrant !== undefined || customPermissionsDeny !== undefined) {
      if (targetAssignment) {
        const { error: assignUpdErr } = await admin
          .from("user_role_assignments")
          .update({
            ...(nextRoleId ? { role_id: nextRoleId } : {}),
            ...(customPermissionsGrant !== undefined ? { custom_permissions_grant: customPermissionsGrant } : {}),
            ...(customPermissionsDeny !== undefined ? { custom_permissions_deny: customPermissionsDeny } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", targetAssignment.id)
          .eq("organization_id", caller.organizationId);

        if (assignUpdErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to update role assignment" } },
            { status: 500 }
          );
        }
      } else if (nextRoleId) {
        const { error: assignInsErr } = await admin.from("user_role_assignments").insert({
          organization_id: caller.organizationId,
          user_id: employeeId,
          role_id: nextRoleId,
          custom_permissions_grant: customPermissionsGrant ?? [],
          custom_permissions_deny: customPermissionsDeny ?? [],
          assigned_by: caller.id,
        });

        if (assignInsErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to create role assignment" } },
            { status: 500 }
          );
        }
      } else {
        return NextResponse.json(
          { ok: false, error: { code: "ROLE_REQUIRED", message: "Employee has no existing role; roleCode is required" } },
          { status: 400 }
        );
      }
    }

    // Properly revoke/sync Supabase Auth user using updateUserById (admin.auth.admin.signOut requires a JWT, not a userId)
    if (shouldBumpSession || typeof isActive === "boolean") {
      const { data: existingAuthUser } = await admin.auth.admin.getUserById(employeeId);
      const existingAppMeta = existingAuthUser?.user?.app_metadata || {};

      const { error: authSyncErr } = await admin.auth.admin.updateUserById(employeeId, {
        app_metadata: {
          ...existingAppMeta,
          session_version: nextSessionVersion,
          ...(revokeSessions || isActive === false
            ? { mfa_verified_session_id: null, mfa_verified_session_version: null }
            : {}),
        },
        ...(isActive === false
          ? { ban_duration: "876000h" }
          : isActive === true
            ? { ban_duration: "none" }
            : {}),
      });

      if (authSyncErr) {
        return NextResponse.json(
          { ok: false, error: { code: "SESSION_REVOKE_FAILED", message: "Failed to synchronize session revocation" } },
          { status: 500 }
        );
      }
    }

    await admin.from("audit_logs").insert({
      organization_id: caller.organizationId,
      actor_user_id: caller.id,
      actor_username: caller.username,
      actor_role: caller.accountType,
      event_category: "RBAC",
      action_code: isActive === false ? "EMPLOYEE_DEACTIVATED" : revokeSessions ? "SESSION_REVOKED" : "PERMISSIONS_UPDATED",
      entity_type: "PROFILE",
      entity_id: employeeId,
      summary_ar: `تحديث صلاحيات/حالة حساب الموظف (${targetProfile.username})`,
      summary_fr: `Mise à jour des accès de l'employé (${targetProfile.username})`,
    });

    return NextResponse.json({ ok: true, employeeId, isActive, sessionVersion: nextSessionVersion });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "SERVER_ERROR", message: "Failed to update employee" } },
      { status: 500 }
    );
  }
}
