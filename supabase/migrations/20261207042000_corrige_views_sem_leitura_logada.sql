-- Rollback: supabase/rollbacks/20261207042000_rollback.sql
--
-- Cinco views que nenhum usuário logado consegue ler, e uma guarda de custo que
-- não guarda nada. Tudo conferido em produção (doufsxqlfjyuvxuezpln) em
-- 07/12/2026 com `set local role authenticated`.
--
-- PROBLEMA A — leitura logada estoura:
--   vw_product_notebook_complete, vw_products_commercial_packing
--     ERROR 42501: permission denied for table suppliers
--     (fazem JOIN em `suppliers`, que nega SELECT para `authenticated`)
--   vw_rupture_confidence_audit, vw_rupture_gap_purchase, vw_rupture_live_divergence
--     ERROR 42501: permission denied for materialized view mv_stock_rupture_alert
--     (a matview não tem SELECT para `authenticated`)
--
-- PROBLEMA B — a guarda de custo de vw_product_notebook_complete é inócua:
--     CASE WHEN auth.role() = ANY (ARRAY['authenticated','service_role'])
--          THEN p.cost_price ELSE NULL END
--   Isso libera o preço de custo para QUALQUER usuário logado; só esconde de
--   `anon`. É a mesma falha da PR #4546 (custo de fornecedor visível ao
--   vendedor). Então religar a view sem mexer nisso seria piorar.
--
-- O QUE ESTA MIGRATION FAZ, e o que ela NÃO faz:
--
--   NÃO dá GRANT em `suppliers` nem em `mv_stock_rupture_alert`. Dar GRANT
--   abriria a tabela e a matview inteiras para todo usuário logado.
--
--   1. As duas views de produto passam a ler `v_suppliers_public` no lugar de
--      `suppliers`. Usam só `s.name`, que já é legível por `authenticated` e por
--      `anon` através dessa view (`SELECT id, name, code, ... FROM suppliers`,
--      sem WHERE). Ninguém passa a ver nada que já não visse. Seguem com
--      `security_invoker=true`, então o lado `products` continua respeitando a
--      RLS de quem abre a tela.
--
--   2. O custo nas duas views de produto passa a sair por
--      `public.can_view_all_sales()` — a mesma guarda que `v_compras_precos_faixa`
--      já usa. Ela exige `auth.uid() IS NOT NULL` e papel admin, manager,
--      supervisor ou dev. Vendedor recebe a linha com `cost_price` em NULL, não
--      um erro. Sem JWT a função devolve `false` (conferido), ou seja, falha
--      fechando.
--
--   3. As três views de ruptura passam a `security_invoker=false`, que é o que
--      lhes permite ler a matview sem GRANT nela, e ganham
--      `public.can_view_all_sales()` no WHERE. Sem essa guarda, o
--      `security_invoker=false` entregaria risco por fornecedor e valor de
--      compra estimado a qualquer usuário logado — o oposto do que se quer.
--      Com ela, gestor vê tudo e vendedor recebe zero linha em vez de erro.
--
-- FIDELIDADE: o corpo de cada uma das cinco foi transcrito de
-- `pg_get_viewdef(oid, true)` e conferido por md5 antes de qualquer alteração:
--   vw_product_notebook_complete    e249e07c3ae9bab4c9196b1e456a8d27  2647 bytes
--   vw_products_commercial_packing  53c0a3342e4bd4b742bdeb7b31f26cec  1037 bytes
--   vw_rupture_confidence_audit     d77705cac2d6bf0f3b2a288586501dd0   717 bytes
--   vw_rupture_gap_purchase         e184af25fe3f786024267aae3b9c1bea   821 bytes
--   vw_rupture_live_divergence      caf4421ba6485be4276ddb07d4ed108c  2609 bytes
-- Fora as linhas citadas acima, nada mais muda: mesmas colunas, mesma ordem,
-- mesmos tipos. Nenhuma view escreve.
--
-- CONTAGENS conferidas antes (lado do dono do banco), para o revisor comparar
-- depois de aplicar, com um usuário gestor:
--   vw_product_notebook_complete    896 linhas  (products JOIN suppliers = 896;
--                                                JOIN v_suppliers_public = 896;
--                                                nomes divergentes = 0)
--   vw_products_commercial_packing 6130 linhas  (LEFT JOIN nas duas fontes = 6130)
--   vw_rupture_confidence_audit      31 linhas
--   vw_rupture_gap_purchase           8 linhas
--   vw_rupture_live_divergence        9 linhas
--
-- O bloco DO no fim falha a migration se qualquer uma das cinco perder a guarda,
-- perder/ganhar security_invoker errado, ganhar EXECUTE/SELECT para `anon`, ou
-- continuar ilegível para `authenticated`.

CREATE OR REPLACE VIEW public.vw_product_notebook_complete
WITH (security_invoker = true) AS
 SELECT p.id AS product_id,
    p.name AS product_name,
    p.sku,
        CASE
            WHEN public.can_view_all_sales() THEN p.cost_price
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
     JOIN v_suppliers_public s ON s.id = p.supplier_id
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
        CASE
            WHEN public.can_view_all_sales() THEN p.cost_price
            ELSE NULL::numeric
        END::numeric(10,2) AS cost_price,   -- mesmo tipo da coluna atual da view (CREATE OR REPLACE não muda tipo)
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
     LEFT JOIN v_suppliers_public s ON p.supplier_id = s.id
  WHERE p.packing_classification::text = 'commercial'::text AND p.is_active = true;

CREATE OR REPLACE VIEW public.vw_rupture_confidence_audit
WITH (security_invoker = false) AS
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
  WHERE is_preferred = true AND public.can_view_all_sales()
  GROUP BY supplier_name, nivel_alerta, confidence_level
  ORDER BY supplier_name, nivel_alerta;

CREATE OR REPLACE VIEW public.vw_rupture_gap_purchase
WITH (security_invoker = false) AS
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
  WHERE m.is_preferred = true AND public.can_view_all_sales() AND (m.nivel_alerta = ANY (ARRAY['RUPTURA'::text, 'CRÍTICO'::text, 'ALERTA'::text]))
  GROUP BY m.supplier_id, m.supplier_name, m.nivel_alerta
  ORDER BY m.supplier_name, (max(m.score_composto)) DESC;

CREATE OR REPLACE VIEW public.vw_rupture_live_divergence
WITH (security_invoker = false) AS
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
  WHERE public.can_view_all_sales() AND m.is_preferred = true AND m.nivel_alerta <>
        CASE
            WHEN l.stock_live = 0 THEN 'RUPTURA'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < m.lead_time_efetivo::numeric THEN 'CRÍTICO'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < (m.lead_time_efetivo::numeric * 1.5) THEN 'ALERTA'::text
            WHEN m.ema_diaria > 0.01 AND (l.stock_live::numeric / m.ema_diaria) < (m.lead_time_efetivo::numeric * 2.0) THEN 'ATENÇÃO'::text
            ELSE 'OK'::text
        END
  ORDER BY (abs(l.stock_live - m.stock_total)) DESC;

DO $$
DECLARE
  r record;
  v_esperado boolean;
BEGIN
  FOR r IN
    SELECT c.relname, coalesce(c.reloptions::text, '') AS opts, pg_get_viewdef(c.oid, true) AS def,
           has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
           has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_select
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN (
      'vw_product_notebook_complete','vw_products_commercial_packing',
      'vw_rupture_confidence_audit','vw_rupture_gap_purchase','vw_rupture_live_divergence')
  LOOP
    IF r.def NOT LIKE '%can_view_all_sales()%' THEN
      RAISE EXCEPTION '% ficou sem a guarda can_view_all_sales()', r.relname;
    END IF;
    IF r.anon_select THEN
      RAISE EXCEPTION '% ganhou SELECT para anon', r.relname;
    END IF;
    IF NOT r.auth_select THEN
      RAISE EXCEPTION '% perdeu SELECT para authenticated', r.relname;
    END IF;
    v_esperado := r.relname IN ('vw_product_notebook_complete','vw_products_commercial_packing');
    IF v_esperado AND r.opts NOT LIKE '%security_invoker=true%' THEN
      RAISE EXCEPTION '% deveria seguir com security_invoker=true (reloptions=%)', r.relname, r.opts;
    END IF;
    IF NOT v_esperado AND r.opts LIKE '%security_invoker=true%' THEN
      RAISE EXCEPTION '% deveria rodar com security_invoker=false (reloptions=%)', r.relname, r.opts;
    END IF;
    IF r.relname IN ('vw_product_notebook_complete','vw_products_commercial_packing')
       AND r.def LIKE '%JOIN suppliers s%' THEN
      RAISE EXCEPTION '% continua lendo suppliers direto', r.relname;
    END IF;
  END LOOP;

  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname IN (
        'vw_product_notebook_complete','vw_products_commercial_packing',
        'vw_rupture_confidence_audit','vw_rupture_gap_purchase','vw_rupture_live_divergence')) <> 5 THEN
    RAISE EXCEPTION 'esperava as 5 views em public';
  END IF;

  -- Nenhuma pode continuar estourando para quem abre a tela.
  BEGIN
    SET LOCAL ROLE authenticated;
    PERFORM count(*) FROM vw_product_notebook_complete;
    PERFORM count(*) FROM vw_products_commercial_packing;
    PERFORM count(*) FROM vw_rupture_confidence_audit;
    PERFORM count(*) FROM vw_rupture_gap_purchase;
    PERFORM count(*) FROM vw_rupture_live_divergence;
    RESET ROLE;
  EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    RAISE EXCEPTION 'alguma das 5 views continua ilegivel para authenticated: % (%)', SQLERRM, SQLSTATE;
  END;
END
$$;
