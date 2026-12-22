-- =============================================================================
-- ATELIER OS v3.0 — Catalog Attributes, Extended Workshop Settings & Variants
-- Idempotent migration for Supabase PostgreSQL 15/17.
-- Strict tenant scoping (organization_id), RLS TO authenticated, zero anon access.
-- =============================================================================

-- 1. Master Catalog Attributes: Colors
CREATE TABLE IF NOT EXISTS public.atelier_colors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  hex_code TEXT NOT NULL DEFAULT '#141210' CHECK (hex_code ~ '^#[0-9A-Fa-f]{6}$'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code)
);
CREATE INDEX IF NOT EXISTS idx_atelier_colors_org_sort
  ON public.atelier_colors(organization_id, sort_order, code);

ALTER TABLE public.atelier_colors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_atelier_colors_select ON public.atelier_colors;
DROP POLICY IF EXISTS rls_atelier_colors_modify ON public.atelier_colors;
CREATE POLICY rls_atelier_colors_select ON public.atelier_colors
  FOR SELECT TO authenticated
  USING (public.has_atelier_permission(organization_id, 'dashboard.view'));
CREATE POLICY rls_atelier_colors_modify ON public.atelier_colors
  FOR ALL TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'))
  WITH CHECK (public.has_atelier_permission(organization_id, 'settings.manage'));

-- 2. Master Catalog Attributes: Sizes & Scales
CREATE TABLE IF NOT EXISTS public.atelier_sizes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  scale_name TEXT NOT NULL DEFAULT 'STANDARD',
  code TEXT NOT NULL,
  label_ar TEXT NOT NULL,
  label_fr TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, scale_name, code)
);
CREATE INDEX IF NOT EXISTS idx_atelier_sizes_org_scale_sort
  ON public.atelier_sizes(organization_id, scale_name, sort_order);

ALTER TABLE public.atelier_sizes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_atelier_sizes_select ON public.atelier_sizes;
DROP POLICY IF EXISTS rls_atelier_sizes_modify ON public.atelier_sizes;
CREATE POLICY rls_atelier_sizes_select ON public.atelier_sizes
  FOR SELECT TO authenticated
  USING (public.has_atelier_permission(organization_id, 'dashboard.view'));
CREATE POLICY rls_atelier_sizes_modify ON public.atelier_sizes
  FOR ALL TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'))
  WITH CHECK (public.has_atelier_permission(organization_id, 'settings.manage'));

-- 3. Master Catalog Attributes: Measurement Units
CREATE TABLE IF NOT EXISTS public.atelier_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  precision INTEGER NOT NULL DEFAULT 2 CHECK (precision >= 0 AND precision <= 4),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code)
);
CREATE INDEX IF NOT EXISTS idx_atelier_units_org ON public.atelier_units(organization_id, code);

ALTER TABLE public.atelier_units ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_atelier_units_select ON public.atelier_units;
DROP POLICY IF EXISTS rls_atelier_units_modify ON public.atelier_units;
CREATE POLICY rls_atelier_units_select ON public.atelier_units
  FOR SELECT TO authenticated
  USING (public.has_atelier_permission(organization_id, 'dashboard.view'));
CREATE POLICY rls_atelier_units_modify ON public.atelier_units
  FOR ALL TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'))
  WITH CHECK (public.has_atelier_permission(organization_id, 'settings.manage'));

-- 4. Dynamic Production Stages (flexible per-organization pipeline)
CREATE TABLE IF NOT EXISTS public.production_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  color_hex TEXT NOT NULL DEFAULT '#A67C37' CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  is_qc_gate BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code)
);

-- Reconcile if legacy production_stages existed without newer columns
ALTER TABLE public.production_stages
  ADD COLUMN IF NOT EXISTS color_hex TEXT NOT NULL DEFAULT '#A67C37',
  ADD COLUMN IF NOT EXISTS is_qc_gate BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_production_stages_org_sort
  ON public.production_stages(organization_id, sort_order);

ALTER TABLE public.production_stages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_production_stages_select ON public.production_stages;
DROP POLICY IF EXISTS rls_production_stages_modify ON public.production_stages;
CREATE POLICY rls_production_stages_select ON public.production_stages
  FOR SELECT TO authenticated
  USING (public.has_atelier_permission(organization_id, 'dashboard.view'));
CREATE POLICY rls_production_stages_modify ON public.production_stages
  FOR ALL TO authenticated
  USING (public.has_atelier_permission(organization_id, 'settings.manage'))
  WITH CHECK (public.has_atelier_permission(organization_id, 'settings.manage'));

-- 5. Extend workshop_settings with invoice numbering, print templates, barcode & thresholds
ALTER TABLE public.workshop_settings
  ADD COLUMN IF NOT EXISTS tax_id_ai TEXT,
  ADD COLUMN IF NOT EXISTS invoice_prefix TEXT NOT NULL DEFAULT 'INV',
  ADD COLUMN IF NOT EXISTS next_invoice_number INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS default_payment_terms TEXT NOT NULL DEFAULT 'IMMEDIATE',
  ADD COLUMN IF NOT EXISTS currency_display TEXT NOT NULL DEFAULT 'DZD',
  ADD COLUMN IF NOT EXISTS invoice_footer_ar TEXT DEFAULT 'شكراً لاختياركم دار عفاف الأصلي للأزياء الراقية',
  ADD COLUMN IF NOT EXISTS invoice_footer_fr TEXT DEFAULT 'Merci de votre confiance — Maison AFAF EL ASSLI',
  ADD COLUMN IF NOT EXISTS default_print_format TEXT NOT NULL DEFAULT 'a4',
  ADD COLUMN IF NOT EXISTS thermal_width_mm INTEGER NOT NULL DEFAULT 80,
  ADD COLUMN IF NOT EXISTS barcode_width_mm INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS barcode_height_mm INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS low_stock_default_threshold NUMERIC(12,3) NOT NULL DEFAULT 5;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_workshop_settings_print_format'
      AND conrelid = 'public.workshop_settings'::regclass
  ) THEN
    ALTER TABLE public.workshop_settings
      ADD CONSTRAINT chk_workshop_settings_print_format
      CHECK (default_print_format IN ('a4', 'thermal'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_workshop_settings_next_inv'
      AND conrelid = 'public.workshop_settings'::regclass
  ) THEN
    ALTER TABLE public.workshop_settings
      ADD CONSTRAINT chk_workshop_settings_next_inv
      CHECK (next_invoice_number >= 1);
  END IF;
END $$;

-- 6. Extend finished_products safely for barcode, color swatch & reorder level
ALTER TABLE public.finished_products
  ADD COLUMN IF NOT EXISTS barcode TEXT,
  ADD COLUMN IF NOT EXISTS variant_color_hex TEXT,
  ADD COLUMN IF NOT EXISTS reorder_level NUMERIC(12,3) NOT NULL DEFAULT 2;

CREATE UNIQUE INDEX IF NOT EXISTS idx_finished_products_org_sku
  ON public.finished_products(organization_id, sku);

CREATE INDEX IF NOT EXISTS idx_finished_products_org_barcode
  ON public.finished_products(organization_id, barcode)
  WHERE barcode IS NOT NULL;

-- 7. Extend material_stock_movements, purchases, and production_orders for lots/warehouses/QC
ALTER TABLE public.material_stock_movements
  ADD COLUMN IF NOT EXISTS lot_reference TEXT,
  ADD COLUMN IF NOT EXISTS warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_msm_warehouse_id
  ON public.material_stock_movements(warehouse_id)
  WHERE warehouse_id IS NOT NULL;

ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lot_reference TEXT;

CREATE INDEX IF NOT EXISTS idx_purchases_warehouse_id
  ON public.purchases(warehouse_id)
  WHERE warehouse_id IS NOT NULL;

ALTER TABLE public.production_orders
  ADD COLUMN IF NOT EXISTS qc_notes TEXT,
  ADD COLUMN IF NOT EXISTS scrap_reason TEXT,
  ADD COLUMN IF NOT EXISTS stage_updated_at TIMESTAMPTZ;

-- 8. Ensure strict least-privilege grants (revoke anon, grant authenticated & service_role)
REVOKE ALL ON TABLE public.atelier_colors FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.atelier_sizes FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.atelier_units FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.production_stages FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.atelier_colors TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.atelier_sizes TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.atelier_units TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.production_stages TO authenticated, service_role;

-- 9. Seed sensible defaults per existing organization (only when each table is empty for that org)
DO $$
DECLARE
  org_rec RECORD;
BEGIN
  FOR org_rec IN SELECT id FROM public.organizations LOOP
    -- Default warehouse
    IF NOT EXISTS (SELECT 1 FROM public.warehouses WHERE organization_id = org_rec.id) THEN
      INSERT INTO public.warehouses (organization_id, code, name_ar, name_fr, is_default, location_address)
      VALUES (org_rec.id, 'MAIN-WH', 'المخزن الرئيسي', 'Entrepôt Principal', TRUE, 'Atelier Principal — Alger');
    END IF;

    -- Default atelier colors
    IF NOT EXISTS (SELECT 1 FROM public.atelier_colors WHERE organization_id = org_rec.id) THEN
      INSERT INTO public.atelier_colors (organization_id, code, name_ar, name_fr, hex_code, sort_order) VALUES
        (org_rec.id, 'BLK', 'أسود ملكي', 'Noir Royal', '#141210', 1),
        (org_rec.id, 'IVR', 'عاجي فاخر', 'Ivoire', '#F5F0E6', 2),
        (org_rec.id, 'GLD', 'ذهبي شامبانيا', 'Or Champagne', '#D4AF37', 3),
        (org_rec.id, 'BRZ', 'برونزي عتيق', 'Bronze Antique', '#A67C37', 4),
        (org_rec.id, 'EMR', 'زمردي داكن', 'Émeraude', '#0F4C3A', 5),
        (org_rec.id, 'BRG', 'عنابي مخملي', 'Bordeaux', '#6B1D2E', 6),
        (org_rec.id, 'NVY', 'كحلي ليلي', 'Bleu Nuit', '#1B2A4A', 7),
        (org_rec.id, 'SND', 'بيج رملي', 'Sable / Beige', '#C9B79C', 8),
        (org_rec.id, 'BLH', 'وردي بودري', 'Rose Poudré', '#D8A7B1', 9),
        (org_rec.id, 'SLV', 'فضي لؤلؤي', 'Argent Perle', '#B8BCC4', 10)
      ON CONFLICT (organization_id, code) DO NOTHING;
    END IF;

    -- Default atelier sizes (Letter, Numeric EU, Universal)
    IF NOT EXISTS (SELECT 1 FROM public.atelier_sizes WHERE organization_id = org_rec.id) THEN
      INSERT INTO public.atelier_sizes (organization_id, scale_name, code, label_ar, label_fr, sort_order) VALUES
        (org_rec.id, 'LETTER', 'XS', 'XS', 'XS', 1),
        (org_rec.id, 'LETTER', 'S', 'S', 'S', 2),
        (org_rec.id, 'LETTER', 'M', 'M', 'M', 3),
        (org_rec.id, 'LETTER', 'L', 'L', 'L', 4),
        (org_rec.id, 'LETTER', 'XL', 'XL', 'XL', 5),
        (org_rec.id, 'LETTER', 'XXL', 'XXL', 'XXL', 6),
        (org_rec.id, 'NUMERIC', '36', '36', '36', 10),
        (org_rec.id, 'NUMERIC', '38', '38', '38', 11),
        (org_rec.id, 'NUMERIC', '40', '40', '40', 12),
        (org_rec.id, 'NUMERIC', '42', '42', '42', 13),
        (org_rec.id, 'NUMERIC', '44', '44', '44', 14),
        (org_rec.id, 'NUMERIC', '46', '46', '46', 15),
        (org_rec.id, 'NUMERIC', '48', '48', '48', 16),
        (org_rec.id, 'NUMERIC', '50', '50', '50', 17),
        (org_rec.id, 'NUMERIC', '52', '52', '52', 18),
        (org_rec.id, 'NUMERIC', '54', '54', '54', 19),
        (org_rec.id, 'COUTURE', 'STD', 'مقاس موحّد', 'Standard', 20),
        (org_rec.id, 'COUTURE', 'CSM', 'تفصيل خاص', 'Sur-mesure', 21)
      ON CONFLICT (organization_id, scale_name, code) DO NOTHING;
    END IF;

    -- Default measurement units
    IF NOT EXISTS (SELECT 1 FROM public.atelier_units WHERE organization_id = org_rec.id) THEN
      INSERT INTO public.atelier_units (organization_id, code, name_ar, name_fr, precision) VALUES
        (org_rec.id, 'm', 'متر', 'Mètre', 2),
        (org_rec.id, 'cm', 'سنتيمتر', 'Centimètre', 1),
        (org_rec.id, 'pcs', 'قطعة', 'Pièce', 0),
        (org_rec.id, 'kg', 'كيلوغرام', 'Kilogramme', 3),
        (org_rec.id, 'g', 'غرام', 'Gramme', 1),
        (org_rec.id, 'roll', 'رول / لفة', 'Rouleau', 1),
        (org_rec.id, 'pkg', 'عبوة / رزمة', 'Paquet', 0)
      ON CONFLICT (organization_id, code) DO NOTHING;
    END IF;

    -- Default flexible production pipeline stages
    IF NOT EXISTS (SELECT 1 FROM public.production_stages WHERE organization_id = org_rec.id) THEN
      INSERT INTO public.production_stages (organization_id, code, name_ar, name_fr, sort_order, color_hex, is_qc_gate) VALUES
        (org_rec.id, 'CUTTING', 'القص والتفصيل', 'Coupe', 1, '#A67C37', FALSE),
        (org_rec.id, 'SEWING', 'الخياطة', 'Couture', 2, '#6D5BD0', FALSE),
        (org_rec.id, 'EMBROIDERY', 'التطريز', 'Broderie', 3, '#B45309', FALSE),
        (org_rec.id, 'FINISHING', 'التشطيب والكي', 'Finitions & Repassage', 4, '#0E7490', FALSE),
        (org_rec.id, 'QC', 'مراقبة الجودة', 'Contrôle Qualité', 5, '#B42318', TRUE),
        (org_rec.id, 'READY', 'جاهز للمخزون', 'Prêt / Stock', 6, '#047857', FALSE)
      ON CONFLICT (organization_id, code) DO NOTHING;
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
