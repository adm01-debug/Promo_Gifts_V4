-- Rollback de supabase/migrations/20261207042000_corrige_views_sem_leitura_logada.sql
--
-- Devolve as cinco views exatamente como estavam em produção em 07/12/2026.
-- Cada corpo abaixo foi conferido por md5 contra `pg_get_viewdef(oid, true)`
-- antes do commit:
--   vw_product_notebook_complete    e249e07c3ae9bab4c9196b1e456a8d27  2647 bytes
--   vw_products_commercial_packing  53c0a3342e4bd4b742bdeb7b31f26cec  1037 bytes
--   vw_rupture_confidence_audit     d77705cac2d6bf0f3b2a288586501dd0   717 bytes
--   vw_rupture_gap_purchase         e184af25fe3f786024267aae3b9c1bea   821 bytes
--   vw_rupture_live_divergence      caf4421ba6485be4276ddb07d4ed108c  2609 bytes
--
-- Aplicar isto devolve o estado anterior, que NÃO é um estado saudável: as cinco
-- voltam a estourar 42501 para qualquer usuário logado, e o custo em
-- vw_product_notebook_complete volta a ficar liberado para todo usuário logado.

CREATE OR REPLACE VIEW public.vw_product_notebook_complete
WITH (security_invoker = true) AS
 SELECT p.id AS product_id,
    p.name AS product_name,
    p.sku,
        CASE
            WHEN auth.role() = ANY (ARRAY['authenticated'::text, 'service_role'::text]) THEN p.cost_price
            ELSE NULL::numeric
        END::numeric(10,2) AS cost_price,
    p.is_active,
    s.name AS supplier_name,
    pf.code AS format_code,
    pf.name AS format_name,
    pf.width_cm,
    pf.height_cm,
    pr.code AS ruling_code,
    pr.name AS ruling_name,
    pw.weight_gsm,
    pw.description AS weight_description,
    pc.code AS paper_color_code,
    pc.name AS paper_color_name,
    pns.sheet_count,
    bt.code AS binding_code,
    bt.name_pt AS binding_name,
    bc.code AS binding_color_code,
    bc.name AS binding_color_name,
    ct.code AS cover_type_code,
    ct.name AS cover_type_name,
    cm.code AS cover_material_code,
    cm.name AS cover_material_name,
    cm.is_eco_friendly,
    cf.code AS cover_finish_code,
    cf.name AS cover_finish_name,
    pns.source_supplier,
    pns.confidence_score,
    pns.manually_reviewed,
    pns.created_at AS spec_created_at,
    pns.updated_at AS spec_updated_at,
    COALESCE(array_agg(nf.code ORDER BY nf.display_order) FILTER (WHERE nf.code IS NOT NULL), ARRAY[]::text[]::character varying[]) AS feature_codes,
    COALESCE(array_agg(nf.name ORDER BY nf.display_order) FILTER (WHERE nf.name IS NOT NULL), ARRAY[]::text[]::character varying[]) AS feature_names
   FROM products p
     JOIN suppliers s ON s.id = p.supplier_id
     JOIN product_notebook_specs pns ON pns.product_id = p.id
     LEFT JOIN paper_formats pf ON pf.id = pns.paper_format_id
     LEFT JOIN paper_rulings pr ON pr.id = pns.paper_ruling_id
     LEFT JOIN paper_weights pw ON pw.id = pns.paper_weight_id
     LEFT JOIN paper_colors pc ON pc.id = pns.paper_color_id
     LEFT JOIN binding_types bt ON bt.id = pns.binding_type_id
     LEFT JOIN binding_colors bc ON bc.id = pns.binding_color_id
     LEFT JOIN cover_types ct ON ct.id = pns.cover_type_id
     LEFT JOIN cover_materials cm ON cm.id = pns.cover_material_id
     LEFT JOIN cover_finishes cf ON cf.id = pns.cover_finish_id
     LEFT JOIN product_notebook_features pnf ON pnf.product_id = p.id
     LEFT JOIN notebook_features nf ON nf.id = pnf.feature_id
  GROUP BY p.id, p.name, p.sku, p.cost_price, p.is_active, s.name, pf.code, pf.name, pf.width_cm, pf.height_cm, pr.code, pr.name, pw.weight_gsm, pw.description, pc.code, pc.name, pns.sheet_count, bt.code, bt.name_pt, bc.code, bc.name, ct.code, ct.name, cm.code, cm.name, cm.is_eco_friendly, cf.code, cf.name, pns.source_supplier, pns.confidence_score, pns.manually_reviewed, pns.created_at, pns.updated_at;

CREATE OR REPLACE VIEW public.vw_products_commercial_packing
WITH (security_invoker = true) AS
 SELECT p.id,
    p.sku,
    p.name,
    p.slug,
    p.packing_type,
    p.packing_classification,
    p.has_gift_box,
    p.sale_price,
    p.cost_price,
    p.category_id,
    c.name AS category_name,
    c.slug AS category_slug,
    p.supplier_id,
    s.name AS supplier_name,
    p.primary_image_url AS image_url,
    p.is_active,
    p.is_new,
        CASE
            WHEN p.packing_type::text ~~* '%caixa%'::text THEN 'box'::text
            WHEN p.packing_type::text ~~* '%estojo%'::text THEN 'case'::text
            WHEN p.packing_type::text ~~* '%bolsa%'::text THEN 'pouch'::text
            ELSE 'other'::text
        END AS packing_icon,
        CASE
            WHEN p.packing_type::text ~~* '%oferta%'::text OR p.packing_type::text ~~* '%presente%'::text THEN true
            ELSE false
        END AS is_gift_ready
   FROM products p
     LEFT JOIN categories c ON p.category_id = c.id
     LEFT JOIN suppliers s ON p.supplier_id = s.id
  WHERE p.packing_classification::text = 'commercial'::text AND p.is_active = true;

CREATE OR REPLACE VIEW public.vw_rupture_confidence_audit
WITH (security_invoker = true) AS
 SELECT supplier_name,
    nivel_alerta,
    confidence_level,
    count(*) AS total_vss,
    count(*) FILTER (WHERE confidence_level = 'INSUFICIENTE'::text) AS insuficiente,
    count(*) FILTER (WHERE confidence_level = 'BAIXA'::text) AS baixa,
    count(*) FILTER (WHERE confidence_level = 'MÉDIA'::text) AS media,
    count(*) FILTER (WHERE confidence_level = 'ALTA'::text) AS alta,
    round(100.0 * count(*) FILTER (WHERE confidence_level = ANY (ARRAY['ALTA'::text, 'MÉDIA'::text]))::numeric / NULLIF(count(*), 0)::numeric, 1) AS pct_confianca_alta_media
   FROM mv_stock_rupture_alert m
  WHERE is_preferred = true
  GROUP BY supplier_name, nivel_alerta, confidence_level
  ORDER BY supplier_name, nivel_alerta;

CREATE OR REPLACE VIEW public.vw_rupture_gap_purchase
WITH (security_invoker = true) AS
 SELECT m.supplier_id,
    m.supplier_name,
    m.nivel_alerta,
    count(*) AS total_skus,
    sum(m.gap_unidades) AS total_gap_unidades,
    round(sum(m.gap_unidades::numeric * COALESCE(vss.cost_price, 0::numeric)), 2) AS valor_compra_estimado_r,
    min(m.cobertura_dias) AS pior_cobertura_dias,
    max(m.ema_diaria) AS maior_ema_diaria,
    count(*) FILTER (WHERE m.anomalia_spike) AS skus_com_anomalia,
    round(avg(m.score_composto), 2) AS avg_score,
    max(m.score_composto) AS max_score
   FROM mv_stock_rupture_alert m
     JOIN variant_supplier_sources vss ON vss.id = m.vss_id
  WHERE m.is_preferred = true AND (m.nivel_alerta = ANY (ARRAY['RUPTURA'::text, 'CRÍTICO'::text, 'ALERTA'::text]))
  GROUP BY m.supplier_id, m.supplier_name, m.nivel_alerta
  ORDER BY m.supplier_name, (max(m.score_composto)) DESC;

CREATE OR REPLACE VIEW public.vw_rupture_live_divergence
WITH (security_invoker = true) AS
 WITH ls AS (
         SELECT vss.id AS vss_id,
            COALESCE(vss.stock_main_warehouse, 0) + COALESCE(vss.stock_other_warehouses, 0) AS stock_live,
            vss.last_synced_at
           FROM variant_supplier_sources vss
          WHERE vss.is_active = true AND vss.removed_from_api IS DISTINCT FROM true
        )
 SELECT m.vss_id,
    m.supplier_name,
    m.supplier_sku,
    m.nivel_alerta AS nivel_snapshot,
    m.stock_total AS stock_snapshot,
    l.stock_live,
    l.stock_live - m.stock_total AS delta_stock,
    m.ema_diaria,
    m.lead_time_efetivo,
    m.score_composto,
    l.last_synced_at,
        CASE
            WHEN l.stock_live = 0 THEN 0.0
            WHEN m.ema_diaria > 0.01 THEN round(l.stock_live::numeric / m.ema_diaria, 1)
            ELSE 9999.0
        END AS cobertura_live,
        CASE
            WHEN l.stock_live = 0 THEN 'RUPTURA'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < m.lead_time_efetivo::numeric THEN 'CRÍTICO'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < (m.lead_time_efetivo::numeric * 1.5) THEN 'ALERTA'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < (m.lead_time_efetivo::numeric * 2.0) THEN 'ATENÇÃO'::text
            ELSE 'OK'::text
        END AS nivel_live,
    abs(l.stock_live - m.stock_total) AS abs_delta,
        CASE
            WHEN (m.nivel_alerta = ANY (ARRAY['OK'::text, 'ATENÇÃO'::text, 'ALERTA'::text])) AND (
            CASE
                WHEN l.stock_live = 0 THEN 'RUPTURA'::text
                WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < m.lead_time_efetivo::numeric THEN 'CRÍTICO'::text
                ELSE 'OTHER'::text
            END = ANY (ARRAY['CRÍTICO'::text, 'RUPTURA'::text])) THEN 'DEGRADOU_CRÍTICO'::text
            ELSE 'DEGRADOU'::text
        END AS status_drift
   FROM mv_stock_rupture_alert m
     JOIN ls l ON l.vss_id = m.vss_id
  WHERE m.is_preferred = true AND m.nivel_alerta <>
        CASE
            WHEN l.stock_live = 0 THEN 'RUPTURA'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < m.lead_time_efetivo::numeric THEN 'CRÍTICO'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < (m.lead_time_efetivo::numeric * 1.5) THEN 'ALERTA'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < (m.lead_time_efetivo::numeric * 2.0) THEN 'ATENÇÃO'::text
            ELSE 'OK'::text
        END
  ORDER BY (abs(l.stock_live - m.stock_total)) DESC;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN (
      'vw_product_notebook_complete','vw_products_commercial_packing',
      'vw_rupture_confidence_audit','vw_rupture_gap_purchase','vw_rupture_live_divergence')
      AND pg_get_viewdef(c.oid, true) LIKE '%can_view_all_sales()%'
  ) THEN
    RAISE EXCEPTION 'rollback nao removeu a guarda de alguma view';
  END IF;
END
$$;
