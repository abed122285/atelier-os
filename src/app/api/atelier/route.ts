import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireAuthenticatedUser, requirePermission } from "@/lib/auth";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { evaluateAnyUserPermission, evaluateUserPermission, PermissionCode, AtelierSessionUser } from "@/lib/rbac";
import { enforceRateLimit } from "@/lib/rateLimit";
import { buildInvoiceVerifyPath } from "@/lib/invoice-qr-token";
import { Json } from "@/types/supabase";
import {
  calculateInvoicePaymentStatus,
  calculateMovingWeightedAverageCost,
  getAlgiersCurrentDateIso,
  roundMoney,
  roundQty,
} from "@/services/atelierService";
import {
  PaymentStatusCalculationSchema,
  CmpCalculationSchema,
  MaterialCreateSchema,
  MaterialUpdateSchema,
  StockAdjustmentSchema,
  SupplierCreateSchema,
  PurchaseOrderSchema,
  SupplierPaymentSchema,
  ModelCreateSchema,
  ModelUpdateSchema,
  EntityIdSchema,
  ProductionOrderCreateSchema,
  ProductionOrderAssignSchema,
  ProductionOrderStageUpdateSchema,
  ProductionCompletionSchema,
  FinishedProductCreateSchema,
  FinishedProductReceiveStockSchema,
  SaleCheckoutSchema,
  SaleUpdateSchema,
  PaymentCreateSchema,
  RefundCreateSchema,
  CustomerCreateSchema,
  CustomerUpdateSchema,
  ExpenseCreateSchema,
  WorkshopSettingsUpdateSchema,
  ColorUpsertSchema,
  SizeUpsertSchema,
  UnitUpsertSchema,
  CategoryUpsertSchema,
  ProductionStageUpsertSchema,
  WarehouseUpsertSchema,
  FabricRollUpsertSchema,
  FabricRemnantCreateSchema,
  CuttingPlanCreateSchema,
  GenerateBundlesFromCutSchema,
  BundleReleaseOrHoldSchema,
  RecutBundleCreateSchema,
} from "@/lib/validators";
import {
  calcCuttingPlannedPieces,
  checkShadeGroupConsistency,
  computeBundleSplits,
} from "@/lib/apparel-math";

/**
 * Complete server-side mapping of all Atelier OS actions to the 27-permission RBAC model.
 * Any action not present in this map is rejected fail-closed.
 */
export const dynamic = "force-dynamic";

const ACTION_REQUIRED_PERMISSION: Record<string, PermissionCode> = {
  CALCULATE_PAYMENT_STATUS: "invoices.view",
  CALCULATE_CMP: "inventory.view",
  ADD_MATERIAL: "inventory.adjust",
  CREATE_MATERIAL: "inventory.adjust",
  UPDATE_MATERIAL: "inventory.adjust",
  ADJUST_MATERIAL_STOCK: "inventory.adjust",
  CREATE_SUPPLIER: "purchases.create",
  CREATE_AND_RECEIVE_PURCHASE: "purchases.create",
  RECORD_SUPPLIER_PAYMENT: "purchases.create",
  CREATE_MODEL: "models.create",
  CREATE_MODEL_WITH_BOM: "models.create",
  UPDATE_MODEL: "models.edit",
  DELETE_MODEL: "models.delete",
  CREATE_PRODUCTION_ORDER: "production.create",
  ASSIGN_PRODUCTION_ORDER: "production.assign",
  COMPLETE_PRODUCTION_ORDER: "production.update",
  CREATE_FINISHED_PRODUCT: "production.update",
  RECEIVE_FINISHED_STOCK: "production.update",
  COMPLETE_POS_SALE: "sales.create",
  CREATE_POS_SALE: "sales.create",
  UPDATE_SALE: "sales.edit",
  CANCEL_SALE: "sales.cancel",
  RECORD_PAYMENT: "invoices.create",
  RECORD_REFUND: "sales.cancel",
  PROCESS_REFUND: "sales.cancel",
  CREATE_CUSTOMER: "customers.create",
  UPDATE_CUSTOMER: "customers.edit",
  CREATE_EXPENSE: "finance.create_expense",
  RECORD_EXPENSE: "finance.create_expense",
  UPDATE_PRODUCTION_ORDER_STAGE: "production.update",
  UPDATE_WORKSHOP_SETTINGS: "settings.manage",
  UPSERT_COLOR: "settings.manage",
  DELETE_COLOR: "settings.manage",
  UPSERT_SIZE: "settings.manage",
  DELETE_SIZE: "settings.manage",
  UPSERT_UNIT: "settings.manage",
  DELETE_UNIT: "settings.manage",
  UPSERT_CATEGORY: "settings.manage",
  DELETE_CATEGORY: "settings.manage",
  UPSERT_PRODUCTION_STAGE: "settings.manage",
  DELETE_PRODUCTION_STAGE: "settings.manage",
  UPSERT_WAREHOUSE: "settings.manage",
  DELETE_WAREHOUSE: "settings.manage",
  UPSERT_FABRIC_ROLL: "inventory.adjust",
  RECORD_FABRIC_REMNANT: "production.update",
  CREATE_CUTTING_PLAN: "production.create",
  GENERATE_BUNDLES_FROM_CUT: "production.update",
  RELEASE_OR_HOLD_BUNDLE: "production.update",
  CREATE_RECUT_BUNDLE: "production.create",
};

type AdminClient = ReturnType<typeof createSupabaseServiceRoleClient>;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function makeDocCode(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${new Date().getFullYear()}-${stamp}${rand}`;
}

function computePayloadHash(action: string, payload: unknown): string {
  return crypto
    .createHash("sha256")
    .update(`${action}:${JSON.stringify(payload ?? null)}`)
    .digest("hex");
}

function isMissingRelationError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === "42P01" || code === "PGRST205" || code === "PGRST204";
}

async function resolveVerifiedWarehouseId(admin: AdminClient, orgId: string, candidate?: string | null): Promise<string | null> {
  if (candidate && UUID_RE.test(candidate)) {
    const { data } = await admin
      .from("warehouses")
      .select("id")
      .eq("organization_id", orgId)
      .eq("id", candidate)
      .maybeSingle();
    if (data?.id) return data.id;
  }
  return resolveDefaultWarehouseId(admin, orgId);
}

async function safeOptionalSelect<T = any>(promise: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  try {
    const { data, error } = await promise;
    if (error) {
      if (isMissingRelationError(error)) return [];
      return [];
    }
    return data || [];
  } catch {
    return [];
  }
}

async function resolveDefaultWarehouseId(admin: AdminClient, orgId: string): Promise<string | null> {
  const { data } = await admin
    .from("warehouses")
    .select("id")
    .eq("organization_id", orgId)
    .order("is_default", { ascending: false })
    .limit(1);
  return data?.[0]?.id ?? null;
}

async function resolveCategoryId(
  admin: AdminClient,
  orgId: string,
  candidate?: string | null,
  domain?: string
): Promise<string | null> {
  const { data: rows } = await admin
    .from("categories")
    .select("id, code, domain, name_ar, name_fr")
    .eq("organization_id", orgId);

  const list = rows || [];
  if (candidate) {
    const trimmed = candidate.trim();
    if (UUID_RE.test(trimmed)) {
      const exact = list.find((c) => c.id === trimmed);
      if (exact) return exact.id;
    }
    const lower = trimmed.toLowerCase();
    const byName = list.find(
      (c) =>
        c.code.toLowerCase() === lower ||
        c.name_fr.toLowerCase() === lower ||
        c.name_ar.toLowerCase() === lower
    );
    if (byName) return byName.id;
  }
  if (domain) {
    const byDomain = list.find((c) => c.domain.toUpperCase() === domain.toUpperCase());
    if (byDomain) return byDomain.id;
  }
  return list[0]?.id ?? null;
}

async function writeAuditLog(
  admin: AdminClient,
  user: AtelierSessionUser,
  entry: {
    actionCode: string;
    entityType: string;
    entityId: string;
    summaryAr: string;
    summaryFr: string;
    eventCategory?: string;
    metadata?: Json;
  }
) {
  await admin.from("audit_logs").insert({
    organization_id: user.organizationId,
    actor_user_id: user.id,
    actor_username: user.username,
    actor_role: user.roleCode,
    event_category: entry.eventCategory || "ERP",
    action_code: entry.actionCode,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    summary_ar: entry.summaryAr,
    summary_fr: entry.summaryFr,
    metadata_json: entry.metadata ?? null,
  });
}

export async function GET(request: NextRequest) {
  const rateLimitResponse = enforceRateLimit(request, {
    namespace: "api:atelier:get",
    maxRequests: 120,
    windowMs: 60 * 1000,
  });
  if (rateLimitResponse) return rateLimitResponse;

  const auth = await requirePermission(request, "dashboard.view");
  if (!auth.ok) {
    return auth.response;
  }
  const user = auth.user;

  try {
    const canViewInventory = evaluateUserPermission(user, "inventory.view");
    const canViewPurchases = evaluateUserPermission(user, "purchases.view");
    const canViewModels = evaluateUserPermission(user, "models.view");
    const canViewProduction = evaluateUserPermission(user, "production.view");
    const canViewCustomers = evaluateUserPermission(user, "customers.view");
    const canViewSales = evaluateUserPermission(user, "sales.view");
    const canViewInvoices = evaluateUserPermission(user, "invoices.view");
    const canViewFinance = evaluateAnyUserPermission(user, ["finance.view", "reports.view"]);

    const admin = createSupabaseServiceRoleClient();
    const orgId = user.organizationId;

    const { data: settings } = await admin
      .from("workshop_settings")
      .select("*")
      .eq("organization_id", orgId)
      .maybeSingle();
    const categories = canViewInventory || canViewModels || canViewFinance
      ? (await admin.from("categories").select("*").eq("organization_id", orgId)).data || []
      : [];
    const suppliers = canViewPurchases || canViewInventory
      ? (await admin.from("suppliers").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const materials = canViewInventory || canViewModels || canViewProduction
      ? (await admin.from("materials").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const materialMovements = canViewInventory
      ? (await admin.from("material_stock_movements").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const purchases = canViewPurchases
      ? (await admin.from("purchases").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const models = canViewModels || canViewProduction
      ? (await admin.from("models").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const productionOrders = canViewProduction
      ? (await admin.from("production_orders").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const finishedProducts =
      canViewModels || canViewSales || canViewProduction
        ? (await admin.from("finished_products").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
        : [];
    const finishedMovements = canViewProduction
      ? (await admin.from("finished_stock_movements").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const customers = canViewCustomers || canViewSales || canViewInvoices
      ? (await admin.from("customers").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const sales = canViewSales
      ? (await admin.from("sales").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const rawInvoices = canViewInvoices || canViewSales
      ? (await admin.from("invoices").select("*, invoice_items(*)").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const invoices = rawInvoices.map((inv) => ({
      ...inv,
      qr_verify_path: buildInvoiceVerifyPath(inv.id),
    }));
    const payments = canViewInvoices
      ? (await admin.from("payments").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const refunds = canViewInvoices
      ? (await admin.from("refunds").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const expenses = canViewFinance
      ? (await admin.from("expenses").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
    const cashMovements = canViewFinance
      ? (await admin.from("cash_movements").select("*").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];

    const canViewAudit =
      user.accountType === "OWNER" || evaluateUserPermission(user, "settings.manage");
    const orgProductionOrderIds = Array.isArray(productionOrders)
      ? productionOrders.map((po) => po.id).filter((id): id is string => typeof id === "string" && id.length > 0)
      : [];
    const canViewApparelCore = canViewInventory || canViewProduction;
    const [
      warehouses,
      colors,
      sizes,
      units,
      productionStages,
      billOfMaterials,
      supplierPayments,
      qualityChecks,
      productionConsumptions,
      fabricRolls,
      fabricRemnants,
      cuttingPlans,
      cuttingPlanLays,
      productionBundles,
      auditLogs,
    ] = await Promise.all([
      safeOptionalSelect(admin.from("warehouses").select("*").eq("organization_id", orgId).order("is_default", { ascending: false })),
      safeOptionalSelect(admin.from("atelier_colors").select("*").eq("organization_id", orgId).order("sort_order", { ascending: true })),
      safeOptionalSelect(admin.from("atelier_sizes").select("*").eq("organization_id", orgId).order("sort_order", { ascending: true })),
      safeOptionalSelect(admin.from("atelier_units").select("*").eq("organization_id", orgId).order("code", { ascending: true })),
      safeOptionalSelect(admin.from("production_stages").select("*").eq("organization_id", orgId).order("sort_order", { ascending: true })),
      canViewModels || canViewProduction || canViewFinance
        ? safeOptionalSelect(admin.from("bill_of_materials").select("*, bill_of_material_items(*)").eq("organization_id", orgId).eq("is_active", true))
        : Promise.resolve([]),
      canViewPurchases || canViewFinance
        ? safeOptionalSelect(admin.from("supplier_payments").select("id, supplier_id, purchase_id, amount, payment_date, payment_method, payment_number").eq("organization_id", orgId).order("payment_date", { ascending: false }))
        : Promise.resolve([]),
      canViewProduction
        ? safeOptionalSelect(admin.from("quality_checks").select("id, production_order_id, inspected_qty, accepted_qty, rejected_qty, inspector_name, notes, checked_at").eq("organization_id", orgId).order("checked_at", { ascending: false }))
        : Promise.resolve([]),
      canViewProduction && orgProductionOrderIds.length > 0
        ? safeOptionalSelect(admin.from("production_consumptions").select("id, production_order_id, material_id, reserved_qty, consumed_qty, unit_cost_snapshot, total_cost_snapshot, created_at").in("production_order_id", orgProductionOrderIds))
        : Promise.resolve([]),
      canViewApparelCore
        ? safeOptionalSelect(admin.from("fabric_rolls").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }))
        : Promise.resolve([]),
      canViewApparelCore
        ? safeOptionalSelect(admin.from("fabric_remnants").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }))
        : Promise.resolve([]),
      canViewProduction
        ? safeOptionalSelect(admin.from("cutting_plans").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }))
        : Promise.resolve([]),
      canViewProduction
        ? safeOptionalSelect(admin.from("cutting_plan_lays").select("*").eq("organization_id", orgId).order("ply_from", { ascending: true }))
        : Promise.resolve([]),
      canViewProduction
        ? safeOptionalSelect(admin.from("production_bundles").select("*").eq("organization_id", orgId).order("created_at", { ascending: false }))
        : Promise.resolve([]),
      canViewAudit
        ? safeOptionalSelect(admin.from("audit_logs").select("id, action_code, actor_username, actor_role, entity_type, entity_id, summary_ar, summary_fr, created_at").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(100))
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      ok: true,
      system: "ATELIER OS",
      version: "3.3.0",
      currentAlgiersDate: getAlgiersCurrentDateIso(),
      data: {
        settings,
        categories,
        warehouses,
        colors,
        sizes,
        units,
        productionStages,
        billOfMaterials,
        suppliers,
        supplierPayments,
        materials,
        materialMovements,
        fabricRolls,
        fabricRemnants,
        purchases,
        models,
        productionOrders,
        cuttingPlans,
        cuttingPlanLays,
        productionBundles,
        qualityChecks,
        productionConsumptions,
        finishedProducts,
        finishedMovements,
        customers,
        sales,
        invoices,
        payments,
        refunds,
        expenses,
        cashMovements,
        auditLogs,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to load workshop state" } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const rateLimitResponse = enforceRateLimit(request, {
    namespace: "api:atelier:post",
    maxRequests: 60,
    windowMs: 60 * 1000,
  });
  if (rateLimitResponse) return rateLimitResponse;

  try {
    // 1. Authenticate BEFORE parsing request body or probing valid action names
    const auth = await requireAuthenticatedUser(request);
    if (!auth.ok) {
      return auth.response;
    }
    const user = auth.user;
    const orgId = user.organizationId;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_JSON", message: "Valid JSON body is required" } },
        { status: 400 }
      );
    }

    // Never trust client-supplied role or permission fields from the request body.
    const { action, payload } = body as { action?: unknown; payload?: unknown };
    const requiredPerm = ACTION_REQUIRED_PERMISSION[String(action)];

    if (!requiredPerm) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_ACTION", message: "Unsupported action requested" } },
        { status: 400 }
      );
    }

    if (!evaluateUserPermission(user, requiredPerm)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "RBAC_FORBIDDEN",
            message: `Permission denied: requires '${requiredPerm}'`,
          },
        },
        { status: 403 }
      );
    }

    const requestHash = computePayloadHash(String(action), payload);
    void requestHash;
    const admin = createSupabaseServiceRoleClient();

    switch (action) {
      case "CALCULATE_PAYMENT_STATUS": {
        const parsed = PaymentStatusCalculationSchema.parse(payload);
        return NextResponse.json(calculateInvoicePaymentStatus(parsed));
      }

      case "CALCULATE_CMP": {
        const parsed = CmpCalculationSchema.parse(payload);
        return NextResponse.json({
          averageCost: calculateMovingWeightedAverageCost(
            parsed.currentOnHandQty,
            parsed.currentAvgCost,
            parsed.receivedQty,
            parsed.receivedUnitCost
          ),
        });
      }

      case "ADD_MATERIAL":
      case "CREATE_MATERIAL": {
        const parsed = MaterialCreateSchema.parse(payload);
        const opening = roundQty(parsed.openingQty);
        const unitCost = roundMoney(parsed.unitCost);
        const [warehouseId, categoryId] = await Promise.all([
          resolveVerifiedWarehouseId(admin, orgId, parsed.warehouseId),
          resolveCategoryId(admin, orgId, parsed.categoryId, "MATERIAL"),
        ]);

        const supplierId = parsed.supplierId && UUID_RE.test(parsed.supplierId) ? parsed.supplierId : null;

        const { data: mat, error: matErr } = await admin
          .from("materials")
          .insert({
            organization_id: orgId,
            sku: parsed.sku,
            name_ar: parsed.nameAr,
            name_fr: parsed.nameFr,
            category_id: categoryId,
            supplier_id: supplierId,
            warehouse_id: warehouseId,
            color: parsed.color ?? null,
            unit: parsed.unit,
            on_hand_qty: opening,
            reserved_qty: 0,
            available_qty: opening,
            min_stock_threshold: roundQty(parsed.minStockThreshold),
            average_cost: unitCost,
            last_purchase_cost: unitCost,
            storage_location: parsed.storageLocation,
            primary_image_url: parsed.primaryImageUrl ?? null,
            description: parsed.description ?? null,
          })
          .select("*")
          .single();

        if (matErr || !mat) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create material record" } },
            { status: 409 }
          );
        }

        if (opening > 0) {
          await admin.from("material_stock_movements").insert({
            organization_id: orgId,
            material_id: mat.id,
            idempotency_key: `open-${mat.id}`,
            movement_type: "OPENING_BALANCE",
            direction: "IN",
            quantity: opening,
            unit_cost: unitCost,
            total_cost: roundMoney(opening * unitCost),
            balance_after_on_hand: opening,
            balance_after_available: opening,
            reference_type: "INITIAL_SEED",
            reference_id: mat.sku,
            reason: "Opening balance at material creation",
            performed_by: user.id,
            ...(parsed.lotReference ? { lot_reference: parsed.lotReference } : {}),
            ...(warehouseId ? { warehouse_id: warehouseId } : {}),
          });
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_MATERIAL",
          entityType: "material",
          entityId: mat.id,
          summaryAr: `إضافة مادة أولية جديدة (${mat.sku})`,
          summaryFr: `Ajout de matière première (${mat.sku})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: mat }, { status: 201 });
      }

      case "UPDATE_MATERIAL": {
        const parsed = MaterialUpdateSchema.parse(payload);
        const categoryId = parsed.categoryId
          ? await resolveCategoryId(admin, orgId, parsed.categoryId, "MATERIAL")
          : undefined;
        const supplierId =
          parsed.supplierId === undefined
            ? undefined
            : parsed.supplierId && UUID_RE.test(parsed.supplierId)
              ? parsed.supplierId
              : null;

        const { data: updated, error: updErr } = await admin
          .from("materials")
          .update({
            ...(parsed.sku !== undefined ? { sku: parsed.sku } : {}),
            ...(parsed.nameAr !== undefined ? { name_ar: parsed.nameAr } : {}),
            ...(parsed.nameFr !== undefined ? { name_fr: parsed.nameFr } : {}),
            ...(categoryId !== undefined ? { category_id: categoryId } : {}),
            ...(supplierId !== undefined ? { supplier_id: supplierId } : {}),
            ...(parsed.unit !== undefined ? { unit: parsed.unit } : {}),
            ...(parsed.minStockThreshold !== undefined
              ? { min_stock_threshold: roundQty(parsed.minStockThreshold) }
              : {}),
            ...(parsed.color !== undefined ? { color: parsed.color } : {}),
            ...(parsed.warehouseId && UUID_RE.test(parsed.warehouseId) ? { warehouse_id: parsed.warehouseId } : {}),
            ...(parsed.storageLocation !== undefined ? { storage_location: parsed.storageLocation } : {}),
            ...(parsed.primaryImageUrl !== undefined ? { primary_image_url: parsed.primaryImageUrl } : {}),
            ...(parsed.description !== undefined ? { description: parsed.description } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", parsed.id)
          .eq("organization_id", orgId)
          .select("*")
          .maybeSingle();

        if (updErr || !updated) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Material not found" } },
            { status: 404 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "UPDATE_MATERIAL",
          entityType: "material",
          entityId: updated.id,
          summaryAr: `تحديث بيانات المادة (${updated.sku})`,
          summaryFr: `Mise à jour de la matière (${updated.sku})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: updated });
      }

      case "ADJUST_MATERIAL_STOCK": {
        const parsed = StockAdjustmentSchema.parse(payload);
        const { data: replay } = await admin
          .from("material_stock_movements")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        const { data: mat } = await admin
          .from("materials")
          .select("*")
          .eq("id", parsed.materialId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!mat) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Material not found" } },
            { status: 404 }
          );
        }

        const qty = roundQty(parsed.quantity);
        const curOnHand = Number(mat.on_hand_qty ?? 0);
        const curReserved = Number(mat.reserved_qty ?? 0);
        const curAvailable = roundQty(curOnHand - curReserved);

        if (parsed.direction === "OUT" && qty > curAvailable) {
          return NextResponse.json(
            { ok: false, error: { code: "INSUFFICIENT_STOCK", message: "Insufficient available stock" } },
            { status: 422 }
          );
        }

        const nextOnHand = roundQty(parsed.direction === "IN" ? curOnHand + qty : curOnHand - qty);
        const nextAvailable = roundQty(Math.max(0, nextOnHand - curReserved));

        const { data: updatedMat, error: updErr } = await admin
          .from("materials")
          .update({
            on_hand_qty: nextOnHand,
            available_qty: nextAvailable,
            updated_at: new Date().toISOString(),
          })
          .eq("id", mat.id)
          .eq("organization_id", orgId)
          .eq("on_hand_qty", mat.on_hand_qty)
          .select("*")
          .maybeSingle();

        if (updErr || !updatedMat) {
          return NextResponse.json(
            { ok: false, error: { code: "CONFLICT", message: "Stock changed concurrently, please retry" } },
            { status: 409 }
          );
        }

        const unitCost = Number(mat.average_cost ?? 0);
        const { error: movErr } = await admin.from("material_stock_movements").insert({
          organization_id: orgId,
          material_id: mat.id,
          idempotency_key: parsed.idempotencyKey,
          movement_type: parsed.direction === "IN" ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT",
          direction: parsed.direction,
          quantity: qty,
          unit_cost: unitCost,
          total_cost: roundMoney(qty * unitCost),
          balance_after_on_hand: nextOnHand,
          balance_after_available: nextAvailable,
          reference_type: "MANUAL_ADJUSTMENT",
          reference_id: makeDocCode("ADJ"),
          reason: parsed.reason,
          performed_by: user.id,
          ...(parsed.lotReference ? { lot_reference: parsed.lotReference } : {}),
          ...(parsed.warehouseId && UUID_RE.test(parsed.warehouseId) ? { warehouse_id: parsed.warehouseId } : {}),
        });

        if (movErr) {
          // Roll back stock delta on movement insert failure
          await admin
            .from("materials")
            .update({
              on_hand_qty: curOnHand,
              available_qty: curAvailable,
              updated_at: new Date().toISOString(),
            })
            .eq("id", mat.id)
            .eq("organization_id", orgId)
            .eq("on_hand_qty", nextOnHand);

          if ((movErr as { code?: string }).code === "23505") {
            const { data: dupReplay } = await admin
              .from("material_stock_movements")
              .select("*")
              .eq("organization_id", orgId)
              .eq("idempotency_key", parsed.idempotencyKey)
              .maybeSingle();
            if (dupReplay) {
              return NextResponse.json({ status: "COMMITTED", result: dupReplay, idempotentReplay: true });
            }
          }
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to record stock movement" } },
            { status: 500 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "ADJUST_MATERIAL_STOCK",
          entityType: "material",
          entityId: mat.id,
          summaryAr: `تعديل مخزون (${mat.sku}): ${parsed.direction === "IN" ? "+" : "-"}${qty}`,
          summaryFr: `Ajustement stock (${mat.sku}): ${parsed.direction === "IN" ? "+" : "-"}${qty}`,
          metadata: { idempotencyKey: parsed.idempotencyKey, requestHash },
        });

        return NextResponse.json({ status: "COMMITTED", result: updatedMat });
      }

      case "CREATE_SUPPLIER": {
        const parsed = SupplierCreateSchema.parse(payload);
        const { data: sup, error: supErr } = await admin
          .from("suppliers")
          .insert({
            organization_id: orgId,
            code: makeDocCode("FOUR"),
            name: parsed.name,
            phone: parsed.phone,
            contact_person: parsed.contactPerson ?? null,
            email: parsed.email || null,
            city: parsed.city,
            address: parsed.address ?? null,
            notes: parsed.notes ?? null,
            total_purchases: 0,
            total_paid: 0,
            outstanding_balance: 0,
          })
          .select("*")
          .single();

        if (supErr || !sup) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create supplier" } },
            { status: 409 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_SUPPLIER",
          entityType: "supplier",
          entityId: sup.id,
          summaryAr: `إضافة مورد جديد (${sup.name})`,
          summaryFr: `Nouveau fournisseur (${sup.name})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: sup }, { status: 201 });
      }

      case "CREATE_AND_RECEIVE_PURCHASE": {
        const parsed = PurchaseOrderSchema.parse(payload);
        const { data: replay } = await admin
          .from("purchases")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        const { data: sup, error: supLookupErr } = await admin
          .from("suppliers")
          .select("*")
          .eq("id", parsed.supplierId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (supLookupErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to verify supplier" } },
            { status: 500 }
          );
        }
        if (!sup) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Supplier not found" } },
            { status: 404 }
          );
        }

        // Validate EVERY item.materialId belongs to caller's organization BEFORE creating purchase
        const uniqueMatIds = Array.from(new Set(parsed.items.map((it) => it.materialId)));
        const { data: matRows, error: matLookupErr } = await admin
          .from("materials")
          .select("*")
          .eq("organization_id", orgId)
          .in("id", uniqueMatIds);
        if (matLookupErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to verify purchase materials" } },
            { status: 500 }
          );
        }
        const matMap = new Map((matRows || []).map((m) => [m.id, m]));
        for (const it of parsed.items) {
          if (!matMap.has(it.materialId)) {
            return NextResponse.json(
              { ok: false, error: { code: "MATERIAL_NOT_FOUND", message: "One or more materials do not belong to this organization" } },
              { status: 404 }
            );
          }
          if (parsed.receiveImmediately && it.receivedQty > it.orderedQty) {
            return NextResponse.json(
              { ok: false, error: { code: "INVALID_RECEIVED_QTY", message: "Received quantity cannot exceed ordered quantity" } },
              { status: 422 }
            );
          }
        }

        const subtotal = roundMoney(
          parsed.items.reduce((acc, it) => acc + Math.max(0, it.orderedQty * it.unitPrice - (it.discountAmount || 0)), 0)
        );
        const totalAmount = roundMoney(Math.max(0, subtotal + (parsed.shippingCost || 0) - (parsed.discountAmount || 0)));
        const paidAmount = roundMoney(Math.min(totalAmount, parsed.paidAmount || 0));
        const remainingAmount = roundMoney(Math.max(0, totalAmount - paidAmount));
        const paymentStatus = paidAmount >= totalAmount ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";
        const purchaseDate = parsed.purchaseDate || getAlgiersCurrentDateIso();

        const totalOrdered = parsed.items.reduce((sum, it) => sum + roundQty(it.orderedQty), 0);
        const totalReceived = parsed.receiveImmediately
          ? parsed.items.reduce((sum, it) => sum + roundQty(it.receivedQty), 0)
          : 0;
        const receiptStatus =
          !parsed.receiveImmediately || totalReceived === 0
            ? "PENDING"
            : totalReceived >= totalOrdered
              ? "RECEIVED"
              : "PARTIAL";

        const { data: purchase, error: purErr } = await admin
          .from("purchases")
          .insert({
            organization_id: orgId,
            idempotency_key: parsed.idempotencyKey,
            purchase_number: makeDocCode("ACH"),
            supplier_id: sup.id,
            created_by: user.id,
            purchase_date: purchaseDate,
            subtotal,
            total_amount: totalAmount,
            paid_amount: paidAmount,
            remaining_amount: remainingAmount,
            payment_status: paymentStatus,
            receipt_status: receiptStatus,
            received_at: receiptStatus !== "PENDING" ? new Date().toISOString() : null,
            notes: parsed.notes ?? null,
            ...(parsed.warehouseId && UUID_RE.test(parsed.warehouseId) ? { warehouse_id: parsed.warehouseId } : {}),
            ...(parsed.lotReference ? { lot_reference: parsed.lotReference } : {}),
          })
          .select("*")
          .single();

        if (purErr || !purchase) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create purchase order" } },
            { status: 409 }
          );
        }

        const itemInsertRows = parsed.items.map((item) => ({
          purchase_id: purchase.id,
          material_id: item.materialId,
          ordered_qty: roundQty(item.orderedQty),
          received_qty: parsed.receiveImmediately ? roundQty(item.receivedQty) : 0,
          unit_price: roundMoney(item.unitPrice),
          discount_amount: roundMoney(item.discountAmount || 0),
          line_total: roundMoney(Math.max(0, item.orderedQty * item.unitPrice - (item.discountAmount || 0))),
        }));

        const { error: purItemsErr } = await admin.from("purchase_items").insert(itemInsertRows);
        if (purItemsErr) {
          await admin.from("purchases").delete().eq("id", purchase.id).eq("organization_id", orgId);
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to record purchase line items" } },
            { status: 500 }
          );
        }

        if (parsed.receiveImmediately) {
          for (let idx = 0; idx < parsed.items.length; idx++) {
            const item = parsed.items[idx];
            const receivedQty = roundQty(item.receivedQty);
            if (receivedQty <= 0) continue;

            const mat = matMap.get(item.materialId)!;
            const curQty = Number(mat.on_hand_qty ?? 0);
            const curAvg = Number(mat.average_cost ?? 0);
            const curRes = Number(mat.reserved_qty ?? 0);
            const nextAvg = calculateMovingWeightedAverageCost(curQty, curAvg, receivedQty, item.unitPrice);
            const nextOnHand = roundQty(curQty + receivedQty);
            const nextAvail = roundQty(Math.max(0, nextOnHand - curRes));
            const lineCost = roundMoney(receivedQty * item.unitPrice);

            const { data: updatedMat, error: matUpdErr } = await admin
              .from("materials")
              .update({
                on_hand_qty: nextOnHand,
                available_qty: nextAvail,
                average_cost: nextAvg,
                last_purchase_cost: roundMoney(item.unitPrice),
                updated_at: new Date().toISOString(),
              })
              .eq("id", mat.id)
              .eq("organization_id", orgId)
              .eq("on_hand_qty", mat.on_hand_qty)
              .select("*")
              .maybeSingle();

            if (matUpdErr || !updatedMat) {
              return NextResponse.json(
                { ok: false, error: { code: "CONFLICT", message: "Material stock changed concurrently during purchase receipt" } },
                { status: 409 }
              );
            }
            matMap.set(mat.id, updatedMat);

            const { error: msmErr } = await admin.from("material_stock_movements").insert({
              organization_id: orgId,
              material_id: mat.id,
              idempotency_key: `po-rec-${purchase.id}-${mat.id}-${idx}`,
              movement_type: "PURCHASE_RECEIPT",
              direction: "IN",
              quantity: receivedQty,
              unit_cost: roundMoney(item.unitPrice),
              total_cost: lineCost,
              balance_after_on_hand: nextOnHand,
              balance_after_available: nextAvail,
              reference_type: "PURCHASE",
              reference_id: purchase.id,
              reason: `Purchase receipt ${purchase.purchase_number}`,
              performed_by: user.id,
            });
            if (msmErr) {
              return NextResponse.json(
                { ok: false, error: { code: "DB_ERROR", message: "Failed to record purchase stock movement" } },
                { status: 500 }
              );
            }
          }
        }

        if (paidAmount > 0) {
          const { data: sp, error: spErr } = await admin
            .from("supplier_payments")
            .insert({
              organization_id: orgId,
              supplier_id: sup.id,
              purchase_id: purchase.id,
              idempotency_key: `sp-${parsed.idempotencyKey}`,
              payment_number: makeDocCode("PF"),
              amount: paidAmount,
              payment_method: parsed.paymentMethod,
              payment_date: purchaseDate,
              recorded_by: user.id,
            })
            .select("*")
            .maybeSingle();
          if (spErr) {
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to record supplier payment" } },
              { status: 500 }
            );
          }

          const { error: cashErr } = await admin.from("cash_movements").insert({
            organization_id: orgId,
            idempotency_key: `cash-sp-${parsed.idempotencyKey}`,
            movement_number: makeDocCode("TRES"),
            direction: "OUT",
            category: "SUPPLIER_PAYMENT",
            amount: paidAmount,
            payment_method: parsed.paymentMethod,
            movement_date: purchaseDate,
            reference_type: "SUPPLIER_PAYMENT",
            reference_id: sp?.id || purchase.id,
            description: `Paiement fournisseur ${sup.name} (${purchase.purchase_number})`,
          });
          if (cashErr) {
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to record cash movement for purchase" } },
              { status: 500 }
            );
          }
        }

        const { data: updSup, error: supUpdErr } = await admin
          .from("suppliers")
          .update({
            total_purchases: roundMoney(Number(sup.total_purchases ?? 0) + totalAmount),
            total_paid: roundMoney(Number(sup.total_paid ?? 0) + paidAmount),
            outstanding_balance: roundMoney(Number(sup.outstanding_balance ?? 0) + remainingAmount),
            updated_at: new Date().toISOString(),
          })
          .eq("id", sup.id)
          .eq("organization_id", orgId)
          .eq("total_paid", sup.total_paid)
          .eq("total_purchases", sup.total_purchases)
          .select("*")
          .maybeSingle();

        if (supUpdErr || !updSup) {
          return NextResponse.json(
            { ok: false, error: { code: "CONFLICT", message: "Supplier balance changed concurrently" } },
            { status: 409 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_AND_RECEIVE_PURCHASE",
          entityType: "purchase",
          entityId: purchase.id,
          summaryAr: `تسجيل فاتورة شراء (${purchase.purchase_number}) بقيمة ${totalAmount} د.ج`,
          summaryFr: `Achat enregistré (${purchase.purchase_number}) — ${totalAmount} DZD`,
          metadata: { idempotencyKey: parsed.idempotencyKey, requestHash },
        });

        return NextResponse.json({ status: "COMMITTED", result: purchase }, { status: 201 });
      }

      case "CREATE_MODEL":
      case "CREATE_MODEL_WITH_BOM": {
        const parsed = ModelCreateSchema.parse(payload);
        const categoryId = await resolveCategoryId(admin, orgId, parsed.categoryId, "MODEL");

        // Validate every BOM material belongs to caller's organization before inserting model
        if (parsed.bomItems.length > 0) {
          const bomMatIds = Array.from(new Set(parsed.bomItems.map((b) => b.materialId)));
          const { data: bomMats, error: bomMatErr } = await admin
            .from("materials")
            .select("id")
            .eq("organization_id", orgId)
            .in("id", bomMatIds);
          if (bomMatErr) {
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to verify BOM materials" } },
              { status: 500 }
            );
          }
          const foundIds = new Set((bomMats || []).map((m) => m.id));
          if (bomMatIds.some((id) => !foundIds.has(id))) {
            return NextResponse.json(
              { ok: false, error: { code: "MATERIAL_NOT_FOUND", message: "One or more BOM materials do not belong to this organization" } },
              { status: 404 }
            );
          }
        }

        const { data: model, error: modErr } = await admin
          .from("models")
          .insert({
            organization_id: orgId,
            code: parsed.code,
            name_ar: parsed.nameAr,
            name_fr: parsed.nameFr,
            category_id: categoryId,
            description_ar: parsed.description ?? null,
            description_fr: parsed.description ?? null,
            colors_available: parsed.availableColors,
            sizes_available: parsed.availableSizes,
            estimated_production_hours: parsed.expectedProductionHours,
            default_labor_cost: roundMoney(parsed.estimatedLaborCost),
            default_overhead_cost: roundMoney(parsed.estimatedOverheadCost || 0),
            suggested_selling_price: roundMoney(parsed.defaultSellingPrice),
            cover_image_url: parsed.primaryImageUrl ?? null,
            front_image_url: parsed.frontImageUrl ?? null,
            back_image_url: parsed.backImageUrl ?? null,
            side_image_url: parsed.sideImageUrl ?? null,
            detail_image_url: parsed.detailImageUrl ?? null,
            status: "ACTIVE",
          })
          .select("*")
          .single();

        if (modErr || !model) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create garment model" } },
            { status: 409 }
          );
        }

        if (parsed.bomItems.length > 0) {
          const { data: bom, error: bomErr } = await admin
            .from("bill_of_materials")
            .insert({
              organization_id: orgId,
              model_id: model.id,
              version: "1.0",
              is_active: true,
            })
            .select("*")
            .single();

          if (bomErr || !bom) {
            await admin.from("models").delete().eq("id", model.id).eq("organization_id", orgId);
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to create model BOM" } },
              { status: 500 }
            );
          }

          const { error: bomItemsErr } = await admin.from("bill_of_material_items").insert(
            parsed.bomItems.map((line) => ({
              bom_id: bom.id,
              material_id: line.materialId,
              quantity_per_unit: roundQty(line.quantityPerUnit),
              wastage_percent: line.wastagePercent,
              notes: line.stageNote ?? null,
            }))
          );
          if (bomItemsErr) {
            await admin.from("bill_of_materials").delete().eq("id", bom.id).eq("organization_id", orgId);
            await admin.from("models").delete().eq("id", model.id).eq("organization_id", orgId);
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to save BOM line items" } },
              { status: 500 }
            );
          }
        }

        const createdVariants: any[] = [];
        if (parsed.variants && parsed.variants.length > 0) {
          const seenSkus = new Set<string>();
          const variantRows = parsed.variants.map((v) => {
            const sku = v.sku.trim().toUpperCase();
            if (seenSkus.has(sku)) {
              throw new Error("DUPLICATE_VARIANT_SKU");
            }
            seenSkus.add(sku);
            return {
              organization_id: orgId,
              model_id: model.id,
              sku,
              name_ar: parsed.nameAr,
              name_fr: parsed.nameFr,
              color_label: v.colorLabel,
              size_label: v.sizeLabel,
              on_hand_qty: v.openingStock,
              reserved_qty: 0,
              available_qty: v.openingStock,
              unit_cost: roundMoney(v.unitCost),
              selling_price: roundMoney(v.sellingPrice),
              primary_image_url: parsed.primaryImageUrl ?? null,
              ...(v.barcode ? { barcode: v.barcode } : {}),
              ...(v.colorHex ? { variant_color_hex: v.colorHex } : {}),
              ...(v.reorderLevel !== undefined ? { reorder_level: roundQty(v.reorderLevel) } : {}),
            };
          });

          const { data: fpRows, error: fpErr } = await admin
            .from("finished_products")
            .insert(variantRows)
            .select("*");

          if (fpErr || !fpRows) {
            await admin.from("bill_of_materials").delete().eq("model_id", model.id).eq("organization_id", orgId);
            await admin.from("models").delete().eq("id", model.id).eq("organization_id", orgId);
            return NextResponse.json(
              { ok: false, error: { code: "VARIANT_CREATE_FAILED", message: "Failed to create SKU variants (check duplicate SKUs)" } },
              { status: 409 }
            );
          }

          createdVariants.push(...fpRows);

          const openingMoves = fpRows
            .filter((fp) => Number(fp.on_hand_qty ?? 0) > 0)
            .map((fp) => ({
              organization_id: orgId,
              finished_product_id: fp.id,
              idempotency_key: `open-fp-${fp.id}`,
              movement_type: "OPENING_BALANCE",
              direction: "IN",
              quantity: Number(fp.on_hand_qty),
              unit_cost: Number(fp.unit_cost ?? 0),
              reference_type: "MODEL_VARIANT_SEED",
              reference_id: fp.sku,
              reason: "Opening stock balance from variant matrix",
            }));

          if (openingMoves.length > 0) {
            const { error: fmErr } = await admin.from("finished_stock_movements").insert(openingMoves);
            if (fmErr) {
              await admin.from("finished_products").delete().in("id", fpRows.map((x) => x.id)).eq("organization_id", orgId);
              await admin.from("bill_of_materials").delete().eq("model_id", model.id).eq("organization_id", orgId);
              await admin.from("models").delete().eq("id", model.id).eq("organization_id", orgId);
              return NextResponse.json(
                { ok: false, error: { code: "DB_ERROR", message: "Failed to record opening stock movements" } },
                { status: 500 }
              );
            }
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_MODEL",
          entityType: "model",
          entityId: model.id,
          summaryAr: `إنشاء موديل جديد (${model.code}) مع ${createdVariants.length} متغيرات SKU`,
          summaryFr: `Création du modèle (${model.code}) avec ${createdVariants.length} variantes SKU`,
        });

        return NextResponse.json({ status: "COMMITTED", result: model, variants: createdVariants }, { status: 201 });
      }

      case "CREATE_PRODUCTION_ORDER": {
        const parsed = ProductionOrderCreateSchema.parse(payload);
        const { data: replay } = await admin
          .from("production_orders")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        const { data: model } = await admin
          .from("models")
          .select("*")
          .eq("id", parsed.modelId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!model) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Model not found" } },
            { status: 404 }
          );
        }

        const laborTotal = roundMoney(Number(model.default_labor_cost ?? 0) * parsed.requestedQty);
        const overheadTotal = roundMoney(Number(model.default_overhead_cost ?? 0) * parsed.requestedQty);
        const totalCost = roundMoney(laborTotal + overheadTotal);

        const { data: order, error: ordErr } = await admin
          .from("production_orders")
          .insert({
            organization_id: orgId,
            idempotency_key: parsed.idempotencyKey,
            order_number: makeDocCode("ORD"),
            model_id: model.id,
            color_label: parsed.color,
            size_label: parsed.size,
            target_qty: parsed.requestedQty,
            due_date: parsed.expectedCompletionDate,
            assigned_artisan: parsed.assignedNotes ?? null,
            current_stage_code: parsed.stageCode || "CUTTING",
            status: "IN_PROGRESS",
            material_cost_total: 0,
            labor_cost_total: laborTotal,
            overhead_cost_total: overheadTotal,
            total_order_cost: totalCost,
          })
          .select("*")
          .single();

        if (ordErr || !order) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create production order" } },
            { status: 409 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_PRODUCTION_ORDER",
          entityType: "production_order",
          entityId: order.id,
          summaryAr: `إطلاق أمر إنتاج (${order.order_number}) — ${parsed.requestedQty} قطعة`,
          summaryFr: `Lancement ordre de production (${order.order_number}) — ${parsed.requestedQty} pcs`,
        });

        return NextResponse.json({ status: "COMMITTED", result: order }, { status: 201 });
      }

      case "COMPLETE_PRODUCTION_ORDER": {
        const parsed = ProductionCompletionSchema.parse(payload);
        const { data: replay } = await admin
          .from("finished_stock_movements")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        const { data: order, error: ordLookupErr } = await admin
          .from("production_orders")
          .select("*")
          .eq("id", parsed.productionOrderId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (ordLookupErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to load production order" } },
            { status: 500 }
          );
        }
        if (!order) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Production order not found" } },
            { status: 404 }
          );
        }
        if (order.status === "COMPLETED") {
          return NextResponse.json(
            { ok: false, error: { code: "ALREADY_COMPLETED", message: "Production order is already completed" } },
            { status: 422 }
          );
        }

        const effectiveLaborCost = roundMoney(
          parsed.directLaborCost > 0 ? parsed.directLaborCost : Number(order.labor_cost_total ?? 0)
        );
        const totalOrderCost = roundMoney(
          Number(order.material_cost_total ?? 0) +
            effectiveLaborCost +
            Number(order.overhead_cost_total ?? 0) +
            Number(order.packaging_cost_total ?? 0)
        );
        const unitCost = parsed.acceptedQty > 0 ? roundMoney(totalOrderCost / parsed.acceptedQty) : 0;

        // Atomically claim COMPLETED via CAS so concurrent calls cannot double-complete
        const { data: updatedOrder, error: claimErr } = await admin
          .from("production_orders")
          .update({
            status: "COMPLETED",
            current_stage_code: "COMPLETED",
            completed_qty: parsed.producedQty,
            accepted_qty: parsed.acceptedQty,
            rejected_qty: parsed.rejectedQty,
            labor_cost_total: effectiveLaborCost,
            total_order_cost: totalOrderCost,
            unit_production_cost: unitCost,
            completed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...(parsed.qcNotes ? { qc_notes: parsed.qcNotes } : {}),
            ...(parsed.scrapReason ? { scrap_reason: parsed.scrapReason } : {}),
          })
          .eq("id", order.id)
          .eq("organization_id", orgId)
          .neq("status", "COMPLETED")
          .select("*")
          .maybeSingle();

        if (claimErr || !updatedOrder) {
          return NextResponse.json(
            { ok: false, error: { code: "CONFLICT", message: "Production order was already completed concurrently" } },
            { status: 409 }
          );
        }

        const { data: model } = await admin
          .from("models")
          .select("*")
          .eq("id", order.model_id)
          .eq("organization_id", orgId)
          .maybeSingle();

        const { error: qcErr } = await admin.from("quality_checks").insert({
          organization_id: orgId,
          production_order_id: order.id,
          inspected_qty: parsed.producedQty,
          accepted_qty: parsed.acceptedQty,
          rejected_qty: parsed.rejectedQty,
          inspector_name: user.fullName,
          notes: parsed.qcNotes ?? null,
        });
        if (qcErr) {
          await admin
            .from("production_orders")
            .update({ status: order.status, current_stage_code: order.current_stage_code, completed_at: null })
            .eq("id", order.id)
            .eq("organization_id", orgId);
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to record quality check" } },
            { status: 500 }
          );
        }

        let fpId: string | null = null;
        if (parsed.acceptedQty > 0 && model) {
          const { data: existingFp } = await admin
            .from("finished_products")
            .select("*")
            .eq("organization_id", orgId)
            .eq("model_id", model.id)
            .eq("color_label", order.color_label)
            .eq("size_label", order.size_label)
            .maybeSingle();

          if (existingFp) {
            fpId = existingFp.id;
            const nextQty = Number(existingFp.on_hand_qty ?? 0) + parsed.acceptedQty;
            const nextAvail = Math.max(0, nextQty - Number(existingFp.reserved_qty ?? 0));
            const { data: updFp, error: fpUpdErr } = await admin
              .from("finished_products")
              .update({
                on_hand_qty: nextQty,
                available_qty: nextAvail,
                unit_cost: unitCost || existingFp.unit_cost,
                updated_at: new Date().toISOString(),
              })
              .eq("id", existingFp.id)
              .eq("organization_id", orgId)
              .eq("on_hand_qty", existingFp.on_hand_qty)
              .select("*")
              .maybeSingle();

            if (fpUpdErr || !updFp) {
              return NextResponse.json(
                { ok: false, error: { code: "CONFLICT", message: "Finished product stock changed concurrently" } },
                { status: 409 }
              );
            }
          } else {
            const colorSlug =
              order.color_label
                .replace(/[^a-zA-Z0-9]/g, "")
                .toUpperCase()
                .slice(0, 6) || "CLR";
            const skuSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
            const sku = `${model.code}-${order.size_label}-${colorSlug}-${skuSuffix}`;
            const { data: createdFp, error: fpInsErr } = await admin
              .from("finished_products")
              .insert({
                organization_id: orgId,
                model_id: model.id,
                sku,
                name_ar: model.name_ar,
                name_fr: model.name_fr,
                color_label: order.color_label,
                size_label: order.size_label,
                on_hand_qty: parsed.acceptedQty,
                available_qty: parsed.acceptedQty,
                unit_cost: unitCost,
                selling_price: Number(model.suggested_selling_price ?? 0),
                production_order_id: order.id,
                primary_image_url: model.cover_image_url ?? null,
              })
              .select("*")
              .single();
            if (fpInsErr || !createdFp) {
              return NextResponse.json(
                { ok: false, error: { code: "DB_ERROR", message: "Failed to create finished product stock" } },
                { status: 500 }
              );
            }
            fpId = createdFp.id;
          }

          if (fpId) {
            const { error: fsmErr } = await admin.from("finished_stock_movements").insert({
              organization_id: orgId,
              finished_product_id: fpId,
              idempotency_key: parsed.idempotencyKey,
              movement_type: "PRODUCTION_OUTPUT",
              direction: "IN",
              quantity: parsed.acceptedQty,
              unit_cost: unitCost,
              reference_type: "PRODUCTION_ORDER",
              reference_id: order.id,
              reason: `Completed production order ${order.order_number}`,
            });
            if (fsmErr) {
              return NextResponse.json(
                { ok: false, error: { code: "DB_ERROR", message: "Failed to record finished stock movement" } },
                { status: 500 }
              );
            }
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "COMPLETE_PRODUCTION_ORDER",
          entityType: "production_order",
          entityId: order.id,
          summaryAr: `إغلاق أمر الإنتاج (${order.order_number}) — ${parsed.acceptedQty} قطعة مقبولة`,
          summaryFr: `Clôture production (${order.order_number}) — ${parsed.acceptedQty} acceptées`,
          metadata: { idempotencyKey: parsed.idempotencyKey, requestHash },
        });

        return NextResponse.json({ status: "COMMITTED", result: updatedOrder });
      }

      case "CREATE_POS_SALE":
      case "COMPLETE_POS_SALE": {
        const parsed = SaleCheckoutSchema.parse(payload);
        const { data: replay } = await admin
          .from("sales")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        // Validate explicit non-walkin customer belongs to caller's organization
        let customerId: string | null = null;
        if (parsed.customerId && parsed.customerId !== "WALKIN") {
          if (!UUID_RE.test(parsed.customerId)) {
            return NextResponse.json(
              { ok: false, error: { code: "CUSTOMER_NOT_FOUND", message: "Invalid customer identifier" } },
              { status: 404 }
            );
          }
          const { data: existingCust, error: custCheckErr } = await admin
            .from("customers")
            .select("id")
            .eq("id", parsed.customerId)
            .eq("organization_id", orgId)
            .maybeSingle();
          if (custCheckErr) {
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to verify customer" } },
              { status: 500 }
            );
          }
          if (!existingCust) {
            return NextResponse.json(
              { ok: false, error: { code: "CUSTOMER_NOT_FOUND", message: "Customer not found in this organization" } },
              { status: 404 }
            );
          }
          customerId = existingCust.id;
        }

        // Aggregate duplicate finishedProductId lines before stock verification & decrement
        const qtyByFp = new Map<string, number>();
        for (const item of parsed.items) {
          qtyByFp.set(item.finishedProductId, (qtyByFp.get(item.finishedProductId) || 0) + item.quantity);
        }

        const fpIds = Array.from(qtyByFp.keys());
        const { data: fpRows, error: fpLookupErr } = await admin
          .from("finished_products")
          .select("*")
          .eq("organization_id", orgId)
          .in("id", fpIds);
        if (fpLookupErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to verify finished products" } },
            { status: 500 }
          );
        }

        const fpMap = new Map((fpRows || []).map((f) => [f.id, f]));
        for (const [fpId, totalQty] of Array.from(qtyByFp.entries())) {
          const fp = fpMap.get(fpId);
          if (!fp || Number(fp.available_qty ?? 0) < totalQty) {
            return NextResponse.json(
              { ok: false, error: { code: "INSUFFICIENT_STOCK", message: "Insufficient finished product stock" } },
              { status: 422 }
            );
          }
        }

        let subtotal = 0;
        for (const item of parsed.items) {
          const fp = fpMap.get(item.finishedProductId)!;
          const serverUnitPrice = Number(fp.selling_price ?? 0);
          const lineGross = roundMoney(serverUnitPrice * item.quantity);
          const lineDiscount = roundMoney(item.lineDiscount || 0);
          if (lineDiscount > lineGross) {
            return NextResponse.json(
              { ok: false, error: { code: "INVALID_DISCOUNT", message: "Line discount cannot exceed line total" } },
              { status: 422 }
            );
          }
          subtotal += lineGross - lineDiscount;
        }

        subtotal = roundMoney(subtotal);
        const discountAmount = roundMoney(parsed.orderDiscountAmount || 0);
        if (discountAmount > subtotal) {
          return NextResponse.json(
            { ok: false, error: { code: "INVALID_DISCOUNT", message: "Order discount cannot exceed subtotal" } },
            { status: 422 }
          );
        }

        const totalAmount = roundMoney(subtotal - discountAmount);
        const paidAmount = roundMoney(Math.min(totalAmount, parsed.amountReceived || 0));
        const remainingBalance = roundMoney(Math.max(0, totalAmount - paidAmount));
        const paymentStatus = calculateInvoicePaymentStatus({
          totalAmount,
          paidAmount,
          refundedAmount: 0,
          dueDateIso: parsed.dueDate || getAlgiersCurrentDateIso(),
        }).paymentStatus;

        const saleNumber = makeDocCode("VTE");
        const todayIso = getAlgiersCurrentDateIso();
        let invoiceNumber = makeDocCode("FAC");

        // Use configured workshop invoice prefix & sequence number when available
        const { data: wsSettings } = await admin
          .from("workshop_settings")
          .select("invoice_prefix, next_invoice_number")
          .eq("organization_id", orgId)
          .maybeSingle();
        if (wsSettings) {
          const prefix = String(wsSettings.invoice_prefix || "INV")
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, "")
            .slice(0, 12) || "INV";
          const seq = Math.max(1, Math.floor(Number(wsSettings.next_invoice_number || 1)));
          const candidate = `${prefix}-${todayIso.slice(0, 4)}-${String(seq).padStart(4, "0")}`;
          const { data: existingNum } = await admin
            .from("invoices")
            .select("id")
            .eq("organization_id", orgId)
            .eq("invoice_number", candidate)
            .maybeSingle();
          if (!existingNum) {
            invoiceNumber = candidate;
            await admin
              .from("workshop_settings")
              .update({ next_invoice_number: seq + 1, updated_at: new Date().toISOString() })
              .eq("organization_id", orgId)
              .eq("next_invoice_number", wsSettings.next_invoice_number);
          }
        }

        const { data: sale, error: saleErr } = await admin
          .from("sales")
          .insert({
            organization_id: orgId,
            idempotency_key: parsed.idempotencyKey,
            sale_number: saleNumber,
            customer_id: customerId,
            created_by: user.id,
            subtotal,
            discount_amount: discountAmount,
            tax_amount: 0,
            total_amount: totalAmount,
            status: "COMPLETED",
            notes: parsed.notes ?? null,
          })
          .select("*")
          .single();

        if (saleErr || !sale) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to record sale" } },
            { status: 409 }
          );
        }

        const { data: invoice, error: invErr } = await admin
          .from("invoices")
          .insert({
            organization_id: orgId,
            idempotency_key: `inv-${parsed.idempotencyKey}`,
            invoice_number: invoiceNumber,
            sale_id: sale.id,
            customer_id: customerId,
            issue_date: todayIso,
            due_date: parsed.dueDate || todayIso,
            subtotal,
            discount_amount: discountAmount,
            total_amount: totalAmount,
            paid_amount: paidAmount,
            remaining_balance: remainingBalance,
            payment_status: paymentStatus,
            document_status: "ISSUED",
            notes: parsed.notes ?? null,
          })
          .select("*")
          .single();

        if (invErr || !invoice) {
          await admin.from("sales").delete().eq("id", sale.id).eq("organization_id", orgId);
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to issue invoice" } },
            { status: 409 }
          );
        }

        const rollbackPosDraft = async (decrementedIds: Array<{ id: string; prevOnHand: number; prevAvail: number }>) => {
          for (const d of decrementedIds) {
            await admin
              .from("finished_products")
              .update({ on_hand_qty: d.prevOnHand, available_qty: d.prevAvail, updated_at: new Date().toISOString() })
              .eq("id", d.id)
              .eq("organization_id", orgId);
          }
          await admin.from("finished_stock_movements").delete().eq("reference_type", "SALE").eq("reference_id", sale.id).eq("organization_id", orgId);
          await admin.from("payments").delete().eq("invoice_id", invoice.id).eq("organization_id", orgId);
          await admin.from("invoice_items").delete().eq("invoice_id", invoice.id);
          await admin.from("invoices").delete().eq("id", invoice.id).eq("organization_id", orgId);
          await admin.from("sales").delete().eq("id", sale.id).eq("organization_id", orgId);
        };

        // Insert immutable invoice items first
        const invItemRows = parsed.items.map((item) => {
          const fp = fpMap.get(item.finishedProductId)!;
          const serverUnitPrice = Number(fp.selling_price ?? 0);
          const lineDiscount = roundMoney(item.lineDiscount || 0);
          const lineTotal = roundMoney(serverUnitPrice * item.quantity - lineDiscount);
          return {
            invoice_id: invoice.id,
            finished_product_id: fp.id,
            snapshot_sku: fp.sku,
            snapshot_name_ar: fp.name_ar,
            snapshot_name_fr: fp.name_fr,
            snapshot_color: fp.color_label,
            snapshot_size: fp.size_label,
            quantity: item.quantity,
            unit_price: serverUnitPrice,
            discount_amount: lineDiscount,
            unit_cost_snapshot: Number(fp.unit_cost ?? 0),
            line_total: lineTotal,
          };
        });

        const { error: invItemsErr } = await admin.from("invoice_items").insert(invItemRows);
        if (invItemsErr) {
          await rollbackPosDraft([]);
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to record invoice line items" } },
            { status: 500 }
          );
        }

        // Decrement aggregated finished stock atomically per SKU with CAS
        const decrementedLog: Array<{ id: string; prevOnHand: number; prevAvail: number }> = [];
        for (const [fpId, totalQty] of Array.from(qtyByFp.entries())) {
          const fp = fpMap.get(fpId)!;
          const prevOnHand = Number(fp.on_hand_qty ?? 0);
          const prevAvail = Number(fp.available_qty ?? 0);
          const nextOnHand = Math.max(0, prevOnHand - totalQty);
          const nextAvail = Math.max(0, prevAvail - totalQty);

          const { data: decrementedFp, error: decErr } = await admin
            .from("finished_products")
            .update({
              on_hand_qty: nextOnHand,
              available_qty: nextAvail,
              updated_at: new Date().toISOString(),
            })
            .eq("id", fp.id)
            .eq("organization_id", orgId)
            .eq("on_hand_qty", fp.on_hand_qty)
            .gte("available_qty", totalQty)
            .select("*")
            .maybeSingle();

          if (decErr || !decrementedFp) {
            await rollbackPosDraft(decrementedLog);
            return NextResponse.json(
              { ok: false, error: { code: "CONFLICT", message: "Insufficient or concurrently modified stock during checkout" } },
              { status: 409 }
            );
          }

          decrementedLog.push({ id: fp.id, prevOnHand, prevAvail });

          const { error: fsmErr } = await admin.from("finished_stock_movements").insert({
            organization_id: orgId,
            finished_product_id: fp.id,
            idempotency_key: `sale-fp-${sale.id}-${fp.id}`,
            movement_type: "SALE",
            direction: "OUT",
            quantity: totalQty,
            unit_cost: Number(fp.unit_cost ?? 0),
            reference_type: "SALE",
            reference_id: sale.id,
            reason: `POS Sale ${sale.sale_number}`,
          });
          if (fsmErr) {
            await rollbackPosDraft(decrementedLog);
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to record finished stock movement" } },
              { status: 500 }
            );
          }
        }

        if (paidAmount > 0) {
          const { data: payment, error: payErr } = await admin
            .from("payments")
            .insert({
              organization_id: orgId,
              idempotency_key: `pay-${parsed.idempotencyKey}`,
              invoice_id: invoice.id,
              customer_id: customerId,
              payment_number: makeDocCode("PAY"),
              amount: paidAmount,
              payment_method: parsed.paymentMethod,
              payment_date: todayIso,
              received_by: user.id,
            })
            .select("*")
            .maybeSingle();
          if (payErr) {
            await rollbackPosDraft(decrementedLog);
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to record POS payment" } },
              { status: 500 }
            );
          }

          const { error: cashErr } = await admin.from("cash_movements").insert({
            organization_id: orgId,
            idempotency_key: `cash-pay-${parsed.idempotencyKey}`,
            movement_number: makeDocCode("TRES"),
            direction: "IN",
            category: "SALE_PAYMENT",
            amount: paidAmount,
            payment_method: parsed.paymentMethod,
            movement_date: todayIso,
            reference_type: "PAYMENT",
            reference_id: payment?.id || invoice.id,
            description: `Encaissement vente ${invoice.invoice_number}`,
          });
          if (cashErr) {
            await rollbackPosDraft(decrementedLog);
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to record POS cash movement" } },
              { status: 500 }
            );
          }
        }

        if (customerId) {
          const { data: cust } = await admin
            .from("customers")
            .select("total_spent, outstanding_balance")
            .eq("id", customerId)
            .eq("organization_id", orgId)
            .maybeSingle();
          if (cust) {
            await admin
              .from("customers")
              .update({
                total_spent: roundMoney(Number(cust.total_spent ?? 0) + totalAmount),
                outstanding_balance: roundMoney(Number(cust.outstanding_balance ?? 0) + remainingBalance),
                updated_at: new Date().toISOString(),
              })
              .eq("id", customerId)
              .eq("organization_id", orgId)
              .eq("total_spent", cust.total_spent);
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_POS_SALE",
          entityType: "sale",
          entityId: sale.id,
          summaryAr: `إتمام عملية بيع (${invoice.invoice_number}) بقيمة ${totalAmount} د.ج`,
          summaryFr: `Vente POS validée (${invoice.invoice_number}) — ${totalAmount} DZD`,
          metadata: { idempotencyKey: parsed.idempotencyKey, requestHash },
        });

        return NextResponse.json({ status: "COMMITTED", result: { sale, invoice } }, { status: 201 });
      }

      case "RECORD_PAYMENT": {
        const parsed = PaymentCreateSchema.parse(payload);
        const { data: replay } = await admin
          .from("payments")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        const { data: inv, error: invLookupErr } = await admin
          .from("invoices")
          .select("*")
          .eq("id", parsed.invoiceId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (invLookupErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to load invoice" } },
            { status: 500 }
          );
        }
        if (!inv) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Invoice not found" } },
            { status: 404 }
          );
        }
        if (inv.document_status === "CANCELLED") {
          return NextResponse.json(
            { ok: false, error: { code: "INVOICE_CANCELLED", message: "Cannot record payment on a cancelled invoice" } },
            { status: 422 }
          );
        }

        const remaining = roundMoney(Number(inv.remaining_balance ?? 0));
        const amount = roundMoney(parsed.amount);
        if (amount > remaining) {
          return NextResponse.json(
            { ok: false, error: { code: "OVERPAYMENT", message: "Payment amount exceeds remaining invoice balance" } },
            { status: 422 }
          );
        }

        const nextPaid = roundMoney(Number(inv.paid_amount ?? 0) + amount);
        const existingRefunded = roundMoney(Number(inv.refunded_amount ?? 0));
        const calc = calculateInvoicePaymentStatus({
          totalAmount: Number(inv.total_amount ?? 0),
          paidAmount: nextPaid,
          refundedAmount: existingRefunded,
          dueDateIso: inv.due_date || getAlgiersCurrentDateIso(),
        });

        // Claim invoice balance update via CAS first to prevent concurrent overpayments
        const { data: updatedInv, error: invUpdErr } = await admin
          .from("invoices")
          .update({
            paid_amount: nextPaid,
            remaining_balance: calc.remainingBalance,
            payment_status: calc.paymentStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", inv.id)
          .eq("organization_id", orgId)
          .eq("paid_amount", inv.paid_amount)
          .neq("document_status", "CANCELLED")
          .select("*")
          .maybeSingle();

        if (invUpdErr || !updatedInv) {
          return NextResponse.json(
            { ok: false, error: { code: "CONFLICT", message: "Invoice balance changed concurrently, please retry" } },
            { status: 409 }
          );
        }

        const payDate = parsed.paymentDate || getAlgiersCurrentDateIso();
        const { data: payment, error: payErr } = await admin
          .from("payments")
          .insert({
            organization_id: orgId,
            idempotency_key: parsed.idempotencyKey,
            invoice_id: inv.id,
            customer_id: inv.customer_id,
            payment_number: makeDocCode("PAY"),
            amount,
            payment_method: parsed.paymentMethod,
            payment_date: payDate,
            reference_number: parsed.externalRef ?? null,
            notes: parsed.notes ?? null,
            received_by: user.id,
          })
          .select("*")
          .single();

        if (payErr || !payment) {
          await admin
            .from("invoices")
            .update({
              paid_amount: inv.paid_amount,
              remaining_balance: inv.remaining_balance,
              payment_status: inv.payment_status,
              updated_at: new Date().toISOString(),
            })
            .eq("id", inv.id)
            .eq("organization_id", orgId)
            .eq("paid_amount", nextPaid);

          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to record payment" } },
            { status: 409 }
          );
        }

        const { error: cashErr } = await admin.from("cash_movements").insert({
          organization_id: orgId,
          idempotency_key: `cash-pay-${parsed.idempotencyKey}`,
          movement_number: makeDocCode("TRES"),
          direction: "IN",
          category: "INVOICE_PAYMENT",
          amount,
          payment_method: parsed.paymentMethod,
          movement_date: payDate,
          reference_type: "PAYMENT",
          reference_id: payment.id,
          description: `Règlement facture ${inv.invoice_number}`,
        });
        if (cashErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to record cash movement" } },
            { status: 500 }
          );
        }

        if (inv.customer_id) {
          const { data: cust } = await admin
            .from("customers")
            .select("outstanding_balance")
            .eq("id", inv.customer_id)
            .eq("organization_id", orgId)
            .maybeSingle();
          if (cust) {
            const { error: custErr } = await admin
              .from("customers")
              .update({
                outstanding_balance: roundMoney(Math.max(0, Number(cust.outstanding_balance ?? 0) - amount)),
                updated_at: new Date().toISOString(),
              })
              .eq("id", inv.customer_id)
              .eq("organization_id", orgId)
              .eq("outstanding_balance", cust.outstanding_balance);
            if (custErr) {
              return NextResponse.json(
                { ok: false, error: { code: "DB_ERROR", message: "Failed to update customer outstanding balance" } },
                { status: 500 }
              );
            }
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "RECORD_PAYMENT",
          entityType: "payment",
          entityId: payment.id,
          summaryAr: `تحصيل دفعة (${payment.payment_number}) بقيمة ${amount} د.ج`,
          summaryFr: `Paiement encaissé (${payment.payment_number}) — ${amount} DZD`,
          metadata: { idempotencyKey: parsed.idempotencyKey, requestHash },
        });

        return NextResponse.json({ status: "COMMITTED", result: payment }, { status: 201 });
      }

      case "CREATE_CUSTOMER": {
        const parsed = CustomerCreateSchema.parse(payload);
        const { data: cust, error: custErr } = await admin
          .from("customers")
          .insert({
            organization_id: orgId,
            code: makeDocCode("CLI"),
            full_name: parsed.fullName,
            phone: parsed.phone,
            wilaya: parsed.wilaya,
            address: parsed.address ?? null,
            measurements_json: (parsed.measurements ?? {}) as Json,
            notes: parsed.notes ?? null,
            tier: "STANDARD",
            total_spent: 0,
            outstanding_balance: 0,
          })
          .select("*")
          .single();

        if (custErr || !cust) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create customer" } },
            { status: 409 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_CUSTOMER",
          entityType: "customer",
          entityId: cust.id,
          summaryAr: `إضافة زبونة جديدة (${cust.full_name})`,
          summaryFr: `Nouvelle cliente (${cust.full_name})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: cust }, { status: 201 });
      }

      case "UPDATE_CUSTOMER": {
        const parsed = CustomerUpdateSchema.parse(payload);
        const { data: updated, error: updErr } = await admin
          .from("customers")
          .update({
            ...(parsed.fullName !== undefined ? { full_name: parsed.fullName } : {}),
            ...(parsed.phone !== undefined ? { phone: parsed.phone } : {}),
            ...(parsed.wilaya !== undefined ? { wilaya: parsed.wilaya } : {}),
            ...(parsed.address !== undefined ? { address: parsed.address } : {}),
            ...(parsed.measurements !== undefined ? { measurements_json: parsed.measurements as Json } : {}),
            ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", parsed.id)
          .eq("organization_id", orgId)
          .select("*")
          .maybeSingle();

        if (updErr || !updated) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Customer not found" } },
            { status: 404 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "UPDATE_CUSTOMER",
          entityType: "customer",
          entityId: updated.id,
          summaryAr: `تحديث ملف الزبونة (${updated.full_name})`,
          summaryFr: `Mise à jour cliente (${updated.full_name})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: updated });
      }

      case "CREATE_EXPENSE":
      case "RECORD_EXPENSE": {
        const parsed = ExpenseCreateSchema.parse(payload);
        const { data: replay } = await admin
          .from("expenses")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        const categoryId = await resolveCategoryId(admin, orgId, parsed.categoryId, "EXPENSE");
        const expDate = parsed.expenseDate || getAlgiersCurrentDateIso();
        const amount = roundMoney(parsed.amount);

        const { data: expense, error: expErr } = await admin
          .from("expenses")
          .insert({
            organization_id: orgId,
            idempotency_key: parsed.idempotencyKey,
            expense_number: makeDocCode("DEP"),
            title_ar: parsed.titleAr,
            title_fr: parsed.titleFr,
            amount,
            category_id: categoryId,
            payment_method: parsed.paymentMethod,
            beneficiary: parsed.beneficiary ?? null,
            expense_date: expDate,
            description: parsed.description ?? null,
            attachment_url: parsed.attachmentUrl ?? null,
            recorded_by: user.id,
          })
          .select("*")
          .single();

        if (expErr || !expense) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to record expense" } },
            { status: 409 }
          );
        }

        await admin.from("cash_movements").insert({
          organization_id: orgId,
          idempotency_key: `cash-exp-${parsed.idempotencyKey}`,
          movement_number: makeDocCode("TRES"),
          direction: "OUT",
          category: "OPERATING_EXPENSE",
          amount,
          payment_method: parsed.paymentMethod,
          movement_date: expDate,
          reference_type: "EXPENSE",
          reference_id: expense.id,
          description: `${parsed.titleFr} / ${parsed.titleAr}`,
        });

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_EXPENSE",
          entityType: "expense",
          entityId: expense.id,
          summaryAr: `تسجيل مصروف (${expense.expense_number}) بقيمة ${amount} د.ج`,
          summaryFr: `Dépense enregistrée (${expense.expense_number}) — ${amount} DZD`,
        });

        return NextResponse.json({ status: "COMMITTED", result: expense }, { status: 201 });
      }

      case "UPDATE_WORKSHOP_SETTINGS": {
        const parsed = WorkshopSettingsUpdateSchema.parse(payload);
        const { data: existing } = await admin
          .from("workshop_settings")
          .select("id")
          .eq("organization_id", orgId)
          .maybeSingle();

        let result;
        if (existing) {
          const { data: updated } = await admin
            .from("workshop_settings")
            .update({
              ...(parsed.workshopNameAr !== undefined ? { workshop_name_ar: parsed.workshopNameAr } : {}),
              ...(parsed.workshopNameFr !== undefined ? { workshop_name_fr: parsed.workshopNameFr } : {}),
              ...(parsed.phone !== undefined ? { phone: parsed.phone } : {}),
              ...(parsed.addressAr !== undefined ? { address_ar: parsed.addressAr } : {}),
              ...(parsed.addressFr !== undefined ? { address_fr: parsed.addressFr } : {}),
              ...(parsed.logoUrl !== undefined ? { logo_url: parsed.logoUrl } : {}),
              ...(parsed.taxIdNif !== undefined ? { tax_id_nif: parsed.taxIdNif } : {}),
              ...(parsed.taxIdNis !== undefined ? { tax_id_nis: parsed.taxIdNis } : {}),
              ...(parsed.rcNumber !== undefined ? { rc_number: parsed.rcNumber } : {}),
              ...(parsed.taxIdAi !== undefined ? { tax_id_ai: parsed.taxIdAi } : {}),
              ...(parsed.invoicePrefix !== undefined ? { invoice_prefix: parsed.invoicePrefix.toUpperCase() } : {}),
              ...(parsed.nextInvoiceNumber !== undefined ? { next_invoice_number: parsed.nextInvoiceNumber } : {}),
              ...(parsed.defaultPaymentTerms !== undefined ? { default_payment_terms: parsed.defaultPaymentTerms } : {}),
              ...(parsed.currencyDisplay !== undefined ? { currency_display: parsed.currencyDisplay } : {}),
              ...(parsed.invoiceFooterAr !== undefined ? { invoice_footer_ar: parsed.invoiceFooterAr } : {}),
              ...(parsed.invoiceFooterFr !== undefined ? { invoice_footer_fr: parsed.invoiceFooterFr } : {}),
              ...(parsed.defaultPrintFormat !== undefined ? { default_print_format: parsed.defaultPrintFormat } : {}),
              ...(parsed.thermalWidthMm !== undefined ? { thermal_width_mm: parsed.thermalWidthMm } : {}),
              ...(parsed.barcodeWidthMm !== undefined ? { barcode_width_mm: parsed.barcodeWidthMm } : {}),
              ...(parsed.barcodeHeightMm !== undefined ? { barcode_height_mm: parsed.barcodeHeightMm } : {}),
              ...(parsed.lowStockDefaultThreshold !== undefined ? { low_stock_default_threshold: roundQty(parsed.lowStockDefaultThreshold) } : {}),
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id)
            .eq("organization_id", orgId)
            .select("*")
            .single();
          if (!updated) {
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to update workshop settings" } },
              { status: 500 }
            );
          }
          result = updated;
        } else {
          const { data: inserted } = await admin
            .from("workshop_settings")
            .insert({
              organization_id: orgId,
              workshop_name_ar: parsed.workshopNameAr || "ورشة عفاف الاصلي",
              workshop_name_fr: parsed.workshopNameFr || "Maison AFAF EL ASSLI Haute Couture",
              phone: parsed.phone ?? null,
              address_ar: parsed.addressAr ?? null,
              address_fr: parsed.addressFr ?? null,
            })
            .select("*")
            .single();
          result = inserted;
        }

        await writeAuditLog(admin, user, {
          actionCode: "UPDATE_WORKSHOP_SETTINGS",
          entityType: "workshop_settings",
          entityId: result?.id || orgId,
          summaryAr: "تحديث إعدادات الدار والورشة",
          summaryFr: "Mise à jour des paramètres de la maison",
        });

        return NextResponse.json({ status: "COMMITTED", result });
      }

      case "RECORD_SUPPLIER_PAYMENT": {
        const parsed = SupplierPaymentSchema.parse(payload);
        const { data: replay } = await admin
          .from("supplier_payments")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        const { data: sup, error: supErr } = await admin
          .from("suppliers")
          .select("*")
          .eq("id", parsed.supplierId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (supErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to load supplier" } },
            { status: 500 }
          );
        }
        if (!sup) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Supplier not found" } },
            { status: 404 }
          );
        }

        const amount = roundMoney(parsed.amount);
        let purchaseRow = null;
        if (parsed.purchaseId) {
          const { data: pur, error: purErr } = await admin
            .from("purchases")
            .select("*")
            .eq("id", parsed.purchaseId)
            .eq("organization_id", orgId)
            .eq("supplier_id", sup.id)
            .maybeSingle();
          if (purErr) {
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to load purchase order" } },
              { status: 500 }
            );
          }
          if (!pur) {
            return NextResponse.json(
              { ok: false, error: { code: "NOT_FOUND", message: "Purchase order not found for supplier" } },
              { status: 404 }
            );
          }
          if (amount > roundMoney(Number(pur.remaining_amount ?? 0))) {
            return NextResponse.json(
              { ok: false, error: { code: "OVERPAYMENT", message: "Payment exceeds remaining purchase balance" } },
              { status: 422 }
            );
          }
          purchaseRow = pur;
        } else if (amount > roundMoney(Number(sup.outstanding_balance ?? 0))) {
          return NextResponse.json(
            { ok: false, error: { code: "OVERPAYMENT", message: "Payment exceeds supplier outstanding balance" } },
            { status: 422 }
          );
        }

        const { data: sp, error: spErr } = await admin
          .from("supplier_payments")
          .insert({
            organization_id: orgId,
            idempotency_key: parsed.idempotencyKey,
            supplier_id: sup.id,
            purchase_id: purchaseRow?.id ?? null,
            payment_number: makeDocCode("PF"),
            amount,
            payment_method: parsed.paymentMethod,
            payment_date: getAlgiersCurrentDateIso(),
            notes: parsed.notes ?? null,
            recorded_by: user.id,
          })
          .select("*")
          .single();
        if (spErr || !sp) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to record supplier payment" } },
            { status: 409 }
          );
        }

        if (purchaseRow) {
          const nextPaid = roundMoney(Number(purchaseRow.paid_amount ?? 0) + amount);
          const nextRem = roundMoney(Math.max(0, Number(purchaseRow.total_amount ?? 0) - nextPaid));
          const { data: updPur, error: purUpdErr } = await admin
            .from("purchases")
            .update({
              paid_amount: nextPaid,
              remaining_amount: nextRem,
              payment_status: nextRem === 0 ? "PAID" : "PARTIAL",
            })
            .eq("id", purchaseRow.id)
            .eq("organization_id", orgId)
            .eq("paid_amount", purchaseRow.paid_amount)
            .select("*")
            .maybeSingle();
          if (purUpdErr || !updPur) {
            await admin.from("supplier_payments").delete().eq("id", sp.id).eq("organization_id", orgId);
            return NextResponse.json(
              { ok: false, error: { code: "CONFLICT", message: "Purchase balance changed concurrently" } },
              { status: 409 }
            );
          }
        }

        const { data: updSup, error: supUpdErr } = await admin
          .from("suppliers")
          .update({
            total_paid: roundMoney(Number(sup.total_paid ?? 0) + amount),
            outstanding_balance: roundMoney(Math.max(0, Number(sup.outstanding_balance ?? 0) - amount)),
            updated_at: new Date().toISOString(),
          })
          .eq("id", sup.id)
          .eq("organization_id", orgId)
          .eq("total_paid", sup.total_paid)
          .select("*")
          .maybeSingle();
        if (supUpdErr || !updSup) {
          return NextResponse.json(
            { ok: false, error: { code: "CONFLICT", message: "Supplier balance changed concurrently" } },
            { status: 409 }
          );
        }

        const { error: cashErr } = await admin.from("cash_movements").insert({
          organization_id: orgId,
          idempotency_key: `cash-sp-${parsed.idempotencyKey}`,
          movement_number: makeDocCode("TRES"),
          direction: "OUT",
          category: "SUPPLIER_PAYMENT",
          amount,
          payment_method: parsed.paymentMethod,
          movement_date: getAlgiersCurrentDateIso(),
          reference_type: "SUPPLIER_PAYMENT",
          reference_id: sp.id,
          description: `Paiement fournisseur ${sup.name}`,
        });
        if (cashErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to record cash movement" } },
            { status: 500 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "RECORD_SUPPLIER_PAYMENT",
          entityType: "supplier_payment",
          entityId: sp.id,
          summaryAr: `دفع لمورد (${sup.name}) بقيمة ${amount} د.ج`,
          summaryFr: `Paiement fournisseur (${sup.name}) — ${amount} DZD`,
          metadata: { idempotencyKey: parsed.idempotencyKey, requestHash },
        });

        return NextResponse.json({ status: "COMMITTED", result: sp }, { status: 201 });
      }

      case "UPDATE_MODEL": {
        const parsed = ModelUpdateSchema.parse(payload);
        const { data: updated, error: updErr } = await admin
          .from("models")
          .update({
            ...(parsed.nameAr !== undefined ? { name_ar: parsed.nameAr } : {}),
            ...(parsed.nameFr !== undefined ? { name_fr: parsed.nameFr } : {}),
            ...(parsed.categoryId !== undefined
              ? { category_id: await resolveCategoryId(admin, orgId, parsed.categoryId, "MODEL") }
              : {}),
            ...(parsed.defaultSellingPrice !== undefined
              ? { suggested_selling_price: roundMoney(parsed.defaultSellingPrice) }
              : {}),
            ...(parsed.estimatedLaborCost !== undefined
              ? { default_labor_cost: roundMoney(parsed.estimatedLaborCost) }
              : {}),
            ...(parsed.estimatedOverheadCost !== undefined
              ? { default_overhead_cost: roundMoney(parsed.estimatedOverheadCost) }
              : {}),
            ...(parsed.availableColors !== undefined ? { colors_available: parsed.availableColors } : {}),
            ...(parsed.availableSizes !== undefined ? { sizes_available: parsed.availableSizes } : {}),
            ...(parsed.primaryImageUrl !== undefined ? { cover_image_url: parsed.primaryImageUrl } : {}),
            ...(parsed.frontImageUrl !== undefined ? { front_image_url: parsed.frontImageUrl } : {}),
            ...(parsed.backImageUrl !== undefined ? { back_image_url: parsed.backImageUrl } : {}),
            ...(parsed.sideImageUrl !== undefined ? { side_image_url: parsed.sideImageUrl } : {}),
            ...(parsed.detailImageUrl !== undefined ? { detail_image_url: parsed.detailImageUrl } : {}),
            ...(parsed.description !== undefined
              ? { description_ar: parsed.description, description_fr: parsed.description }
              : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", parsed.id)
          .eq("organization_id", orgId)
          .select("*")
          .maybeSingle();
        if (updErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to update model" } },
            { status: 500 }
          );
        }
        if (!updated) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Model not found" } },
            { status: 404 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "UPDATE_MODEL",
          entityType: "model",
          entityId: updated.id,
          summaryAr: `تحديث بيانات الموديل (${updated.code})`,
          summaryFr: `Mise à jour du modèle (${updated.code})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: updated });
      }

      case "DELETE_MODEL": {
        const parsed = EntityIdSchema.parse(payload);
        // Soft-archive to preserve referential integrity for historical orders and invoices
        const { data: archived, error: archErr } = await admin
          .from("models")
          .update({ status: "ARCHIVED", updated_at: new Date().toISOString() })
          .eq("id", parsed.id)
          .eq("organization_id", orgId)
          .select("*")
          .maybeSingle();
        if (archErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to archive model" } },
            { status: 500 }
          );
        }
        if (!archived) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Model not found" } },
            { status: 404 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "DELETE_MODEL",
          entityType: "model",
          entityId: archived.id,
          summaryAr: `أرشفة الموديل (${archived.code})`,
          summaryFr: `Archivage du modèle (${archived.code})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: archived });
      }

      case "ASSIGN_PRODUCTION_ORDER": {
        const parsed = ProductionOrderAssignSchema.parse(payload);
        const { data: existingOrd, error: ordErr } = await admin
          .from("production_orders")
          .select("id, order_number, status")
          .eq("id", parsed.orderId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (ordErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to load production order" } },
            { status: 500 }
          );
        }
        if (!existingOrd) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Production order not found" } },
            { status: 404 }
          );
        }
        if (existingOrd.status === "COMPLETED") {
          return NextResponse.json(
            { ok: false, error: { code: "ALREADY_COMPLETED", message: "Cannot reassign a completed production order" } },
            { status: 422 }
          );
        }

        const { data: updated, error: updErr } = await admin
          .from("production_orders")
          .update({ assigned_artisan: parsed.assignedNotes, updated_at: new Date().toISOString() })
          .eq("id", existingOrd.id)
          .eq("organization_id", orgId)
          .select("*")
          .single();
        if (updErr || !updated) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to assign production order" } },
            { status: 500 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "ASSIGN_PRODUCTION_ORDER",
          entityType: "production_order",
          entityId: updated.id,
          summaryAr: `إسناد أمر الإنتاج (${existingOrd.order_number})`,
          summaryFr: `Affectation ordre de production (${existingOrd.order_number})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: updated });
      }

      case "CREATE_FINISHED_PRODUCT": {
        const parsed = FinishedProductCreateSchema.parse(payload);
        const { data: model, error: modErr } = await admin
          .from("models")
          .select("id")
          .eq("id", parsed.modelId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (modErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to verify garment model" } },
            { status: 500 }
          );
        }
        if (!model) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Model not found" } },
            { status: 404 }
          );
        }

        let warehouseLabel = "";
        if (parsed.warehouseId && UUID_RE.test(parsed.warehouseId)) {
          const { data: wh } = await admin
            .from("warehouses")
            .select("name_ar, name_fr")
            .eq("id", parsed.warehouseId)
            .eq("organization_id", orgId)
            .maybeSingle();
          if (wh) warehouseLabel = wh.name_ar || wh.name_fr || "";
        }

        const sku = parsed.sku.trim().toUpperCase();
        const { data: fp, error: fpErr } = await admin
          .from("finished_products")
          .insert({
            organization_id: orgId,
            model_id: model.id,
            sku,
            name_ar: parsed.nameAr,
            name_fr: parsed.nameFr,
            color_label: parsed.color,
            size_label: parsed.size,
            on_hand_qty: parsed.qty,
            reserved_qty: 0,
            available_qty: parsed.qty,
            unit_cost: roundMoney(parsed.unitCost),
            selling_price: roundMoney(parsed.sellingPrice),
            primary_image_url: parsed.primaryImageUrl ?? null,
            ...(parsed.barcode ? { barcode: parsed.barcode.trim() } : {}),
            ...(parsed.variantColorHex ? { variant_color_hex: parsed.variantColorHex.toUpperCase() } : {}),
            ...(parsed.reorderLevel !== undefined ? { reorder_level: roundQty(parsed.reorderLevel) } : {}),
          })
          .select("*")
          .single();
        if (fpErr || !fp) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create finished product" } },
            { status: 409 }
          );
        }

        if (parsed.qty > 0) {
          const baseReason = parsed.reason?.trim() || `Opening stock for ${fp.sku}`;
          const finalReason = warehouseLabel ? `[${warehouseLabel}] ${baseReason}` : baseReason;
          const { error: fsmErr } = await admin.from("finished_stock_movements").insert({
            organization_id: orgId,
            finished_product_id: fp.id,
            idempotency_key: `fp-open-${fp.id}`,
            movement_type: "READY_RECEIPT",
            direction: "IN",
            quantity: parsed.qty,
            unit_cost: roundMoney(parsed.unitCost),
            reference_type: "FINISHED_PRODUCT",
            reference_id: fp.id,
            reason: finalReason.slice(0, 300),
          });
          if (fsmErr) {
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to record opening finished stock movement" } },
              { status: 500 }
            );
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_FINISHED_PRODUCT",
          entityType: "finished_product",
          entityId: fp.id,
          summaryAr: `إضافة منتج جاهز (${fp.sku}) — ${parsed.qty} قطعة`,
          summaryFr: `Création produit fini (${fp.sku}) — ${parsed.qty} pcs`,
        });

        return NextResponse.json({ status: "COMMITTED", result: fp }, { status: 201 });
      }

      case "RECEIVE_FINISHED_STOCK": {
        const parsed = FinishedProductReceiveStockSchema.parse(payload);
        let warehouseLabel = "";
        if (parsed.warehouseId && UUID_RE.test(parsed.warehouseId)) {
          const { data: wh } = await admin
            .from("warehouses")
            .select("name_ar, name_fr")
            .eq("id", parsed.warehouseId)
            .eq("organization_id", orgId)
            .maybeSingle();
          if (wh) warehouseLabel = wh.name_ar || wh.name_fr || "";
        }

        const uniqueIds = Array.from(new Set(parsed.items.map((it) => it.finishedProductId)));
        const { data: existingRows, error: fetchErr } = await admin
          .from("finished_products")
          .select("id, sku, on_hand_qty, reserved_qty, unit_cost, selling_price")
          .eq("organization_id", orgId)
          .in("id", uniqueIds);
        if (fetchErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to load finished products" } },
            { status: 500 }
          );
        }

        const rowMap = new Map((existingRows || []).map((r) => [r.id, r]));
        const missingId = uniqueIds.find((id) => !rowMap.has(id));
        if (missingId) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "One or more finished products were not found" } },
            { status: 404 }
          );
        }

        const finalReason = (warehouseLabel ? `[${warehouseLabel}] ${parsed.reason}` : parsed.reason).slice(0, 300);
        const updatedItems: any[] = [];
        let totalUnitsAdded = 0;

        for (const it of parsed.items) {
          const idemKey = `${parsed.idempotencyKey}:${it.finishedProductId}`;
          const { data: replayMove } = await admin
            .from("finished_stock_movements")
            .select("id")
            .eq("organization_id", orgId)
            .eq("idempotency_key", idemKey)
            .maybeSingle();
          if (replayMove) continue;

          const current = rowMap.get(it.finishedProductId)!;
          const prevOnHand = Number(current.on_hand_qty ?? 0);
          const prevReserved = Number(current.reserved_qty ?? 0);
          const prevCost = Number(current.unit_cost ?? 0);
          const addedQty = it.quantity;
          const newOnHand = prevOnHand + addedQty;
          const newAvailable = Math.max(0, newOnHand - prevReserved);

          let nextUnitCost = prevCost;
          if (it.unitCost !== undefined && it.unitCost >= 0) {
            nextUnitCost =
              prevOnHand <= 0
                ? roundMoney(it.unitCost)
                : roundMoney((prevOnHand * prevCost + addedQty * it.unitCost) / newOnHand);
          }

          const patch: {
            on_hand_qty: number;
            available_qty: number;
            unit_cost: number;
            updated_at: string;
            selling_price?: number;
          } = {
            on_hand_qty: newOnHand,
            available_qty: newAvailable,
            unit_cost: nextUnitCost,
            updated_at: new Date().toISOString(),
          };
          if (it.sellingPrice !== undefined && it.sellingPrice > 0) {
            patch.selling_price = roundMoney(it.sellingPrice);
          }

          const { data: updRow, error: updErr } = await admin
            .from("finished_products")
            .update(patch)
            .eq("id", current.id)
            .eq("organization_id", orgId)
            .eq("on_hand_qty", prevOnHand)
            .select("*")
            .maybeSingle();
          if (updErr || !updRow) {
            return NextResponse.json(
              { ok: false, error: { code: "CONFLICT", message: "Concurrent stock change detected; please retry" } },
              { status: 409 }
            );
          }

          const { error: mvErr } = await admin.from("finished_stock_movements").insert({
            organization_id: orgId,
            finished_product_id: current.id,
            idempotency_key: idemKey,
            movement_type: "READY_RECEIPT",
            direction: "IN",
            quantity: addedQty,
            unit_cost: it.unitCost !== undefined ? roundMoney(it.unitCost) : prevCost,
            reference_type: "FINISHED_STOCK_RECEIPT",
            reference_id: parsed.idempotencyKey,
            reason: finalReason,
          });
          if (mvErr) {
            await admin
              .from("finished_products")
              .update({
                on_hand_qty: prevOnHand,
                available_qty: Math.max(0, prevOnHand - prevReserved),
                unit_cost: prevCost,
              })
              .eq("id", current.id)
              .eq("organization_id", orgId);
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to log finished stock movement" } },
              { status: 500 }
            );
          }

          rowMap.set(current.id, updRow);
          updatedItems.push(updRow);
          totalUnitsAdded += addedQty;
        }

        if (totalUnitsAdded > 0) {
          await writeAuditLog(admin, user, {
            actionCode: "RECEIVE_FINISHED_STOCK",
            entityType: "finished_product",
            entityId: updatedItems[0]?.id || parsed.idempotencyKey,
            summaryAr: `إدخال منتجات جاهزة للمستودع (+${totalUnitsAdded} قطعة عبر ${updatedItems.length} مقاس/لون)`,
            summaryFr: `Réception produits finis en stock (+${totalUnitsAdded} pcs sur ${updatedItems.length} SKU)`,
          });
        }

        return NextResponse.json({
          status: "COMMITTED",
          result: { updatedCount: updatedItems.length, totalUnitsAdded, items: updatedItems },
        });
      }

      case "UPDATE_SALE": {
        const parsed = SaleUpdateSchema.parse(payload);
        const { data: updated, error: updErr } = await admin
          .from("sales")
          .update({ notes: parsed.notes })
          .eq("id", parsed.id)
          .eq("organization_id", orgId)
          .select("*")
          .maybeSingle();
        if (updErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to update sale" } },
            { status: 500 }
          );
        }
        if (!updated) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Sale not found" } },
            { status: 404 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "UPDATE_SALE",
          entityType: "sale",
          entityId: updated.id,
          summaryAr: `تحديث ملاحظات البيع (${updated.sale_number})`,
          summaryFr: `Mise à jour vente (${updated.sale_number})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: updated });
      }

      case "CANCEL_SALE": {
        const parsed = EntityIdSchema.parse(payload);
        const { data: sale, error: saleErr } = await admin
          .from("sales")
          .select("*")
          .eq("id", parsed.id)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (saleErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to load sale" } },
            { status: 500 }
          );
        }
        if (!sale) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Sale not found" } },
            { status: 404 }
          );
        }
        if (sale.status === "CANCELLED") {
          return NextResponse.json({ status: "COMMITTED", result: sale, idempotentReplay: true });
        }

        // Atomically claim CANCELLED via CAS
        const { data: cancelledSale, error: cancelErr } = await admin
          .from("sales")
          .update({ status: "CANCELLED" })
          .eq("id", sale.id)
          .eq("organization_id", orgId)
          .neq("status", "CANCELLED")
          .select("*")
          .maybeSingle();
        if (cancelErr || !cancelledSale) {
          return NextResponse.json(
            { ok: false, error: { code: "CONFLICT", message: "Sale was cancelled concurrently" } },
            { status: 409 }
          );
        }

        const { data: invoice } = await admin
          .from("invoices")
          .select("*, invoice_items(*)")
          .eq("sale_id", sale.id)
          .eq("organization_id", orgId)
          .maybeSingle();

        if (invoice) {
          const { error: invCancelErr } = await admin
            .from("invoices")
            .update({
              document_status: "CANCELLED",
              remaining_balance: 0,
              updated_at: new Date().toISOString(),
            })
            .eq("id", invoice.id)
            .eq("organization_id", orgId);
          if (invCancelErr) {
            return NextResponse.json(
              { ok: false, error: { code: "DB_ERROR", message: "Failed to cancel linked invoice" } },
              { status: 500 }
            );
          }

          const items = (invoice as { invoice_items?: Array<{ finished_product_id: string | null; quantity: number; unit_cost_snapshot: number }> }).invoice_items || [];
          for (const it of items) {
            if (!it.finished_product_id || it.quantity <= 0) continue;
            const { data: fp } = await admin
              .from("finished_products")
              .select("id, on_hand_qty, reserved_qty")
              .eq("id", it.finished_product_id)
              .eq("organization_id", orgId)
              .maybeSingle();
            if (!fp) continue;
            const nextOnHand = Number(fp.on_hand_qty ?? 0) + it.quantity;
            const nextAvail = Math.max(0, nextOnHand - Number(fp.reserved_qty ?? 0));
            const { error: restockErr } = await admin
              .from("finished_products")
              .update({
                on_hand_qty: nextOnHand,
                available_qty: nextAvail,
                updated_at: new Date().toISOString(),
              })
              .eq("id", fp.id)
              .eq("organization_id", orgId)
              .eq("on_hand_qty", fp.on_hand_qty);
            if (restockErr) {
              return NextResponse.json(
                { ok: false, error: { code: "CONFLICT", message: "Stock changed concurrently during sale cancellation" } },
                { status: 409 }
              );
            }
            await admin.from("finished_stock_movements").insert({
              organization_id: orgId,
              finished_product_id: fp.id,
              idempotency_key: `cancel-sale-${sale.id}-${fp.id}`,
              movement_type: "SALE_CANCEL_RESTOCK",
              direction: "IN",
              quantity: it.quantity,
              unit_cost: Number(it.unit_cost_snapshot ?? 0),
              reference_type: "SALE_CANCEL",
              reference_id: sale.id,
              reason: `Cancelled sale ${sale.sale_number}`,
            });
          }

          if (invoice.customer_id) {
            const { data: cust } = await admin
              .from("customers")
              .select("total_spent, outstanding_balance")
              .eq("id", invoice.customer_id)
              .eq("organization_id", orgId)
              .maybeSingle();
            if (cust) {
              await admin
                .from("customers")
                .update({
                  total_spent: roundMoney(Math.max(0, Number(cust.total_spent ?? 0) - Number(invoice.total_amount ?? 0))),
                  outstanding_balance: roundMoney(
                    Math.max(0, Number(cust.outstanding_balance ?? 0) - Number(invoice.remaining_balance ?? 0))
                  ),
                  updated_at: new Date().toISOString(),
                })
                .eq("id", invoice.customer_id)
                .eq("organization_id", orgId);
            }
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "CANCEL_SALE",
          entityType: "sale",
          entityId: sale.id,
          summaryAr: `إلغاء عملية البيع (${sale.sale_number}) وإرجاع المخزون`,
          summaryFr: `Annulation vente (${sale.sale_number}) et retour stock`,
        });

        return NextResponse.json({ status: "COMMITTED", result: cancelledSale });
      }

      case "RECORD_REFUND":
      case "PROCESS_REFUND": {
        const parsed = RefundCreateSchema.parse(payload);
        const { data: replay } = await admin
          .from("refunds")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "COMMITTED", result: replay, idempotentReplay: true });
        }

        const { data: inv, error: invErr } = await admin
          .from("invoices")
          .select("*")
          .eq("id", parsed.invoiceId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (invErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to load invoice" } },
            { status: 500 }
          );
        }
        if (!inv) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Invoice not found" } },
            { status: 404 }
          );
        }

        const amount = roundMoney(parsed.amount);
        const currentPaid = roundMoney(Number(inv.paid_amount ?? 0));
        const currentRefunded = roundMoney(Number(inv.refunded_amount ?? 0));
        const netPaid = roundMoney(Math.max(0, currentPaid - currentRefunded));
        if (amount > netPaid) {
          return NextResponse.json(
            { ok: false, error: { code: "REFUND_EXCEEDS_PAID", message: "Refund amount cannot exceed net paid amount" } },
            { status: 422 }
          );
        }

        const nextRefunded = roundMoney(currentRefunded + amount);
        const calc = calculateInvoicePaymentStatus({
          totalAmount: Number(inv.total_amount ?? 0),
          paidAmount: currentPaid,
          refundedAmount: nextRefunded,
          dueDateIso: inv.due_date || getAlgiersCurrentDateIso(),
        });

        // Claim refunded_amount atomically via CAS before creating refund record
        const { data: updatedInv, error: invUpdErr } = await admin
          .from("invoices")
          .update({
            refunded_amount: nextRefunded,
            remaining_balance: calc.remainingBalance,
            payment_status: calc.paymentStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", inv.id)
          .eq("organization_id", orgId)
          .eq("refunded_amount", inv.refunded_amount)
          .select("*")
          .maybeSingle();
        if (invUpdErr || !updatedInv) {
          return NextResponse.json(
            { ok: false, error: { code: "CONFLICT", message: "Invoice refund state changed concurrently" } },
            { status: 409 }
          );
        }

        const refundDate = parsed.refundDate || getAlgiersCurrentDateIso();
        const shouldRestock =
          parsed.returnCondition === "RESTOCK" && Boolean(parsed.finishedProductId) && parsed.returnedQuantity > 0;

        const { data: refundRow, error: refErr } = await admin
          .from("refunds")
          .insert({
            organization_id: orgId,
            idempotency_key: parsed.idempotencyKey,
            invoice_id: inv.id,
            customer_id: inv.customer_id,
            refund_number: makeDocCode("AVO"),
            amount,
            refund_method: parsed.refundMethod,
            refund_date: refundDate,
            reason: parsed.reason,
            restocked_to_inventory: shouldRestock,
            processed_by: user.id,
          })
          .select("*")
          .single();
        if (refErr || !refundRow) {
          await admin
            .from("invoices")
            .update({
              refunded_amount: inv.refunded_amount,
              remaining_balance: inv.remaining_balance,
              payment_status: inv.payment_status,
              updated_at: new Date().toISOString(),
            })
            .eq("id", inv.id)
            .eq("organization_id", orgId)
            .eq("refunded_amount", nextRefunded);
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create refund" } },
            { status: 409 }
          );
        }

        if (shouldRestock && parsed.finishedProductId) {
          const { data: fp } = await admin
            .from("finished_products")
            .select("id, on_hand_qty, reserved_qty, unit_cost")
            .eq("id", parsed.finishedProductId)
            .eq("organization_id", orgId)
            .maybeSingle();
          if (fp) {
            const nextOnHand = Number(fp.on_hand_qty ?? 0) + parsed.returnedQuantity;
            const nextAvail = Math.max(0, nextOnHand - Number(fp.reserved_qty ?? 0));
            const { error: fpUpdErr } = await admin
              .from("finished_products")
              .update({
                on_hand_qty: nextOnHand,
                available_qty: nextAvail,
                updated_at: new Date().toISOString(),
              })
              .eq("id", fp.id)
              .eq("organization_id", orgId)
              .eq("on_hand_qty", fp.on_hand_qty);
            if (fpUpdErr) {
              return NextResponse.json(
                { ok: false, error: { code: "CONFLICT", message: "Finished stock changed concurrently during return" } },
                { status: 409 }
              );
            }
            await admin.from("finished_stock_movements").insert({
              organization_id: orgId,
              finished_product_id: fp.id,
              idempotency_key: `ref-stock-${parsed.idempotencyKey}`,
              movement_type: "CUSTOMER_RETURN_RESTOCK",
              direction: "IN",
              quantity: parsed.returnedQuantity,
              unit_cost: Number(fp.unit_cost ?? 0),
              reference_type: "REFUND",
              reference_id: refundRow.id,
              reason: parsed.reason,
            });
          }
        }

        const { error: cashErr } = await admin.from("cash_movements").insert({
          organization_id: orgId,
          idempotency_key: `cash-ref-${parsed.idempotencyKey}`,
          movement_number: makeDocCode("TRES"),
          direction: "OUT",
          category: "CUSTOMER_REFUND",
          amount,
          payment_method: parsed.refundMethod,
          movement_date: refundDate,
          reference_type: "REFUND",
          reference_id: refundRow.id,
          description: `Remboursement facture ${inv.invoice_number}`,
        });
        if (cashErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to record refund cash movement" } },
            { status: 500 }
          );
        }

        await writeAuditLog(admin, user, {
          actionCode: "RECORD_REFUND",
          entityType: "refund",
          entityId: refundRow.id,
          summaryAr: `استرجاع مبلغ (${refundRow.refund_number}) بقيمة ${amount} د.ج`,
          summaryFr: `Remboursement (${refundRow.refund_number}) — ${amount} DZD`,
          metadata: { idempotencyKey: parsed.idempotencyKey, requestHash },
        });

        return NextResponse.json({ status: "COMMITTED", result: refundRow }, { status: 201 });
      }

      case "UPDATE_PRODUCTION_ORDER_STAGE": {
        const parsed = ProductionOrderStageUpdateSchema.parse(payload);
        const { data: existingOrd, error: ordErr } = await admin
          .from("production_orders")
          .select("id, order_number, status")
          .eq("id", parsed.orderId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (ordErr) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to load production order" } },
            { status: 500 }
          );
        }
        if (!existingOrd) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Production order not found" } },
            { status: 404 }
          );
        }
        if (existingOrd.status === "COMPLETED") {
          return NextResponse.json(
            { ok: false, error: { code: "ALREADY_COMPLETED", message: "Completed orders cannot move stages" } },
            { status: 422 }
          );
        }
        const { data: updated, error: updErr } = await admin
          .from("production_orders")
          .update({
            current_stage_code: parsed.stageCode,
            ...(parsed.status ? { status: parsed.status } : {}),
            ...(parsed.qcNotes !== undefined ? { qc_notes: parsed.qcNotes } : {}),
            ...(parsed.scrapReason !== undefined ? { scrap_reason: parsed.scrapReason } : {}),
            stage_updated_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingOrd.id)
          .eq("organization_id", orgId)
          .select("*")
          .single();
        if (updErr || !updated) {
          return NextResponse.json(
            { ok: false, error: { code: "DB_ERROR", message: "Failed to update production stage" } },
            { status: 500 }
          );
        }
        await writeAuditLog(admin, user, {
          actionCode: "UPDATE_PRODUCTION_ORDER_STAGE",
          entityType: "production_order",
          entityId: updated.id,
          summaryAr: `نقل أمر الإنتاج (${updated.order_number}) إلى مرحلة ${parsed.stageCode}`,
          summaryFr: `Transfert ordre (${updated.order_number}) vers ${parsed.stageCode}`,
        });
        return NextResponse.json({ status: "COMMITTED", result: updated });
      }

      case "UPSERT_COLOR": {
        const parsed = ColorUpsertSchema.parse(payload);
        const rowPayload = {
          organization_id: orgId,
          code: parsed.code.toUpperCase(),
          name_ar: parsed.nameAr,
          name_fr: parsed.nameFr,
          hex_code: parsed.hexCode.toUpperCase(),
          is_active: parsed.isActive,
          sort_order: parsed.sortOrder,
          updated_at: new Date().toISOString(),
        };
        const { data: saved, error } = parsed.id && UUID_RE.test(parsed.id)
          ? await admin.from("atelier_colors").update(rowPayload).eq("id", parsed.id).eq("organization_id", orgId).select("*").single()
          : await admin.from("atelier_colors").insert(rowPayload).select("*").single();
        if (error || !saved) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to save color" } }, { status: 409 });
        }
        await writeAuditLog(admin, user, { actionCode: "UPSERT_COLOR", entityType: "atelier_color", entityId: saved.id, summaryAr: `حفظ اللون (${saved.code})`, summaryFr: `Enregistrement couleur (${saved.code})` });
        return NextResponse.json({ status: "COMMITTED", result: saved }, { status: 201 });
      }

      case "DELETE_COLOR": {
        const parsed = EntityIdSchema.parse(payload);
        const { error } = await admin.from("atelier_colors").delete().eq("id", parsed.id).eq("organization_id", orgId);
        if (error) return NextResponse.json({ ok: false, error: { code: "DB_ERROR", message: "Unable to delete color" } }, { status: 500 });
        await writeAuditLog(admin, user, { actionCode: "DELETE_COLOR", entityType: "atelier_color", entityId: parsed.id, summaryAr: "حذف لون من المكتبة", summaryFr: "Suppression d'une couleur" });
        return NextResponse.json({ status: "COMMITTED" });
      }

      case "UPSERT_SIZE": {
        const parsed = SizeUpsertSchema.parse(payload);
        const rowPayload = {
          organization_id: orgId,
          scale_name: parsed.scaleName.toUpperCase(),
          code: parsed.code.toUpperCase(),
          label_ar: parsed.labelAr,
          label_fr: parsed.labelFr,
          sort_order: parsed.sortOrder,
          is_active: parsed.isActive,
          updated_at: new Date().toISOString(),
        };
        const { data: saved, error } = parsed.id && UUID_RE.test(parsed.id)
          ? await admin.from("atelier_sizes").update(rowPayload).eq("id", parsed.id).eq("organization_id", orgId).select("*").single()
          : await admin.from("atelier_sizes").insert(rowPayload).select("*").single();
        if (error || !saved) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to save size" } }, { status: 409 });
        }
        await writeAuditLog(admin, user, { actionCode: "UPSERT_SIZE", entityType: "atelier_size", entityId: saved.id, summaryAr: `حفظ المقاس (${saved.code})`, summaryFr: `Enregistrement taille (${saved.code})` });
        return NextResponse.json({ status: "COMMITTED", result: saved }, { status: 201 });
      }

      case "DELETE_SIZE": {
        const parsed = EntityIdSchema.parse(payload);
        const { error } = await admin.from("atelier_sizes").delete().eq("id", parsed.id).eq("organization_id", orgId);
        if (error) return NextResponse.json({ ok: false, error: { code: "DB_ERROR", message: "Unable to delete size" } }, { status: 500 });
        await writeAuditLog(admin, user, { actionCode: "DELETE_SIZE", entityType: "atelier_size", entityId: parsed.id, summaryAr: "حذف مقاس", summaryFr: "Suppression d'une taille" });
        return NextResponse.json({ status: "COMMITTED" });
      }

      case "UPSERT_UNIT": {
        const parsed = UnitUpsertSchema.parse(payload);
        const rowPayload = {
          organization_id: orgId,
          code: parsed.code.toLowerCase(),
          name_ar: parsed.nameAr,
          name_fr: parsed.nameFr,
          precision: parsed.precision,
          is_active: parsed.isActive,
          updated_at: new Date().toISOString(),
        };
        const { data: saved, error } = parsed.id && UUID_RE.test(parsed.id)
          ? await admin.from("atelier_units").update(rowPayload).eq("id", parsed.id).eq("organization_id", orgId).select("*").single()
          : await admin.from("atelier_units").insert(rowPayload).select("*").single();
        if (error || !saved) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to save unit" } }, { status: 409 });
        }
        await writeAuditLog(admin, user, { actionCode: "UPSERT_UNIT", entityType: "atelier_unit", entityId: saved.id, summaryAr: `حفظ وحدة قياس (${saved.code})`, summaryFr: `Enregistrement unité (${saved.code})` });
        return NextResponse.json({ status: "COMMITTED", result: saved }, { status: 201 });
      }

      case "DELETE_UNIT": {
        const parsed = EntityIdSchema.parse(payload);
        const { error } = await admin.from("atelier_units").delete().eq("id", parsed.id).eq("organization_id", orgId);
        if (error) return NextResponse.json({ ok: false, error: { code: "DB_ERROR", message: "Unable to delete unit" } }, { status: 500 });
        await writeAuditLog(admin, user, { actionCode: "DELETE_UNIT", entityType: "atelier_unit", entityId: parsed.id, summaryAr: "حذف وحدة قياس", summaryFr: "Suppression d'une unité" });
        return NextResponse.json({ status: "COMMITTED" });
      }

      case "UPSERT_CATEGORY": {
        const parsed = CategoryUpsertSchema.parse(payload);
        const rowPayload = {
          organization_id: orgId,
          code: parsed.code.toUpperCase(),
          domain: parsed.domain,
          name_ar: parsed.nameAr,
          name_fr: parsed.nameFr,
        };
        const { data: saved, error } = parsed.id && UUID_RE.test(parsed.id)
          ? await admin.from("categories").update(rowPayload).eq("id", parsed.id).eq("organization_id", orgId).select("*").single()
          : await admin.from("categories").insert(rowPayload).select("*").single();
        if (error || !saved) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to save category" } }, { status: 409 });
        }
        await writeAuditLog(admin, user, { actionCode: "UPSERT_CATEGORY", entityType: "category", entityId: saved.id, summaryAr: `حفظ فئة (${saved.code})`, summaryFr: `Enregistrement catégorie (${saved.code})` });
        return NextResponse.json({ status: "COMMITTED", result: saved }, { status: 201 });
      }

      case "DELETE_CATEGORY": {
        const parsed = EntityIdSchema.parse(payload);
        const { error } = await admin.from("categories").delete().eq("id", parsed.id).eq("organization_id", orgId);
        if (error) return NextResponse.json({ ok: false, error: { code: "CATEGORY_IN_USE", message: "Category could not be deleted (it may be referenced by existing records)" } }, { status: 409 });
        await writeAuditLog(admin, user, { actionCode: "DELETE_CATEGORY", entityType: "category", entityId: parsed.id, summaryAr: "حذف فئة", summaryFr: "Suppression d'une catégorie" });
        return NextResponse.json({ status: "COMMITTED" });
      }

      case "UPSERT_PRODUCTION_STAGE": {
        const parsed = ProductionStageUpsertSchema.parse(payload);
        const rowPayload = {
          organization_id: orgId,
          code: parsed.code.toUpperCase(),
          name_ar: parsed.nameAr,
          name_fr: parsed.nameFr,
          sort_order: parsed.sortOrder,
          color_hex: parsed.colorHex.toUpperCase(),
          is_qc_gate: parsed.isQcGate,
          is_active: parsed.isActive,
          updated_at: new Date().toISOString(),
        };
        const { data: saved, error } = parsed.id && UUID_RE.test(parsed.id)
          ? await admin.from("production_stages").update(rowPayload).eq("id", parsed.id).eq("organization_id", orgId).select("*").single()
          : await admin.from("production_stages").insert(rowPayload).select("*").single();
        if (error || !saved) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to save production stage" } }, { status: 409 });
        }
        await writeAuditLog(admin, user, { actionCode: "UPSERT_PRODUCTION_STAGE", entityType: "production_stage", entityId: saved.id, summaryAr: `حفظ مرحلة إنتاج (${saved.code})`, summaryFr: `Enregistrement étape (${saved.code})` });
        return NextResponse.json({ status: "COMMITTED", result: saved }, { status: 201 });
      }

      case "DELETE_PRODUCTION_STAGE": {
        const parsed = EntityIdSchema.parse(payload);
        const { error } = await admin.from("production_stages").delete().eq("id", parsed.id).eq("organization_id", orgId);
        if (error) return NextResponse.json({ ok: false, error: { code: "DB_ERROR", message: "Unable to delete production stage" } }, { status: 500 });
        await writeAuditLog(admin, user, { actionCode: "DELETE_PRODUCTION_STAGE", entityType: "production_stage", entityId: parsed.id, summaryAr: "حذف مرحلة إنتاج", summaryFr: "Suppression d'une étape" });
        return NextResponse.json({ status: "COMMITTED" });
      }

      case "UPSERT_WAREHOUSE": {
        const parsed = WarehouseUpsertSchema.parse(payload);
        if (parsed.isDefault) {
          await admin.from("warehouses").update({ is_default: false }).eq("organization_id", orgId);
        }
        const rowPayload = {
          organization_id: orgId,
          code: parsed.code.toUpperCase(),
          name_ar: parsed.nameAr,
          name_fr: parsed.nameFr,
          location_address: parsed.locationAddress ?? null,
          is_default: parsed.isDefault,
        };
        const { data: saved, error } = parsed.id && UUID_RE.test(parsed.id)
          ? await admin.from("warehouses").update(rowPayload).eq("id", parsed.id).eq("organization_id", orgId).select("*").single()
          : await admin.from("warehouses").insert(rowPayload).select("*").single();
        if (error || !saved) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to save warehouse" } }, { status: 409 });
        }
        await writeAuditLog(admin, user, { actionCode: "UPSERT_WAREHOUSE", entityType: "warehouse", entityId: saved.id, summaryAr: `حفظ مخزن (${saved.code})`, summaryFr: `Enregistrement entrepôt (${saved.code})` });
        return NextResponse.json({ status: "COMMITTED", result: saved }, { status: 201 });
      }

      case "DELETE_WAREHOUSE": {
        const parsed = EntityIdSchema.parse(payload);
        const { error } = await admin.from("warehouses").delete().eq("id", parsed.id).eq("organization_id", orgId);
        if (error) return NextResponse.json({ ok: false, error: { code: "WAREHOUSE_IN_USE", message: "Warehouse could not be deleted" } }, { status: 409 });
        await writeAuditLog(admin, user, { actionCode: "DELETE_WAREHOUSE", entityType: "warehouse", entityId: parsed.id, summaryAr: "حذف مخزن", summaryFr: "Suppression d'un entrepôt" });
        return NextResponse.json({ status: "COMMITTED" });
      }

      case "UPSERT_FABRIC_ROLL": {
        const parsed = FabricRollUpsertSchema.parse(payload);
        const { data: matRow } = await admin
          .from("materials")
          .select("id")
          .eq("id", parsed.materialId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!matRow) {
          return NextResponse.json({ ok: false, error: { code: "MATERIAL_NOT_FOUND", message: "Material not found in organization" } }, { status: 404 });
        }
        const remainingLength = parsed.remainingLengthM ?? parsed.initialLengthM;
        if (parsed.reservedLengthM > remainingLength) {
          return NextResponse.json(
            { ok: false, error: { code: "INVALID_ROLL_RESERVATION", message: "Reserved length cannot exceed remaining roll length" } },
            { status: 422 }
          );
        }
        const safeWarehouseId = await resolveVerifiedWarehouseId(admin, orgId, parsed.warehouseId);
        const rowPayload = {
          organization_id: orgId,
          material_id: parsed.materialId,
          warehouse_id: safeWarehouseId,
          purchase_id: parsed.purchaseId ?? null,
          roll_code: parsed.rollCode.toUpperCase(),
          dye_lot: parsed.dyeLot.trim().toUpperCase(),
          shade_group: parsed.shadeGroup.trim().toUpperCase(),
          fabric_width_cm: parsed.fabricWidthCm ?? null,
          initial_length_m: roundQty(parsed.initialLengthM),
          remaining_length_m: roundQty(remainingLength),
          reserved_length_m: roundQty(parsed.reservedLengthM),
          unit_cost: roundMoney(parsed.unitCost),
          status: remainingLength <= 0 ? "EXHAUSTED" : parsed.status,
          notes: parsed.notes ?? null,
          updated_at: new Date().toISOString(),
        };
        const { data: saved, error } = parsed.id
          ? await admin.from("fabric_rolls").update(rowPayload).eq("id", parsed.id).eq("organization_id", orgId).select("*").single()
          : await admin.from("fabric_rolls").insert(rowPayload).select("*").single();
        if (error || !saved) {
          const status = isMissingRelationError(error) ? 503 : 409;
          return NextResponse.json(
            { ok: false, error: { code: isMissingRelationError(error) ? "MIGRATION_REQUIRED" : "SAVE_FAILED", message: "Unable to save fabric roll" } },
            { status }
          );
        }
        await writeAuditLog(admin, user, {
          actionCode: "UPSERT_FABRIC_ROLL",
          entityType: "fabric_roll",
          entityId: saved.id,
          summaryAr: `حفظ ثوب قماش ${saved.roll_code} (حوض ${saved.dye_lot} / ${saved.shade_group})`,
          summaryFr: `Rouleau ${saved.roll_code} (lot ${saved.dye_lot} / ${saved.shade_group})`,
        });
        return NextResponse.json({ status: "COMMITTED", result: saved }, { status: 201 });
      }

      case "RECORD_FABRIC_REMNANT": {
        const parsed = FabricRemnantCreateSchema.parse(payload);
        const { data: matRow } = await admin
          .from("materials")
          .select("id")
          .eq("id", parsed.materialId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!matRow) {
          return NextResponse.json({ ok: false, error: { code: "MATERIAL_NOT_FOUND", message: "Material not found in organization" } }, { status: 404 });
        }
        const safeWarehouseId = await resolveVerifiedWarehouseId(admin, orgId, parsed.warehouseId);
        const remnantCode = (parsed.remnantCode || makeDocCode("REM")).toUpperCase();
        const rowPayload = {
          organization_id: orgId,
          material_id: parsed.materialId,
          source_roll_id: parsed.sourceRollId ?? null,
          source_order_id: parsed.sourceOrderId ?? null,
          warehouse_id: safeWarehouseId,
          remnant_code: remnantCode,
          dye_lot: parsed.dyeLot.trim().toUpperCase(),
          shade_group: parsed.shadeGroup.trim().toUpperCase(),
          clear_length_m: roundQty(parsed.clearLengthM),
          clear_width_cm: roundQty(parsed.clearWidthCm),
          reserved_for_order_id: parsed.reservedForOrderId ?? null,
          status: parsed.status,
          notes: parsed.notes ?? null,
        };
        const { data: saved, error } = parsed.id
          ? await admin.from("fabric_remnants").update(rowPayload).eq("id", parsed.id).eq("organization_id", orgId).select("*").single()
          : await admin.from("fabric_remnants").insert(rowPayload).select("*").single();
        if (error || !saved) {
          const status = isMissingRelationError(error) ? 503 : 409;
          return NextResponse.json(
            { ok: false, error: { code: isMissingRelationError(error) ? "MIGRATION_REQUIRED" : "SAVE_FAILED", message: "Unable to record fabric remnant" } },
            { status }
          );
        }
        await writeAuditLog(admin, user, {
          actionCode: "RECORD_FABRIC_REMNANT",
          entityType: "fabric_remnant",
          entityId: saved.id,
          summaryAr: `تسجيل بقية قماش ${saved.remnant_code} (${saved.clear_length_m} م × ${saved.clear_width_cm} سم)`,
          summaryFr: `Chute enregistrée ${saved.remnant_code} (${saved.clear_length_m}m × ${saved.clear_width_cm}cm)`,
        });
        return NextResponse.json({ status: "COMMITTED", result: saved }, { status: 201 });
      }

      case "CREATE_CUTTING_PLAN": {
        const parsed = CuttingPlanCreateSchema.parse(payload);
        const { data: poRow } = await admin
          .from("production_orders")
          .select("id, order_number")
          .eq("id", parsed.productionOrderId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!poRow) {
          return NextResponse.json({ ok: false, error: { code: "ORDER_NOT_FOUND", message: "Production order not found" } }, { status: 404 });
        }

        const rollIds = Array.from(new Set(parsed.lays.map((l) => l.rollId)));
        const { data: rollRows, error: rollErr } = await admin
          .from("fabric_rolls")
          .select("id, roll_code, dye_lot, shade_group, remaining_length_m, reserved_length_m, status")
          .eq("organization_id", orgId)
          .in("id", rollIds);
        if (rollErr) {
          const status = isMissingRelationError(rollErr) ? 503 : 500;
          return NextResponse.json(
            { ok: false, error: { code: isMissingRelationError(rollErr) ? "MIGRATION_REQUIRED" : "DB_ERROR", message: "Unable to verify fabric rolls" } },
            { status }
          );
        }
        const rollMap = new Map((rollRows || []).map((r) => [r.id, r]));
        if (rollMap.size !== rollIds.length) {
          return NextResponse.json({ ok: false, error: { code: "ROLL_NOT_FOUND", message: "One or more fabric rolls were not found" } }, { status: 404 });
        }

        // Strict Shade Group 555 enforcement across all lays
        const shadeCheck = checkShadeGroupConsistency(
          parsed.lays.map((l) => {
            const rr = rollMap.get(l.rollId)!;
            return { shadeGroup: rr.shade_group, dyeLot: rr.dye_lot };
          })
        );
        const isOwner = user.accountType === "OWNER" || user.roleCode === "OWNER_ADMIN";
        if (!shadeCheck.consistent) {
          const allowOverride = isOwner && parsed.overrideShadeMismatch && Boolean(parsed.overrideReason?.trim());
          if (!allowOverride) {
            return NextResponse.json(
              {
                ok: false,
                error: {
                  code: "SHADE_GROUP_MISMATCH",
                  message: "Rolls in the same cutting plan must share the same shade group (Owner override requires reason)",
                },
              },
              { status: 422 }
            );
          }
        }

        // Check lay ply validity & roll remaining length
        const usedByRoll = new Map<string, number>();
        for (const l of parsed.lays) {
          if (l.plyTo < l.plyFrom) {
            return NextResponse.json({ ok: false, error: { code: "INVALID_PLY_RANGE", message: "plyTo must be >= plyFrom" } }, { status: 422 });
          }
          usedByRoll.set(l.rollId, (usedByRoll.get(l.rollId) || 0) + l.lengthUsedM);
        }
        for (const [rid, used] of Array.from(usedByRoll.entries())) {
          const rr = rollMap.get(rid)!;
          if (used > Number(rr.remaining_length_m)) {
            return NextResponse.json(
              { ok: false, error: { code: "INSUFFICIENT_ROLL_LENGTH", message: "Roll length insufficient for requested lay" } },
              { status: 422 }
            );
          }
        }

        const { plannedPieces } = calcCuttingPlannedPieces(parsed.sizeRatio, parsed.totalPlies);
        if (plannedPieces <= 0) {
          return NextResponse.json({ ok: false, error: { code: "INVALID_SIZE_RATIO", message: "At least one size ratio must be positive" } }, { status: 422 });
        }

        const planCode = (parsed.planCode || makeDocCode("CUT")).toUpperCase();
        const { data: plan, error: planErr } = await admin
          .from("cutting_plans")
          .insert({
            organization_id: orgId,
            production_order_id: parsed.productionOrderId,
            plan_code: planCode,
            marker_length_m: roundQty(parsed.markerLengthM),
            fabric_width_cm: roundQty(parsed.fabricWidthCm),
            size_ratio_json: parsed.sizeRatio as Json,
            total_plies: parsed.totalPlies,
            planned_pieces: plannedPieces,
            end_bit_loss_m: roundQty(parsed.endBitLossM),
            status: "CUT",
            cut_by: user.fullName,
            cut_at: new Date().toISOString(),
            notes: parsed.notes ?? null,
          })
          .select("*")
          .single();
        if (planErr || !plan) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to create cutting plan" } }, { status: 409 });
        }

        const layInserts = parsed.lays.map((l) => {
          const rr = rollMap.get(l.rollId)!;
          return {
            organization_id: orgId,
            cutting_plan_id: plan.id,
            roll_id: l.rollId,
            ply_from: l.plyFrom,
            ply_to: l.plyTo,
            length_used_m: roundQty(l.lengthUsedM),
            shade_group_snapshot: rr.shade_group,
            dye_lot_snapshot: rr.dye_lot,
          };
        });
        await admin.from("cutting_plan_lays").insert(layInserts);

        // Deduct used length from each roll and clamp reserved length safely
        for (const [rid, used] of Array.from(usedByRoll.entries())) {
          const rr = rollMap.get(rid)!;
          const nextRem = Math.max(0, roundQty(Number(rr.remaining_length_m) - used));
          const nextRes = Math.min(nextRem, Number(rr.reserved_length_m || 0));
          await admin
            .from("fabric_rolls")
            .update({
              remaining_length_m: nextRem,
              reserved_length_m: nextRes,
              status: nextRem <= 0 ? "EXHAUSTED" : "IN_USE",
              updated_at: new Date().toISOString(),
            })
            .eq("id", rid)
            .eq("organization_id", orgId);
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_CUTTING_PLAN",
          entityType: "cutting_plan",
          entityId: plan.id,
          summaryAr: shadeCheck.consistent
            ? `إنشاء خطة قص ${plan.plan_code} (${plannedPieces} قطعة)`
            : `خطة قص ${plan.plan_code} مع تجاوز تدرّج لوني (موافقة المالك: ${parsed.overrideReason})`,
          summaryFr: shadeCheck.consistent
            ? `Plan de coupe ${plan.plan_code} (${plannedPieces} pcs)`
            : `Plan de coupe ${plan.plan_code} avec dérogation nuance (${parsed.overrideReason})`,
          metadata: { shadeGroups: shadeCheck.shadeGroups, override: !shadeCheck.consistent, overrideReason: parsed.overrideReason ?? null } as Json,
        });

        return NextResponse.json({ status: "COMMITTED", result: { plan, lays: layInserts, shadeCheck } }, { status: 201 });
      }

      case "GENERATE_BUNDLES_FROM_CUT": {
        const parsed = GenerateBundlesFromCutSchema.parse(payload);
        // Replay protection via idempotency_key
        const { data: existingBundles } = await admin
          .from("production_bundles")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", `${parsed.idempotencyKey}:1`);
        if (existingBundles && existingBundles.length > 0) {
          const { data: allReplay } = await admin
            .from("production_bundles")
            .select("*")
            .eq("organization_id", orgId)
            .eq("cutting_plan_id", parsed.cuttingPlanId);
          return NextResponse.json({ status: "IDEMPOTENT_REPLAY", result: allReplay || existingBundles });
        }

        const { data: plan } = await admin
          .from("cutting_plans")
          .select("*")
          .eq("id", parsed.cuttingPlanId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!plan) {
          return NextResponse.json({ ok: false, error: { code: "CUTTING_PLAN_NOT_FOUND", message: "Cutting plan not found" } }, { status: 404 });
        }
        const { data: poRow } = await admin
          .from("production_orders")
          .select("id, order_number, color_label, current_stage_code")
          .eq("id", plan.production_order_id)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!poRow) {
          return NextResponse.json({ ok: false, error: { code: "ORDER_NOT_FOUND", message: "Production order not found" } }, { status: 404 });
        }

        const { data: firstLay } = await admin
          .from("cutting_plan_lays")
          .select("roll_id, ply_from, ply_to, dye_lot_snapshot, shade_group_snapshot")
          .eq("cutting_plan_id", plan.id)
          .eq("organization_id", orgId)
          .order("ply_from", { ascending: true })
          .limit(1)
          .maybeSingle();

        const ratioObj = (plan.size_ratio_json || {}) as Record<string, number>;
        const { perSize } = calcCuttingPlannedPieces(ratioObj, plan.total_plies);
        const rowsToInsert: Array<Record<string, unknown>> = [];
        let seq = 1;
        for (const [size, pcs] of Object.entries(perSize)) {
          const splits = computeBundleSplits(poRow.order_number, size, pcs, parsed.bundleSize, seq);
          for (const sp of splits) {
            rowsToInsert.push({
              organization_id: orgId,
              production_order_id: poRow.id,
              cutting_plan_id: plan.id,
              roll_id: parsed.rollId ?? firstLay?.roll_id ?? null,
              bundle_code: sp.bundleCode,
              qr_token: `B-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
              color: poRow.color_label,
              size: sp.size,
              dye_lot: firstLay?.dye_lot_snapshot ?? null,
              shade_group: firstLay?.shade_group_snapshot ?? null,
              ply_range: parsed.plyRange || (firstLay ? `${firstLay.ply_from}-${firstLay.ply_to}` : `1-${plan.total_plies}`),
              part_count_per_piece: parsed.partCountPerPiece,
              qty_pieces: sp.qtyPieces,
              current_stage_code: poRow.current_stage_code || "CUTTING",
              status: "BUNDLED_PENDING_QC",
              idempotency_key: `${parsed.idempotencyKey}:${seq}`,
            });
            seq += 1;
          }
        }
        if (rowsToInsert.length === 0) {
          return NextResponse.json({ ok: false, error: { code: "NO_BUNDLES_TO_CREATE", message: "Cutting plan has zero pieces" } }, { status: 422 });
        }
        const { data: created, error: bErr } = await admin
          .from("production_bundles")
          .insert(rowsToInsert as any)
          .select("*");
        if (bErr || !created) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to generate bundles" } }, { status: 409 });
        }
        await admin
          .from("cutting_plans")
          .update({ status: "RELEASED", actual_pieces: rowsToInsert.reduce((s, r) => s + Number(r.qty_pieces || 0), 0) })
          .eq("id", plan.id)
          .eq("organization_id", orgId);

        await writeAuditLog(admin, user, {
          actionCode: "GENERATE_BUNDLES_FROM_CUT",
          entityType: "cutting_plan",
          entityId: plan.id,
          summaryAr: `توليد ${created.length} حزمة (QR) من خطة القص ${plan.plan_code}`,
          summaryFr: `Génération de ${created.length} paquets QR depuis ${plan.plan_code}`,
        });
        return NextResponse.json({ status: "COMMITTED", result: created }, { status: 201 });
      }

      case "RELEASE_OR_HOLD_BUNDLE": {
        const parsed = BundleReleaseOrHoldSchema.parse(payload);
        const updateData: Record<string, unknown> = {
          status: parsed.decision,
          hold_reason: parsed.decision === "RELEASED" ? null : (parsed.holdReason || null),
          updated_at: new Date().toISOString(),
        };
        if (parsed.decision === "RELEASED") {
          updateData.qc_released_at = new Date().toISOString();
          updateData.qc_released_by = user.fullName;
        }
        const { data: updated, error } = await admin
          .from("production_bundles")
          .update(updateData as any)
          .eq("id", parsed.bundleId)
          .eq("organization_id", orgId)
          .select("*")
          .single();
        if (error || !updated) {
          return NextResponse.json({ ok: false, error: { code: "BUNDLE_NOT_FOUND", message: "Bundle not found" } }, { status: 404 });
        }
        await writeAuditLog(admin, user, {
          actionCode: "RELEASE_OR_HOLD_BUNDLE",
          entityType: "production_bundle",
          entityId: updated.id,
          summaryAr: `تحديث حالة الحزمة ${updated.bundle_code} إلى ${parsed.decision}`,
          summaryFr: `Paquet ${updated.bundle_code} passé à ${parsed.decision}`,
        });
        return NextResponse.json({ status: "COMMITTED", result: updated });
      }

      case "CREATE_RECUT_BUNDLE": {
        const parsed = RecutBundleCreateSchema.parse(payload);
        const { data: replay } = await admin
          .from("production_bundles")
          .select("*")
          .eq("organization_id", orgId)
          .eq("idempotency_key", parsed.idempotencyKey)
          .maybeSingle();
        if (replay) {
          return NextResponse.json({ status: "IDEMPOTENT_REPLAY", result: replay });
        }
        const { data: orig } = await admin
          .from("production_bundles")
          .select("*")
          .eq("id", parsed.recutOfBundleId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!orig) {
          return NextResponse.json({ ok: false, error: { code: "BUNDLE_NOT_FOUND", message: "Original bundle not found" } }, { status: 404 });
        }
        const { data: roll } = await admin
          .from("fabric_rolls")
          .select("*")
          .eq("id", parsed.rollId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!roll) {
          return NextResponse.json({ ok: false, error: { code: "ROLL_NOT_FOUND", message: "Fabric roll not found" } }, { status: 404 });
        }

        // Strict Shade Group 555 check on recut!
        const check = checkShadeGroupConsistency(
          [{ shadeGroup: roll.shade_group, dyeLot: roll.dye_lot }],
          orig.shade_group || undefined
        );
        const isOwner = user.accountType === "OWNER" || user.roleCode === "OWNER_ADMIN";
        if (!check.consistent) {
          const allowOverride = isOwner && parsed.overrideShadeMismatch && Boolean(parsed.overrideReason?.trim());
          if (!allowOverride) {
            return NextResponse.json(
              {
                ok: false,
                error: {
                  code: "SHADE_GROUP_MISMATCH",
                  message: "Recut roll shade group does not match original bundle (Owner override requires reason)",
                },
              },
              { status: 422 }
            );
          }
        }

        const recutCode = `${orig.bundle_code}-RC${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        const { data: created, error } = await admin
          .from("production_bundles")
          .insert({
            organization_id: orgId,
            production_order_id: orig.production_order_id,
            cutting_plan_id: orig.cutting_plan_id,
            roll_id: roll.id,
            bundle_code: recutCode,
            qr_token: `RC-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
            color: orig.color,
            size: orig.size,
            dye_lot: roll.dye_lot,
            shade_group: roll.shade_group,
            ply_range: "RECUT",
            part_count_per_piece: orig.part_count_per_piece,
            qty_pieces: parsed.qtyPieces,
            recut_of_bundle_id: orig.id,
            current_stage_code: "CUTTING",
            status: "BUNDLED_PENDING_QC",
            hold_reason: parsed.reason,
            idempotency_key: parsed.idempotencyKey,
          })
          .select("*")
          .single();
        if (error || !created) {
          return NextResponse.json({ ok: false, error: { code: "SAVE_FAILED", message: "Unable to create recut bundle" } }, { status: 409 });
        }
        await writeAuditLog(admin, user, {
          actionCode: "CREATE_RECUT_BUNDLE",
          entityType: "production_bundle",
          entityId: created.id,
          summaryAr: `إعادة قص حزمة ${created.bundle_code} بدلاً من ${orig.bundle_code}`,
          summaryFr: `Recoupe paquet ${created.bundle_code} (source ${orig.bundle_code})`,
          metadata: { override: !check.consistent, overrideReason: parsed.overrideReason ?? null, reason: parsed.reason } as Json,
        });
        return NextResponse.json({ status: "COMMITTED", result: created }, { status: 201 });
      }

      default:
        return NextResponse.json(
          { ok: false, error: { code: "UNSUPPORTED_ACTION", message: "Action not implemented" } },
          { status: 400 }
        );
    }
  } catch (err: unknown) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid request payload" } },
        { status: 422 }
      );
    }
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Operation could not be completed" } },
      { status: 500 }
    );
  }
}
