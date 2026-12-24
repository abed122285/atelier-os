import type {
  AuthUserSession,
  FinishedProductItem,
  InvoiceItemRecord,
  Language,
  MaterialItem,
  ModelItem,
  ProductionOrderItem,
} from "@/context/AtelierStoreContext";
import { formatInvoiceDZD } from "@/lib/invoice-format";

export type DashboardTabKey = "overview" | "production" | "finance";
export type PeriodKey = "TODAY" | "7D" | "30D" | "90D" | "ALL";

export type DashboardNavTarget =
  | "inventory"
  | "purchases"
  | "suppliers"
  | "production"
  | "pos"
  | "invoices"
  | "payments"
  | "models"
  | "finance"
  | "customers";

/** Critically-damped, interruptible Apple Fluid spring */
export const FLUID_SPRING = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.35,
};

export const V15_ACCENTS = {
  wine: "#4A1525",
  gold: "#C5A059",
  blue: "#2563EB",
  blueDark: "#60A5FA",
  emerald: "#059669",
  emeraldDark: "#34D399",
  amber: "#D97706",
  amberDark: "#FBBF24",
  rose: "#E11D48",
  roseDark: "#FB7185",
  indigo: "#7C3AED",
  indigoDark: "#A78BFA",
  slate: "#64748B",
  slateDark: "#94A3B8",
} as const;

export const PERIOD_OPTIONS: Array<{ key: PeriodKey; ar: string; fr: string; days: number | null }> = [
  { key: "TODAY", ar: "اليوم", fr: "Auj.", days: 1 },
  { key: "7D", ar: "7 أيام", fr: "7 j", days: 7 },
  { key: "30D", ar: "30 يوم", fr: "30 j", days: 30 },
  { key: "90D", ar: "90 يوم", fr: "90 j", days: 90 },
  { key: "ALL", ar: "الكل", fr: "Tout", days: null },
];

export interface DashboardAccess {
  roleCode: string;
  allowedTabs: DashboardTabKey[];
  defaultTab: DashboardTabKey;
  canViewNetProfit: boolean;
  canViewCashFlow: boolean;
  canViewMargins: boolean;
  canViewClientReceivables: boolean;
  canViewSupplierDebt: boolean;
  canViewProductionFloor: boolean;
  canCreateSale: boolean;
  canCreateProduction: boolean;
  canCreatePurchase: boolean;
  canViewCustomers: boolean;
  canViewInventory: boolean;
  canViewFinance: boolean;
}

export function hasPerm(user: AuthUserSession | null, perm: string): boolean {
  if (!user) return false;
  if (user.accountType === "OWNER" || user.roleCode === "OWNER_ADMIN") return true;
  return (user.permissions || []).includes(perm);
}

/**
 * Enforces strict role-based tab & financial KPI visibility.
 * Production floor roles never see Net Profit, Cash Flow, or Receivables/Payables.
 * Sales POS roles never see BOM profit margins or supplier debt.
 */
export function resolveDashboardAccess(user: AuthUserSession | null): DashboardAccess {
  const roleCode = String(user?.roleCode || "").toUpperCase();
  const isOwner = user?.accountType === "OWNER" || roleCode === "OWNER_ADMIN";
  const isFinance = isOwner || roleCode === "ACCOUNTANT_FINANCE" || hasPerm(user, "finance.view");
  const isProductionRole = !isOwner && !isFinance && (roleCode === "PRODUCTION_MANAGER" || roleCode === "ATELIER_STAFF");
  const isSalesRole = !isOwner && !isFinance && !isProductionRole && (roleCode === "SALES_CASHIER" || roleCode === "SALES_POS");
  const isInventoryRole = !isOwner && !isFinance && !isProductionRole && !isSalesRole && roleCode === "INVENTORY_PURCHASING";

  const canCreateSale = hasPerm(user, "sales.create");
  const canCreateProduction = hasPerm(user, "production.create");
  const canCreatePurchase = hasPerm(user, "purchases.create");
  const canViewCustomers = hasPerm(user, "customers.view");
  const canViewInventory = hasPerm(user, "inventory.view");
  const canViewProductionFloor = isOwner || hasPerm(user, "production.view") || isProductionRole;

  if (isProductionRole) {
    return {
      roleCode,
      allowedTabs: ["production"],
      defaultTab: "production",
      canViewNetProfit: false,
      canViewCashFlow: false,
      canViewMargins: false,
      canViewClientReceivables: false,
      canViewSupplierDebt: false,
      canViewProductionFloor: true,
      canCreateSale: false,
      canCreateProduction,
      canCreatePurchase: false,
      canViewCustomers: false,
      canViewInventory,
      canViewFinance: false,
    };
  }

  if (isSalesRole) {
    return {
      roleCode,
      allowedTabs: ["overview", "finance"],
      defaultTab: "overview",
      canViewNetProfit: false,
      canViewCashFlow: false,
      canViewMargins: false,
      canViewClientReceivables: true,
      canViewSupplierDebt: false,
      canViewProductionFloor: false,
      canCreateSale,
      canCreateProduction: false,
      canCreatePurchase: false,
      canViewCustomers,
      canViewInventory: false,
      canViewFinance: false,
    };
  }

  if (isInventoryRole) {
    return {
      roleCode,
      allowedTabs: canViewProductionFloor ? ["overview", "production"] : ["overview"],
      defaultTab: "overview",
      canViewNetProfit: false,
      canViewCashFlow: false,
      canViewMargins: false,
      canViewClientReceivables: false,
      canViewSupplierDebt: hasPerm(user, "purchases.view"),
      canViewProductionFloor,
      canCreateSale: false,
      canCreateProduction: false,
      canCreatePurchase,
      canViewCustomers: false,
      canViewInventory: true,
      canViewFinance: false,
    };
  }

  // OWNER_ADMIN or ACCOUNTANT_FINANCE
  const tabs: DashboardTabKey[] = ["overview"];
  if (canViewProductionFloor) tabs.push("production");
  if (isFinance || hasPerm(user, "invoices.view")) tabs.push("finance");

  return {
    roleCode,
    allowedTabs: tabs,
    defaultTab: "overview",
    canViewNetProfit: isFinance,
    canViewCashFlow: isFinance,
    canViewMargins: isFinance,
    canViewClientReceivables: isOwner || isFinance || hasPerm(user, "invoices.view"),
    canViewSupplierDebt: isOwner || isFinance || hasPerm(user, "purchases.view"),
    canViewProductionFloor,
    canCreateSale,
    canCreateProduction,
    canCreatePurchase,
    canViewCustomers,
    canViewInventory,
    canViewFinance: isFinance,
  };
}

export function formatDzdPrecise(amount: number, lang: Language): string {
  return `${formatInvoiceDZD(amount)} ${lang === "ar" ? "د.ج" : "DZD"}`;
}

export function parseIsoDayMs(iso: string | undefined): number | null {
  if (!iso) return null;
  const clean = iso.slice(0, 10);
  const parsed = Date.parse(`${clean}T00:00:00Z`);
  return Number.isNaN(parsed) ? null : parsed;
}

export function computeDeltaPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
}

export function computeBomUnitCost(
  model: ModelItem | undefined,
  materialsById: Map<string, MaterialItem>
): number {
  if (!model) return 0;
  let matCost = 0;
  if (Array.isArray(model.bom) && model.bom.length > 0) {
    for (const line of model.bom) {
      const mat = materialsById.get(line.materialId);
      if (!mat) continue;
      const wasteFactor = 1 + Math.max(0, Number(line.wastePct || 0)) / 100;
      matCost += Number(line.qtyPerUnit || 0) * wasteFactor * Number(mat.cost || 0);
    }
  }
  const labor = Math.max(0, Number(model.laborCost || 0));
  const overhead = Math.max(0, Number(model.overheadCost || 0));
  return matCost > 0 ? matCost + labor + overhead : 0;
}

export function computeInvoicePeriodCogs(
  invoices: InvoiceItemRecord[],
  finishedProducts: FinishedProductItem[],
  models: ModelItem[],
  materials: MaterialItem[]
): { cogs: number; bomMatchedCount: number; fallbackCount: number; missingCount: number } {
  const matMap = new Map(materials.map((m) => [m.id, m]));
  const fpById = new Map(finishedProducts.map((fp) => [fp.id, fp]));
  const fpByCode = new Map(finishedProducts.map((fp) => [fp.code, fp]));
  const modelMap = new Map(models.map((m) => [m.id, m]));

  let cogs = 0;
  let bomMatchedCount = 0;
  let fallbackCount = 0;
  let missingCount = 0;

  for (const inv of invoices) {
    for (const it of inv.items || []) {
      const qty = Math.max(0, Number(it.qty || 0));
      if (qty <= 0) continue;
      const fp = fpById.get(it.variantId) || (it.code ? fpByCode.get(it.code) : undefined);
      const model = fp ? modelMap.get(fp.modelId) : undefined;
      const bomUnit = computeBomUnitCost(model, matMap);

      if (bomUnit > 0) {
        cogs += bomUnit * qty;
        bomMatchedCount += 1;
      } else if (fp && Number(fp.cost || 0) > 0) {
        cogs += Number(fp.cost) * qty;
        fallbackCount += 1;
      } else if (model && (Number(model.laborCost || 0) + Number(model.overheadCost || 0)) > 0) {
        cogs += (Number(model.laborCost || 0) + Number(model.overheadCost || 0)) * qty;
        fallbackCount += 1;
      } else {
        missingCount += 1;
      }
    }
  }

  return { cogs, bomMatchedCount, fallbackCount, missingCount };
}

export interface SizeStockoutAlert {
  modelId: string;
  modelNameAr: string;
  modelNameFr: string;
  color: string;
  zeroSizes: string[];
  availableSizes: string[];
  soldUnits: number;
}

/**
 * Finds top-selling models where at least 1 size variant hit 0 stock while
 * sibling sizes in the same model/color are still available.
 */
export function detectSizeStockouts(
  invoices: InvoiceItemRecord[],
  finishedProducts: FinishedProductItem[],
  models: ModelItem[]
): SizeStockoutAlert[] {
  const soldByModel = new Map<string, number>();
  const fpById = new Map(finishedProducts.map((fp) => [fp.id, fp]));
  const fpByCode = new Map(finishedProducts.map((fp) => [fp.code, fp]));
  const modelMap = new Map(models.map((m) => [m.id, m]));

  for (const inv of invoices) {
    if (inv.status === "CANCELLED") continue;
    for (const it of inv.items || []) {
      const fp = fpById.get(it.variantId) || (it.code ? fpByCode.get(it.code) : undefined);
      if (fp?.modelId) {
        soldByModel.set(fp.modelId, (soldByModel.get(fp.modelId) || 0) + Number(it.qty || 0));
      }
    }
  }

  const groups = new Map<string, { modelId: string; color: string; zero: string[]; avail: string[] }>();
  for (const fp of finishedProducts) {
    const key = `${fp.modelId}::${fp.color || ""}`;
    const g = groups.get(key) || { modelId: fp.modelId, color: fp.color || "", zero: [], avail: [] };
    if (Number(fp.stock || 0) <= 0) g.zero.push(fp.size);
    else g.avail.push(fp.size);
    groups.set(key, g);
  }

  const results: SizeStockoutAlert[] = [];
  for (const g of Array.from(groups.values())) {
    if (g.zero.length === 0 || g.avail.length === 0) continue;
    const mod = modelMap.get(g.modelId);
    results.push({
      modelId: g.modelId,
      modelNameAr: mod?.nameAr || g.modelId,
      modelNameFr: mod?.nameFr || g.modelId,
      color: g.color,
      zeroSizes: Array.from(new Set(g.zero)),
      availableSizes: Array.from(new Set(g.avail)),
      soldUnits: soldByModel.get(g.modelId) || 0,
    });
  }

  return results.sort((a, b) => b.soldUnits - a.soldUnits || b.zeroSizes.length - a.zeroSizes.length);
}

export function isOrderOverdue(po: ProductionOrderItem, todayIso: string): boolean {
  if (po.status === "COMPLETED" || po.status === "CANCELLED") return false;
  if (!po.dueDate) return false;
  return po.dueDate.slice(0, 10) < todayIso.slice(0, 10);
}
