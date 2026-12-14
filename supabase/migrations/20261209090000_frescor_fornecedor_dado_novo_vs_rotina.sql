-- Migration: 20261209090000_frescor_fornecedor_dado_novo_vs_rotina
-- BSG F1.2 (doc 17, achados C2, C3, C5): o sistema dizia "atualizado" quando so a rotina rodou.
--
-- Causa:
--  * A Spot ficou 5 meses parada com variant_supplier_sources.last_synced_at=now() a cada
--    hora (spot-stock-fast-sync regravava dado de 23/06). fn_refresh_supplier_sync_timestamps
--    copia o MAX desse campo para suppliers.last_full_sync_at e o alerta SUPPLIER_SYNC_STALE
--    de v_system_alerts lia esse campo: nunca disparou.
--  * fn_spot_health_check mede so imagem e video: score 100 com o catalogo parado.
--  * A raspagem de site da XBZ (10.719 site_status='failed') e da Só Marcas (1.292) morreu em
--    30/07 com os crons xbz-site-scrape e sm-site-scrape "rodando com sucesso"; nada olhava
--    a fila de falhas.
--
-- O que muda:
--  1. supplier_freshness_config: limites por canal (catalogo, estoque, preco, site, imagem).
--  2. v_supplier_freshness: por fornecedor (sync_enabled) e canal, ultimo DADO NOVO, ultima vez
--     VISTO, dias de atraso, falhas e situacao (ok | atrasado | parado). Falhas acumuladas
--     acima do limite sem dado novo dentro do limite de atraso tambem dao "parado".
--  3. Gatilho trg_a_vss_last_synced_at_honesto em variant_supplier_sources: last_synced_at so
--     avanca se algum dado da linha mudou (todas as rotinas que gravam now() ali -- ache-as com
--     prosrc ILIKE '%last_synced_at%': fn_spot_stock_fast_sync, fn_xbz_stock_fast_sync*,
--     fn_asia_stock_fast_sync, fn_import_stock_*, fn_sync_stock_bronze_to_gold,
--     fn_spot_direct_stock_gold, fn_promote_variants_of_parent -- passam a carimbar so quando
--     algo mudou, sem reescrever nenhuma delas). Rotina que roda e nao muda nada deixa o carimbo.
--  4. v_system_alerts: o ramo SUPPLIER_SYNC_STALE passa a ler v_supplier_freshness
--     (corpo identico ao de producao em 09/12, so o CTE stale_sync muda).
--  5. supplier_freshness_alert_log + fn_supplier_freshness_check() + cron diario
--     supplier-freshness-alert-daily (09:25 UTC): registra um alerta por (fornecedor, canal)
--     parado, atualiza enquanto continuar e marca resolvido_em quando volta. Nada e apagado.
--  6. fn_spot_health_check: catalogo/estoque atrasado tira 15 pontos, parado tira 40 cada;
--     nao da mais 100 com o catalogo parado.
--
-- Limites conhecidos (NAO VERIFICADO em producao):
--  * Canal catalogo: dado novo = MAX(updated_at) (com a #4667, aplicada antes desta, updated_at
--    so avanca quando o dado muda; imported_at e o "visto em"). Linhas cujo updated_at coincide
--    (ate 2 s) com atividade de raspagem/estoque (site_enqueued_at, site_scraped_at,
--    site_processed_at, stock_synced_at, stock_processed_at) nao contam: a fila de raspagem da XBZ
--    regravava a linha todo dia e fingiria catalogo novo.
--  * Canal catalogo: dado novo = MAX(supplier_products_raw.imported_at). Se a PR #4667 entrar,
--    imported_at passa a ser "visto em" e updated_at o "mudou dado" (poluido por raspagem de
--    site); a fonte do catalogo deve passar a ser outra (ver PR).
--  * Canal estoque: dado novo = GREATEST(MAX(stock_synced_at), MAX(vss.last_synced_at) gravado
--    depois de honesto_desde). Carimbos antigos (falsos) ficam de fora ate a primeira mudanca real.
--
-- Rollback: supabase/rollbacks/20261209090000_rollback.sql
-- Verificacao pos-apply:
--   SELECT supplier_code, canal, situacao, ultimo_dado_novo_em, ultimo_visto_em, atraso_dias, falhas
--     FROM public.v_supplier_freshness ORDER BY 1, 2;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Configuracao dos limites
-- ─────────────────────────────────────────────────────────────────────────────
-- soft-delete-exempt: configuracao de limites (poucas linhas, editada por admin, sem historico de negocio)
CREATE TABLE IF NOT EXISTS public.supplier_freshness_config (
  canal                  text PRIMARY KEY CHECK (canal IN ('catalogo','estoque','preco','site','imagem')),
  limite_atrasado_horas  integer NOT NULL CHECK (limite_atrasado_horas > 0),
  limite_parado_horas    integer NOT NULL CHECK (limite_parado_horas >= limite_atrasado_horas),
  limite_falhas          integer CHECK (limite_falhas IS NULL OR limite_falhas > 0),
  severidade_parado      text NOT NULL DEFAULT 'warning' CHECK (severidade_parado IN ('critical','warning')),
  honesto_desde          timestamptz NOT NULL DEFAULT now(),
  ignorar_fornecedores   uuid[] NOT NULL DEFAULT '{}',
  ativo                  boolean NOT NULL DEFAULT true,
  observacao             text,
  atualizado_em          timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.supplier_freshness_config IS
'Limites de frescor por canal usados por v_supplier_freshness. honesto_desde: carimbos de variant_supplier_sources.last_synced_at anteriores a esta data foram gravados sem checar mudanca e nao contam como dado novo. ignorar_fornecedores: fornecedores sem rotina naquele canal.';

ALTER TABLE public.supplier_freshness_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.supplier_freshness_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.supplier_freshness_config TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.supplier_freshness_config TO service_role;
DROP POLICY IF EXISTS supplier_freshness_config_service ON public.supplier_freshness_config;
CREATE POLICY supplier_freshness_config_service ON public.supplier_freshness_config
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS supplier_freshness_config_admin_read ON public.supplier_freshness_config;
CREATE POLICY supplier_freshness_config_admin_read ON public.supplier_freshness_config
  FOR SELECT TO authenticated USING (public.is_admin_or_above((SELECT auth.uid())));

INSERT INTO public.supplier_freshness_config
  (canal, limite_atrasado_horas, limite_parado_horas, limite_falhas, severidade_parado, ignorar_fornecedores, observacao)
VALUES
  ('catalogo',  120,  240, NULL, 'critical', '{}', 'EVIDENCIA: na copia, nos ultimos 60 dias o maior intervalo entre mudancas de conteudo (supplier_products_raw_history) foi 3 dias (Asia, Só Marcas) e 4 (XBZ); atrasado = 5 dias, parado = 10 (dobro, chute).'),
  ('estoque',    12,   48, NULL, 'critical', '{}', 'EVIDENCIA: crons de estoque horarios (xbz-stock-sync, spot-stock-fast-sync, asia-stock-sync, sm-stock-guard) e suppliers.sync_interval_minutes=240; atrasado = 3 intervalos (12 h). parado = 48 h e chute.'),
  ('preco',     336,  720, NULL, 'warning',  '{}', 'CHUTE (sem cron de preco; preco muda por evento): 14 e 30 dias. Fonte: variant_supplier_sources.price_updated_at, gravado por gatilho so quando o custo muda.'),
  ('site',       48,  168, 1000, 'warning',  ARRAY['d2734e23-d633-4819-bb15-e51aa44e2118']::uuid[], 'EVIDENCIA: crons xbz-site-scrape e sm-site-scrape rodam todo dia entre 01h e 08h; atrasado = 48 h (2 dias sem sucesso). parado = 168 h e limite_falhas = 1000 sao chute. Asia ignorada: nao tem rotina de raspagem.'),
  ('imagem',   1440, 2880, NULL, 'warning',  '{}', 'CHUTE: 60 e 120 dias (sem cron de imagem nova). Fonte: product_images.created_at.')
  ('catalogo',   72,  168, NULL, 'critical', '{}', 'Produto/texto/preco de catalogo chegando ao Bronze.'),
  ('estoque',    24,   72, NULL, 'critical', '{}', 'Estoque chegando ao Bronze ou mudando em variant_supplier_sources.'),
  ('preco',     336,  720, NULL, 'warning',  '{}', 'Custo mudando em variant_supplier_sources (price_updated_at, gravado por gatilho so quando o custo muda).'),
  ('site',      168,  336, 1000, 'warning',  ARRAY['d2734e23-d633-4819-bb15-e51aa44e2118']::uuid[], 'Raspagem do site do fornecedor. Asia ignorada: nao tem rotina de raspagem. 1000 falhas acumuladas sem dado novo no prazo de atraso = parado.'),
  ('imagem',   1440, 2880, NULL, 'warning',  '{}', 'Imagem nova do fornecedor em product_images.')
ON CONFLICT (canal) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. v_supplier_freshness
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.v_supplier_freshness
WITH (security_invoker = true) AS
WITH sup AS (
  SELECT s.id, s.code, s.name FROM public.suppliers s WHERE s.sync_enabled = true
), spr AS (
  SELECT supplier_id,
         max(updated_at) FILTER (WHERE updated_at > COALESCE(GREATEST(site_enqueued_at, site_scraped_at,
              site_processed_at, stock_synced_at, stock_processed_at), '-infinity'::timestamptz)
              + interval '2 seconds')                                   AS cat_novo,
         max(imported_at)                                               AS cat_visto,
         max(imported_at)                                               AS cat_novo,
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
      ('catalogo'::text, spr.cat_novo,                          GREATEST(spr.cat_novo, runs.visto),                  0::bigint),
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

COMMENT ON VIEW public.v_supplier_freshness IS
'Frescor por fornecedor x canal. ultimo_dado_novo_em = quando o dado mudou de verdade; ultimo_visto_em = quando a rotina olhou. rodou_sem_dado_novo = a rotina passa e nao traz nada. situacao: ok | atrasado | parado (limites em supplier_freshness_config).';
REVOKE ALL ON public.v_supplier_freshness FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_supplier_freshness TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. last_synced_at so avanca quando algum dado da linha mudou
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_vss_last_synced_at_honesto()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $fn$
BEGIN
  -- GUARD (BSG F1.2): carimbo de "sincronizado" sem dado novo e mentira (Spot 5 meses).
  -- So ignora last_synced_at, updated_at e sync_status; qualquer outra coluna que mude
  -- (quantidade, custo, janelas de reposicao, source, raw_data...) deixa o carimbo passar.
  -- ANTI-REGRESSAO: NAO REMOVER.
  IF NEW.last_synced_at IS DISTINCT FROM OLD.last_synced_at
     AND (to_jsonb(NEW) - 'last_synced_at' - 'updated_at' - 'sync_status')
         IS NOT DISTINCT FROM
         (to_jsonb(OLD) - 'last_synced_at' - 'updated_at' - 'sync_status')
  THEN
    NEW.last_synced_at := OLD.last_synced_at;
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_a_vss_last_synced_at_honesto ON public.variant_supplier_sources;
CREATE TRIGGER trg_a_vss_last_synced_at_honesto
  BEFORE UPDATE ON public.variant_supplier_sources
  FOR EACH ROW
  WHEN (NEW.last_synced_at IS DISTINCT FROM OLD.last_synced_at)
  EXECUTE FUNCTION public.fn_vss_last_synced_at_honesto();

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Registro de alertas + checagem diaria
-- ─────────────────────────────────────────────────────────────────────────────
-- soft-delete-exempt: log de alertas append-only, o alerta nunca e apagado e so recebe resolvido_em
CREATE TABLE IF NOT EXISTS public.supplier_freshness_alert_log (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id           uuid NOT NULL REFERENCES public.suppliers(id),
  canal                 text NOT NULL,
  situacao              text NOT NULL,
  severidade            text NOT NULL,
  mensagem              text NOT NULL,
  ultimo_dado_novo_em   timestamptz,
  atraso_horas          numeric,
  falhas                bigint,
  aberto_em             timestamptz NOT NULL DEFAULT now(),
  ultima_confirmacao_em timestamptz NOT NULL DEFAULT now(),
  resolvido_em          timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_freshness_alert_open
  ON public.supplier_freshness_alert_log (supplier_id, canal) WHERE resolvido_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_supplier_freshness_alert_aberto
  ON public.supplier_freshness_alert_log (aberto_em DESC);

ALTER TABLE public.supplier_freshness_alert_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.supplier_freshness_alert_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.supplier_freshness_alert_log TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.supplier_freshness_alert_log TO service_role;
DROP POLICY IF EXISTS supplier_freshness_alert_service ON public.supplier_freshness_alert_log;
CREATE POLICY supplier_freshness_alert_service ON public.supplier_freshness_alert_log
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS supplier_freshness_alert_admin_read ON public.supplier_freshness_alert_log;
CREATE POLICY supplier_freshness_alert_admin_read ON public.supplier_freshness_alert_log
  FOR SELECT TO authenticated USING (public.is_admin_or_above((SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.fn_supplier_freshness_check()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  r          record;
  v_abertos  int := 0;
  v_mantidos int := 0;
  v_resolv   int := 0;
  v_novo     boolean;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND session_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'fn_supplier_freshness_check: acesso negado' USING ERRCODE = '42501';
  END IF;

  FOR r IN SELECT * FROM public.v_supplier_freshness WHERE situacao = 'parado' LOOP
    INSERT INTO public.supplier_freshness_alert_log
      (supplier_id, canal, situacao, severidade, mensagem, ultimo_dado_novo_em, atraso_horas, falhas)
    VALUES (r.supplier_id, r.canal, r.situacao, r.severidade_parado,
            'Fornecedor "' || r.supplier_name || '": canal ' || r.canal || ' parado, sem dado novo ha '
              || COALESCE(r.atraso_dias::text, 'sempre') || ' dia(s)'
              || CASE WHEN r.falhas > 0 THEN ' (' || r.falhas || ' falhas acumuladas)' ELSE '' END
              || CASE WHEN r.rodou_sem_dado_novo THEN ' - a rotina roda e nao traz dado novo' ELSE '' END,
            r.ultimo_dado_novo_em, r.atraso_horas, r.falhas)
    ON CONFLICT (supplier_id, canal) WHERE resolvido_em IS NULL DO UPDATE
      SET ultima_confirmacao_em = now(), atraso_horas = EXCLUDED.atraso_horas,
          falhas = EXCLUDED.falhas, ultimo_dado_novo_em = EXCLUDED.ultimo_dado_novo_em,
          mensagem = EXCLUDED.mensagem
    RETURNING (xmax = 0) INTO v_novo;
    IF v_novo THEN
      v_abertos := v_abertos + 1;
      RAISE WARNING 'ALERT[supplier_freshness]: Fornecedor % canal % parado (sem dado novo ha % dia(s))',
        r.supplier_name, r.canal, COALESCE(r.atraso_dias::text, 'sempre');
    ELSE
      v_mantidos := v_mantidos + 1;
    END IF;
  END LOOP;

  UPDATE public.supplier_freshness_alert_log a
     SET resolvido_em = now()
   WHERE a.resolvido_em IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.v_supplier_freshness f
                      WHERE f.supplier_id = a.supplier_id AND f.canal = a.canal AND f.situacao = 'parado');
  GET DIAGNOSTICS v_resolv = ROW_COUNT;

  RETURN jsonb_build_object('abertos', v_abertos, 'mantidos', v_mantidos, 'resolvidos', v_resolv, 'checked_at', now());
END;
$fn$;
REVOKE ALL ON FUNCTION public.fn_supplier_freshness_check() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_supplier_freshness_check() TO service_role, postgres;

DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'supplier-freshness-alert-daily';
  PERFORM cron.schedule(
    'supplier-freshness-alert-daily',
    '25 9 * * *',
    $cmd$SELECT public.fn_cron_safe_run(311209::bigint, 'SELECT public.fn_supplier_freshness_check();', 55000, 'supplier-freshness');$cmd$
  );
END $sched$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. v_system_alerts: SUPPLIER_SYNC_STALE passa a ler v_supplier_freshness
-- ─────────────────────────────────────────────────────────────────────────────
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
            CASE
                WHEN f.situacao = 'parado'::text AND f.severidade_parado = 'critical'::text THEN 'critical'::text
                ELSE 'warning'::text
            END AS severidade,
            ((((((('Fornecedor "'::text || f.supplier_name) || '": canal '::text) || f.canal) || ' '::text) || f.situacao) || ', sem dado novo ha '::text) || COALESCE(f.atraso_dias::text, 'sempre'::text)) || ' dia(s)'::text AS mensagem,
            COALESCE(f.ultimo_dado_novo_em::text, 'nunca'::text) AS detalhe
           FROM v_supplier_freshness f
          WHERE f.situacao <> 'ok'::text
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

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. fn_spot_health_check: catalogo/estoque parados nao dao 100
-- ─────────────────────────────────────────────────────────────────────────────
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
  v_pen int := 0;
  r record;
BEGIN
  SELECT row_to_json(h.*) INTO v FROM vw_spot_cf_health h;
  v_score := (v->>'health_score_pct')::int;

  -- Frescor do fornecedor (BSG F1.2): catalogo e estoque parados nao podem dar 100.
  -- Fonte: v_supplier_freshness (data do ultimo DADO NOVO, nao a da rotina).
  FOR r IN
    SELECT canal, situacao, atraso_dias
      FROM public.v_supplier_freshness
     WHERE supplier_code = 'STRICKER' AND canal IN ('catalogo', 'estoque') AND situacao <> 'ok'
  LOOP
    v_pen := v_pen + CASE r.situacao WHEN 'parado' THEN 40 ELSE 15 END;
    v_notes := v_notes || ('⛔ ' || r.canal || ' ' || r.situacao || ': sem dado novo ha '
                           || COALESCE(r.atraso_dias::text, '?') || ' dia(s)');
  END LOOP;
  v_score := GREATEST(0, v_score - v_pen);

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
