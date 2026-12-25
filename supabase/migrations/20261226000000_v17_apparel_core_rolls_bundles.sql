-- =============================================================================
-- ATELIER OS V17.1 — Apparel Core: Dye Lots, Fabric Rolls, Remnants,
-- Cutting Plans, Marker/Lay Ratios & QR Production Bundles (Ticket de Paquet)
--
-- Idempotent migration for Supabase PostgreSQL 15/17.
-- Strict tenant scoping (organization_id), FORCE RLS TO authenticated,
-- zero anon/PUBLIC access, expand-only (zero breaking column drops).
-- =============================================================================

-- 1. Extend bill_of_material_items with optional size/color/marker attributes
ALTER TABLE public.bill_of_material_items
  ADD COLUMN IF NOT EXISTS color_code TEXT,
  ADD COLUMN IF NOT EXISTS size_code TEXT,
  ADD COLUMN IF NOT EXISTS marker_length_m NUMERIC(10,3),
  ADD COLUMN IF NOT EXISTS marker_width_cm NUMERIC(8,2),
  ADD COLUMN IF NOT EXISTS garments_in_marker INTEGER,
  ADD COLUMN IF NOT EXISTS gsm NUMERIC(8,2),
  ADD COLUMN IF NOT EXISTS shrinkage_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pattern_version TEXT DEFAULT 'v1',
  ADD COLUMN IF NOT EXISTS is_dtm BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_bomi_garments_in_marker'
      AND conrelid = 'public.bill_of_material_items'::regclass
  ) THEN
    ALTER TABLE public.bill_of_material_items
      ADD CONSTRAINT chk_bomi_garments_in_marker
      CHECK (garments_in_marker IS NULL OR garments_in_marker >= 1);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_bomi_shrinkage_pct'
      AND conrelid = 'public.bill_of_material_items'::regclass
  ) THEN
    ALTER TABLE public.bill_of_material_items
      ADD CONSTRAINT chk_bomi_shrinkage_pct
      CHECK (shrinkage_pct >= 0 AND shrinkage_pct <= 40);
  END IF;
END $$;

-- 2. Fabric Rolls Registry (Dye Lot & Shade Group 555)
CREATE TABLE IF NOT EXISTS public.fabric_rolls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE RESTRICT,
  warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL,
  purchase_id UUID REFERENCES public.purchases(id) ON DELETE SET NULL,
  roll_code TEXT NOT NULL,
  dye_lot TEXT NOT NULL,
  shade_group TEXT NOT NULL DEFAULT 'STD',
  fabric_width_cm NUMERIC(8,2) CHECK (fabric_width_cm IS NULL OR fabric_width_cm > 0),
  initial_length_m NUMERIC(12,3) NOT NULL CHECK (initial_length_m > 0),
  remaining_length_m NUMERIC(12,3) NOT NULL CHECK (remaining_length_m >= 0),
  reserved_length_m NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (reserved_length_m >= 0),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  status TEXT NOT NULL DEFAULT 'AVAILABLE'
    CHECK (status IN ('AVAILABLE', 'IN_USE', 'EXHAUSTED', 'QUARANTINED')),
  inspected_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, roll_code),
  CHECK (reserved_length_m <= remaining_length_m)
);

CREATE INDEX IF NOT EXISTS idx_fabric_rolls_org_mat_shade
  ON public.fabric_rolls(organization_id, material_id, dye_lot, shade_group)
  WHERE status = 'AVAILABLE';

-- 3. Fabric Remnants Registry (Usable Offcuts Tagged to Shade Group)
CREATE TABLE IF NOT EXISTS public.fabric_remnants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE RESTRICT,
  source_roll_id UUID REFERENCES public.fabric_rolls(id) ON DELETE SET NULL,
  source_order_id UUID REFERENCES public.production_orders(id) ON DELETE SET NULL,
  warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL,
  remnant_code TEXT NOT NULL,
  dye_lot TEXT NOT NULL,
  shade_group TEXT NOT NULL,
  clear_length_m NUMERIC(10,3) NOT NULL CHECK (clear_length_m > 0),
  clear_width_cm NUMERIC(8,2) NOT NULL CHECK (clear_width_cm > 0),
  reserved_for_order_id UUID REFERENCES public.production_orders(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'AVAILABLE'
    CHECK (status IN ('AVAILABLE', 'RESERVED', 'CONSUMED', 'SCRAPPED')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, remnant_code)
);

CREATE INDEX IF NOT EXISTS idx_fabric_remnants_org_mat_status
  ON public.fabric_remnants(organization_id, material_id, shade_group, status);

-- 4. Cutting Plans & Multi-Roll Ply Lays
CREATE TABLE IF NOT EXISTS public.cutting_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  production_order_id UUID NOT NULL REFERENCES public.production_orders(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL,
  marker_length_m NUMERIC(10,3) NOT NULL CHECK (marker_length_m > 0),
  fabric_width_cm NUMERIC(8,2) NOT NULL CHECK (fabric_width_cm > 0),
  size_ratio_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_plies INTEGER NOT NULL CHECK (total_plies >= 1),
  planned_pieces INTEGER NOT NULL CHECK (planned_pieces >= 1),
  actual_pieces INTEGER NOT NULL DEFAULT 0 CHECK (actual_pieces >= 0),
  end_bit_loss_m NUMERIC(10,3) NOT NULL DEFAULT 0 CHECK (end_bit_loss_m >= 0),
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'SPREADING', 'CUT', 'RELEASED', 'CANCELLED')),
  cut_by TEXT,
  cut_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, plan_code)
);

CREATE INDEX IF NOT EXISTS idx_cutting_plans_org_po
  ON public.cutting_plans(organization_id, production_order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.cutting_plan_lays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cutting_plan_id UUID NOT NULL REFERENCES public.cutting_plans(id) ON DELETE CASCADE,
  roll_id UUID NOT NULL REFERENCES public.fabric_rolls(id) ON DELETE RESTRICT,
  ply_from INTEGER NOT NULL CHECK (ply_from >= 1),
  ply_to INTEGER NOT NULL CHECK (ply_to >= ply_from),
  length_used_m NUMERIC(10,3) NOT NULL CHECK (length_used_m > 0),
  shade_group_snapshot TEXT NOT NULL,
  dye_lot_snapshot TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cutting_plan_lays_plan
  ON public.cutting_plan_lays(organization_id, cutting_plan_id, ply_from);

-- 5. Production Bundles (Ticket de Paquet + 45x35mm QR Payload)
CREATE TABLE IF NOT EXISTS public.production_bundles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  production_order_id UUID NOT NULL REFERENCES public.production_orders(id) ON DELETE CASCADE,
  cutting_plan_id UUID REFERENCES public.cutting_plans(id) ON DELETE SET NULL,
  roll_id UUID REFERENCES public.fabric_rolls(id) ON DELETE SET NULL,
  bundle_code TEXT NOT NULL,
  qr_token TEXT NOT NULL,
  color TEXT NOT NULL,
  size TEXT NOT NULL,
  dye_lot TEXT,
  shade_group TEXT,
  ply_range TEXT,
  part_count_per_piece INTEGER NOT NULL DEFAULT 1 CHECK (part_count_per_piece >= 1),
  qty_pieces INTEGER NOT NULL CHECK (qty_pieces >= 1),
  recut_of_bundle_id UUID REFERENCES public.production_bundles(id) ON DELETE SET NULL,
  current_stage_code TEXT NOT NULL DEFAULT 'CUTTING',
  assigned_worker_id UUID,
  status TEXT NOT NULL DEFAULT 'BUNDLED_PENDING_QC'
    CHECK (status IN ('CUT', 'BUNDLED_PENDING_QC', 'RELEASED', 'IN_PROGRESS', 'REWORK', 'HOLD', 'COMPLETED')),
  qc_released_at TIMESTAMPTZ,
  qc_released_by TEXT,
  hold_reason TEXT,
  unit_id TEXT, -- Reserved for future UHF RFID/EPC if >10k pcs/day
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, bundle_code),
  UNIQUE (organization_id, qr_token)
);

CREATE INDEX IF NOT EXISTS idx_bundles_org_po_status
  ON public.production_bundles(organization_id, production_order_id, status);

CREATE INDEX IF NOT EXISTS idx_bundles_org_stage
  ON public.production_bundles(organization_id, current_stage_code, status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bundles_org_idemp
  ON public.production_bundles(organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 6. Backward-compatible FK links on material_stock_movements
ALTER TABLE public.material_stock_movements
  ADD COLUMN IF NOT EXISTS roll_id UUID REFERENCES public.fabric_rolls(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS remnant_id UUID REFERENCES public.fabric_remnants(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_msm_roll_id
  ON public.material_stock_movements(roll_id)
  WHERE roll_id IS NOT NULL;

-- 7. Strict RLS Policies (FORCE ROW LEVEL SECURITY, TO authenticated)
ALTER TABLE public.fabric_rolls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fabric_rolls FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_fabric_rolls_select ON public.fabric_rolls;
DROP POLICY IF EXISTS rls_fabric_rolls_insert ON public.fabric_rolls;
DROP POLICY IF EXISTS rls_fabric_rolls_update ON public.fabric_rolls;
DROP POLICY IF EXISTS rls_fabric_rolls_delete ON public.fabric_rolls;
CREATE POLICY rls_fabric_rolls_select ON public.fabric_rolls
  FOR SELECT TO authenticated
  USING (
    public.has_atelier_permission(organization_id, 'inventory.view')
    OR public.has_atelier_permission(organization_id, 'production.view')
  );
CREATE POLICY rls_fabric_rolls_insert ON public.fabric_rolls
  FOR INSERT TO authenticated
  WITH CHECK (public.has_atelier_permission(organization_id, 'inventory.adjust'));
CREATE POLICY rls_fabric_rolls_update ON public.fabric_rolls
  FOR UPDATE TO authenticated
  USING (
    public.has_atelier_permission(organization_id, 'inventory.adjust')
    OR public.has_atelier_permission(organization_id, 'production.update')
  )
  WITH CHECK (
    public.has_atelier_permission(organization_id, 'inventory.adjust')
    OR public.has_atelier_permission(organization_id, 'production.update')
  );
CREATE POLICY rls_fabric_rolls_delete ON public.fabric_rolls
  FOR DELETE TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'));

ALTER TABLE public.fabric_remnants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fabric_remnants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_fabric_remnants_select ON public.fabric_remnants;
DROP POLICY IF EXISTS rls_fabric_remnants_insert ON public.fabric_remnants;
DROP POLICY IF EXISTS rls_fabric_remnants_update ON public.fabric_remnants;
DROP POLICY IF EXISTS rls_fabric_remnants_delete ON public.fabric_remnants;
CREATE POLICY rls_fabric_remnants_select ON public.fabric_remnants
  FOR SELECT TO authenticated
  USING (
    public.has_atelier_permission(organization_id, 'inventory.view')
    OR public.has_atelier_permission(organization_id, 'production.view')
  );
CREATE POLICY rls_fabric_remnants_insert ON public.fabric_remnants
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_atelier_permission(organization_id, 'production.update')
    OR public.has_atelier_permission(organization_id, 'inventory.adjust')
  );
CREATE POLICY rls_fabric_remnants_update ON public.fabric_remnants
  FOR UPDATE TO authenticated
  USING (
    public.has_atelier_permission(organization_id, 'production.update')
    OR public.has_atelier_permission(organization_id, 'inventory.adjust')
  )
  WITH CHECK (
    public.has_atelier_permission(organization_id, 'production.update')
    OR public.has_atelier_permission(organization_id, 'inventory.adjust')
  );
CREATE POLICY rls_fabric_remnants_delete ON public.fabric_remnants
  FOR DELETE TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'));

ALTER TABLE public.cutting_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cutting_plans FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_cutting_plans_select ON public.cutting_plans;
DROP POLICY IF EXISTS rls_cutting_plans_insert ON public.cutting_plans;
DROP POLICY IF EXISTS rls_cutting_plans_update ON public.cutting_plans;
DROP POLICY IF EXISTS rls_cutting_plans_delete ON public.cutting_plans;
CREATE POLICY rls_cutting_plans_select ON public.cutting_plans
  FOR SELECT TO authenticated
  USING (public.has_atelier_permission(organization_id, 'production.view'));
CREATE POLICY rls_cutting_plans_insert ON public.cutting_plans
  FOR INSERT TO authenticated
  WITH CHECK (public.has_atelier_permission(organization_id, 'production.create'));
CREATE POLICY rls_cutting_plans_update ON public.cutting_plans
  FOR UPDATE TO authenticated
  USING (public.has_atelier_permission(organization_id, 'production.update'))
  WITH CHECK (public.has_atelier_permission(organization_id, 'production.update'));
CREATE POLICY rls_cutting_plans_delete ON public.cutting_plans
  FOR DELETE TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'));

ALTER TABLE public.cutting_plan_lays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cutting_plan_lays FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_cutting_plan_lays_select ON public.cutting_plan_lays;
DROP POLICY IF EXISTS rls_cutting_plan_lays_modify ON public.cutting_plan_lays;
CREATE POLICY rls_cutting_plan_lays_select ON public.cutting_plan_lays
  FOR SELECT TO authenticated
  USING (public.has_atelier_permission(organization_id, 'production.view'));
CREATE POLICY rls_cutting_plan_lays_modify ON public.cutting_plan_lays
  FOR ALL TO authenticated
  USING (public.has_atelier_permission(organization_id, 'production.create'))
  WITH CHECK (public.has_atelier_permission(organization_id, 'production.create'));

ALTER TABLE public.production_bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_bundles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_production_bundles_select ON public.production_bundles;
DROP POLICY IF EXISTS rls_production_bundles_insert ON public.production_bundles;
DROP POLICY IF EXISTS rls_production_bundles_update ON public.production_bundles;
DROP POLICY IF EXISTS rls_production_bundles_delete ON public.production_bundles;
CREATE POLICY rls_production_bundles_select ON public.production_bundles
  FOR SELECT TO authenticated
  USING (public.has_atelier_permission(organization_id, 'production.view'));
CREATE POLICY rls_production_bundles_insert ON public.production_bundles
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_atelier_permission(organization_id, 'production.create')
    OR public.has_atelier_permission(organization_id, 'production.update')
  );
CREATE POLICY rls_production_bundles_update ON public.production_bundles
  FOR UPDATE TO authenticated
  USING (public.has_atelier_permission(organization_id, 'production.update'))
  WITH CHECK (public.has_atelier_permission(organization_id, 'production.update'));
CREATE POLICY rls_production_bundles_delete ON public.production_bundles
  FOR DELETE TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'));

-- 8. Least-privilege table grants (zero anon/PUBLIC access)
REVOKE ALL ON TABLE public.fabric_rolls FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.fabric_remnants FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.cutting_plans FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.cutting_plan_lays FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.production_bundles FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fabric_rolls TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fabric_remnants TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cutting_plans TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cutting_plan_lays TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.production_bundles TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
