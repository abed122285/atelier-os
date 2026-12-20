import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { requirePermission } from "@/lib/auth";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { evaluateAnyUserPermission, evaluateUserPermission, PermissionCode, AtelierSessionUser } from "@/lib/rbac";
import { enforceRateLimit } from "@/lib/rateLimit";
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
  ModelCreateSchema,
  ProductionOrderCreateSchema,
  ProductionCompletionSchema,
  SaleCheckoutSchema,
  PaymentCreateSchema,
  CustomerCreateSchema,
  CustomerUpdateSchema,
  ExpenseCreateSchema,
  WorkshopSettingsUpdateSchema,
} from "@/lib/validators";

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
  UPDATE_WORKSHOP_SETTINGS: "settings.manage",
};

type AdminClient = ReturnType<typeof createSupabaseServiceRoleClient>;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function makeDocCode(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${new Date().getFullYear()}-${stamp}${rand}`;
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
    const invoices = canViewInvoices || canViewSales
      ? (await admin.from("invoices").select("*, invoice_items(*)").eq("organization_id", orgId).order("created_at", { ascending: false })).data || []
      : [];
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

    return NextResponse.json({
      ok: true,
      system: "ATELIER OS — Maison AFAF EL ASSLI",
      version: "2.0.0",
      currentAlgiersDate: getAlgiersCurrentDateIso(),
      data: {
        settings,
        categories,
        suppliers,
        materials,
        materialMovements,
        purchases,
        models,
        productionOrders,
        finishedProducts,
        finishedMovements,
        customers,
        sales,
        invoices,
        payments,
        refunds,
        expenses,
        cashMovements,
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
    const body = await request.json();
    // Never trust client-supplied role or permission fields from the request body.
    const { action, payload } = body || {};
    const requiredPerm = ACTION_REQUIRED_PERMISSION[String(action)];

    if (!requiredPerm) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_ACTION", message: "Unsupported action requested" } },
        { status: 400 }
      );
    }

    const auth = await requirePermission(request, requiredPerm);
    if (!auth.ok) {
      return auth.response;
    }

    const user = auth.user;
    const orgId = user.organizationId;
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
          resolveDefaultWarehouseId(admin, orgId),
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
            ...(parsed.color !== undefined ? { color: parsed.color } : {}),
            ...(parsed.minStockThreshold !== undefined
              ? { min_stock_threshold: roundQty(parsed.minStockThreshold) }
              : {}),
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
        await admin.from("material_stock_movements").insert({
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
        });

        await writeAuditLog(admin, user, {
          actionCode: "ADJUST_MATERIAL_STOCK",
          entityType: "material",
          entityId: mat.id,
          summaryAr: `تعديل مخزون (${mat.sku}): ${parsed.direction === "IN" ? "+" : "-"}${qty}`,
          summaryFr: `Ajustement stock (${mat.sku}): ${parsed.direction === "IN" ? "+" : "-"}${qty}`,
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

        const { data: sup } = await admin
          .from("suppliers")
          .select("*")
          .eq("id", parsed.supplierId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!sup) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Supplier not found" } },
            { status: 404 }
          );
        }

        const subtotal = roundMoney(
          parsed.items.reduce((acc, it) => acc + Math.max(0, it.orderedQty * it.unitPrice - (it.discountAmount || 0)), 0)
        );
        const totalAmount = roundMoney(Math.max(0, subtotal + (parsed.shippingCost || 0) - (parsed.discountAmount || 0)));
        const paidAmount = roundMoney(Math.min(totalAmount, parsed.paidAmount || 0));
        const remainingAmount = roundMoney(Math.max(0, totalAmount - paidAmount));
        const paymentStatus = paidAmount >= totalAmount ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";
        const purchaseDate = parsed.purchaseDate || getAlgiersCurrentDateIso();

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
            receipt_status: parsed.receiveImmediately ? "RECEIVED" : "PENDING",
            received_at: parsed.receiveImmediately ? new Date().toISOString() : null,
            notes: parsed.notes ?? null,
          })
          .select("*")
          .single();

        if (purErr || !purchase) {
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to create purchase order" } },
            { status: 409 }
          );
        }

        for (const item of parsed.items) {
          const lineTotal = roundMoney(Math.max(0, item.orderedQty * item.unitPrice - (item.discountAmount || 0)));
          await admin.from("purchase_items").insert({
            purchase_id: purchase.id,
            material_id: item.materialId,
            ordered_qty: roundQty(item.orderedQty),
            received_qty: parsed.receiveImmediately ? roundQty(item.orderedQty) : 0,
            unit_price: roundMoney(item.unitPrice),
            discount_amount: roundMoney(item.discountAmount || 0),
            line_total: lineTotal,
          });

          if (parsed.receiveImmediately) {
            const { data: mat } = await admin
              .from("materials")
              .select("*")
              .eq("id", item.materialId)
              .eq("organization_id", orgId)
              .maybeSingle();
            if (mat) {
              const curQty = Number(mat.on_hand_qty ?? 0);
              const curAvg = Number(mat.average_cost ?? 0);
              const curRes = Number(mat.reserved_qty ?? 0);
              const nextAvg = calculateMovingWeightedAverageCost(curQty, curAvg, item.orderedQty, item.unitPrice);
              const nextOnHand = roundQty(curQty + item.orderedQty);
              const nextAvail = roundQty(Math.max(0, nextOnHand - curRes));

              await admin
                .from("materials")
                .update({
                  on_hand_qty: nextOnHand,
                  available_qty: nextAvail,
                  average_cost: nextAvg,
                  last_purchase_cost: roundMoney(item.unitPrice),
                  updated_at: new Date().toISOString(),
                })
                .eq("id", mat.id)
                .eq("organization_id", orgId);

              await admin.from("material_stock_movements").insert({
                organization_id: orgId,
                material_id: mat.id,
                idempotency_key: `po-rec-${purchase.id}-${mat.id}`,
                movement_type: "PURCHASE_RECEIPT",
                direction: "IN",
                quantity: roundQty(item.orderedQty),
                unit_cost: roundMoney(item.unitPrice),
                total_cost: lineTotal,
                balance_after_on_hand: nextOnHand,
                balance_after_available: nextAvail,
                reference_type: "PURCHASE",
                reference_id: purchase.id,
                reason: `Purchase receipt ${purchase.purchase_number}`,
                performed_by: user.id,
              });
            }
          }
        }

        if (paidAmount > 0) {
          const { data: sp } = await admin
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

          await admin.from("cash_movements").insert({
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
        }

        await admin
          .from("suppliers")
          .update({
            total_purchases: roundMoney(Number(sup.total_purchases ?? 0) + totalAmount),
            total_paid: roundMoney(Number(sup.total_paid ?? 0) + paidAmount),
            outstanding_balance: roundMoney(Number(sup.outstanding_balance ?? 0) + remainingAmount),
            updated_at: new Date().toISOString(),
          })
          .eq("id", sup.id)
          .eq("organization_id", orgId);

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_AND_RECEIVE_PURCHASE",
          entityType: "purchase",
          entityId: purchase.id,
          summaryAr: `تسجيل فاتورة شراء (${purchase.purchase_number}) بقيمة ${totalAmount} د.ج`,
          summaryFr: `Achat enregistré (${purchase.purchase_number}) — ${totalAmount} DZD`,
        });

        return NextResponse.json({ status: "COMMITTED", result: purchase }, { status: 201 });
      }

      case "CREATE_MODEL":
      case "CREATE_MODEL_WITH_BOM": {
        const parsed = ModelCreateSchema.parse(payload);
        const categoryId = await resolveCategoryId(admin, orgId, parsed.categoryId, "MODEL");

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
            suggested_selling_price: roundMoney(parsed.defaultSellingPrice),
            cover_image_url: parsed.primaryImageUrl ?? null,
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

        if (parsed.bomLines.length > 0) {
          const { data: bom } = await admin
            .from("bill_of_materials")
            .insert({
              organization_id: orgId,
              model_id: model.id,
              version: "1.0",
              is_active: true,
            })
            .select("*")
            .single();

          if (bom) {
            await admin.from("bill_of_material_items").insert(
              parsed.bomLines.map((line) => ({
                bom_id: bom.id,
                material_id: line.materialId,
                quantity_per_unit: roundQty(line.quantityPerUnit),
                wastage_percent: line.wastagePercent,
                notes: line.stageNote ?? null,
              }))
            );
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_MODEL",
          entityType: "model",
          entityId: model.id,
          summaryAr: `إنشاء موديل جديد (${model.code})`,
          summaryFr: `Création du modèle (${model.code})`,
        });

        return NextResponse.json({ status: "COMMITTED", result: model }, { status: 201 });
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
            current_stage_code: "CUTTING",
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

        const { data: order } = await admin
          .from("production_orders")
          .select("*")
          .eq("id", parsed.productionOrderId)
          .eq("organization_id", orgId)
          .maybeSingle();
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

        const { data: model } = await admin
          .from("models")
          .select("*")
          .eq("id", order.model_id)
          .eq("organization_id", orgId)
          .maybeSingle();

        await admin.from("quality_checks").insert({
          organization_id: orgId,
          production_order_id: order.id,
          inspected_qty: parsed.producedQty,
          accepted_qty: parsed.acceptedQty,
          rejected_qty: parsed.rejectedQty,
          inspector_name: user.fullName,
          notes: parsed.qcNotes ?? null,
        });

        const totalOrderCost = roundMoney(
          Number(order.material_cost_total ?? 0) +
            roundMoney(parsed.actualLaborCost) +
            roundMoney(parsed.overheadCost) +
            roundMoney(parsed.packagingCost)
        );
        const unitCost = parsed.acceptedQty > 0 ? roundMoney(totalOrderCost / parsed.acceptedQty) : 0;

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
            await admin
              .from("finished_products")
              .update({
                on_hand_qty: nextQty,
                available_qty: nextQty,
                unit_cost: unitCost || existingFp.unit_cost,
                updated_at: new Date().toISOString(),
              })
              .eq("id", existingFp.id)
              .eq("organization_id", orgId);
          } else {
            const sku = `${model.code}-${order.size_label}-${order.color_label.slice(0, 3).toUpperCase()}`;
            const { data: createdFp } = await admin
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
            fpId = createdFp?.id ?? null;
          }

          if (fpId) {
            await admin.from("finished_stock_movements").insert({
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
          }
        }

        const { data: updatedOrder } = await admin
          .from("production_orders")
          .update({
            status: "COMPLETED",
            current_stage_code: "COMPLETED",
            completed_qty: parsed.producedQty,
            accepted_qty: parsed.acceptedQty,
            rejected_qty: parsed.rejectedQty,
            labor_cost_total: roundMoney(parsed.actualLaborCost),
            overhead_cost_total: roundMoney(parsed.overheadCost),
            packaging_cost_total: roundMoney(parsed.packagingCost),
            total_order_cost: totalOrderCost,
            unit_production_cost: unitCost,
            completed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", order.id)
          .eq("organization_id", orgId)
          .select("*")
          .single();

        await writeAuditLog(admin, user, {
          actionCode: "COMPLETE_PRODUCTION_ORDER",
          entityType: "production_order",
          entityId: order.id,
          summaryAr: `إغلاق أمر الإنتاج (${order.order_number}) — ${parsed.acceptedQty} قطعة مقبولة`,
          summaryFr: `Clôture production (${order.order_number}) — ${parsed.acceptedQty} acceptées`,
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

        const fpIds = parsed.items.map((i) => i.finishedProductId);
        const { data: fpRows } = await admin
          .from("finished_products")
          .select("*")
          .eq("organization_id", orgId)
          .in("id", fpIds);

        const fpMap = new Map((fpRows || []).map((f) => [f.id, f]));
        let subtotal = 0;

        for (const item of parsed.items) {
          const fp = fpMap.get(item.finishedProductId);
          if (!fp || Number(fp.available_qty ?? 0) < item.quantity) {
            return NextResponse.json(
              { ok: false, error: { code: "INSUFFICIENT_STOCK", message: "Insufficient finished product stock" } },
              { status: 422 }
            );
          }
          const serverUnitPrice = Number(fp.selling_price ?? 0);
          subtotal += Math.max(0, serverUnitPrice * item.quantity - (item.lineDiscount || 0));
        }

        subtotal = roundMoney(subtotal);
        const discountAmount = roundMoney(parsed.orderDiscount || 0);
        const totalAmount = roundMoney(Math.max(0, subtotal - discountAmount));
        const paidAmount = roundMoney(Math.min(totalAmount, parsed.amountReceived || 0));
        const remainingBalance = roundMoney(Math.max(0, totalAmount - paidAmount));
        const paymentStatus = calculateInvoicePaymentStatus({
          totalAmount,
          paidAmount,
          dueDate: parsed.dueDate,
        }).status;

        const customerId = parsed.customerId && UUID_RE.test(parsed.customerId) ? parsed.customerId : null;
        const saleNumber = makeDocCode("VTE");
        const invoiceNumber = makeDocCode("FAC");
        const todayIso = getAlgiersCurrentDateIso();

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
            due_date: parsed.dueDate ?? null,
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
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to issue invoice" } },
            { status: 409 }
          );
        }

        for (const item of parsed.items) {
          const fp = fpMap.get(item.finishedProductId)!;
          const serverUnitPrice = Number(fp.selling_price ?? 0);
          const lineTotal = roundMoney(Math.max(0, serverUnitPrice * item.quantity - (item.lineDiscount || 0)));

          await admin.from("invoice_items").insert({
            invoice_id: invoice.id,
            finished_product_id: fp.id,
            snapshot_sku: fp.sku,
            snapshot_name_ar: fp.name_ar,
            snapshot_name_fr: fp.name_fr,
            snapshot_color: fp.color_label,
            snapshot_size: fp.size_label,
            quantity: item.quantity,
            unit_price: serverUnitPrice,
            discount_amount: roundMoney(item.lineDiscount || 0),
            unit_cost_snapshot: Number(fp.unit_cost ?? 0),
            line_total: lineTotal,
          });

          const nextQty = Math.max(0, Number(fp.on_hand_qty ?? 0) - item.quantity);
          await admin
            .from("finished_products")
            .update({
              on_hand_qty: nextQty,
              available_qty: nextQty,
              updated_at: new Date().toISOString(),
            })
            .eq("id", fp.id)
            .eq("organization_id", orgId)
            .gte("available_qty", item.quantity);

          await admin.from("finished_stock_movements").insert({
            organization_id: orgId,
            finished_product_id: fp.id,
            idempotency_key: `sale-fp-${sale.id}-${fp.id}`,
            movement_type: "SALE",
            direction: "OUT",
            quantity: item.quantity,
            unit_cost: Number(fp.unit_cost ?? 0),
            reference_type: "SALE",
            reference_id: sale.id,
            reason: `POS Sale ${sale.sale_number}`,
          });
        }

        if (paidAmount > 0) {
          const { data: payment } = await admin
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

          await admin.from("cash_movements").insert({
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
              .eq("organization_id", orgId);
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "CREATE_POS_SALE",
          entityType: "sale",
          entityId: sale.id,
          summaryAr: `إتمام عملية بيع (${invoice.invoice_number}) بقيمة ${totalAmount} د.ج`,
          summaryFr: `Vente POS validée (${invoice.invoice_number}) — ${totalAmount} DZD`,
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

        const { data: inv } = await admin
          .from("invoices")
          .select("*")
          .eq("id", parsed.invoiceId)
          .eq("organization_id", orgId)
          .maybeSingle();
        if (!inv) {
          return NextResponse.json(
            { ok: false, error: { code: "NOT_FOUND", message: "Invoice not found" } },
            { status: 404 }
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
          return NextResponse.json(
            { ok: false, error: { code: "CREATE_FAILED", message: "Unable to record payment" } },
            { status: 409 }
          );
        }

        const nextPaid = roundMoney(Number(inv.paid_amount ?? 0) + amount);
        const nextRemaining = roundMoney(Math.max(0, Number(inv.total_amount ?? 0) - nextPaid));
        const nextStatus = calculateInvoicePaymentStatus({
          totalAmount: Number(inv.total_amount ?? 0),
          paidAmount: nextPaid,
          dueDate: inv.due_date ?? undefined,
        }).status;

        await admin
          .from("invoices")
          .update({
            paid_amount: nextPaid,
            remaining_balance: nextRemaining,
            payment_status: nextStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", inv.id)
          .eq("organization_id", orgId);

        await admin.from("cash_movements").insert({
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

        if (inv.customer_id) {
          const { data: cust } = await admin
            .from("customers")
            .select("outstanding_balance")
            .eq("id", inv.customer_id)
            .eq("organization_id", orgId)
            .maybeSingle();
          if (cust) {
            await admin
              .from("customers")
              .update({
                outstanding_balance: roundMoney(Math.max(0, Number(cust.outstanding_balance ?? 0) - amount)),
                updated_at: new Date().toISOString(),
              })
              .eq("id", inv.customer_id)
              .eq("organization_id", orgId);
          }
        }

        await writeAuditLog(admin, user, {
          actionCode: "RECORD_PAYMENT",
          entityType: "payment",
          entityId: payment.id,
          summaryAr: `تحصيل دفعة (${payment.payment_number}) بقيمة ${amount} د.ج`,
          summaryFr: `Paiement encaissé (${payment.payment_number}) — ${amount} DZD`,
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
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id)
            .eq("organization_id", orgId)
            .select("*")
            .single();
          result = updated;
        } else {
          const { data: inserted } = await admin
            .from("workshop_settings")
            .insert({
              organization_id: orgId,
              workshop_name_ar: parsed.workshopNameAr || "دار عفاف الأصلي للأزياء الراقية",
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
