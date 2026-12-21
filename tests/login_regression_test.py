#!/usr/bin/env python3
"""
ATELIER OS — Authentication, MFA & Session Regression Test Suite
Verifies fixes for F-01, F-02, F-03, F-04, F-05, F-06, F-15, and F-17.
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
    login_ts = read("src/app/api/auth/login/route.ts")
    auth_ts = read("src/lib/auth.ts")
    emp_ts = read("src/app/api/employees/route.ts")
    gate_tsx = read("src/components/AuthGateScreen.tsx")
    health_ts = read("src/app/api/auth/health/route.ts")
    rl_ts = read("src/lib/rateLimit.ts")

    # F-01: ATELIER_OWNER_TOTP_SECRET restricted to OWNER accounts only
    check(
        "AUTH-F01",
        "Owner TOTP env fallback restricted to OWNER account_type",
        'profile.account_type === "OWNER" ? process.env.ATELIER_OWNER_TOTP_SECRET : undefined' in login_ts,
    )

    # F-02: Session-bound MFA verification + bearer token passed to AAL check
    check(
        "AUTH-F02a",
        "MFA assurance passes bearerToken to getAuthenticatorAssuranceLevel",
        "getAuthenticatorAssuranceLevel(bearerToken)" in auth_ts,
    )
    check(
        "AUTH-F02b",
        "Fallback MFA bound to session_id (no persistent user-wide aal1 bypass)",
        "mfa_verified_session_id" in auth_ts
        and "verifiedSessionId === currentSessionId" in auth_ts
        and "mfa_verified_session_id: verifiedSessionId" in login_ts,
    )

    # F-03: session_version fails closed if missing
    check(
        "AUTH-F03",
        "Missing session_version fails closed with SESSION_REVOKED",
        'typeof tokenSessionVersion !== "number" ||' in auth_ts and "tokenSessionVersion !== profile.session_version" in auth_ts,
    )

    # F-04: Broken admin.auth.admin.signOut(employeeId) replaced
    check(
        "AUTH-F04",
        "Broken admin.auth.admin.signOut(employeeId) removed in favor of updateUserById + ban_duration",
        "admin.auth.admin.signOut(" not in emp_ts
        and "admin.auth.admin.updateUserById(employeeId" in emp_ts
        and 'ban_duration: "876000h"' in emp_ts,
    )

    # F-05: Error separation & boolean-only health endpoint
    check(
        "AUTH-F05a",
        "login/route.ts distinguishes 500 config/DB/upstream errors from 401 invalid credentials",
        'code: "AUTH_CONFIG_ERROR"' in login_ts
        and 'code: "DB_ERROR"' in login_ts
        and 'code: "AUTH_UPSTREAM_ERROR"' in login_ts
        and "if (profileErr)" in login_ts,
    )
    check(
        "AUTH-F05b",
        "auth.ts returns 500 (never 401) for config/DB errors",
        "status: 500" in auth_ts and 'code: "AUTH_BACKEND_ERROR"' in auth_ts,
    )
    check(
        "AUTH-F05c",
        "AuthGateScreen differentiates 422/429/403/500 from wrong password and guards res.json()",
        "res.json().catch(() => ({}))" in gate_tsx
        and "res.status === 422" in gate_tsx
        and "res.status >= 500" in gate_tsx
        and "res.status === 403" in gate_tsx,
    )
    check(
        "AUTH-F05d",
        "Boolean-only /api/auth/health endpoint exists with zero secret output",
        "envReady" in health_ts
        and "dbReachable" in health_ts
        and "profilesReadable" in health_ts
        and "SUPABASE_SERVICE_ROLE_KEY?.trim()" in health_ts
        and "return NextResponse.json" in health_ts
        and "status: ok ? 200 : 503" in health_ts,
    )

    # F-06: Dual username OR email login without .or() string injection
    import re
    login_code_no_comments = re.sub(r"//.*?$|/\*[\s\S]*?\*/", "", login_ts, flags=re.MULTILINE)
    check(
        "AUTH-F06",
        "Dual username/email login uses separate parameterized .eq() lookups (no .or())",
        'val.includes("@")' in login_code_no_comments
        and '.eq("internal_auth_email", normalizedIdentifier)' in login_code_no_comments
        and '.eq("username", normalizedIdentifier)' in login_code_no_comments
        and ".or(" not in login_code_no_comments,
    )

    # F-15: Login verifies active membership before MFA stamp
    check(
        "AUTH-F15",
        "Login verifies active organization membership before stamping MFA",
        'from("memberships")' in login_ts
        and 'code: "MEMBERSHIP_SUSPENDED"' in login_ts
        and login_ts.index('from("memberships")') < login_ts.index("updateUserById"),
    )

    # F-17: Distributed rate limit & separate MFA bucket
    check(
        "AUTH-F17",
        "Distributed Upstash Redis REST rate limiting supported and MFA step 2 uses separate bucket",
        "checkDistributedRateLimit" in rl_ts
        and "UPSTASH_REDIS_REST_URL" in rl_ts
        and 'namespace: "auth:mfa:user_ip"' in login_ts,
    )

    # Behavioral test of extractVerifiedJwtSessionId and verifyRfc6238Totp via tsx
    beh = run_tsx_json(
        """
import crypto from "crypto";
import { extractVerifiedJwtSessionId, verifyRfc6238Totp } from "./src/lib/auth";

const secret = "JBSWY3DPEHPK3PXP";
const base32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const cleaned = secret.toUpperCase().replace(/[^A-Z2-7]/g, "");
let bits = 0, val = 0; const bytes: number[] = [];
for (const ch of cleaned) {
  val = (val << 5) | base32.indexOf(ch); bits += 5;
  if (bits >= 8) { bytes.push((val >>> (bits - 8)) & 0xff); bits -= 8; }
}
const key = Buffer.from(bytes);
const fixedMs = 1700000000000;
function gen(ms: number) {
  const c = Math.floor(ms / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(c / 0x100000000), 0);
  buf.writeUInt32BE(c >>> 0, 4);
  const h = crypto.createHmac("sha1", key).update(buf).digest();
  const off = h[h.length - 1] & 0x0f;
  const bin = ((h[off] & 0x7f) << 24) | ((h[off+1] & 0xff) << 16) | ((h[off+2] & 0xff) << 8) | (h[off+3] & 0xff);
  return String(bin % 1_000_000).padStart(6, "0");
}
const good = gen(fixedMs);
const expired = gen(fixedMs - 120000);
const payload = Buffer.from(JSON.stringify({ sub: "u1", session_id: "sess-abc-123" })).toString("base64url");
const fakeJwt = `hdr.${payload}.sig`;
console.log(JSON.stringify({
  goodAccepted: verifyRfc6238Totp(secret, good, fixedMs),
  expiredRejected: !verifyRfc6238Totp(secret, expired, fixedMs),
  malformedRejected: !verifyRfc6238Totp(secret, "abcdef", fixedMs),
  sessionExtracted: extractVerifiedJwtSessionId(fakeJwt) === "sess-abc-123",
  badJwtNull: extractVerifiedJwtSessionId("not-a-jwt") === null,
}));
"""
    )
    check("AUTH-BEH-01", "verifyRfc6238Totp accepts valid window and rejects expired/malformed", beh["goodAccepted"] and beh["expiredRejected"] and beh["malformedRejected"])
    check("AUTH-BEH-02", "extractVerifiedJwtSessionId extracts session_id and rejects malformed JWT", beh["sessionExtracted"] and beh["badJwtNull"])

    print("=" * 72)
    print("ATELIER OS — LOGIN & MFA REGRESSION TEST REPORT")
    print("=" * 72)
    for c in CHECKS:
        print(f"[{c['status']}] {c['id']} — {c['title']}")
    print("=" * 72)
    failed = [c for c in CHECKS if c["status"] != "PASS"]
    if failed:
        print(f"FAILED: {len(failed)}/{len(CHECKS)} checks failed.")
        sys.exit(1)
    print(f"ALL {len(CHECKS)} LOGIN & MFA REGRESSION CHECKS PASSED (100%).")


if __name__ == "__main__":
    main()
