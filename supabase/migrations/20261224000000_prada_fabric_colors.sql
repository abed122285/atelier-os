-- =============================================================================
-- ATELIER OS — Replace Atelier Colors with 12 Authentic Prada Fabric Colors
-- Idempotent & atomic migration for Supabase PostgreSQL 15/17.
-- Safe: no foreign keys reference public.atelier_colors (models and
-- finished_products store color names/hex codes as standalone text values).
-- Strict tenant scoping (organization_id), RLS untouched, zero anon access.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  org_rec RECORD;
BEGIN
  FOR org_rec IN SELECT id FROM public.organizations LOOP
    DELETE FROM public.atelier_colors
    WHERE organization_id = org_rec.id;

    INSERT INTO public.atelier_colors (
      organization_id,
      code,
      name_ar,
      name_fr,
      hex_code,
      is_active,
      sort_order,
      updated_at
    ) VALUES
      (org_rec.id, 'BLK', 'أسود',            'Noir',               '#161515', TRUE,  1, NOW()),
      (org_rec.id, 'IVR', 'أبيض عاجي',       'Ivoire',             '#F3EDE2', TRUE,  2, NOW()),
      (org_rec.id, 'BGE', 'بيج رملي',        'Beige Sable',        '#CDB79E', TRUE,  3, NOW()),
      (org_rec.id, 'BRN', 'بني شوكولاتة',    'Marron Chocolat',    '#5A392B', TRUE,  4, NOW()),
      (org_rec.id, 'WIN', 'عنابي / قرونا',   'Bordeaux / Grenat',  '#64283E', TRUE,  5, NOW()),
      (org_rec.id, 'KAK', 'أخضر عسكري',      'Vert Kaki',          '#4E5A3E', TRUE,  6, NOW()),
      (org_rec.id, 'NVY', 'كحلي ليلي',       'Bleu Nuit',          '#1D2D4C', TRUE,  7, NOW()),
      (org_rec.id, 'GRY', 'رمادي أنثراسيت',  'Gris Anthracite',    '#6E7176', TRUE,  8, NOW()),
      (org_rec.id, 'ROS', 'وردي بودري',      'Rose Poudré',        '#C9929B', TRUE,  9, NOW()),
      (org_rec.id, 'BRQ', 'بريك / تيراكوتا', 'Brique / Terracotta','#A85442', TRUE, 10, NOW()),
      (org_rec.id, 'EMR', 'أخضر زمردي',      'Vert Émeraude',      '#1D4D4A', TRUE, 11, NOW()),
      (org_rec.id, 'PLM', 'برقوقي / موف',    'Prune',              '#4F2B42', TRUE, 12, NOW())
    ON CONFLICT (organization_id, code) DO UPDATE SET
      name_ar    = EXCLUDED.name_ar,
      name_fr    = EXCLUDED.name_fr,
      hex_code   = EXCLUDED.hex_code,
      is_active  = EXCLUDED.is_active,
      sort_order = EXCLUDED.sort_order,
      updated_at = NOW();
  END LOOP;
END $$;

COMMIT;
