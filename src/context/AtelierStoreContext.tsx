"use client";

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";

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
  const rounded = Math.round(Number(amount) || 0);
  const formatted = new Intl.NumberFormat(lang === "ar" ? "ar-DZ" : "fr-DZ").format(rounded);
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
  location: string;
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
  supplierId: string;
  date: string;
  total: number;
  paid: number;
  status: string;
  itemsSummary: string;
}

export interface ModelItem {
  id: string;
  code: string;
  nameAr: string;
  nameFr: string;
  category: string;
  sizes: string[];
  laborCost: number;
  overheadCost: number;
  retailPrice: number;
  image: string;
  bom: Array<{ materialId: string; qtyPerUnit: number; wastePct: number }>;
}

export interface FinishedProductItem {
  id: string;
  code: string;
  modelId: string;
  nameAr: string;
  nameFr: string;
  size: string;
  color: string;
  stock: number;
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
  stage: string;
  progress: number;
  artisan: string;
  dueDate: string;
  laborCost?: number;
  overheadCost?: number;
  totalCost: number;
  packagingCost: number;
}

export interface CustomerItem {
  id: string;
  name: string;
  city: string;
  phone: string;
  tier: string;
  measurements: string;
  totalSpent: number;
  balance: number;
}

export interface InvoiceItemRecord {
  id: string;
  invoiceNumber?: string;
  customerId: string;
  date: string;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  method: string;
  status: string;
  items: Array<{
    variantId: string;
    code: string;
    nameAr: string;
    nameFr: string;
    size: string;
    color: string;
    qty: number;
    unitPrice: number;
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
    name: "دار عفاف الأصلي للأزياء الراقية — Maison AFAF EL ASSLI",
    city: "الجزائر العاصمة — Alger",
    currency: "DZD",
    timezone: "Africa/Algiers",
    taxId: "",
    address: "الجزائر العاصمة — Alger",
  },
  categories: [] as Array<{ id: string; code: string; domain: string; nameAr: string; nameFr: string }>,
  materials: [] as MaterialItem[],
  suppliers: [] as SupplierItem[],
  purchases: [] as PurchaseItemRecord[],
  models: [] as ModelItem[],
  productionOrders: [] as ProductionOrderItem[],
  finishedProducts: [] as FinishedProductItem[],
  customers: [] as CustomerItem[],
  invoices: [] as InvoiceItemRecord[],
  expenses: [] as ExpenseItem[],
};

const AtelierContext = createContext<any>(null);

export function AtelierStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(EMPTY_STATE);
  const [lang, setLang] = useState<Language>("ar");
  const [theme, setTheme] = useState<ThemeMode>("light");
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
        setState((prev) => ({
          workshop: d.settings
            ? {
                name: d.settings.workshop_name_ar || d.settings.workshop_name_fr || prev.workshop.name,
                address: d.settings.address_ar || d.settings.address_fr || prev.workshop.address,
                taxId: d.settings.tax_id_nif || "",
                city: d.settings.address_fr || prev.workshop.city,
                currency: d.settings.currency || "DZD",
                timezone: d.settings.timezone || "Africa/Algiers",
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
                location: m.storage_location || "RACK-A1",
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
                supplierId: p.supplier_id,
                date: p.purchase_date || getAlgiersDateIso(),
                total: Number(p.total_amount ?? 0),
                paid: Number(p.paid_amount ?? 0),
                status: p.payment_status || "UNPAID",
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
                sizes: Array.isArray(mod.sizes_available) ? mod.sizes_available : ["S", "M", "L"],
                laborCost: Number(mod.default_labor_cost ?? 0),
                overheadCost: Number(mod.default_overhead_cost ?? 0),
                retailPrice: Number(mod.suggested_selling_price ?? 0),
                image: mod.cover_image_url || "",
                bom: [],
              }))
            : [],
          productionOrders: Array.isArray(d.productionOrders)
            ? d.productionOrders.map((po: any) => ({
                id: po.id,
                code: po.order_number || po.id,
                modelId: po.model_id,
                size: po.size_label || "M",
                color: po.color_label || "",
                qty: Number(po.target_qty ?? 0),
                stage: po.status === "COMPLETED" ? "Completed" : po.current_stage_code || "Cutting",
                progress: po.status === "COMPLETED" ? 100 : 50,
                artisan: po.assigned_artisan || "",
                dueDate: po.due_date || getAlgiersDateIso(),
                laborCost: Number(po.labor_cost_total ?? 0),
                overheadCost: Number(po.overhead_cost_total ?? 0),
                totalCost: Number(po.total_order_cost ?? 0),
                packagingCost: Number(po.packaging_cost_total ?? 0),
              }))
            : [],
          finishedProducts: Array.isArray(d.finishedProducts)
            ? d.finishedProducts.map((fp: any) => ({
                id: fp.id,
                code: fp.sku || fp.id,
                modelId: fp.model_id,
                nameAr: fp.name_ar || "",
                nameFr: fp.name_fr || "",
                size: fp.size_label || "M",
                color: fp.color_label || "",
                stock: Number(fp.on_hand_qty ?? 0),
                cost: Number(fp.unit_cost ?? 0),
                price: Number(fp.selling_price ?? 0),
                image: fp.primary_image_url || "",
              }))
            : [],
          customers: Array.isArray(d.customers)
            ? d.customers.map((c: any) => ({
                id: c.id,
                name: c.full_name,
                city: c.wilaya || c.address || "",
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
            ? d.invoices.map((inv: any) => ({
                id: inv.id,
                invoiceNumber: inv.invoice_number,
                customerId: inv.customer_id || "",
                date: inv.issue_date || getAlgiersDateIso(),
                subtotal: Number(inv.subtotal ?? 0),
                discount: Number(inv.discount_amount ?? 0),
                total: Number(inv.total_amount ?? 0),
                paid: Number(inv.paid_amount ?? 0),
                method: "",
                status: inv.payment_status || "UNPAID",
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
                    }))
                  : [],
              }))
            : [],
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
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
  }, [theme]);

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
          setToastError(
            lang === "ar"
              ? "تعذر حفظ العملية في قاعدة البيانات. تحقق من الصلاحيات أو البيانات المدخلة."
              : "Impossible d'enregistrer l'opération. Vérifiez vos permissions ou les champs saisis."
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

  const addMaterial = async (mat: Omit<MaterialItem, "id">) => {
    return dispatchMutation("CREATE_MATERIAL", {
      sku: mat.code,
      nameAr: mat.nameAr,
      nameFr: mat.nameFr || mat.nameAr,
      categoryId: mat.category || "MATERIAL",
      supplierId: mat.supplierId || null,
      color: mat.color || undefined,
      unit: mat.unit || "m",
      openingQty: Number(mat.stock) || 0,
      minStockThreshold: Number(mat.minStock) || 0,
      unitCost: Number(mat.cost) || 0,
      storageLocation: mat.location || "RACK-A1",
    });
  };

  const updateMaterial = async (mat: MaterialItem) => {
    return dispatchMutation("UPDATE_MATERIAL", {
      id: mat.id,
      sku: mat.code,
      nameAr: mat.nameAr,
      nameFr: mat.nameFr || mat.nameAr,
      categoryId: mat.category || undefined,
      supplierId: mat.supplierId || null,
      color: mat.color || undefined,
      unit: mat.unit,
      minStockThreshold: Number(mat.minStock) || 0,
      storageLocation: mat.location || "RACK-A1",
    });
  };

  const adjustStock = async (materialId: string, delta: number, reason: string) => {
    const qty = Math.abs(Number(delta) || 0);
    if (qty <= 0) return { ok: false };
    return dispatchMutation("ADJUST_MATERIAL_STOCK", {
      materialId,
      direction: delta >= 0 ? "IN" : "OUT",
      quantity: qty,
      reason: reason || "Manual atelier adjustment",
      idempotencyKey: makeIdempotencyKey("adj"),
    });
  };

  const addSupplier = async (sup: { name: string; city: string; phone: string; specialty: string }) => {
    return dispatchMutation("CREATE_SUPPLIER", {
      name: sup.name,
      phone: sup.phone,
      city: sup.city || "Alger",
      notes: sup.specialty || undefined,
    });
  };

  const addPurchase = async (p: {
    supplierId: string;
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
        }))
      : [];

    if (bomItems.length === 0) {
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
      availableColors: Array.isArray(mod.colors) && mod.colors.length > 0 ? mod.colors : ["Noir"],
      availableSizes: Array.isArray(mod.sizes) && mod.sizes.length > 0 ? mod.sizes : ["S", "M", "L"],
      expectedProductionHours: Number(mod.expectedProductionHours) || 6,
      estimatedLaborCost: Number(mod.laborCost) || 0,
      defaultSellingPrice: Number(mod.retailPrice) || 0,
      primaryImageUrl: mod.image || undefined,
      bomItems,
    });
  };

  const createProductionOrder = async (orderInput: {
    modelId: string;
    size: string;
    color: string;
    qty: number;
    artisan: string;
    dueDate: string;
    packagingCost: number;
  }) => {
    return dispatchMutation("CREATE_PRODUCTION_ORDER", {
      modelId: orderInput.modelId,
      color: orderInput.color || "Noir",
      size: orderInput.size || "M",
      requestedQty: Math.max(1, Number(orderInput.qty) || 1),
      plannedStartDate: getAlgiersDateIso(),
      expectedCompletionDate: orderInput.dueDate || getAlgiersDateIso(),
      assignedNotes: orderInput.artisan || undefined,
      idempotencyKey: makeIdempotencyKey("po"),
    });
  };

  const advanceProductionStage = async (orderId: string) => {
    const order = state.productionOrders.find((p) => p.id === orderId);
    if (!order) return { ok: false };
    // Send direct labor cost only (never totalCost, which already includes overheadCost)
    return dispatchMutation("COMPLETE_PRODUCTION_ORDER", {
      productionOrderId: orderId,
      producedQty: order.qty,
      acceptedQty: order.qty,
      rejectedQty: 0,
      wastePercent: 0,
      directLaborCost: order.laborCost ?? 0,
      idempotencyKey: makeIdempotencyKey("poc"),
    });
  };

  const completeSale = async (saleInput: {
    customerId: string;
    items: InvoiceItemRecord["items"];
    discount: number;
    paidAmount: number;
    method: string;
  }) => {
    return dispatchMutation("CREATE_POS_SALE", {
      customerId: saleInput.customerId || "WALKIN",
      paymentMethod: saleInput.method || "CASH",
      orderDiscountAmount: Number(saleInput.discount) || 0,
      amountReceived: Number(saleInput.paidAmount) || 0,
      dueDate: getAlgiersDateIso(),
      idempotencyKey: makeIdempotencyKey("sale"),
      items: saleInput.items.map((it) => ({
        finishedProductId: it.variantId,
        quantity: it.qty,
        lineDiscount: 0,
      })),
    });
  };

  const recordInvoicePayment = async (invoiceId: string, amount: number, method: string) => {
    return dispatchMutation("RECORD_PAYMENT", {
      invoiceId,
      amount: Number(amount) || 0,
      paymentMethod: method || "CASH",
      paymentDate: getAlgiersDateIso(),
      idempotencyKey: makeIdempotencyKey("pay"),
    });
  };

  const addCustomer = async (cust: {
    name: string;
    city: string;
    phone: string;
    tier: string;
    measurements: string;
  }) => {
    return dispatchMutation("CREATE_CUSTOMER", {
      fullName: cust.name,
      phone: cust.phone,
      wilaya: cust.city || "Alger",
      measurements: cust.measurements ? { notes: cust.measurements } : {},
      notes: cust.tier || undefined,
    });
  };

  const addExpense = async (exp: {
    category: string;
    labelAr: string;
    labelFr: string;
    amount: number;
    method: string;
  }) => {
    return dispatchMutation("RECORD_EXPENSE", {
      categoryId: exp.category || "EXPENSE",
      titleAr: exp.labelAr,
      titleFr: exp.labelFr || exp.labelAr,
      amount: Number(exp.amount) || 0,
      paymentMethod: exp.method || "CASH",
      expenseDate: getAlgiersDateIso(),
      idempotencyKey: makeIdempotencyKey("exp"),
    });
  };

  const updateWorkshopSettings = async (patch: { name?: string; address?: string; taxId?: string }) => {
    return dispatchMutation("UPDATE_WORKSHOP_SETTINGS", {
      workshopNameAr: patch.name,
      workshopNameFr: patch.name,
      addressAr: patch.address,
      addressFr: patch.address,
    });
  };

  const kpis = useMemo(() => {
    const totalSales = state.invoices.reduce((a, b) => a + b.total, 0);
    const totalCollected = state.invoices.reduce((a, b) => a + b.paid, 0);
    const receivables = Math.max(0, totalSales - totalCollected);
    const totalExpenses = state.expenses.reduce((a, b) => a + b.amount, 0);
    const rawStockValue = state.materials.reduce((a, b) => a + b.stock * b.cost, 0);
    const finishedStockRetailValue = state.finishedProducts.reduce((a, b) => a + b.stock * b.price, 0);
    const finishedUnitsCount = state.finishedProducts.reduce((a, b) => a + b.stock, 0);
    const lowStockMaterials = state.materials.filter((m) => m.stock <= m.minStock);
    const activeProductionCount = state.productionOrders.filter((p) => p.stage !== "Completed").length;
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
        addCustomer,
        updateWorkshopSettings,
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
