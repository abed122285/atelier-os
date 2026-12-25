"use client";

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import {
  AtelierColor,
  AtelierSize,
  AtelierUnit,
  DEFAULT_ATELIER_COLORS,
  DEFAULT_ATELIER_SIZES,
  DEFAULT_ATELIER_UNITS,
  DEFAULT_PRODUCTION_STAGES,
  ProductionStage,
  WarehouseItem,
} from "@/lib/catalog";

export type Language = "ar" | "fr";
export type ThemeMode = "light" | "dark";

export function getAlgiersDateIso(d: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Algiers",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function formatDZD(amount: number, lang: Language = "ar"): string {
  const num = Number(amount);
  const rounded = Math.round(Number.isFinite(num) ? num : 0);
  const isNeg = rounded < 0;
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  const formatted = `${isNeg ? "-" : ""}${digits}`;
  return lang === "ar" ? `${formatted} د.ج` : `${formatted} DZD`;
}

function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface MaterialItem {
  id: string;
  code: string;
  nameAr: string;
  nameFr: string;
  category: string;
  unit: string;
  stock: number;
  minStock: number;
  cost: number;
  color: string;
  supplierId: string;
  warehouseId: string;
  location: string;
  image?: string;
  description?: string;
}

export interface SupplierItem {
  id: string;
  name: string;
  city: string;
  phone: string;
  specialty: string;
  balance: number;
}

export interface PurchaseItemRecord {
  id: string;
  purchaseNumber?: string;
  supplierId: string;
  warehouseId?: string;
  lotReference?: string;
  date: string;
  total: number;
  paid: number;
  status: string;
  receiptStatus?: string;
  itemsSummary: string;
}

export interface ModelItem {
  id: string;
  code: string;
  nameAr: string;
  nameFr: string;
  category: string;
  description?: string;
  colors: string[];
  sizes: string[];
  laborCost: number;
  overheadCost: number;
  retailPrice: number;
  status?: string;
  image: string;
  coverImageUrl: string;
  frontImageUrl: string;
  backImageUrl: string;
  sideImageUrl: string;
  detailImageUrl: string;
  bom: Array<{ materialId: string; qtyPerUnit: number; wastePct: number; note?: string }>;
}

export interface FinishedProductItem {
  id: string;
  code: string;
  barcode: string;
  modelId: string;
  modelCode?: string;
  nameAr: string;
  nameFr: string;
  size: string;
  color: string;
  colorHex: string;
  stock: number;
  availableQty: number;
  reorderLevel: number;
  cost: number;
  price: number;
  image: string;
}

export interface ProductionOrderItem {
  id: string;
  code: string;
  modelId: string;
  size: string;
  color: string;
  qty: number;
  acceptedQty?: number;
  rejectedQty?: number;
  status: string;
  stageCode: string;
  stage: string;
  progress: number;
  artisan: string;
  dueDate: string;
  qcNotes?: string;
  scrapReason?: string;
  laborCost?: number;
  overheadCost?: number;
  totalCost: number;
  packagingCost: number;
}

export interface CustomerItem {
  id: string;
  name: string;
  city: string;
  wilaya?: string;
  address?: string;
  phone: string;
  tier: string;
  measurements: string;
  totalSpent: number;
  balance: number;
}

export interface InvoiceItemRecord {
  id: string;
  saleId?: string;
  invoiceNumber?: string;
  customerId: string;
  date: string;
  dueDate?: string;
  notes?: string;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  refunded?: number;
  method: string;
  status: string;
  qrVerifyPath?: string;
  items: Array<{
    variantId: string;
    code: string;
    nameAr: string;
    nameFr: string;
    size: string;
    color: string;
    qty: number;
    unitPrice: number;
    lineDiscount?: number;
  }>;
}

export interface ExpenseItem {
  id: string;
  date: string;
  category: string;
  labelAr: string;
  labelFr: string;
  amount: number;
  method: string;
}

export interface SupplierPaymentRecord {
  id: string;
  supplierId: string;
  purchaseId?: string | null;
  amount: number;
  date: string;
  method: string;
  paymentNumber?: string;
}

export interface QualityCheckRecord {
  id: string;
  productionOrderId: string;
  inspectedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  inspectorName: string;
  notes?: string;
  checkedAt: string;
}

export interface ProductionConsumptionRecord {
  id: string;
  productionOrderId: string;
  materialId: string;
  reservedQty: number;
  consumedQty: number;
  unitCostSnapshot: number;
  totalCostSnapshot: number;
  createdAt?: string;
}

export interface WorkshopSettingsState {
  name: string;
  nameAr: string;
  nameFr: string;
  city: string;
  currency: string;
  currencyDisplay: string;
  timezone: string;
  phone: string;
  taxId: string;
  taxIdNif: string;
  taxIdNis: string;
  rcNumber: string;
  taxIdAi: string;
  address: string;
  addressAr: string;
  addressFr: string;
  logoUrl: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  defaultPaymentTerms: string;
  invoiceFooterAr: string;
  invoiceFooterFr: string;
  defaultPrintFormat: "a4" | "thermal";
  thermalWidthMm: number;
  barcodeWidthMm: number;
  barcodeHeightMm: number;
  lowStockDefaultThreshold: number;
}

export interface FabricRollItem {
  id: string;
  materialId: string;
  warehouseId?: string;
  purchaseId?: string;
  rollCode: string;
  dyeLot: string;
  shadeGroup: string;
  fabricWidthCm?: number;
  initialLengthM: number;
  remainingLengthM: number;
  reservedLengthM: number;
  unitCost: number;
  status: string;
  notes?: string;
  createdAt?: string;
}

export interface FabricRemnantItem {
  id: string;
  materialId: string;
  sourceRollId?: string;
  sourceOrderId?: string;
  warehouseId?: string;
  remnantCode: string;
  dyeLot: string;
  shadeGroup: string;
  clearLengthM: number;
  clearWidthCm: number;
  reservedForOrderId?: string;
  status: string;
  notes?: string;
  createdAt?: string;
}

export interface CuttingPlanItem {
  id: string;
  productionOrderId: string;
  planCode: string;
  markerLengthM: number;
  fabricWidthCm: number;
  sizeRatio: Record<string, number>;
  totalPlies: number;
  plannedPieces: number;
  actualPieces: number;
  endBitLossM: number;
  status: string;
  cutBy?: string;
  cutAt?: string;
  notes?: string;
  createdAt?: string;
}

export interface CuttingPlanLayItem {
  id: string;
  cuttingPlanId: string;
  rollId: string;
  plyFrom: number;
  plyTo: number;
  lengthUsedM: number;
  shadeGroupSnapshot: string;
  dyeLotSnapshot: string;
}

export interface ProductionBundleItem {
  id: string;
  productionOrderId: string;
  cuttingPlanId?: string;
  rollId?: string;
  bundleCode: string;
  qrToken: string;
  color: string;
  size: string;
  dyeLot?: string;
  shadeGroup?: string;
  plyRange?: string;
  partCountPerPiece: number;
  qtyPieces: number;
  recutOfBundleId?: string;
  currentStageCode: string;
  status: string;
  qcReleasedAt?: string;
  qcReleasedBy?: string;
  holdReason?: string;
  createdAt?: string;
}

export interface AuthUserSession {
  id: string;
  organizationId?: string;
  username: string;
  fullName: string;
  roleCode: string;
  accountType: string;
  permissions: string[];
  mfaEnabled?: boolean;
}

const EMPTY_STATE = {
  workshop: {
    name: "ATELIER OS",
    nameAr: "ATELIER OS",
    nameFr: "ATELIER OS",
    city: "",
    currency: "DZD",
    currencyDisplay: "DZD",
    timezone: "Africa/Algiers",
    phone: "",
    taxId: "",
    taxIdNif: "",
    taxIdNis: "",
    rcNumber: "",
    taxIdAi: "",
    address: "",
    addressAr: "",
    addressFr: "",
    logoUrl: "/assets/logo_af_crest.webp",
    invoicePrefix: "INV",
    nextInvoiceNumber: 1,
    defaultPaymentTerms: "IMMEDIATE",
    invoiceFooterAr: "",
    invoiceFooterFr: "",
    defaultPrintFormat: "a4" as "a4" | "thermal",
    thermalWidthMm: 80,
    barcodeWidthMm: 50,
    barcodeHeightMm: 30,
    lowStockDefaultThreshold: 5,
  } as WorkshopSettingsState,
  categories: [] as Array<{ id: string; code: string; domain: string; nameAr: string; nameFr: string }>,
  warehouses: [] as WarehouseItem[],
  colors: DEFAULT_ATELIER_COLORS as AtelierColor[],
  sizes: DEFAULT_ATELIER_SIZES as AtelierSize[],
  units: DEFAULT_ATELIER_UNITS as AtelierUnit[],
  productionStages: DEFAULT_PRODUCTION_STAGES as ProductionStage[],
  materials: [] as MaterialItem[],
  suppliers: [] as SupplierItem[],
  purchases: [] as PurchaseItemRecord[],
  models: [] as ModelItem[],
  productionOrders: [] as ProductionOrderItem[],
  finishedProducts: [] as FinishedProductItem[],
  customers: [] as CustomerItem[],
  invoices: [] as InvoiceItemRecord[],
  refunds: [] as any[],
  auditLogs: [] as any[],
  expenses: [] as ExpenseItem[],
  supplierPayments: [] as SupplierPaymentRecord[],
  qualityChecks: [] as QualityCheckRecord[],
  productionConsumptions: [] as ProductionConsumptionRecord[],
  fabricRolls: [] as FabricRollItem[],
  fabricRemnants: [] as FabricRemnantItem[],
  cuttingPlans: [] as CuttingPlanItem[],
  cuttingPlanLays: [] as CuttingPlanLayItem[],
  productionBundles: [] as ProductionBundleItem[],
};

const AtelierContext = createContext<any>(null);

export function AtelierStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(EMPTY_STATE);
  const [lang, setLang] = useState<Language>("ar");
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const setTheme = useCallback((next: ThemeMode | ((prev: ThemeMode) => ThemeMode)) => {
    setThemeState((prev) => {
      const resolved: ThemeMode = typeof next === "function" ? next(prev) : next;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem("atelier_theme", resolved);
        } catch {
          // ignore storage quota / privacy errors
        }
      }
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", resolved === "dark");
      }
      return resolved;
    });
  }, []);
  const [searchQuery, setSearchQuery] = useState("");
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "offline">("idle");
  const [authLoading, setAuthLoading] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUserSession | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  const clearToastError = useCallback(() => setToastError(null), []);

  const refreshFromServer = useCallback(async () => {
    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (!meRes.ok) {
        setAuthUser(null);
        setState(EMPTY_STATE);
        setSyncStatus("offline");
        return;
      }
      const meJson = await meRes.json();
      if (!meJson?.ok || !meJson?.user) {
        setAuthUser(null);
        setState(EMPTY_STATE);
        setSyncStatus("offline");
        return;
      }
      setAuthUser(meJson.user);

      setSyncStatus("syncing");
      const res = await fetch("/api/atelier", { cache: "no-store" });
      if (!res.ok) {
        setSyncStatus("offline");
        return;
      }
      const json = await res.json();
      if (json?.ok && json?.data) {
        setSyncStatus("synced");
        const d = json.data;

        const mappedStages: ProductionStage[] =
          Array.isArray(d.productionStages) && d.productionStages.length > 0
            ? d.productionStages.map((s: any) => ({
                id: s.id,
                code: s.code,
                nameAr: s.name_ar,
                nameFr: s.name_fr,
                sortOrder: Number(s.sort_order ?? 0),
                colorHex: s.color_hex || "#A67C37",
                isQcGate: Boolean(s.is_qc_gate),
                isActive: s.is_active !== false,
              }))
            : DEFAULT_PRODUCTION_STAGES;

        const bomByModel = new Map<string, ModelItem["bom"]>();
        if (Array.isArray(d.billOfMaterials)) {
          for (const bom of d.billOfMaterials) {
            const items = Array.isArray(bom.bill_of_material_items)
              ? bom.bill_of_material_items.map((it: any) => ({
                  materialId: it.material_id,
                  qtyPerUnit: Number(it.quantity_per_unit ?? 0),
                  wastePct: Number(it.wastage_percent ?? 0),
                  note: it.notes || "",
                }))
              : [];
            bomByModel.set(bom.model_id, items);
          }
        }

        const activeStageCodes = mappedStages.filter((s) => s.isActive).map((s) => s.code);

        setState((prev) => ({
          workshop: d.settings
            ? {
                name: d.settings.workshop_name_ar || d.settings.workshop_name_fr || prev.workshop.name,
                nameAr: d.settings.workshop_name_ar || prev.workshop.nameAr,
                nameFr: d.settings.workshop_name_fr || prev.workshop.nameFr,
                address: d.settings.address_ar || d.settings.address_fr || prev.workshop.address,
                addressAr: d.settings.address_ar || prev.workshop.addressAr,
                addressFr: d.settings.address_fr || prev.workshop.addressFr,
                phone: d.settings.phone || "",
                taxId: d.settings.tax_id_nif || "",
                taxIdNif: d.settings.tax_id_nif || "",
                taxIdNis: d.settings.tax_id_nis || "",
                rcNumber: d.settings.rc_number || "",
                taxIdAi: d.settings.tax_id_ai || "",
                city: d.settings.address_fr || prev.workshop.city,
                currency: d.settings.currency || "DZD",
                currencyDisplay: d.settings.currency_display || d.settings.currency || "DZD",
                timezone: d.settings.timezone || "Africa/Algiers",
                logoUrl: d.settings.logo_url || "/assets/logo_af_crest.webp",
                invoicePrefix: d.settings.invoice_prefix || "INV",
                nextInvoiceNumber: Number(d.settings.next_invoice_number ?? 1),
                defaultPaymentTerms: d.settings.default_payment_terms || "IMMEDIATE",
                invoiceFooterAr: d.settings.invoice_footer_ar || prev.workshop.invoiceFooterAr,
                invoiceFooterFr: d.settings.invoice_footer_fr || prev.workshop.invoiceFooterFr,
                defaultPrintFormat: d.settings.default_print_format === "thermal" ? "thermal" : "a4",
                thermalWidthMm: Number(d.settings.thermal_width_mm ?? 80),
                barcodeWidthMm: Number(d.settings.barcode_width_mm ?? 50),
                barcodeHeightMm: Number(d.settings.barcode_height_mm ?? 30),
                lowStockDefaultThreshold: Number(d.settings.low_stock_default_threshold ?? 5),
              }
            : prev.workshop,
          categories: Array.isArray(d.categories)
            ? d.categories.map((c: any) => ({
                id: c.id,
                code: c.code,
                domain: c.domain,
                nameAr: c.name_ar,
                nameFr: c.name_fr,
              }))
            : [],
          warehouses: Array.isArray(d.warehouses)
            ? d.warehouses.map((w: any) => ({
                id: w.id,
                code: w.code,
                nameAr: w.name_ar,
                nameFr: w.name_fr,
                isDefault: Boolean(w.is_default),
                locationAddress: w.location_address || "",
              }))
            : [],
          colors:
            Array.isArray(d.colors) && d.colors.length > 0
              ? d.colors.map((c: any) => ({
                  id: c.id,
                  code: c.code,
                  nameAr: c.name_ar,
                  nameFr: c.name_fr,
                  hexCode: c.hex_code || "#141210",
                  isActive: c.is_active !== false,
                  sortOrder: Number(c.sort_order ?? 0),
                }))
              : DEFAULT_ATELIER_COLORS,
          sizes:
            Array.isArray(d.sizes) && d.sizes.length > 0
              ? d.sizes.map((s: any) => ({
                  id: s.id,
                  scaleName: s.scale_name || "STANDARD",
                  code: s.code,
                  labelAr: s.label_ar,
                  labelFr: s.label_fr,
                  sortOrder: Number(s.sort_order ?? 0),
                  isActive: s.is_active !== false,
                }))
              : DEFAULT_ATELIER_SIZES,
          units:
            Array.isArray(d.units) && d.units.length > 0
              ? d.units.map((u: any) => ({
                  id: u.id,
                  code: u.code,
                  nameAr: u.name_ar,
                  nameFr: u.name_fr,
                  precision: Number(u.precision ?? 2),
                  isActive: u.is_active !== false,
                }))
              : DEFAULT_ATELIER_UNITS,
          productionStages: mappedStages,
          materials: Array.isArray(d.materials)
            ? d.materials.map((m: any) => ({
                id: m.id,
                code: m.sku || m.id,
                nameAr: m.name_ar || "",
                nameFr: m.name_fr || "",
                category: m.category_id || "",
                unit: m.unit || "m",
                stock: Number(m.on_hand_qty ?? 0),
                minStock: Number(m.min_stock_threshold ?? 0),
                cost: Number(m.average_cost ?? 0),
                color: m.color || "",
                supplierId: m.supplier_id || "",
                warehouseId: m.warehouse_id || "",
                location: m.storage_location || "RACK-A1",
                image: m.primary_image_url || "",
                description: m.description || "",
              }))
            : [],
          suppliers: Array.isArray(d.suppliers)
            ? d.suppliers.map((sup: any) => ({
                id: sup.id,
                name: sup.name,
                city: sup.city || "",
                phone: sup.phone || "",
                specialty: sup.notes || "",
                balance: Number(sup.outstanding_balance ?? 0),
              }))
            : [],
          purchases: Array.isArray(d.purchases)
            ? d.purchases.map((p: any) => ({
                id: p.id,
                purchaseNumber: p.purchase_number,
                supplierId: p.supplier_id,
                warehouseId: p.warehouse_id || "",
                lotReference: p.lot_reference || "",
                date: p.purchase_date || getAlgiersDateIso(),
                total: Number(p.total_amount ?? 0),
                paid: Number(p.paid_amount ?? 0),
                status: p.payment_status || "UNPAID",
                receiptStatus: p.receipt_status || "RECEIVED",
                itemsSummary: p.notes || p.purchase_number || "",
              }))
            : [],
          models: Array.isArray(d.models)
            ? d.models.map((mod: any) => ({
                id: mod.id,
                code: mod.code,
                nameAr: mod.name_ar || "",
                nameFr: mod.name_fr || "",
                category: mod.category_id || "",
                description: mod.description_ar || mod.description_fr || "",
                colors: Array.isArray(mod.colors_available) ? mod.colors_available : [],
                sizes: Array.isArray(mod.sizes_available) ? mod.sizes_available : ["S", "M", "L"],
                laborCost: Number(mod.default_labor_cost ?? 0),
                overheadCost: Number(mod.default_overhead_cost ?? 0),
                retailPrice: Number(mod.suggested_selling_price ?? 0),
                status: mod.status || "ACTIVE",
                image: mod.cover_image_url || "",
                coverImageUrl: mod.cover_image_url || "",
                frontImageUrl: mod.front_image_url || "",
                backImageUrl: mod.back_image_url || "",
                sideImageUrl: mod.side_image_url || "",
                detailImageUrl: mod.detail_image_url || "",
                bom: bomByModel.get(mod.id) || [],
              }))
            : [],
          productionOrders: Array.isArray(d.productionOrders)
            ? d.productionOrders.map((po: any) => {
                const rawStage = po.status === "COMPLETED" ? "COMPLETED" : po.current_stage_code || activeStageCodes[0] || "CUTTING";
                const idx = activeStageCodes.indexOf(rawStage);
                const progress =
                  po.status === "COMPLETED"
                    ? 100
                    : idx >= 0 && activeStageCodes.length > 0
                      ? Math.round(((idx + 1) / activeStageCodes.length) * 90)
                      : 25;
                return {
                  id: po.id,
                  code: po.order_number || po.id,
                  modelId: po.model_id,
                  size: po.size_label || "M",
                  color: po.color_label || "",
                  qty: Number(po.target_qty ?? 0),
                  acceptedQty: Number(po.accepted_qty ?? 0),
                  rejectedQty: Number(po.rejected_qty ?? 0),
                  status: po.status || "IN_PROGRESS",
                  stageCode: rawStage,
                  stage: po.status === "COMPLETED" ? "Completed" : rawStage,
                  progress,
                  artisan: po.assigned_artisan || "",
                  dueDate: po.due_date || getAlgiersDateIso(),
                  qcNotes: po.qc_notes || "",
                  scrapReason: po.scrap_reason || "",
                  laborCost: Number(po.labor_cost_total ?? 0),
                  overheadCost: Number(po.overhead_cost_total ?? 0),
                  totalCost: Number(po.total_order_cost ?? 0),
                  packagingCost: Number(po.packaging_cost_total ?? 0),
                };
              })
            : [],
          finishedProducts: Array.isArray(d.finishedProducts)
            ? d.finishedProducts.map((fp: any) => {
                const parentModel = Array.isArray(d.models)
                  ? d.models.find((m: any) => m.id === fp.model_id)
                  : null;
                return {
                  id: fp.id,
                  code: fp.sku || fp.id,
                  barcode: fp.barcode || fp.sku || "",
                  modelId: fp.model_id,
                  modelCode: parentModel?.code || "",
                  nameAr: fp.name_ar || "",
                  nameFr: fp.name_fr || "",
                  size: fp.size_label || "M",
                  color: fp.color_label || "",
                  colorHex: fp.variant_color_hex || "",
                  stock: Number(fp.on_hand_qty ?? 0),
                  availableQty: Number(fp.available_qty ?? fp.on_hand_qty ?? 0),
                  reorderLevel: Number(fp.reorder_level ?? 2),
                  cost: Number(fp.unit_cost ?? 0),
                  price: Number(fp.selling_price ?? 0),
                  image: fp.primary_image_url || "",
                };
              })
            : [],
          customers: Array.isArray(d.customers)
            ? d.customers.map((c: any) => ({
                id: c.id,
                name: c.full_name,
                city: c.wilaya || c.address || "",
                wilaya: c.wilaya || "",
                address: c.address || "",
                phone: c.phone || "",
                tier: c.tier || "STANDARD",
                measurements:
                  typeof c.measurements_json === "string"
                    ? c.measurements_json
                    : c.measurements_json && Object.keys(c.measurements_json).length > 0
                      ? JSON.stringify(c.measurements_json)
                      : "",
                totalSpent: Number(c.total_spent ?? 0),
                balance: Number(c.outstanding_balance ?? 0),
              }))
            : [],
          invoices: Array.isArray(d.invoices)
            ? d.invoices.map((inv: any) => {
                const payMatch = Array.isArray(d.payments)
                  ? d.payments.find((pay: any) => pay.invoice_id === inv.id)
                  : undefined;
                return {
                id: inv.id,
                saleId: inv.sale_id || "",
                invoiceNumber: inv.invoice_number,
                customerId: inv.customer_id || "",
                date: inv.issue_date || getAlgiersDateIso(),
                dueDate: inv.due_date || inv.issue_date || getAlgiersDateIso(),
                notes: inv.notes || "",
                subtotal: Number(inv.subtotal ?? 0),
                discount: Number(inv.discount_amount ?? 0),
                total: Number(inv.total_amount ?? 0),
                paid: Number(inv.paid_amount ?? 0),
                refunded: Number(inv.refunded_amount ?? 0),
                method: payMatch?.payment_method || "CASH",
                status: inv.payment_status || "UNPAID",
                qrVerifyPath: typeof inv.qr_verify_path === "string" ? inv.qr_verify_path : "",
                items: Array.isArray(inv.invoice_items)
                  ? inv.invoice_items.map((it: any) => ({
                      variantId: it.finished_product_id || it.id,
                      code: it.snapshot_sku || "",
                      nameAr: it.snapshot_name_ar || "",
                      nameFr: it.snapshot_name_fr || "",
                      size: it.snapshot_size || "",
                      color: it.snapshot_color || "",
                      qty: Number(it.quantity ?? 1),
                      unitPrice: Number(it.unit_price ?? 0),
                      lineDiscount: Number(it.discount_amount ?? 0),
                    }))
                  : [],
                };
              })
            : [],
          refunds: Array.isArray(d.refunds) ? d.refunds : [],
          auditLogs: Array.isArray(d.auditLogs) ? d.auditLogs : [],
          expenses: Array.isArray(d.expenses)
            ? d.expenses.map((ex: any) => ({
                id: ex.id,
                date: ex.expense_date || getAlgiersDateIso(),
                category: ex.category_id || "General",
                labelAr: ex.title_ar || "",
                labelFr: ex.title_fr || "",
                amount: Number(ex.amount ?? 0),
                method: ex.payment_method || "CASH",
              }))
            : [],
          supplierPayments: Array.isArray(d.supplierPayments)
            ? d.supplierPayments.map((sp: any) => ({
                id: sp.id,
                supplierId: sp.supplier_id,
                purchaseId: sp.purchase_id || null,
                amount: Number(sp.amount ?? 0),
                date: sp.payment_date || getAlgiersDateIso(),
                method: sp.payment_method || "CASH",
                paymentNumber: sp.payment_number || "",
              }))
            : [],
          qualityChecks: Array.isArray(d.qualityChecks)
            ? d.qualityChecks.map((qc: any) => ({
                id: qc.id,
                productionOrderId: qc.production_order_id,
                inspectedQty: Number(qc.inspected_qty ?? 0),
                acceptedQty: Number(qc.accepted_qty ?? 0),
                rejectedQty: Number(qc.rejected_qty ?? 0),
                inspectorName: qc.inspector_name || "",
                notes: qc.notes || "",
                checkedAt: qc.checked_at || "",
              }))
            : [],
          productionConsumptions: Array.isArray(d.productionConsumptions)
            ? d.productionConsumptions.map((pc: any) => ({
                id: pc.id,
                productionOrderId: pc.production_order_id,
                materialId: pc.material_id,
                reservedQty: Number(pc.reserved_qty ?? 0),
                consumedQty: Number(pc.consumed_qty ?? 0),
                unitCostSnapshot: Number(pc.unit_cost_snapshot ?? 0),
                totalCostSnapshot: Number(pc.total_cost_snapshot ?? 0),
                createdAt: pc.created_at || "",
              }))
            : [],
          fabricRolls: Array.isArray(d.fabricRolls)
            ? d.fabricRolls.map((r: any) => ({
                id: r.id,
                materialId: r.material_id,
                warehouseId: r.warehouse_id || undefined,
                purchaseId: r.purchase_id || undefined,
                rollCode: r.roll_code,
                dyeLot: r.dye_lot,
                shadeGroup: r.shade_group || "STD",
                fabricWidthCm: r.fabric_width_cm != null ? Number(r.fabric_width_cm) : undefined,
                initialLengthM: Number(r.initial_length_m ?? 0),
                remainingLengthM: Number(r.remaining_length_m ?? 0),
                reservedLengthM: Number(r.reserved_length_m ?? 0),
                unitCost: Number(r.unit_cost ?? 0),
                status: r.status || "AVAILABLE",
                notes: r.notes || undefined,
                createdAt: r.created_at || undefined,
              }))
            : [],
          fabricRemnants: Array.isArray(d.fabricRemnants)
            ? d.fabricRemnants.map((rm: any) => ({
                id: rm.id,
                materialId: rm.material_id,
                sourceRollId: rm.source_roll_id || undefined,
                sourceOrderId: rm.source_order_id || undefined,
                warehouseId: rm.warehouse_id || undefined,
                remnantCode: rm.remnant_code,
                dyeLot: rm.dye_lot,
                shadeGroup: rm.shade_group,
                clearLengthM: Number(rm.clear_length_m ?? 0),
                clearWidthCm: Number(rm.clear_width_cm ?? 0),
                reservedForOrderId: rm.reserved_for_order_id || undefined,
                status: rm.status || "AVAILABLE",
                notes: rm.notes || undefined,
                createdAt: rm.created_at || undefined,
              }))
            : [],
          cuttingPlans: Array.isArray(d.cuttingPlans)
            ? d.cuttingPlans.map((cp: any) => ({
                id: cp.id,
                productionOrderId: cp.production_order_id,
                planCode: cp.plan_code,
                markerLengthM: Number(cp.marker_length_m ?? 0),
                fabricWidthCm: Number(cp.fabric_width_cm ?? 0),
                sizeRatio: (cp.size_ratio_json || {}) as Record<string, number>,
                totalPlies: Number(cp.total_plies ?? 0),
                plannedPieces: Number(cp.planned_pieces ?? 0),
                actualPieces: Number(cp.actual_pieces ?? 0),
                endBitLossM: Number(cp.end_bit_loss_m ?? 0),
                status: cp.status || "DRAFT",
                cutBy: cp.cut_by || undefined,
                cutAt: cp.cut_at || undefined,
                notes: cp.notes || undefined,
                createdAt: cp.created_at || undefined,
              }))
            : [],
          cuttingPlanLays: Array.isArray(d.cuttingPlanLays)
            ? d.cuttingPlanLays.map((l: any) => ({
                id: l.id,
                cuttingPlanId: l.cutting_plan_id,
                rollId: l.roll_id,
                plyFrom: Number(l.ply_from ?? 1),
                plyTo: Number(l.ply_to ?? 1),
                lengthUsedM: Number(l.length_used_m ?? 0),
                shadeGroupSnapshot: l.shade_group_snapshot || "STD",
                dyeLotSnapshot: l.dye_lot_snapshot || "",
              }))
            : [],
          productionBundles: Array.isArray(d.productionBundles)
            ? d.productionBundles.map((b: any) => ({
                id: b.id,
                productionOrderId: b.production_order_id,
                cuttingPlanId: b.cutting_plan_id || undefined,
                rollId: b.roll_id || undefined,
                bundleCode: b.bundle_code,
                qrToken: b.qr_token,
                color: b.color || "",
                size: b.size || "",
                dyeLot: b.dye_lot || undefined,
                shadeGroup: b.shade_group || undefined,
                plyRange: b.ply_range || undefined,
                partCountPerPiece: Number(b.part_count_per_piece ?? 1),
                qtyPieces: Number(b.qty_pieces ?? 0),
                recutOfBundleId: b.recut_of_bundle_id || undefined,
                currentStageCode: b.current_stage_code || "CUTTING",
                status: b.status || "BUNDLED_PENDING_QC",
                qcReleasedAt: b.qc_released_at || undefined,
                qcReleasedBy: b.qc_released_by || undefined,
                holdReason: b.hold_reason || undefined,
                createdAt: b.created_at || undefined,
              }))
            : [],
        }));
      }
    } catch {
      setSyncStatus("offline");
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    setAuthUser(null);
    setState(EMPTY_STATE);
    setSyncStatus("offline");
  }, []);

  useEffect(() => {
    refreshFromServer();
  }, [refreshFromServer]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem("atelier_theme");
      if (saved === "dark" || saved === "light") {
        setThemeState(saved);
        document.documentElement.classList.toggle("dark", saved === "dark");
        return;
      }
    } catch {
      // ignore storage access errors
    }
    const isDomDark = document.documentElement.classList.contains("dark");
    setThemeState(isDomDark ? "dark" : "light");
  }, []);

  const dispatchMutation = useCallback(
    async (action: string, payload: Record<string, any>) => {
      setSyncStatus("syncing");
      setToastError(null);
      try {
        const res = await fetch("/api/atelier", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, payload }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const code = typeof json?.error?.code === "string" ? json.error.code : "";
          setToastError(
            lang === "ar"
              ? `تعذر حفظ العملية في قاعدة البيانات${code ? ` (${code})` : ""}. تحقق من الصلاحيات أو البيانات المدخلة.`
              : `Impossible d'enregistrer l'opération${code ? ` (${code})` : ""}. Vérifiez vos permissions ou les champs saisis.`
          );
          setSyncStatus("synced");
          return { ok: false, data: json };
        }
        await refreshFromServer();
        return { ok: true, data: json };
      } catch {
        setToastError(
          lang === "ar"
            ? "انقطع الاتصال بالخادم أثناء الحفظ."
            : "Connexion au serveur interrompue."
        );
        setSyncStatus("offline");
        return { ok: false };
      }
    },
    [lang, refreshFromServer]
  );

  const addMaterial = async (mat: Omit<MaterialItem, "id"> & { lotReference?: string }) =>
    dispatchMutation("CREATE_MATERIAL", {
      sku: mat.code,
      nameAr: mat.nameAr,
      nameFr: mat.nameFr || mat.nameAr,
      categoryId: mat.category || "MATERIAL",
      supplierId: mat.supplierId || null,
      warehouseId: mat.warehouseId || null,
      lotReference: mat.lotReference || undefined,
      color: mat.color || undefined,
      unit: mat.unit || "m",
      openingQty: Number(mat.stock) || 0,
      minStockThreshold: Number(mat.minStock) || 0,
      unitCost: Number(mat.cost) || 0,
      storageLocation: mat.location || "RACK-A1",
      primaryImageUrl: mat.image || undefined,
      description: mat.description || undefined,
    });

  const updateMaterial = async (mat: MaterialItem) =>
    dispatchMutation("UPDATE_MATERIAL", {
      id: mat.id,
      sku: mat.code,
      nameAr: mat.nameAr,
      nameFr: mat.nameFr || mat.nameAr,
      categoryId: mat.category || "MATERIAL",
      supplierId: mat.supplierId || null,
      warehouseId: mat.warehouseId || null,
      color: mat.color || undefined,
      unit: mat.unit,
      minStockThreshold: Number(mat.minStock) || 0,
      storageLocation: mat.location || "RACK-A1",
      description: mat.description || undefined,
    });

  const adjustStock = async (
    materialId: string,
    delta: number,
    reason: string,
    extra?: { warehouseId?: string; lotReference?: string }
  ) => {
    const qty = Math.abs(Number(delta) || 0);
    if (qty <= 0) return { ok: false };
    return dispatchMutation("ADJUST_MATERIAL_STOCK", {
      materialId,
      direction: delta >= 0 ? "IN" : "OUT",
      quantity: qty,
      reason: reason || "Manual atelier adjustment",
      warehouseId: extra?.warehouseId || null,
      lotReference: extra?.lotReference || undefined,
      idempotencyKey: makeIdempotencyKey("adj"),
    });
  };

  const addSupplier = async (sup: { name: string; city: string; phone: string; specialty: string }) =>
    dispatchMutation("CREATE_SUPPLIER", {
      name: sup.name,
      phone: sup.phone,
      city: sup.city || "Alger",
      notes: sup.specialty || undefined,
    });

  const addPurchase = async (p: {
    supplierId: string;
    warehouseId?: string;
    lotReference?: string;
    itemsSummary: string;
    total: number;
    paid: number;
    materialId?: string;
    quantity?: number;
  }) => {
    const matId = p.materialId || state.materials[0]?.id;
    if (!matId) {
      setToastError(
        lang === "ar"
          ? "أضف مادة أولية واحدة على الأقل قبل تسجيل فاتورة شراء."
          : "Ajoutez au moins une matière première avant d'enregistrer un achat."
      );
      return { ok: false };
    }
    const qty = Math.max(1, Number(p.quantity) || 1);
    const unitPrice = Number((Number(p.total) / qty).toFixed(2));
    return dispatchMutation("CREATE_AND_RECEIVE_PURCHASE", {
      supplierId: p.supplierId,
      warehouseId: p.warehouseId || null,
      lotReference: p.lotReference || undefined,
      purchaseDate: getAlgiersDateIso(),
      paymentMethod: "CASH",
      paidAmount: Number(p.paid) || 0,
      receiveImmediately: true,
      notes: p.itemsSummary || undefined,
      idempotencyKey: makeIdempotencyKey("pur"),
      items: [{ materialId: matId, orderedQty: qty, receivedQty: qty, unitPrice, discountAmount: 0 }],
    });
  };

  const addModel = async (mod: any) => {
    const bomItems = Array.isArray(mod.bom)
      ? mod.bom.map((b: any) => ({
          materialId: b.materialId,
          quantityPerUnit: Number(b.qtyPerUnit) || 1,
          wastagePercent: Number(b.wastePct) || 0,
          stageNote: b.note || undefined,
        }))
      : [];

    if (bomItems.length === 0 && !mod.skipBom) {
      setToastError(
        lang === "ar"
          ? "يجب إضافة مادة أولية واحدة على الأقل إلى المخزون لإنشاء بطاقة BOM للموديل."
          : "Ajoutez au moins une matière première avant de créer un modèle avec BOM."
      );
      return { ok: false };
    }

    return dispatchMutation("CREATE_MODEL_WITH_BOM", {
      code: mod.code,
      nameAr: mod.nameAr,
      nameFr: mod.nameFr || mod.nameAr,
      categoryId: mod.category || "MODEL",
      description: mod.description || undefined,
      availableColors: Array.isArray(mod.colors) && mod.colors.length > 0 ? mod.colors : ["Noir"],
      availableSizes: Array.isArray(mod.sizes) && mod.sizes.length > 0 ? mod.sizes : ["S", "M", "L"],
      expectedProductionHours: Number(mod.expectedProductionHours) || 6,
      estimatedLaborCost: Number(mod.laborCost) || 0,
      estimatedOverheadCost: Number(mod.overheadCost) || 0,
      defaultSellingPrice: Number(mod.retailPrice) || 0,
      primaryImageUrl: mod.coverImageUrl || mod.image || null,
      frontImageUrl: mod.frontImageUrl || null,
      backImageUrl: mod.backImageUrl || null,
      sideImageUrl: mod.sideImageUrl || null,
      detailImageUrl: mod.detailImageUrl || null,
      bomItems,
      variants: Array.isArray(mod.variants) ? mod.variants : undefined,
    });
  };

  const updateModel = async (patch: Record<string, any>) => dispatchMutation("UPDATE_MODEL", patch);
  const archiveModel = async (id: string) => dispatchMutation("DELETE_MODEL", { id });

  const createFinishedProduct = async (payload: {
    modelId: string;
    sku: string;
    barcode?: string;
    variantColorHex?: string;
    reorderLevel?: number;
    nameAr: string;
    nameFr: string;
    color: string;
    size: string;
    qty: number;
    unitCost: number;
    sellingPrice: number;
    primaryImageUrl?: string | null;
    warehouseId?: string | null;
    reason?: string;
  }) => dispatchMutation("CREATE_FINISHED_PRODUCT", payload);

  const receiveFinishedStock = async (payload: {
    items: Array<{
      finishedProductId: string;
      quantity: number;
      unitCost?: number;
      sellingPrice?: number;
    }>;
    warehouseId?: string | null;
    reason: string;
  }) =>
    dispatchMutation("RECEIVE_FINISHED_STOCK", {
      ...payload,
      idempotencyKey: makeIdempotencyKey("fpr"),
    });

  const createProductionOrder = async (orderInput: {
    modelId: string;
    size: string;
    color: string;
    qty: number;
    artisan: string;
    dueDate?: string;
    packagingCost?: number;
    stageCode?: string;
  }) =>
    dispatchMutation("CREATE_PRODUCTION_ORDER", {
      modelId: orderInput.modelId,
      color: orderInput.color || "Noir",
      size: orderInput.size || "M",
      requestedQty: Math.max(1, Number(orderInput.qty) || 1),
      plannedStartDate: getAlgiersDateIso(),
      expectedCompletionDate: orderInput.dueDate || getAlgiersDateIso(),
      assignedNotes: orderInput.artisan || undefined,
      stageCode: orderInput.stageCode || state.productionStages.find((s) => s.isActive)?.code || "CUTTING",
      idempotencyKey: makeIdempotencyKey("po"),
    });

  const assignProductionOrder = async (orderId: string, assignedNotes: string) =>
    dispatchMutation("ASSIGN_PRODUCTION_ORDER", { orderId, assignedNotes });

  const updateProductionOrderStage = async (
    orderId: string,
    stageCode: string,
    extra?: { status?: string; qcNotes?: string; scrapReason?: string }
  ) =>
    dispatchMutation("UPDATE_PRODUCTION_ORDER_STAGE", {
      orderId,
      stageCode,
      ...extra,
    });

  const completeProductionOrder = async (params: {
    productionOrderId: string;
    producedQty: number;
    acceptedQty: number;
    rejectedQty: number;
    directLaborCost: number;
    qcNotes?: string;
    scrapReason?: string;
  }) =>
    dispatchMutation("COMPLETE_PRODUCTION_ORDER", {
      ...params,
      wastePercent: 0,
      idempotencyKey: makeIdempotencyKey("poc"),
    });

  const advanceProductionStage = async (orderId: string) => {
    const order = state.productionOrders.find((p) => p.id === orderId);
    if (!order) return { ok: false };
    return completeProductionOrder({
      productionOrderId: orderId,
      producedQty: order.qty,
      acceptedQty: order.qty,
      rejectedQty: 0,
      directLaborCost: order.laborCost ?? 0,
    });
  };

  const completeSale = async (saleInput: {
    customerId: string;
    items: InvoiceItemRecord["items"];
    discount: number;
    paidAmount: number;
    method: string;
    dueDate?: string;
    notes?: string;
  }) =>
    dispatchMutation("CREATE_POS_SALE", {
      customerId: saleInput.customerId || "WALKIN",
      paymentMethod: saleInput.method || "CASH",
      orderDiscountAmount: Number(saleInput.discount) || 0,
      amountReceived: Number(saleInput.paidAmount) || 0,
      dueDate: saleInput.dueDate || getAlgiersDateIso(),
      notes: saleInput.notes?.trim() || undefined,
      idempotencyKey: makeIdempotencyKey("sale"),
      items: saleInput.items.map((it) => ({
        finishedProductId: it.variantId,
        quantity: it.qty,
        lineDiscount: Math.max(0, Number(it.lineDiscount) || 0),
      })),
    });

  const recordInvoicePayment = async (invoiceId: string, amount: number, method: string) =>
    dispatchMutation("RECORD_PAYMENT", {
      invoiceId,
      amount: Number(amount) || 0,
      paymentMethod: method || "CASH",
      paymentDate: getAlgiersDateIso(),
      idempotencyKey: makeIdempotencyKey("pay"),
    });

  const addCustomer = async (cust: {
    name: string;
    city: string;
    phone: string;
    tier: string;
    measurements: string;
  }) =>
    dispatchMutation("CREATE_CUSTOMER", {
      fullName: cust.name,
      phone: cust.phone,
      wilaya: cust.city || "Alger",
      measurements: cust.measurements ? { notes: cust.measurements } : {},
      notes: cust.tier || undefined,
    });

  const addExpense = async (exp: {
    category: string;
    labelAr: string;
    labelFr: string;
    amount: number;
    method: string;
  }) =>
    dispatchMutation("RECORD_EXPENSE", {
      categoryId: exp.category || "EXPENSE",
      titleAr: exp.labelAr,
      titleFr: exp.labelFr || exp.labelAr,
      amount: Number(exp.amount) || 0,
      paymentMethod: exp.method || "CASH",
      expenseDate: getAlgiersDateIso(),
      idempotencyKey: makeIdempotencyKey("exp"),
    });

  const recordRefund = async (payload: {
    invoiceId: string;
    amount: number;
    refundMethod: string;
    reason: string;
    returnCondition?: "RESTOCK" | "QUARANTINE_DAMAGED" | "NO_PHYSICAL_RETURN";
  }) =>
    dispatchMutation("RECORD_REFUND", {
      invoiceId: payload.invoiceId,
      amount: Number(payload.amount) || 0,
      refundMethod: payload.refundMethod || "CASH",
      reason: payload.reason,
      returnCondition: payload.returnCondition || "RESTOCK",
      refundDate: getAlgiersDateIso(),
      idempotencyKey: makeIdempotencyKey("ref"),
    });

  const cancelSale = async (saleId: string) =>
    dispatchMutation("CANCEL_SALE", { id: saleId });

  const updateSaleNotes = async (saleId: string, notes: string) =>
    dispatchMutation("UPDATE_SALE", { id: saleId, notes });

  const recordSupplierPayment = async (payload: {
    supplierId: string;
    amount: number;
    paymentMethod: string;
    purchaseId?: string;
    notes?: string;
  }) =>
    dispatchMutation("RECORD_SUPPLIER_PAYMENT", {
      supplierId: payload.supplierId,
      amount: Number(payload.amount) || 0,
      paymentMethod: payload.paymentMethod || "CASH",
      purchaseId: payload.purchaseId || undefined,
      notes: payload.notes || undefined,
      idempotencyKey: makeIdempotencyKey("spay"),
    });

  const updateCustomer = async (payload: {
    id: string;
    fullName?: string;
    phone?: string;
    wilaya?: string;
    address?: string;
    measurements?: Record<string, any>;
    notes?: string;
  }) => dispatchMutation("UPDATE_CUSTOMER", payload);

  const updateWorkshopSettings = async (patch: Record<string, any>) =>
    dispatchMutation("UPDATE_WORKSHOP_SETTINGS", patch);

  const upsertColor = async (payload: Record<string, any>) => dispatchMutation("UPSERT_COLOR", payload);
  const deleteColor = async (id: string) => dispatchMutation("DELETE_COLOR", { id });
  const upsertSize = async (payload: Record<string, any>) => dispatchMutation("UPSERT_SIZE", payload);
  const deleteSize = async (id: string) => dispatchMutation("DELETE_SIZE", { id });
  const upsertUnit = async (payload: Record<string, any>) => dispatchMutation("UPSERT_UNIT", payload);
  const deleteUnit = async (id: string) => dispatchMutation("DELETE_UNIT", { id });
  const upsertCategory = async (payload: Record<string, any>) => dispatchMutation("UPSERT_CATEGORY", payload);
  const deleteCategory = async (id: string) => dispatchMutation("DELETE_CATEGORY", { id });
  const upsertProductionStage = async (payload: Record<string, any>) => dispatchMutation("UPSERT_PRODUCTION_STAGE", payload);
  const deleteProductionStage = async (id: string) => dispatchMutation("DELETE_PRODUCTION_STAGE", { id });
  const upsertWarehouse = async (payload: Record<string, any>) => dispatchMutation("UPSERT_WAREHOUSE", payload);
  const deleteWarehouse = async (id: string) => dispatchMutation("DELETE_WAREHOUSE", { id });
  const upsertFabricRoll = async (payload: Record<string, any>) => dispatchMutation("UPSERT_FABRIC_ROLL", payload);
  const recordFabricRemnant = async (payload: Record<string, any>) => dispatchMutation("RECORD_FABRIC_REMNANT", payload);
  const createCuttingPlan = async (payload: Record<string, any>) => dispatchMutation("CREATE_CUTTING_PLAN", payload);
  const generateBundlesFromCut = async (payload: Record<string, any>) =>
    dispatchMutation("GENERATE_BUNDLES_FROM_CUT", payload);
  const releaseOrHoldBundle = async (payload: Record<string, any>) =>
    dispatchMutation("RELEASE_OR_HOLD_BUNDLE", payload);
  const createRecutBundle = async (payload: Record<string, any>) => dispatchMutation("CREATE_RECUT_BUNDLE", payload);

  const kpis = useMemo(() => {
    const totalSales = state.invoices.reduce((a, b) => a + b.total, 0);
    const totalCollected = state.invoices.reduce((a, b) => a + b.paid, 0);
    const receivables = Math.max(0, totalSales - totalCollected);
    const totalExpenses = state.expenses.reduce((a, b) => a + b.amount, 0);
    const rawStockValue = state.materials.reduce((a, b) => a + b.stock * b.cost, 0);
    const finishedStockRetailValue = state.finishedProducts.reduce((a, b) => a + b.stock * b.price, 0);
    const finishedUnitsCount = state.finishedProducts.reduce((a, b) => a + b.stock, 0);
    const lowStockMaterials = state.materials.filter((m) => m.stock <= m.minStock);
    const activeProductionCount = state.productionOrders.filter((p) => p.status !== "COMPLETED").length;
    return {
      currentDateIso: getAlgiersDateIso(),
      totalSales,
      totalCollected,
      receivables,
      totalExpenses,
      netProfit: totalCollected - totalExpenses,
      rawStockValue,
      finishedStockRetailValue,
      finishedUnitsCount,
      lowStockMaterials,
      activeProductionCount,
    };
  }, [state]);

  return (
    <AtelierContext.Provider
      value={{
        state,
        lang,
        theme,
        setLang,
        setTheme,
        searchQuery,
        setSearchQuery,
        syncStatus,
        authLoading,
        toastError,
        clearToastError,
        kpis,
        dispatchMutation,
        addMaterial,
        updateMaterial,
        adjustStock,
        createProductionOrder,
        assignProductionOrder,
        updateProductionOrderStage,
        completeProductionOrder,
        advanceProductionStage,
        completeSale,
        recordInvoicePayment,
        addExpense,
        authUser,
        setAuthUser,
        logout,
        refreshFromServer,
        addSupplier,
        addPurchase,
        addModel,
        updateModel,
        archiveModel,
        createFinishedProduct,
        receiveFinishedStock,
        addCustomer,
        updateCustomer,
        recordRefund,
        cancelSale,
        updateSaleNotes,
        recordSupplierPayment,
        updateWorkshopSettings,
        upsertColor,
        deleteColor,
        upsertSize,
        deleteSize,
        upsertUnit,
        deleteUnit,
        upsertCategory,
        deleteCategory,
        upsertProductionStage,
        deleteProductionStage,
        upsertWarehouse,
        deleteWarehouse,
        upsertFabricRoll,
        recordFabricRemnant,
        createCuttingPlan,
        generateBundlesFromCut,
        releaseOrHoldBundle,
        createRecutBundle,
      }}
    >
      {children}
    </AtelierContext.Provider>
  );
}

export function useAtelierStore() {
  const ctx = useContext(AtelierContext);
  if (!ctx) throw new Error("useAtelierStore must be used inside AtelierStoreProvider");
  return ctx;
}
