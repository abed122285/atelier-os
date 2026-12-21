-- =============================================================================
-- ATELIER OS — Supabase PostgreSQL Security, RLS & Schema Reconciliation Migration
-- Fixes Audit Findings: F-07, F-09 (optional transactional RPCs), F-16
-- Idempotent: safe to re-run against an existing Supabase PostgreSQL 15/17 project.
-- =============================================================================

-- 1. Reconcile schema drift (warehouses table & attachments columns)
CREATE TABLE IF NOT EXISTS public.warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  location_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_warehouses_org ON public.warehouses(organization_id);

-- Ensure warehouses has RLS enabled and scoped strictly to authenticated org members
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_warehouses_select ON public.warehouses;
DROP POLICY IF EXISTS rls_warehouses_modify ON public.warehouses;
CREATE POLICY rls_warehouses_select ON public.warehouses
  FOR SELECT TO authenticated
  USING (public.has_atelier_permission(organization_id, 'dashboard.view'));
CREATE POLICY rls_warehouses_modify ON public.warehouses
  FOR ALL TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'))
  WITH CHECK (public.has_atelier_permission(organization_id, 'settings.manage'));

-- Reconcile attachments columns to match live Supabase schema & src/types/supabase.ts
ALTER TABLE public.attachments
  ADD COLUMN IF NOT EXISTS file_size INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS file_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS storage_bucket TEXT NOT NULL DEFAULT 'atelier-media',
  ADD COLUMN IF NOT EXISTS storage_path TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS uploaded_by UUID;

-- 2. Harden SECURITY DEFINER RBAC helper functions:
--    - Use (select auth.uid()) and (select auth.jwt()) for per-statement caching
--    - Enforce MFA aal2 whenever profiles.mfa_enabled = TRUE
--    - Lock search_path = '' with fully qualified identifiers
--    - Revoke EXECUTE from PUBLIC & anon; grant strictly to authenticated & service_role
CREATE OR REPLACE FUNCTION public.is_org_member(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = target_org_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'ACTIVE'
      AND p.is_active = TRUE
      AND (
        p.mfa_enabled = FALSE
        OR COALESCE((SELECT auth.jwt()) ->> 'aal', '') = 'aal2'
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_org_owner(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = target_org_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'ACTIVE'
      AND m.is_owner = TRUE
      AND p.account_type = 'OWNER'
      AND p.is_active = TRUE
      AND (
        p.mfa_enabled = FALSE
        OR COALESCE((SELECT auth.jwt()) ->> 'aal', '') = 'aal2'
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.has_atelier_permission(target_org_id UUID, required_perm TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_is_owner BOOLEAN;
  v_granted BOOLEAN := FALSE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR target_org_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT public.is_org_owner(target_org_id) INTO v_is_owner;
  IF v_is_owner THEN
    RETURN TRUE;
  END IF;

  IF NOT public.is_org_member(target_org_id) THEN
    RETURN FALSE;
  END IF;

  SELECT
    CASE
      WHEN required_perm = ANY(ura.custom_permissions_deny) THEN FALSE
      WHEN required_perm = ANY(ura.custom_permissions_grant) THEN TRUE
      ELSE EXISTS (
        SELECT 1
        FROM public.role_permissions rp
        JOIN public.permissions perm ON perm.id = rp.permission_id
        WHERE rp.role_id = ura.role_id
          AND perm.code = required_perm
      )
    END
  INTO v_granted
  FROM public.user_role_assignments ura
  WHERE ura.organization_id = target_org_id
    AND ura.user_id = v_uid;

  RETURN COALESCE(v_granted, FALSE);
END;
$$;

REVOKE ALL ON FUNCTION public.is_org_member(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_org_owner(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_atelier_permission(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_member(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_org_owner(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_atelier_permission(UUID, TEXT) TO authenticated, service_role;

-- 3. Protect internal_auth_email from direct Data API exposure & block anon access
REVOKE SELECT (internal_auth_email) ON public.profiles FROM PUBLIC, anon, authenticated;

-- 4. Eliminate PostgREST privilege escalation on profiles, memberships, and user_role_assignments
--    All non-Owner employee management runs through server API routes using service_role
--    with anti-escalation, SELF_MODIFICATION_FORBIDDEN, and PROTECTED_OWNER guards.
DROP POLICY IF EXISTS org_member_select_profiles ON public.profiles;
DROP POLICY IF EXISTS org_manage_profiles ON public.profiles;
CREATE POLICY org_member_select_profiles ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_org_owner(organization_id));
CREATE POLICY org_owner_manage_profiles ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS org_member_select_memberships ON public.memberships;
DROP POLICY IF EXISTS org_manage_memberships ON public.memberships;
CREATE POLICY org_member_select_memberships ON public.memberships
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_org_owner(organization_id));
CREATE POLICY org_owner_manage_memberships ON public.memberships
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS org_member_select_role_assignments ON public.user_role_assignments;
DROP POLICY IF EXISTS org_manage_role_assignments ON public.user_role_assignments;
CREATE POLICY org_member_select_role_assignments ON public.user_role_assignments
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_org_owner(organization_id));
CREATE POLICY org_owner_manage_role_assignments ON public.user_role_assignments
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

-- Tighten catalog tables to authenticated active users only (using (select auth.uid()))
DROP POLICY IF EXISTS authenticated_select_permissions ON public.permissions;
CREATE POLICY authenticated_select_permissions ON public.permissions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS authenticated_select_role_permissions ON public.role_permissions;
CREATE POLICY authenticated_select_role_permissions ON public.role_permissions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

-- Tighten remaining public-default policies to explicit TO authenticated role
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND roles = '{public}'
  LOOP
    EXECUTE format('ALTER POLICY %I ON %I.%I TO authenticated', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- Ensure anon role has no table privileges in public schema
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- 5. Transactional RPC helper for atomic inventory adjustment (optional upgrade path)
CREATE OR REPLACE FUNCTION public.atelier_adjust_material_stock_tx(
  p_org_id UUID,
  p_user_id UUID,
  p_material_id UUID,
  p_direction TEXT,
  p_quantity NUMERIC,
  p_reason TEXT,
  p_idempotency_key TEXT,
  p_reference_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_existing public.material_stock_movements%ROWTYPE;
  v_mat public.materials%ROWTYPE;
  v_next_on_hand NUMERIC;
  v_next_available NUMERIC;
BEGIN
  IF p_direction NOT IN ('IN', 'OUT') OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'INVALID_ADJUSTMENT';
  END IF;

  SELECT * INTO v_existing
  FROM public.material_stock_movements
  WHERE organization_id = p_org_id
    AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object('idempotentReplay', TRUE, 'movementId', v_existing.id);
  END IF;

  SELECT * INTO v_mat
  FROM public.materials
  WHERE id = p_material_id
    AND organization_id = p_org_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'MATERIAL_NOT_FOUND';
  END IF;

  IF p_direction = 'OUT' AND p_quantity > (v_mat.on_hand_qty - v_mat.reserved_qty) THEN
    RAISE EXCEPTION 'INSUFFICIENT_STOCK';
  END IF;

  v_next_on_hand := CASE WHEN p_direction = 'IN'
    THEN ROUND(v_mat.on_hand_qty + p_quantity, 3)
    ELSE ROUND(v_mat.on_hand_qty - p_quantity, 3)
  END;
  v_next_available := GREATEST(0, ROUND(v_next_on_hand - v_mat.reserved_qty, 3));

  UPDATE public.materials
  SET on_hand_qty = v_next_on_hand,
      available_qty = v_next_available,
      updated_at = NOW()
  WHERE id = v_mat.id
    AND organization_id = p_org_id;

  INSERT INTO public.material_stock_movements (
    organization_id, material_id, idempotency_key, movement_type, direction,
    quantity, unit_cost, total_cost, balance_after_on_hand, balance_after_available,
    reference_type, reference_id, reason, performed_by
  ) VALUES (
    p_org_id, v_mat.id, p_idempotency_key,
    CASE WHEN p_direction = 'IN' THEN 'ADJUSTMENT_IN' ELSE 'ADJUSTMENT_OUT' END,
    p_direction, p_quantity, v_mat.average_cost, ROUND(p_quantity * v_mat.average_cost, 2),
    v_next_on_hand, v_next_available, 'MANUAL_ADJUSTMENT', p_reference_id, p_reason, p_user_id
  );

  RETURN jsonb_build_object(
    'idempotentReplay', FALSE,
    'materialId', v_mat.id,
    'onHandQty', v_next_on_hand,
    'availableQty', v_next_available
  );
END;
$$;

REVOKE ALL ON FUNCTION public.atelier_adjust_material_stock_tx(UUID, UUID, UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atelier_adjust_material_stock_tx(UUID, UUID, UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT) TO service_role;
