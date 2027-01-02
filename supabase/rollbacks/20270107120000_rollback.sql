-- Rollback de 20270107120000_rotinas_que_falham_caladas.sql
-- Desfaz: monitor de rotinas (agendamento, funcao e tabela), espalhamento de horarios e os ajustes de
-- texto/upsert/retry. So mexe no que ainda estiver exatamente como esta migration deixou.

-- 1) espalhamento de horarios: restaura o horario antigo so se o job ainda estiver no novo e ativo.
DO $stagger_volta$
DECLARE
  r record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN RETURN; END IF;
  FOR r IN SELECT * FROM (VALUES
    ('cleanup-security-logs',                  '30 3 * * *', '9 3 * * *'),
    ('sm-url-map-rebuild',                     '30 3 * * *', '12 3 * * *'),
    ('vacuum-request-rate-limits',             '30 3 * * *', '18 3 * * *'),
    ('daily-expire-quotes',                    '30 3 * * *', '22 3 * * *'),
    ('magazine-partition-maintenance',         '0 4 * * *',  '8 4 * * *'),
    ('supplier-history-partition-maintenance', '0 4 * * *',  '12 4 * * *'),
    ('process-pending-products',               '47 * * * *', '27 * * * *'),
    ('preco-conferido-api',                    '47 * * * *', '43 * * * *'),
    ('cleanup-request-rate-limits',            '23 * * * *', '30 * * * *'),
    ('magazine-view-rollup-hourly',            '5 * * * *',  '21 * * * *'),
    ('novelties-safeguard-hourly',             '5 * * * *',  '58 * * * *')
  ) AS t(jobname, de_sched, para_sched) LOOP
    UPDATE cron.job SET schedule = r.de_sched WHERE jobname = r.jobname AND schedule = r.para_sched;
  END LOOP;
END
$stagger_volta$;

-- 2) agendamento e funcoes do monitor
DO $agenda_volta$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'monitor-rotinas-agendadas') THEN
    PERFORM cron.unschedule((SELECT jobid FROM cron.job WHERE jobname = 'monitor-rotinas-agendadas'));
  END IF;
END
$agenda_volta$;

DROP FUNCTION IF EXISTS public.fn_monitor_rotinas_agendadas();
DROP FUNCTION IF EXISTS public.fn_cron_tol_secs(text);
DROP FUNCTION IF EXISTS public.fn_cron_intervalo(text);
DROP POLICY IF EXISTS "cron_monitor_estado leitura dev e admin" ON public.cron_monitor_estado;
DROP TABLE IF EXISTS public.cron_monitor_estado;

-- 3) funcoes alteradas: desfaz cada troca so se o trecho novo estiver presente (reverso exato do $preco$/$autoblock$)
DO $volta_preco$
DECLARE
  v_def text;
  v_novo text := '  DECLARE
    v_tentativa int := 0;
  BEGIN
    LOOP
      BEGIN
        WITH l AS (
          SELECT r.product_id AS pid, max(r.updated_at) AS u
            FROM public.supplier_products_raw r
           WHERE r.product_id IS NOT NULL AND r.updated_at > now() - interval ''3 days''
           GROUP BY 1
          UNION ALL
          SELECT v.product_id, max(r.updated_at)
            FROM public.supplier_products_raw r
            JOIN public.product_variants v ON v.supplier_sku = r.supplier_sku
            JOIN public.products p ON p.id = v.product_id AND p.supplier_id = r.supplier_id
           WHERE r.updated_at > now() - interval ''3 days''
           GROUP BY 1
        ), u AS (
          SELECT pid, least(max(u), now()) AS u FROM l GROUP BY 1
        ), alvo AS (
          SELECT p.id, u.u
            FROM public.products p
            JOIN u ON u.pid = p.id
           WHERE p.is_active AND p.is_deleted IS NOT TRUE
             AND (p.price_updated_at IS NULL OR u.u > p.price_updated_at + interval ''20 hours'')
           ORDER BY p.price_updated_at NULLS FIRST
           LIMIT greatest(p_limite, 0)
        )
        UPDATE public.products p
           SET price_updated_at  = a.u,
               price_verified_at = greatest(COALESCE(p.price_verified_at, a.u), a.u)
          FROM alvo a
         WHERE p.id = a.id;
        GET DIAGNOSTICS v_n = ROW_COUNT;
        EXIT;
      EXCEPTION WHEN deadlock_detected THEN
        v_tentativa := v_tentativa + 1; -- retry deadlock
        IF v_tentativa >= 3 THEN
          RAISE;
        END IF;
        PERFORM pg_sleep(0.5 * v_tentativa);
      END;
    END LOOP;
  END;
  IF p_limite < 0 THEN
    RETURN jsonb_build_object('confirmados', 0, 'ts', now());
  END IF;';
BEGIN
  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure;
  IF length(v_def) - length(replace(v_def, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'fn_confirmar_preco_pela_api: trecho do UPDATE nao encontrado exatamente uma vez';
  v_antigo text := '  WITH l AS (
    SELECT r.product_id AS pid, max(r.updated_at) AS u
      FROM public.supplier_products_raw r
     WHERE r.product_id IS NOT NULL AND r.updated_at > now() - interval ''3 days''
     GROUP BY 1
    UNION ALL
    SELECT v.product_id, max(r.updated_at)
      FROM public.supplier_products_raw r
      JOIN public.product_variants v ON v.supplier_sku = r.supplier_sku
      JOIN public.products p ON p.id = v.product_id AND p.supplier_id = r.supplier_id
     WHERE r.updated_at > now() - interval ''3 days''
     GROUP BY 1
  ), u AS (
    SELECT pid, least(max(u), now()) AS u FROM l GROUP BY 1
  ), alvo AS (
    SELECT p.id, u.u
      FROM public.products p
      JOIN u ON u.pid = p.id
     WHERE p.is_active AND p.is_deleted IS NOT TRUE
       AND (p.price_updated_at IS NULL OR u.u > p.price_updated_at + interval ''20 hours'')
     ORDER BY p.price_updated_at NULLS FIRST
     LIMIT greatest(p_limite, 0)
  )
  UPDATE public.products p
     SET price_updated_at  = a.u,
         price_verified_at = greatest(COALESCE(p.price_verified_at, a.u), a.u)
    FROM alvo a
   WHERE p.id = a.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;';
BEGIN
  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure;
  IF v_def IS NULL THEN RETURN; END IF;
  IF length(v_def) - length(replace(v_def, v_novo, '')) = length(v_novo) THEN
    UPDATE pg_proc SET prosrc = replace(v_def, v_novo, v_antigo)
     WHERE oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure;
  END IF;
END
$volta_preco$;
DO $volta_autoblock$
DECLARE
  v_def text;
  v_novo text := '    )
    ON CONFLICT (ip_address, list_type) DO UPDATE
      SET reason = EXCLUDED.reason,
          expires_at = EXCLUDED.expires_at,
          created_by = EXCLUDED.created_by;';
  v_antigo text := '    );';
BEGIN
  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.auto_block_extreme_offenders()'::regprocedure;
  IF v_def IS NULL THEN RETURN; END IF;
  IF length(v_def) - length(replace(v_def, v_novo, '')) = length(v_novo) THEN
    v_def := replace(v_def, v_novo, v_antigo);
    UPDATE pg_proc SET prosrc = v_def WHERE oid = 'public.auto_block_extreme_offenders()'::regprocedure;
  END IF;
END
$volta_autoblock$;

DO $volta_estoque$
DECLARE
  v_def text;
BEGIN
  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.fn_alerta_estoque_fornecedor_parado(text,numeric)'::regprocedure;
  IF v_def IS NOT NULL THEN
    v_def := replace(v_def, 'THEN ''Nenhuma mudança de saldo da '' || v_nome || '' registrada até agora.''', 'THEN ''Nenhum estoque da '' || v_nome || '' chegou até agora.''');
    v_def := replace(v_def, 'ELSE ''A última mudança de saldo da '' || v_nome || '' foi em '' || v_quando || '' (há '' || v_atraso_h::text || '' h).''', 'ELSE ''O último estoque da '' || v_nome || '' chegou em '' || v_quando || '' (há '' || v_atraso_h::text || '' h).''');
    v_def := replace(v_def, 'costuma mudar uma vez por dia', 'costuma chegar uma vez por dia');
    v_def := replace(v_def, 'estoque da % sem mudança de saldo desde %', 'estoque da % sem chegar desde %');
    v_def := replace(v_def, '''O estoque da '' || v_nome || '' voltou a mudar (última mudança em ''', '''O estoque da '' || v_nome || '' voltou a chegar (último em ''');
    UPDATE pg_proc SET prosrc = v_def WHERE oid = 'public.fn_alerta_estoque_fornecedor_parado(text,numeric)'::regprocedure;
  END IF;

  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.fn_alerta_estoque_spot_parado(numeric)'::regprocedure;
  IF v_def IS NOT NULL THEN
    v_def := replace(v_def, 'THEN ''Nenhuma mudanca de saldo da SPOT registrada ate agora.''', 'THEN ''Nenhum estoque da SPOT chegou ate agora.''');
    v_def := replace(v_def, 'ELSE ''A ultima mudanca de saldo da SPOT foi em '' || v_quando || '' (ha '' || v_atraso_h::text || '' h).''', 'ELSE ''O ultimo estoque da SPOT chegou em '' || v_quando || '' (ha '' || v_atraso_h::text || '' h).''');
    v_def := replace(v_def, 'estoque da SPOT sem mudanca de saldo desde %', 'estoque da SPOT sem chegar desde %');
    v_def := replace(v_def, '''O estoque da SPOT voltou a mudar (ultima mudanca em ''', '''O estoque da SPOT voltou a chegar (ultimo em ''');
    UPDATE pg_proc SET prosrc = v_def WHERE oid = 'public.fn_alerta_estoque_spot_parado(numeric)'::regprocedure;
  END IF;
END
$volta_estoque$;