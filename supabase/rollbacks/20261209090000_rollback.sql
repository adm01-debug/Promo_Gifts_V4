-- Rollback de 20261209090000_frescor_fornecedor_dado_novo_vs_rotina
-- Devolve v_system_alerts e fn_spot_health_check ao corpo de producao de 09/12 e remove
-- os objetos novos. O log de alertas so e removido se estiver vazio (nada se apaga).
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'supplier-freshness-alert-daily';

CREATE OR REPLACE VIEW public.v_system_alerts WITH (security_invoker = true) AS
 WITH cron_alerts AS (
         SELECT 'CRON_FAIL_RECENT'::text AS codigo,
            'critical'::text AS severidade,
            ((('Job '::text || j.jobid) || ' ('::text) || j.jobname) || ') com falhas na ultima hora'::text AS mensagem,
            count(
                CASE
                    WHEN d.status = 'failed'::text THEN 1
                    ELSE NULL::integer
                END)::text AS detalhe
           FROM cron.job_run_details d
             JOIN cron.job j ON j.jobid = d.jobid
          WHERE d.start_time > (now() - '01:00:00'::interval)
          GROUP BY j.jobid, j.jobname
         HAVING count(
                CASE
                    WHEN d.status = 'failed'::text THEN 1
                    ELSE NULL::integer
                END) >= 3 OR count(
                CASE
                    WHEN d.status = 'failed'::text THEN 1
                    ELSE NULL::integer
                END) >= 1 AND max(
                CASE
                    WHEN d.status = 'failed'::text THEN d.start_time
                    ELSE NULL::timestamp with time zone
                END) > max(
                CASE
                    WHEN d.status = 'succeeded'::text THEN d.start_time
                    ELSE NULL::timestamp with time zone
                END)
        ), import_stalled AS (
         SELECT 'IMPORT_STALLED'::text AS codigo,
            'warning'::text AS severidade,
            'Batches Bronze pendentes ha mais de 1h'::text AS mensagem,
            count(DISTINCT COALESCE(supplier_products_raw.import_batch_id::text, supplier_products_raw.supplier_id::text))::text AS detalhe
           FROM supplier_products_raw
          WHERE (supplier_products_raw.status = ANY (ARRAY['pending'::supplier_raw_status, 'processing'::supplier_raw_status])) AND supplier_products_raw.imported_at < (now() - '01:00:00'::interval)
         HAVING count(*) > 0
        ), products_no_image AS (
         SELECT 'PRODUCTS_NO_IMAGE'::text AS codigo,
            'info'::text AS severidade,
            'Produtos ativos sem imagem principal'::text AS mensagem,
            count(*)::text AS detalhe
           FROM products
          WHERE products.is_active = true AND products.primary_image_url IS NULL
         HAVING count(*) > 0
        ), vss_no_preferred AS (
         SELECT 'VSS_NO_PREFERRED'::text AS codigo,
            'warning'::text AS severidade,
            'Variantes ativas sem fornecedor preferido'::text AS mensagem,
            count(*)::text AS detalhe
           FROM product_variants pv
          WHERE pv.is_active = true AND NOT (EXISTS ( SELECT 1
                   FROM variant_supplier_sources v
                  WHERE v.variant_id = pv.id AND v.is_preferred = true AND v.is_active = true))
         HAVING count(*) > 0
        ), ai_queue_stale AS (
         SELECT 'AI_QUEUE_STALE'::text AS codigo,
            'info'::text AS severidade,
            'Itens na fila IA ha mais de 7 dias (worker inativo > 24h)'::text AS mensagem,
            count(*)::text AS detalhe
           FROM ai_enrichment_queue
          WHERE ai_enrichment_queue.status = 'pending'::text AND ai_enrichment_queue.created_at < (now() - '7 days'::interval) AND NOT (EXISTS ( SELECT 1
                   FROM ai_enrichment_queue w
                  WHERE w.status = 'processing'::text AND w.locked_at > (now() - '04:00:00'::interval) OR w.status = 'done'::text AND w.completed_at > (now() - '24:00:00'::interval)
                 LIMIT 1))
         HAVING count(*) > 0
        ), products_no_ncm AS (
         SELECT 'PRODUCTS_NO_NCM'::text AS codigo,
            'critical'::text AS severidade,
            'Produtos ativos sem NCM (fiscal)'::text AS mensagem,
            count(*)::text AS detalhe
           FROM products
          WHERE products.is_active = true AND products.ncm_id IS NULL
         HAVING count(*) > 0
        ), stock_critical AS (
         SELECT 'STOCK_CRITICAL_LOW'::text AS codigo,
            'info'::text AS severidade,
            'Variantes ativas com estoque zero'::text AS mensagem,
            count(*)::text AS detalhe
           FROM product_variants pv
             JOIN variant_supplier_sources v ON v.variant_id = pv.id
          WHERE pv.is_active = true AND v.is_active = true AND v.quantity = 0
         HAVING count(*) > 0
        ), stale_sync AS (
         SELECT 'SUPPLIER_SYNC_STALE'::text AS codigo,
            'warning'::text AS severidade,
            ((('Fornecedor "'::text || s.name) || '" sem sync ha '::text) || round(EXTRACT(epoch FROM now() - s.last_full_sync_at) / 3600::numeric, 1)::text) || 'h'::text AS mensagem,
            s.last_full_sync_at::text AS detalhe
           FROM suppliers s
          WHERE s.sync_enabled = true AND (s.last_full_sync_at IS NULL OR s.last_full_sync_at < (now() - ((LEAST(GREATEST(COALESCE(s.sync_interval_minutes, 60) * 4, 240), 1440) || ' minutes'::text)::interval)))
        ), locked_by_residual AS (
         SELECT 'AI_QUEUE_LOCKED_RESIDUAL'::text AS codigo,
            'warning'::text AS severidade,
            'Items ai_enrichment_queue com locked_by residual em estado terminal'::text AS mensagem,
            count(*)::text AS detalhe
           FROM ai_enrichment_queue
          WHERE ai_enrichment_queue.locked_by IS NOT NULL AND (ai_enrichment_queue.status <> ALL (ARRAY['processing'::text, 'pending'::text]))
         HAVING count(*) > 100
        ), schema_drift AS (
         SELECT 'SCHEMA_DRIFT_DETECTED'::text AS codigo,
            'warning'::text AS severidade,
            'Schema divergente da baseline certificada (possivel alteracao do bot Lovable)'::text AS mensagem,
            format('cols +%s/-%s/~%s; tabelas +%s/-%s (baseline=%s; verificado %s)'::text, l.n_added, l.n_removed, l.n_retyped, COALESCE(array_length(l.tables_added, 1), 0), COALESCE(array_length(l.tables_removed, 1), 0), l.baseline_label, l.ran_at::timestamp(0) without time zone) AS detalhe
           FROM schema_signature_drift_log l
          WHERE l.ran_at = (( SELECT max(l2.ran_at) AS max
                   FROM schema_signature_drift_log l2)) AND l.has_drift = true
        ), silver_promote_stalled AS (
         SELECT 'SILVER_PROMOTE_STALLED'::text AS codigo,
            'warning'::text AS severidade,
            'Promocao Prata->Ouro possivelmente parada (pads padronizados ha >2h ou variantes orfas com pai ja promovido)'::text AS mensagem,
            format('pads_std_2h=%s, variantes_orfas=%s'::text, ( SELECT count(*) AS count
                   FROM produtos_padronizacao pp
                  WHERE pp.status::text = 'standardized'::text AND pp.standardized_at < (now() - '02:00:00'::interval)), ( SELECT count(*) AS count
                   FROM produtos_padronizacao_variantes pv
                  WHERE pv.status::text = 'standardized'::text AND (EXISTS ( SELECT 1
                           FROM produtos_padronizacao pp2
                          WHERE pp2.supplier_id = pv.supplier_id AND pp2.supplier_reference = pv.parent_reference AND pp2.status::text = 'promoted'::text)))) AS detalhe
          WHERE ((( SELECT count(*) AS count
                   FROM produtos_padronizacao pp
                  WHERE pp.status::text = 'standardized'::text AND pp.standardized_at < (now() - '02:00:00'::interval))) + (( SELECT count(*) AS count
                   FROM produtos_padronizacao_variantes pv
                  WHERE pv.status::text = 'standardized'::text AND (EXISTS ( SELECT 1
                           FROM produtos_padronizacao pp2
                          WHERE pp2.supplier_id = pv.supplier_id AND pp2.supplier_reference = pv.parent_reference AND pp2.status::text = 'promoted'::text))))) > 0
        )
 SELECT codigo,
    severidade,
    mensagem,
    detalhe,
    now() AS detected_at
   FROM ( SELECT cron_alerts.codigo,
            cron_alerts.severidade,
            cron_alerts.mensagem,
            cron_alerts.detalhe
           FROM cron_alerts
        UNION ALL
         SELECT import_stalled.codigo,
            import_stalled.severidade,
            import_stalled.mensagem,
            import_stalled.detalhe
           FROM import_stalled
        UNION ALL
         SELECT products_no_image.codigo,
            products_no_image.severidade,
            products_no_image.mensagem,
            products_no_image.detalhe
           FROM products_no_image
        UNION ALL
         SELECT vss_no_preferred.codigo,
            vss_no_preferred.severidade,
            vss_no_preferred.mensagem,
            vss_no_preferred.detalhe
           FROM vss_no_preferred
        UNION ALL
         SELECT ai_queue_stale.codigo,
            ai_queue_stale.severidade,
            ai_queue_stale.mensagem,
            ai_queue_stale.detalhe
           FROM ai_queue_stale
        UNION ALL
         SELECT products_no_ncm.codigo,
            products_no_ncm.severidade,
            products_no_ncm.mensagem,
            products_no_ncm.detalhe
           FROM products_no_ncm
        UNION ALL
         SELECT stock_critical.codigo,
            stock_critical.severidade,
            stock_critical.mensagem,
            stock_critical.detalhe
           FROM stock_critical
        UNION ALL
         SELECT stale_sync.codigo,
            stale_sync.severidade,
            stale_sync.mensagem,
            stale_sync.detalhe
           FROM stale_sync
        UNION ALL
         SELECT locked_by_residual.codigo,
            locked_by_residual.severidade,
            locked_by_residual.mensagem,
            locked_by_residual.detalhe
           FROM locked_by_residual
        UNION ALL
         SELECT schema_drift.codigo,
            schema_drift.severidade,
            schema_drift.mensagem,
            schema_drift.detalhe
           FROM schema_drift
        UNION ALL
         SELECT silver_promote_stalled.codigo,
            silver_promote_stalled.severidade,
            silver_promote_stalled.mensagem,
            silver_promote_stalled.detalhe
           FROM silver_promote_stalled) c
  ORDER BY (
        CASE severidade
            WHEN 'critical'::text THEN 1
            WHEN 'warning'::text THEN 2
            ELSE 3
        END);

CREATE OR REPLACE FUNCTION public.fn_spot_health_check()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v json;
  v_score int;
  v_notes text[] := ARRAY[]::text[];
BEGIN
  SELECT row_to_json(h.*) INTO v FROM vw_spot_cf_health h;
  v_score := (v->>'health_score_pct')::int;

  IF (v->>'stuck')::int > 0 THEN
    v_notes := v_notes || ('⚠️ ' || (v->>'stuck') || ' vídeo(s) preso(s) em downloading >30min');
  END IF;
  IF (v->>'missing_cf_id')::int > 0 THEN
    v_notes := v_notes || ('⚠️ ' || (v->>'missing_cf_id') || ' imagens sem CF ID');
  END IF;
  IF (v->>'main_images')::int < (v->>'active_products')::int THEN
    v_notes := v_notes || ('⚠️ ' || ((v->>'active_products')::int - (v->>'main_images')::int) || ' produtos sem imagem main');
  END IF;
  IF (v->>'cf_error')::int > 0 AND (v->>'cf_error')::int < 10 THEN
    v_notes := v_notes || ('ℹ️ ' || (v->>'cf_error') || ' vídeo(s) YouTube deletado(s) — perda permanente');
  END IF;

  INSERT INTO spot_health_log (
    health_score_pct, active_products, products_with_main, total_images,
    missing_cf_id, cf_ready_videos, pending_videos, error_videos,
    downloading_stuck, notes
  ) VALUES (
    v_score,
    (v->>'active_products')::int,
    (v->>'main_images')::int,
    (v->>'total_images')::int,
    (v->>'missing_cf_id')::int,
    (v->>'cf_ready')::int,
    (v->>'cf_queued')::int,
    (v->>'cf_error')::int,
    (v->>'stuck')::int,
    CASE WHEN array_length(v_notes,1) > 0 THEN array_to_string(v_notes, ' | ') ELSE 'OK — 100/100' END
  );

  RETURN jsonb_build_object(
    'score', v_score,
    'notes', CASE WHEN array_length(v_notes,1) > 0 THEN array_to_string(v_notes,' | ') ELSE 'OK — 100/100' END,
    'cf_ready_videos', (v->>'cf_ready')::int,
    'main_images', (v->>'main_images')::int,
    'checked_at', now()
  );
END;
$function$;

DROP TRIGGER IF EXISTS trg_a_vss_last_synced_at_honesto ON public.variant_supplier_sources;
DROP FUNCTION IF EXISTS public.fn_vss_last_synced_at_honesto();
DROP FUNCTION IF EXISTS public.fn_supplier_freshness_check();
DROP VIEW IF EXISTS public.v_supplier_freshness;

DO $rb$
BEGIN
  IF (SELECT count(*) FROM public.supplier_freshness_alert_log) = 0 THEN
    DROP TABLE public.supplier_freshness_alert_log;
  ELSE
    RAISE NOTICE 'supplier_freshness_alert_log mantida: tem alertas registrados (nada se apaga)';
  END IF;
END $rb$;
DROP TABLE IF EXISTS public.supplier_freshness_config;
