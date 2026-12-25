#!/usr/bin/env python3
"""
ATELIER OS V17.1 — Apparel Core (BOM Math, Dye Lots/Rolls, Remnants, Cutting Plans,
Shade Group 555 Gate, Bundle Ticket de Paquet, QR 45x35mm Labels & RLS Migration) Tests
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
    # 1. Behavioral test of apparel math, shade group 555, bundle splits, and Zod schemas
    beh = run_tsx_json(
        """
import {
  calcWovenBomGrossMeters,
  calcKnitBomGrossGrams,
  calcNetToBuy,
  calcCuttingPlannedPieces,
  checkShadeGroupConsistency,
  computeBundleSplits,
} from "./src/lib/apparel-math";
import {
  FabricRollUpsertSchema,
  FabricRemnantCreateSchema,
  CuttingPlanCreateSchema,
  GenerateBundlesFromCutSchema,
  BundleReleaseOrHoldSchema,
  RecutBundleCreateSchema,
} from "./src/lib/validators";

const woven = calcWovenBomGrossMeters({ markerLengthM: 6.0, garmentsInMarker: 4, shrinkagePct: 2, wastagePct: 3 });
// (6/4) * 1.05 = 1.575

const knit = calcKnitBomGrossGrams({ markerAreaM2: 1.2, gsm: 200, processLossPct: 5 });
// 1.2 * 200 * 1.05 = 252

const netToBuyPos = calcNetToBuy({ bomQtyPerUnit: 2.5, orderQty: 20, excessPct: 4, freeUnreservedStock: 12 });
// 2.5 * 20 * 1.04 - 12 = 52 - 12 = 40
const netToBuyZero = calcNetToBuy({ bomQtyPerUnit: 1.0, orderQty: 5, excessPct: 0, freeUnreservedStock: 100 });

const cutPlan = calcCuttingPlannedPieces({ S: 1, M: 2, L: 2, XL: 1, ZERO: 0 }, 10);

const shadeOk = checkShadeGroupConsistency([{ shadeGroup: "a", dyeLot: "L1" }, { shadeGroup: "A", dyeLot: "L2" }]);
const shadeBad = checkShadeGroupConsistency([{ shadeGroup: "A", dyeLot: "L1" }, { shadeGroup: "B", dyeLot: "L2" }]);
const shadeExpectedBad = checkShadeGroupConsistency([{ shadeGroup: "A" }], "C");

const splits = computeBundleSplits("PO-2026-01", "M", 25, 10, 1);

const u1 = "11111111-1111-4111-8111-111111111111";
const u2 = "22222222-2222-4222-8222-222222222222";

const goodRoll = FabricRollUpsertSchema.safeParse({
  materialId: u1,
  rollCode: "RL-2026-01",
  dyeLot: "DL-88",
  shadeGroup: "A",
  fabricWidthCm: 150,
  initialLengthM: 50,
}).success;
const badRollCode = FabricRollUpsertSchema.safeParse({
  materialId: u1,
  rollCode: "bad code!",
  dyeLot: "DL-88",
  initialLengthM: 50,
}).success;
const badRollNeg = FabricRollUpsertSchema.safeParse({
  materialId: u1,
  rollCode: "RL-01",
  dyeLot: "DL-88",
  initialLengthM: -5,
}).success;

const goodRemnant = FabricRemnantCreateSchema.safeParse({
  materialId: u1,
  sourceRollId: u2,
  dyeLot: "DL-88",
  shadeGroup: "A",
  clearLengthM: 2.3,
  clearWidthCm: 140,
}).success;

const goodCut = CuttingPlanCreateSchema.safeParse({
  productionOrderId: u1,
  markerLengthM: 2.4,
  fabricWidthCm: 150,
  sizeRatio: { S: 1, M: 2, L: 1 },
  totalPlies: 10,
  lays: [{ rollId: u2, plyFrom: 1, plyTo: 10, lengthUsedM: 24.5 }],
}).success;
const badCutNoLays = CuttingPlanCreateSchema.safeParse({
  productionOrderId: u1,
  markerLengthM: 2.4,
  fabricWidthCm: 150,
  sizeRatio: { M: 2 },
  totalPlies: 10,
  lays: [],
}).success;

const goodGen = GenerateBundlesFromCutSchema.safeParse({
  idempotencyKey: "gen-plan-001",
  cuttingPlanId: u1,
  bundleSize: 10,
  partCountPerPiece: 4,
}).success;
const badGenKey = GenerateBundlesFromCutSchema.safeParse({
  idempotencyKey: "short",
  cuttingPlanId: u1,
}).success;

const goodRelease = BundleReleaseOrHoldSchema.safeParse({ bundleId: u1, decision: "RELEASED" }).success;
const goodRecut = RecutBundleCreateSchema.safeParse({
  idempotencyKey: "recut-001",
  recutOfBundleId: u1,
  rollId: u2,
  qtyPieces: 2,
  reason: "Seam tear during stitching",
}).success;
const badRecutReason = RecutBundleCreateSchema.safeParse({
  idempotencyKey: "recut-001",
  recutOfBundleId: u1,
  rollId: u2,
  qtyPieces: 2,
  reason: "x",
}).success;

console.log(JSON.stringify({
  woven,
  knit,
  netToBuyPos,
  netToBuyZero,
  cutPlan,
  shadeOk,
  shadeBad,
  shadeExpectedBad,
  splits,
  goodRoll,
  badRollCode,
  badRollNeg,
  goodRemnant,
  goodCut,
  badCutNoLays,
  goodGen,
  badGenKey,
  goodRelease,
  goodRecut,
  badRecutReason,
}));
"""
    )

    check("V17-01", "Woven BOM gross meters includes shrinkage + wastage", beh["woven"] == 1.575, str(beh["woven"]))
    check("V17-02", "Knit BOM gross grams includes GSM + process loss", beh["knit"] == 252, str(beh["knit"]))
    check(
        "V17-03",
        "Net-to-buy MRP deducts free stock and clamps at 0",
        beh["netToBuyPos"] == 40 and beh["netToBuyZero"] == 0,
        f"pos={beh['netToBuyPos']}, zero={beh['netToBuyZero']}",
    )
    check(
        "V17-04",
        "Cutting planned pieces multiplies active size ratios by plies",
        beh["cutPlan"]["totalRatio"] == 6
        and beh["cutPlan"]["plannedPieces"] == 60
        and beh["cutPlan"]["perSize"] == {"S": 10, "M": 20, "L": 20, "XL": 10},
        str(beh["cutPlan"]),
    )
    check(
        "V17-05",
        "Shade Group 555 check normalizes case and catches mismatches",
        beh["shadeOk"]["consistent"] is True
        and beh["shadeBad"]["consistent"] is False
        and beh["shadeBad"]["shadeGroups"] == ["A", "B"]
        and beh["shadeExpectedBad"]["consistent"] is False,
        f"bad={beh['shadeBad']}, exp={beh['shadeExpectedBad']}",
    )
    check(
        "V17-06",
        "Bundle splits produce exact quantities with partial trailing bundle",
        len(beh["splits"]) == 3
        and [s["qtyPieces"] for s in beh["splits"]] == [10, 10, 5]
        and [s["bundleCode"] for s in beh["splits"]] == ["PO-2026-01-M-B01", "PO-2026-01-M-B02", "PO-2026-01-M-B03"],
        str(beh["splits"]),
    )
    check(
        "V17-07",
        "V17.1 Zod schemas accept valid payloads and reject malformed inputs",
        beh["goodRoll"]
        and not beh["badRollCode"]
        and not beh["badRollNeg"]
        and beh["goodRemnant"]
        and beh["goodCut"]
        and not beh["badCutNoLays"]
        and beh["goodGen"]
        and not beh["badGenKey"]
        and beh["goodRelease"]
        and beh["goodRecut"]
        and not beh["badRecutReason"],
        str({k: v for k, v in beh.items() if k.startswith(("good", "bad"))}),
    )

    # 2. Supabase SQL migration checks
    sql = read("supabase/migrations/20261226000000_v17_apparel_core_rolls_bundles.sql")
    v17_tables = ["fabric_rolls", "fabric_remnants", "cutting_plans", "cutting_plan_lays", "production_bundles"]
    for tbl in v17_tables:
        check(
            f"V17-SQL-{tbl.upper()}",
            f"Migration defines {tbl} with FORCE RLS, TO authenticated, and REVOKE FROM PUBLIC, anon",
            f"CREATE TABLE IF NOT EXISTS public.{tbl}" in sql
            and f"ALTER TABLE public.{tbl} ENABLE ROW LEVEL SECURITY" in sql
            and f"ALTER TABLE public.{tbl} FORCE ROW LEVEL SECURITY" in sql
            and f"REVOKE ALL ON TABLE public.{tbl} FROM PUBLIC, anon" in sql
            and f"ON public.{tbl}" in sql
            and "TO authenticated" in sql,
        )

    check(
        "V17-SQL-EXT",
        "Migration extends BOM marker/shrinkage columns, stock movements roll/remnant links, and notifies PostgREST",
        "marker_length_m" in sql
        and "shrinkage_pct" in sql
        and "roll_id" in sql
        and "remnant_id" in sql
        and "dye_lot" in sql
        and "shade_group" in sql
        and "NOTIFY pgrst, 'reload schema'" in sql,
    )

    # 3. API route checks
    api_ts = read("src/app/api/atelier/route.ts")
    v17_actions = [
        "UPSERT_FABRIC_ROLL",
        "RECORD_FABRIC_REMNANT",
        "CREATE_CUTTING_PLAN",
        "GENERATE_BUNDLES_FROM_CUT",
        "RELEASE_OR_HOLD_BUNDLE",
        "CREATE_RECUT_BUNDLE",
    ]
    missing_perm = [a for a in v17_actions if f"{a}:" not in api_ts and f'"{a}":' not in api_ts]
    missing_case = [a for a in v17_actions if f'case "{a}":' not in api_ts]
    check(
        "V17-API-01",
        "All 6 V17.1 actions have RBAC mappings and POST switch handlers",
        len(missing_perm) == 0 and len(missing_case) == 0,
        f"missing_perm={missing_perm}, missing_case={missing_case}",
    )
    check(
        "V17-API-02",
        "API enforces Shade Group 555 mismatch gate, reservation ceiling, and MIGRATION_REQUIRED fallback",
        "SHADE_GROUP_MISMATCH" in api_ts
        and "INVALID_ROLL_RESERVATION" in api_ts
        and "MIGRATION_REQUIRED" in api_ts
        and "safeOptionalSelect" in api_ts,
    )

    # 4. Print label XSS escaping check
    math_ts = read("src/lib/apparel-math.ts")
    check(
        "V17-XSS-01",
        "45x35mm bundle QR print template escapes dynamic fields and validates data URL",
        "escapeHtml(lbl.bundleCode)" in math_ts
        and "escapeHtml(lbl.modelName)" in math_ts
        and "escapeHtml(params.houseName)" in math_ts
        and "data:image\\/(png|jpeg|webp);base64," in math_ts
        and "Number(params.widthMm) || 45" in math_ts
        and "Number(params.heightMm) || 35" in math_ts,
    )

    # 5. UI wiring & hygiene checks
    core_tsx = read("src/components/modules/CoreModules.tsx")
    prod_tsx = read("src/components/modules/ProductionModules.tsx")
    shell_tsx = read("src/components/AtelierAppShell.tsx")
    check(
        "V17-UI-01",
        "FabricRollsRemnantsModal & CuttingBundlesPanel wired through AtelierAppShell",
        "<FabricRollsRemnantsModal" in core_tsx
        and "<CuttingBundlesPanel" in prod_tsx
        and "upsertFabricRoll={upsertFabricRoll}" in shell_tsx
        and "onCreateCuttingPlan={createCuttingPlan}" in shell_tsx
        and "onRecutBundle={createRecutBundle}" in shell_tsx,
    )

    new_files = [
        "src/lib/apparel-math.ts",
        "src/components/modules/FabricRollsRemnantsModal.tsx",
        "src/components/modules/CuttingBundlesPanel.tsx",
    ]
    hygiene_issues = []
    emoji_re = re.compile(r"[\U0001F300-\U0001FAFF\U00002600-\U000027BF]")
    for rel in new_files:
        txt = read(rel)
        if "transition-all" in txt:
            hygiene_issues.append(f"{rel}:transition-all")
        if "#2563EB" in txt or "#2563eb" in txt:
            hygiene_issues.append(f"{rel}:default-blue")
        if "دار عفاف" in txt or "ورشة عفاف" in txt or "AFAF EL AS" in txt:
            hygiene_issues.append(f"{rel}:hardcoded-brand")
        if emoji_re.search(txt):
            hygiene_issues.append(f"{rel}:emoji")
    check("V17-HYGIENE-01", "New V17.1 files have 0 transition-all, 0 default blue, 0 hardcoded brand, 0 emoji", len(hygiene_issues) == 0, str(hygiene_issues))

    passed = sum(1 for c in CHECKS if c["status"] == "PASS")
    failed = sum(1 for c in CHECKS if c["status"] == "FAIL")
    for c in CHECKS:
        suffix = f" ({c['detail']})" if c["status"] == "FAIL" and c["detail"] else ""
        print(f"[{c['status']}] {c['id']}: {c['title']}{suffix}")
    print(f"\nSUMMARY: {passed} passed, {failed} failed, {len(CHECKS)} total")
    sys.exit(0 if failed == 0 else 1)


if __name__ == "__main__":
    main()
