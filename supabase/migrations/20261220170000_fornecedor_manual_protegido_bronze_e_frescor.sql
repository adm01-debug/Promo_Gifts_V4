-- Migration: 20261220170000_fornecedor_manual_protegido_bronze_e_frescor
-- Rollback: supabase/rollbacks/20261220170000_rollback.sql
--
-- Bloco 2.4a do plano Medallion v3.3 (proteção de fornecedor manual, ex.: 88 Brindes).
-- Depende da 20261209090000 (#4910, ja mergeada e aplicada em producao); estado vivo conferido contra a main de 13/12/2026.
--
-- Causa (leitura do codigo vivo de 10/12/2026):
--   1. fn_bronze_mark_absent(text, uuid) marca status='skipped' em TODA linha de supplier_products_raw do
--      fornecedor que nao veio no lote novo, sem olhar se o fornecedor e manual / sem sincronizacao
--      automatica. Fornecedor manual nunca traz "lote novo": a chamada marcaria o catalogo inteiro como
--      ausente.
--   2. v_supplier_freshness (lida por fn_supplier_freshness_check, cron 329, e por v_system_alerts)
--      so exclui suppliers.sync_enabled = false; fornecedor com api_type = 'manual' ou
--      supplier_settings.auto_sync_enabled = false continua gerando alerta "parado".
--
-- O que muda (so colunas que ja existem; nenhuma coluna, tabela, cron ou GRANT novo):
--   a) fn_bronze_mark_absent: se o fornecedor e manual (suppliers.sync_enabled = false OR
--      suppliers.api_type = 'manual' OR supplier_settings.auto_sync_enabled = false), retorna 0 e nao
--      toca em nenhuma linha. Fornecedor automatico: corpo identico ao vivo.
--   b) v_supplier_freshness: o CTE "sup" passa a excluir os mesmos fornecedores manuais. Como
--      fn_supplier_freshness_check le a view, ela deixa de abrir alerta e RESOLVE os alertas abertos
--      deles (o UPDATE final fecha o que nao esta mais "parado" na view). fn_supplier_freshness_check
--      NAO e alterada (so conferida).
--   Nada arquiva, desativa ou apaga produto. 88 Brindes continua com todos os produtos ativos.
--
-- ACL/owner: CREATE OR REPLACE preserva owner, ACL e COMMENT (unico ajuste: REVOKE de anon em fn_bronze_mark_absent); a view segue security_invoker=true.
-- Trava de deriva: aborta se a funcao/view vivas forem diferentes do que esta migration espera
-- (aceita o estado ja migrado, entao reaplicar nao muda nada).

DO $guard$
DECLARE
  v_md5   text;
  v_vdef  text;
BEGIN
  SELECT md5(pg_get_functiondef('public.fn_bronze_mark_absent(text,uuid)'::regprocedure)) INTO v_md5;
  IF v_md5 NOT IN ('4b2236794dbf93718ebb1da7f2a6e22f', 'ae6708f603d5220695239a05716545f0') THEN
    RAISE EXCEPTION 'deriva: fn_bronze_mark_absent(text,uuid) vivo tem md5 % (esperado 4b2236794dbf93718ebb1da7f2a6e22f ou ae6708f603d5220695239a05716545f0)', v_md5;
  END IF;

  SELECT md5(pg_get_functiondef('public.fn_supplier_freshness_check()'::regprocedure)) INTO v_md5;
  IF v_md5 <> '11b6d4ac6e77758f85f9270a84bc885a' THEN
    RAISE EXCEPTION 'deriva: fn_supplier_freshness_check() vivo tem md5 % (esperado 11b6d4ac6e77758f85f9270a84bc885a)', v_md5;
  END IF;

  SELECT pg_get_viewdef('public.v_supplier_freshness'::regclass) INTO v_vdef;
  IF v_vdef NOT LIKE '%sync_enabled = true%' THEN
    RAISE EXCEPTION 'deriva: v_supplier_freshness viva nao tem o filtro sync_enabled = true esperado';
  END IF;
END
$guard$;

-- a) fn_bronze_mark_absent --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_bronze_mark_absent(p_supplier_code text, p_run_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_sid uuid := public.fn_resolve_supplier(p_supplier_code); v_n int;
begin
  -- GUARD (2.4a): fornecedor manual / sem sincronizacao automatica (ex.: 88 Brindes) nunca traz lote
  -- novo; marcar 'skipped' aqui esconderia o catalogo dele da esteira. ANTI-REGRESSAO: NAO REMOVER.
  if exists (select 1 from suppliers s
              where s.id = v_sid
                and (s.sync_enabled = false
                     or s.api_type = 'manual'
                     or exists (select 1 from supplier_settings ss
                                 where ss.supplier_id = s.id and ss.auto_sync_enabled = false))) then
    return 0;
  end if;
  update supplier_products_raw
     set status = 'skipped'::supplier_raw_status, updated_at = now()
   where supplier_id = v_sid
     and status::text in ('pending','processing','processed')
     and coalesce(import_batch_id,'00000000-0000-0000-0000-000000000000'::uuid) <> p_run_id;
  get diagnostics v_n = row_count;
  return v_n;
end $function$;
-- Hardening (gate SECURITY DEFINER): anon nunca executa a rotina do pipeline; so tira permissao, nunca concede.
REVOKE EXECUTE ON FUNCTION public.fn_bronze_mark_absent(text, uuid) FROM anon;

-- b) v_supplier_freshness ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_supplier_freshness
WITH (security_invoker = true) AS
WITH sup AS (
  SELECT s.id, s.code, s.name FROM public.suppliers s
   WHERE s.sync_enabled = true
     AND COALESCE(s.api_type, '') <> 'manual'
     AND NOT EXISTS (SELECT 1 FROM public.supplier_settings ss
                      WHERE ss.supplier_id = s.id AND ss.auto_sync_enabled = false)
), spr AS (
  SELECT supplier_id,
         max(updated_at) FILTER (WHERE updated_at > COALESCE(GREATEST(site_enqueued_at, site_scraped_at,
              site_processed_at, stock_synced_at, stock_processed_at), '-infinity'::timestamptz)
              + interval '2 seconds')                                   AS cat_novo,
         max(imported_at)                                               AS cat_visto,
         max(stock_synced_at)                                           AS est_novo,
         max(site_scraped_at) FILTER (WHERE site_data IS NOT NULL)      AS site_novo,
         max(GREATEST(site_scraped_at, site_enqueued_at))               AS site_visto,
         count(*) FILTER (WHERE site_status = 'failed')                 AS site_falhas
    FROM public.supplier_products_raw
   GROUP BY supplier_id
), runs AS (
  SELECT sup.id AS supplier_id,
         GREATEST(
           (SELECT max(b.started_at) FROM public.supplier_import_batches b WHERE b.supplier_id = sup.id),
           (SELECT max(l.started_at) FROM public.ingestion_run_log l
             WHERE l.supplier_code = sup.code AND l.feed = 'products')) AS visto
    FROM sup
), vss AS (
  SELECT v.supplier_id,
         max(v.last_synced_at) FILTER (WHERE v.last_synced_at >=
              (SELECT c.honesto_desde FROM public.supplier_freshness_config c WHERE c.canal = 'estoque')) AS est_novo,
         max(v.updated_at)                                              AS visto,
         max(v.price_updated_at)                                        AS preco_novo
    FROM public.variant_supplier_sources v
   GROUP BY v.supplier_id
), prd AS (
  SELECT p.supplier_id, max(p.price_last_verified_at) AS preco_visto
    FROM public.products p
   WHERE p.is_active = true
   GROUP BY p.supplier_id
), img AS (
  SELECT p.supplier_id, max(pi.created_at) AS novo, max(pi.cf_last_checked_at) AS visto
    FROM public.product_images pi
    JOIN public.products p ON p.id = pi.product_id
   GROUP BY p.supplier_id
), obs AS (
  SELECT sup.id AS supplier_id, sup.code AS supplier_code, sup.name AS supplier_name,
         x.canal, x.novo, x.visto, x.falhas
    FROM sup
    LEFT JOIN spr  ON spr.supplier_id  = sup.id
    LEFT JOIN runs ON runs.supplier_id = sup.id
    LEFT JOIN vss  ON vss.supplier_id  = sup.id
    LEFT JOIN prd  ON prd.supplier_id  = sup.id
    LEFT JOIN img  ON img.supplier_id  = sup.id
    CROSS JOIN LATERAL (VALUES
      ('catalogo'::text, spr.cat_novo,                          GREATEST(spr.cat_visto, runs.visto),                  0::bigint),
      ('estoque'::text,  GREATEST(spr.est_novo, vss.est_novo),  GREATEST(spr.est_novo, vss.est_novo, vss.visto),      0::bigint),
      ('preco'::text,    vss.preco_novo,                        GREATEST(vss.preco_novo, prd.preco_visto),           0::bigint),
      ('site'::text,     spr.site_novo,                         GREATEST(spr.site_novo, spr.site_visto),             COALESCE(spr.site_falhas, 0)),
      ('imagem'::text,   img.novo,                              GREATEST(img.novo, img.visto),                       0::bigint)
    ) AS x(canal, novo, visto, falhas)
)
SELECT o.supplier_id,
       o.supplier_code,
       o.supplier_name,
       o.canal,
       o.novo  AS ultimo_dado_novo_em,
       o.visto AS ultimo_visto_em,
       round(a.horas, 1)                         AS atraso_horas,
       floor(a.horas / 24)::integer              AS atraso_dias,
       o.falhas                                  AS falhas,
       c.limite_atrasado_horas,
       c.limite_parado_horas,
       c.limite_falhas,
       c.severidade_parado,
       CASE
         WHEN o.novo IS NULL                                                            THEN 'parado'
         WHEN a.horas > c.limite_parado_horas                                           THEN 'parado'
         WHEN c.limite_falhas IS NOT NULL AND o.falhas >= c.limite_falhas
              AND a.horas > c.limite_atrasado_horas                                     THEN 'parado'
         WHEN a.horas > c.limite_atrasado_horas                                         THEN 'atrasado'
         ELSE 'ok'
       END                                       AS situacao,
       (o.visto IS NOT NULL AND o.novo IS NOT NULL
        AND o.visto - o.novo > make_interval(hours => c.limite_atrasado_horas)) AS rodou_sem_dado_novo
  FROM obs o
  JOIN public.supplier_freshness_config c ON c.canal = o.canal AND c.ativo
  CROSS JOIN LATERAL (SELECT extract(epoch FROM (now() - o.novo)) / 3600.0 AS horas) a
 WHERE NOT (o.supplier_id = ANY (c.ignorar_fornecedores))
   AND (o.novo IS NOT NULL OR o.visto IS NOT NULL OR o.canal IN ('catalogo','estoque'));

