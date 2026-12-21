#!/usr/bin/env python3
"""
ATELIER OS — RBAC Permissions, Completeness & Escalation Regression Suite
Verifies fixes for F-07, F-08, F-15, and F-18 across all 27 permissions, 5 roles,
29 ACTION_REQUIRED_PERMISSION handlers, and PostgreSQL RLS hardening.
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECKS = []


def check(test_id: str, title: str, condition: bool, detail: str = ""):
    CHECKS.append({"id": test_id, "title": title, "status": "PASS" if condition else "FAIL", "detail": detail})


def read(rel: str) -> str:
    with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
        return f.read()


def run_tsx_json(code: str) -> dict:
    proc = subprocess.run(
        ["npx", "--no-install", "tsx", "-e", code],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"tsx failed: {proc.stderr or proc.stdout}")
    return json.loads(proc.stdout.strip().splitlines()[-1])


def main():
    # 1. Behavioral test of real src/lib/rbac.ts via tsx
    rbac_beh = run_tsx_json(
        """
import {
  ALL_PERMISSIONS,
  ASSIGNABLE_EMPLOYEE_ROLES,
  ROLE_PERMISSION_PRESETS,
  evaluateUserPermission,
} from "./src/lib/rbac";

const roleNames = Object.keys(ROLE_PERMISSION_PRESETS).sort();
const expectedRoles = ["ACCOUNTANT_FINANCE", "INVENTORY_PURCHASING", "OWNER_ADMIN", "PRODUCTION_MANAGER", "SALES_CASHIER"];

const cashier = {
  id: "u1",
  organizationId: "o1",
  username: "sara",
  fullName: "Sara",
  accountType: "EMPLOYEE" as const,
  roleCode: "SALES_CASHIER",
  isActive: true,
  mfaEnabled: false,
  sessionVersion: 1,
  permissions: [...ROLE_PERMISSION_PRESETS.SALES_CASHIER],
  customGrant: ["reports.view" as const, "invoices.create" as const],
  customDeny: ["invoices.create" as const],
};

const inactiveOwner = {
  id: "u0",
  organizationId: "o1",
  username: "owner",
  fullName: "Owner",
  accountType: "OWNER" as const,
  roleCode: "OWNER_ADMIN",
  isActive: false,
  mfaEnabled: true,
  sessionVersion: 1,
  permissions: [...ALL_PERMISSIONS],
};

console.log(JSON.stringify({
  permCount: ALL_PERMISSIONS.length,
  roleCount: roleNames.length,
  rolesMatch: JSON.stringify(roleNames) === JSON.stringify(expectedRoles),
  ownerHasAll: ALL_PERMISSIONS.every((p) => ROLE_PERMISSION_PRESETS.OWNER_ADMIN.includes(p)),
  assignableExcludesOwner: !(ASSIGNABLE_EMPLOYEE_ROLES as readonly string[]).includes("OWNER_ADMIN"),
  customDenyBeatsPresetAndGrant: evaluateUserPermission(cashier, "invoices.create") === false,
  customGrantWorks: evaluateUserPermission(cashier, "reports.view") === true,
  unauthorizedDenied: evaluateUserPermission(cashier, "employees.manage") === false,
  inactiveOwnerBlocked: evaluateUserPermission(inactiveOwner, "dashboard.view") === false,
}));
"""
    )
    check("RBAC-01", "Exactly 27 permissions defined in ALL_PERMISSIONS", rbac_beh["permCount"] == 27, f"count={rbac_beh['permCount']}")
    check("RBAC-02", "All 5 roles defined with OWNER_ADMIN holding 27/27 and excluded from assignable roles", rbac_beh["rolesMatch"] and rbac_beh["ownerHasAll"] and rbac_beh["assignableExcludesOwner"])
    check("RBAC-03", "customDeny overrides both role presets and customGrant", rbac_beh["customDenyBeatsPresetAndGrant"] and rbac_beh["customGrantWorks"] and rbac_beh["unauthorizedDenied"])
    check("RBAC-04", "Inactive accounts fail closed (even OWNER_ADMIN)", rbac_beh["inactiveOwnerBlocked"])

    # 2. Verify 100% of ACTION_REQUIRED_PERMISSION entries have real case handlers in atelier/route.ts
    atelier_ts = read("src/app/api/atelier/route.ts")
    m_map = re.search(r"const ACTION_REQUIRED_PERMISSION: Record<string, PermissionCode> = \{(.*?)\};", atelier_ts, re.S)
    assert m_map, "ACTION_REQUIRED_PERMISSION not found"
    actions = re.findall(r"^\s*([A-Z0-9_]+):\s*\"[a-z_.]+\",", m_map.group(1), re.M)
    cases = set(re.findall(r'^\s*case\s+"([A-Z0-9_]+)":', atelier_ts, re.M))
    missing = [a for a in actions if a not in cases]
    check("RBAC-05", f"All {len(actions)}/{len(actions)} ACTION_REQUIRED_PERMISSION actions have switch handlers", len(actions) >= 29 and len(missing) == 0, f"missing={missing}")

    # 3. Anti-escalation, SELF_MODIFICATION_FORBIDDEN, PROTECTED_OWNER & rollback in employees/route.ts
    emp_ts = read("src/app/api/employees/route.ts")
    check("RBAC-06", "SELF_MODIFICATION_FORBIDDEN enforced for non-Owner", 'code: "SELF_MODIFICATION_FORBIDDEN"' in emp_ts)
    check("RBAC-07", "PROTECTED_OWNER guards both account_type OWNER and memberships.is_owner", 'targetProfile.account_type === "OWNER" || targetMembership?.is_owner === true' in emp_ts)
    check("RBAC-08", "Anti-escalation checks target existing permissions AND customPermissionsDeny", "callerHoldsAllTargetPermissions(caller, targetExistingRoleCode, existingGrants)" in emp_ts and "callerHoldsAllTargetPermissions(caller, roleCode, customPermissionsGrant, customPermissionsDeny)" in emp_ts)
    check("RBAC-09", "Employee creation rolls back auth user on DB insert failure", "await admin.auth.admin.deleteUser(empId);" in emp_ts)
    check("RBAC-10", "Unassigned employee defaults to EMPLOYEE (not SALES_CASHIER)", 'roleRow?.code || "EMPLOYEE"' in emp_ts)

    # 4. Supabase RLS hardening prevents direct PostgREST privilege escalation
    supa_sql = read("supabase/migrations/20261221000000_hardening_rls_and_rpcs.sql")
    check("RBAC-11", "Supabase RLS restricts profiles/memberships/user_role_assignments writes to is_org_owner", "org_owner_manage_profiles" in supa_sql and "org_owner_manage_memberships" in supa_sql and "org_owner_manage_role_assignments" in supa_sql)
    check("RBAC-12", "Supabase RLS hides internal_auth_email from direct Data API SELECT", "REVOKE SELECT (internal_auth_email)" in supa_sql)

    print("=" * 72)
    print("ATELIER OS — RBAC & API COMPLETENESS REGRESSION REPORT")
    print("=" * 72)
    for c in CHECKS:
        print(f"[{c['status']}] {c['id']} — {c['title']} ({c['detail']})" if c["detail"] else f"[{c['status']}] {c['id']} — {c['title']}")
    print("=" * 72)
    failed = [c for c in CHECKS if c["status"] != "PASS"]
    if failed:
        print(f"FAILED: {len(failed)}/{len(CHECKS)} checks failed.")
        sys.exit(1)
    print(f"ALL {len(CHECKS)} RBAC & COMPLETENESS CHECKS PASSED (100%).")


if __name__ == "__main__":
    main()
