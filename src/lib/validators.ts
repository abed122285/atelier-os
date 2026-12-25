import { z } from "zod";

export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB strict server-side limit

export const PaymentMethodEnum = z.enum([
  "CASH",
  "BARIDIMOB",
  "CCP",
  "BANK_TRANSFER",
  "CIB",
  "EDAHABIA",
  "COD",
  "CUSTOM",
]);

export const PaymentStatusCalculationSchema = z.object({
  totalAmount: z.number().nonnegative(),
  paidAmount: z.number().nonnegative(),
  refundedAmount: z.number().nonnegative().default(0),
  dueDateIso: z.string().min(8).max(32),
  nowIso: z.string().optional(),
  documentStatus: z.enum(["DRAFT", "ISSUED", "CANCELLED"]).optional(),
});

export const CmpCalculationSchema = z.object({
  currentOnHandQty: z.number().nonnegative(),
  currentAvgCost: z.number().nonnegative(),
  receivedQty: z.number().positive(),
  receivedUnitCost: z.number().nonnegative(),
});

export const MaterialCreateSchema = z.object({
  sku: z.string().min(2).max(64),
  nameAr: z.string().min(2).max(160),
  nameFr: z.string().min(2).max(160),
  categoryId: z.string().min(1),
  supplierId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  lotReference: z.string().max(80).optional(),
  color: z.string().max(64).optional(),
  unit: z.string().min(1).max(32),
  openingQty: z.number().nonnegative().default(0),
  minStockThreshold: z.number().nonnegative().default(5),
  unitCost: z.number().nonnegative().default(0),
  storageLocation: z.string().max(120).default("Rayon A1"),
  primaryImageUrl: z.string().optional(),
  description: z.string().optional(),
});

export const MaterialUpdateSchema = z.object({
  id: z.string().min(1),
  sku: z.string().min(2).max(64),
  nameAr: z.string().min(2).max(160),
  nameFr: z.string().min(2).max(160),
  categoryId: z.string().min(1),
  supplierId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  color: z.string().max(64).optional(),
  unit: z.string().min(1).max(32),
  minStockThreshold: z.number().nonnegative(),
  storageLocation: z.string().max(120).optional(),
  primaryImageUrl: z.string().optional(),
  description: z.string().optional(),
});

export const StockAdjustmentSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  materialId: z.string().min(1),
  warehouseId: z.string().optional().nullable(),
  lotReference: z.string().max(80).optional(),
  direction: z.enum(["IN", "OUT"]),
  quantity: z.number().positive(),
  reason: z.string().min(3, "Mandatory reason required for inventory adjustment"),
});

export const SupplierCreateSchema = z.object({
  name: z.string().min(2).max(160),
  contactPerson: z.string().optional(),
  phone: z.string().min(6).max(40),
  email: z.string().email().optional().or(z.literal("")),
  city: z.string().min(2).max(80).default("16 - Alger"),
  address: z.string().optional(),
  notes: z.string().optional(),
});

export const PurchaseOrderSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  supplierId: z.string().min(1),
  warehouseId: z.string().optional().nullable(),
  lotReference: z.string().max(80).optional(),
  purchaseDate: z.string().optional(),
  dueDate: z.string().optional(),
  shippingCost: z.number().nonnegative().default(0),
  discountAmount: z.number().nonnegative().default(0),
  paidAmount: z.number().nonnegative().default(0),
  paymentMethod: PaymentMethodEnum.default("CASH"),
  receiveImmediately: z.boolean().default(true),
  items: z
    .array(
      z.object({
        materialId: z.string().min(1),
        orderedQty: z.number().positive(),
        receivedQty: z.number().nonnegative(),
        unitPrice: z.number().nonnegative(),
        discountAmount: z.number().nonnegative().default(0),
      })
    )
    .min(1),
  notes: z.string().optional(),
});

export const SupplierPaymentSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  supplierId: z.string().min(1),
  purchaseId: z.string().optional().nullable(),
  amount: z.number().positive(),
  paymentMethod: PaymentMethodEnum,
  notes: z.string().optional(),
});

export const ModelVariantInputSchema = z.object({
  sku: z.string().min(2).max(64),
  barcode: z.string().max(64).optional().nullable(),
  colorLabel: z.string().min(1).max(64),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().nullable(),
  sizeLabel: z.string().min(1).max(32),
  sellingPrice: z.number().positive(),
  unitCost: z.number().nonnegative().default(0),
  openingStock: z.number().int().nonnegative().default(0),
  reorderLevel: z.number().nonnegative().default(2),
});

export const ModelCreateSchema = z.object({
  code: z.string().min(2).max(48),
  nameAr: z.string().min(2).max(160),
  nameFr: z.string().min(2).max(160),
  categoryId: z.string().min(1),
  description: z.string().optional(),
  availableColors: z.array(z.string()).default(["Noir"]),
  availableSizes: z.array(z.string()).default(["S", "M", "L"]),
  expectedProductionHours: z.number().positive().default(8),
  estimatedLaborCost: z.number().nonnegative().default(3000),
  estimatedOverheadCost: z.number().nonnegative().default(0),
  defaultSellingPrice: z.number().positive(),
  primaryImageUrl: z.string().nullable().optional(),
  frontImageUrl: z.string().nullable().optional(),
  backImageUrl: z.string().nullable().optional(),
  sideImageUrl: z.string().nullable().optional(),
  detailImageUrl: z.string().nullable().optional(),
  bomItems: z
    .array(
      z.object({
        materialId: z.string().min(1),
        quantityPerUnit: z.number().positive(),
        wastagePercent: z.number().nonnegative().default(0),
        stageNote: z.string().optional(),
      })
    )
    .default([]),
  variants: z.array(ModelVariantInputSchema).max(200).optional(),
});

export const ModelUpdateSchema = z.object({
  id: z.string().min(1),
  nameAr: z.string().min(2).max(160).optional(),
  nameFr: z.string().min(2).max(160).optional(),
  categoryId: z.string().min(1).optional(),
  defaultSellingPrice: z.number().positive().optional(),
  estimatedLaborCost: z.number().nonnegative().optional(),
  estimatedOverheadCost: z.number().nonnegative().optional(),
  availableColors: z.array(z.string()).optional(),
  availableSizes: z.array(z.string()).optional(),
  primaryImageUrl: z.string().nullable().optional(),
  frontImageUrl: z.string().nullable().optional(),
  backImageUrl: z.string().nullable().optional(),
  sideImageUrl: z.string().nullable().optional(),
  detailImageUrl: z.string().nullable().optional(),
  description: z.string().optional(),
});

export const EntityIdSchema = z.object({
  id: z.string().min(1),
});

export const ProductionOrderCreateSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  modelId: z.string().min(1),
  color: z.string().min(1),
  size: z.string().min(1),
  requestedQty: z.number().int().positive(),
  plannedStartDate: z.string(),
  expectedCompletionDate: z.string(),
  assignedNotes: z.string().optional(),
  stageCode: z.string().max(48).optional(),
});

export const ProductionOrderAssignSchema = z.object({
  orderId: z.string().min(1),
  assignedNotes: z.string().min(1).max(200),
});

export const ProductionOrderStageUpdateSchema = z.object({
  orderId: z.string().min(1),
  stageCode: z.string().min(1).max(48),
  status: z.enum(["PLANNED", "IN_PROGRESS", "QC_PENDING", "COMPLETED", "CANCELLED"]).optional(),
  qcNotes: z.string().max(500).optional(),
  scrapReason: z.string().max(300).optional(),
});

export const ProductionCompletionSchema = z
  .object({
    idempotencyKey: z.string().min(6).max(128),
    productionOrderId: z.string().min(1),
    producedQty: z.number().int().positive(),
    acceptedQty: z.number().int().nonnegative(),
    rejectedQty: z.number().int().nonnegative(),
    wastePercent: z.number().nonnegative().default(0),
    directLaborCost: z.number().nonnegative().default(0),
    qcNotes: z.string().max(500).optional(),
    scrapReason: z.string().max(300).optional(),
  })
  .refine((d) => d.acceptedQty + d.rejectedQty === d.producedQty, {
    message: "Accepted quantity + Rejected quantity must equal Total Produced quantity",
  });

export const FinishedProductCreateSchema = z.object({
  modelId: z.string().min(1),
  categoryId: z.string().min(1).optional(),
  sku: z.string().min(2).max(64),
  barcode: z.string().max(64).optional(),
  variantColorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  reorderLevel: z.number().nonnegative().optional(),
  nameAr: z.string().min(2).max(160),
  nameFr: z.string().min(2).max(160),
  color: z.string().min(1),
  size: z.string().min(1),
  qty: z.number().int().nonnegative().max(100000),
  unitCost: z.number().nonnegative(),
  sellingPrice: z.number().positive(),
  primaryImageUrl: z.string().nullable().optional(),
  warehouseId: z.string().max(128).nullable().optional(),
  reason: z.string().trim().max(300).optional(),
});

export const FinishedProductReceiveStockSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  items: z
    .array(
      z.object({
        finishedProductId: z.string().uuid(),
        quantity: z.number().int().positive().max(100000),
        unitCost: z.number().nonnegative().optional(),
        sellingPrice: z.number().positive().optional(),
      })
    )
    .min(1)
    .max(200),
  warehouseId: z.string().max(128).nullable().optional(),
  reason: z.string().trim().min(3).max(300),
});

export const SaleCheckoutSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  customerId: z.string().min(1),
  items: z
    .array(
      z.object({
        finishedProductId: z.string().min(1),
        quantity: z.number().int().positive(),
        lineDiscount: z.number().nonnegative().default(0),
      })
    )
    .min(1),
  orderDiscountAmount: z.number().nonnegative().default(0),
  amountReceived: z.number().nonnegative().default(0),
  paymentMethod: PaymentMethodEnum,
  dueDate: z.string(),
  notes: z.string().optional(),
});

export const SaleUpdateSchema = z.object({
  id: z.string().min(1),
  notes: z.string().max(500),
});

export const PaymentCreateSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  invoiceId: z.string().min(1),
  amount: z.number().positive(),
  paymentMethod: PaymentMethodEnum,
  paymentDate: z.string().optional(),
  externalRef: z.string().optional(),
  notes: z.string().optional(),
});

export const RefundCreateSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  invoiceId: z.string().min(1),
  finishedProductId: z.string().optional(),
  returnedQuantity: z.number().int().nonnegative().default(0),
  returnCondition: z
    .enum(["RESTOCK", "QUARANTINE_DAMAGED", "NO_PHYSICAL_RETURN"])
    .default("RESTOCK"),
  amount: z.number().positive(),
  refundMethod: PaymentMethodEnum,
  reason: z.string().min(3),
  refundDate: z.string().optional(),
});

export const CustomerCreateSchema = z.object({
  fullName: z.string().min(2).max(160),
  phone: z.string().min(6).max(40),
  wilaya: z.string().default("16 - Alger"),
  address: z.string().optional(),
  measurements: z.record(z.string()).optional(),
  notes: z.string().optional(),
});

export const CustomerUpdateSchema = CustomerCreateSchema.partial().extend({
  id: z.string().min(1),
});

export const ExpenseCreateSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  titleAr: z.string().min(2).max(160),
  titleFr: z.string().min(2).max(160),
  categoryId: z.string().min(1),
  amount: z.number().positive(),
  paymentMethod: PaymentMethodEnum,
  beneficiary: z.string().optional(),
  expenseDate: z.string().optional(),
  description: z.string().optional(),
  attachmentUrl: z.string().optional(),
});

export const WorkshopSettingsUpdateSchema = z.object({
  workshopNameAr: z.string().min(2).max(160).optional(),
  workshopNameFr: z.string().min(2).max(160).optional(),
  phone: z.string().max(40).optional(),
  addressAr: z.string().max(240).optional(),
  addressFr: z.string().max(240).optional(),
  logoUrl: z.string().max(1000).nullable().optional(),
  taxIdNif: z.string().max(64).optional(),
  taxIdNis: z.string().max(64).optional(),
  rcNumber: z.string().max(64).optional(),
  taxIdAi: z.string().max(64).optional(),
  invoicePrefix: z.string().min(1).max(16).regex(/^[A-Za-z0-9-]+$/).optional(),
  nextInvoiceNumber: z.number().int().min(1).max(9999999).optional(),
  defaultPaymentTerms: z.enum(["IMMEDIATE", "NET_7", "NET_15", "NET_30", "COD"]).optional(),
  currencyDisplay: z.string().min(1).max(12).optional(),
  invoiceFooterAr: z.string().max(400).optional(),
  invoiceFooterFr: z.string().max(400).optional(),
  defaultPrintFormat: z.enum(["a4", "thermal"]).optional(),
  thermalWidthMm: z.number().int().min(50).max(110).optional(),
  barcodeWidthMm: z.number().int().min(30).max(120).optional(),
  barcodeHeightMm: z.number().int().min(20).max(100).optional(),
  lowStockDefaultThreshold: z.number().nonnegative().max(10000).optional(),
});

export const ColorUpsertSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(1).max(16).regex(/^[A-Za-z0-9_-]+$/),
  nameAr: z.string().min(1).max(80),
  nameFr: z.string().min(1).max(80),
  hexCode: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
});

export const SizeUpsertSchema = z.object({
  id: z.string().optional(),
  scaleName: z.string().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  code: z.string().min(1).max(16),
  labelAr: z.string().min(1).max(64),
  labelFr: z.string().min(1).max(64),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

export const UnitUpsertSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(1).max(20).regex(/^[A-Za-z0-9_-]+$/),
  nameAr: z.string().min(1).max(64),
  nameFr: z.string().min(1).max(64),
  precision: z.number().int().min(0).max(4).default(2),
  isActive: z.boolean().default(true),
});

export const CategoryUpsertSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/),
  domain: z.enum(["MATERIAL", "MODEL", "EXPENSE"]),
  nameAr: z.string().min(1).max(100),
  nameFr: z.string().min(1).max(100),
});

export const ProductionStageUpsertSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/),
  nameAr: z.string().min(1).max(80),
  nameFr: z.string().min(1).max(80),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#A67C37"),
  isQcGate: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const WarehouseUpsertSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/),
  nameAr: z.string().min(1).max(100),
  nameFr: z.string().min(1).max(100),
  locationAddress: z.string().max(240).optional(),
  isDefault: z.boolean().default(false),
});

// =============================================================================
// V17.1 Apparel Core Schemas (Dye Lots, Rolls, Remnants, Cutting & Bundles)
// =============================================================================
export const FabricRollUpsertSchema = z.object({
  id: z.string().uuid().optional(),
  materialId: z.string().uuid(),
  warehouseId: z.string().uuid().optional().nullable(),
  purchaseId: z.string().uuid().optional().nullable(),
  rollCode: z.string().min(1).max(48).regex(/^[A-Za-z0-9_-]+$/),
  dyeLot: z.string().min(1).max(48),
  shadeGroup: z.string().min(1).max(24).default("STD"),
  fabricWidthCm: z.number().positive().max(500).optional().nullable(),
  initialLengthM: z.number().positive().max(50000),
  remainingLengthM: z.number().min(0).max(50000).optional(),
  reservedLengthM: z.number().min(0).max(50000).default(0),
  unitCost: z.number().min(0).max(10000000).default(0),
  status: z.enum(["AVAILABLE", "IN_USE", "EXHAUSTED", "QUARANTINED"]).default("AVAILABLE"),
  notes: z.string().max(500).optional().nullable(),
});

export const FabricRemnantCreateSchema = z.object({
  id: z.string().uuid().optional(),
  materialId: z.string().uuid(),
  sourceRollId: z.string().uuid().optional().nullable(),
  sourceOrderId: z.string().uuid().optional().nullable(),
  warehouseId: z.string().uuid().optional().nullable(),
  remnantCode: z.string().min(1).max(48).regex(/^[A-Za-z0-9_-]+$/).optional(),
  dyeLot: z.string().min(1).max(48),
  shadeGroup: z.string().min(1).max(24),
  clearLengthM: z.number().positive().max(5000),
  clearWidthCm: z.number().positive().max(500),
  reservedForOrderId: z.string().uuid().optional().nullable(),
  status: z.enum(["AVAILABLE", "RESERVED", "CONSUMED", "SCRAPPED"]).default("AVAILABLE"),
  notes: z.string().max(500).optional().nullable(),
});

export const CuttingPlanLayInputSchema = z.object({
  rollId: z.string().uuid(),
  plyFrom: z.number().int().min(1).max(10000),
  plyTo: z.number().int().min(1).max(10000),
  lengthUsedM: z.number().positive().max(50000),
});

export const CuttingPlanCreateSchema = z.object({
  idempotencyKey: z.string().min(6).max(128).optional(),
  productionOrderId: z.string().uuid(),
  planCode: z.string().min(1).max(48).regex(/^[A-Za-z0-9_-]+$/).optional(),
  markerLengthM: z.number().positive().max(500),
  fabricWidthCm: z.number().positive().max(500),
  sizeRatio: z.record(z.string().min(1).max(24), z.number().int().min(0).max(100)),
  totalPlies: z.number().int().min(1).max(5000),
  endBitLossM: z.number().min(0).max(500).default(0),
  lays: z.array(CuttingPlanLayInputSchema).min(1).max(50),
  overrideShadeMismatch: z.boolean().default(false),
  overrideReason: z.string().max(300).optional(),
  notes: z.string().max(500).optional(),
});

export const GenerateBundlesFromCutSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  cuttingPlanId: z.string().uuid(),
  bundleSize: z.number().int().min(1).max(500).default(10),
  partCountPerPiece: z.number().int().min(1).max(100).default(1),
  rollId: z.string().uuid().optional().nullable(),
  plyRange: z.string().max(40).optional(),
});

export const BundleReleaseOrHoldSchema = z.object({
  bundleId: z.string().uuid(),
  decision: z.enum(["RELEASED", "HOLD", "REWORK"]),
  holdReason: z.string().max(300).optional(),
});

export const RecutBundleCreateSchema = z.object({
  idempotencyKey: z.string().min(6).max(128),
  recutOfBundleId: z.string().uuid(),
  rollId: z.string().uuid(),
  qtyPieces: z.number().int().min(1).max(500),
  reason: z.string().min(3).max(300),
  overrideShadeMismatch: z.boolean().default(false),
  overrideReason: z.string().max(300).optional(),
});
