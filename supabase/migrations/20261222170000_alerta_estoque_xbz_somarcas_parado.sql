-- Renumerada de 20261210170000 para 20261222170000 em 2026-12-12: a versao 20261210170000 ja
-- pertence a 20261210170000_embalagens_vinculo_manual_admin.sql na main.
-- Migration: 20261222170000_alerta_estoque_xbz_somarcas_parado
-- Rollback: supabase/rollbacks/20261222170000_rollback.sql
--
-- Pedido do dono (10/12/2026): o mesmo alerta de "estoque parado" que a SPOT ganhou na
-- 20261210160000 (fn_alerta_estoque_spot_parado) para a XBZ e a Só Marcas.
--
-- Fonte do "ultimo estoque que chegou" (medida em producao, doufsxqlfjyuvxuezpln, 2026-12-10):
--   * supplier_products_raw.stock_synced_at NAO serve: XBZ parou em 2026-06-10, Só Marcas em 2026-06-06
--     (a ingestao de estoque dos dois nao grava esse campo). supplier_products_raw_history tambem nao:
--     o hash canonico da XBZ exclui QuantidadeDisponivel (ADR 0009), entao estoque nao gera versao.
--   * ingestion_run_log / supplier_import_batches / product_sync_logs / external_connections_sync_log:
--     nenhuma linha de XBZ ou Só Marcas nos ultimos 30 dias.
--   * O que registra a chegada de verdade e a MUDANCA DE SALDO que entra no Silver:
--       - stock_snapshots (change_type 'stock'/'both'; gatilho em variant_supplier_sources), e
--       - variant_supplier_sources.last_synced_at (xbz-stock-sync :53 / sm-stock-guard :51 so gravam
--         quando o saldo difere do bronze).
--     fonte = GREATEST(max das duas, por fornecedor).
--
-- Cadencia normal (stock_snapshots + vss.last_synced_at, 2026-10-14 a 2026-12-10, 57 dias):
--   * XBZ: feed 1x/dia ~08:00 UTC (05h de Brasilia), maior intervalo entre chegadas = 51,5 h.
--   * Só Marcas: feed 1x/dia ~09:00 UTC (06h de Brasilia), maior intervalo = 72,0 h (sabado -> terca).
--   Com o limite de 3 h pedido, o alerta dispararia em 53 (XBZ) e 45 (Só Marcas) dos 57 dias: alarme
--   falso quase todo dia, porque o estoque desses dois chega UMA vez por dia, nao de hora em hora.
--   Limites adotados = maior intervalo normal + folga, 0 alarme falso nos 57 dias medidos:
--       XBZ 60 h (51,5 + 8,5)   |   Só Marcas 78 h (72 + 6).
--   Sao o DEFAULT da funcao; p_horas permite trocar sem nova migration.
--
-- O que muda (sem tabela nova, sem mudar tela; a SPOT nao e tocada):
--   1. fn_alerta_estoque_fornecedor_parado(p_fornecedor text, p_horas numeric DEFAULT NULL): 'XBZ' ou
--      'SOMARCAS'. Se o ultimo estoque tem mais que o limite (ou nunca houve), grava UMA notificacao no
--      sino (public.workspace_notifications, categoria 'integrations', type 'error', a mesma que a SPOT
--      usa) para cada usuario ATIVO com papel dev/admin (public.user_roles). Mensagem propria por
--      fornecedor ("Estoque da XBZ parado ..." / "Estoque da Só Marcas parado ...").
--   2. Sem duplicar: idempotency_key = '<fornecedor>_stock_stale:<user>:<instante do ultimo estoque>'
--      (indice unico uq_workspace_notifications_idempotency) + ON CONFLICT DO NOTHING.
--   3. Resolucao: quando o estoque volta, os alertas abertos DAQUELE fornecedor ganham
--      metadata.resolved_at e is_read=true e cada destinatario recebe "Estoque da <fornecedor> voltou"
--      (idempotente). Nada e apagado.
--   4. Dois crons (a cada 30 min, via fn_cron_safe_run, mesmo padrao da SPOT): xbz-estoque-parado-alerta
--      (:03/:33) e somarcas-estoque-parado-alerta (:06/:36). Falha de dado vira RAISE e aparece em
--      v_system_alerts (CRON_FAIL_RECENT).
--
-- Seguranca: SECURITY DEFINER, search_path fixo, so service_role/postgres executam (checagem na
-- funcao tambem). Nao toca em produto/estoque; so le stock_snapshots e variant_supplier_sources.

CREATE OR REPLACE FUNCTION public.fn_alerta_estoque_fornecedor_parado(p_fornecedor text, p_horas numeric DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_forn       text := upper(btrim(COALESCE(p_fornecedor, '')));
  v_code       text;
  v_nome       text;
  v_horas      numeric;
  v_hora_feed  text;
  v_sid        uuid;
  v_snap       timestamptz;
  v_vss        timestamptz;
  v_ultimo     timestamptz;
  v_parado     boolean;
  v_kind       text;
  v_chave      text;
  v_atraso_h   numeric;
  v_quando     text;
  v_novas      int := 0;
  v_resolvidas int := 0;
  v_voltou     int := 0;
  v_destino    int := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND session_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'fn_alerta_estoque_fornecedor_parado: acesso negado' USING ERRCODE = '42501';
  END IF;

  -- Fornecedor suportado, nome de exibicao, horario normal do feed (Brasilia) e limite padrao
  -- (maior intervalo normal medido + folga; ver cabecalho da migration).
  IF v_forn = 'XBZ' THEN
    v_code := 'XBZ';       v_nome := 'XBZ';       v_horas := 60; v_hora_feed := '05h';
  ELSIF v_forn = 'SOMARCAS' THEN
    v_code := 'SOMARCAS';  v_nome := 'Só Marcas'; v_horas := 78; v_hora_feed := '06h';
  ELSE
    RAISE EXCEPTION 'fn_alerta_estoque_fornecedor_parado: fornecedor % nao suportado (use XBZ ou SOMARCAS; a SPOT tem fn_alerta_estoque_spot_parado)', p_fornecedor
      USING ERRCODE = '22023';
  END IF;
  IF p_horas IS NOT NULL THEN
    IF p_horas <= 0 THEN
      RAISE EXCEPTION 'fn_alerta_estoque_fornecedor_parado: p_horas deve ser > 0' USING ERRCODE = '22023';
    END IF;
    v_horas := p_horas;
  END IF;

  SELECT s.id INTO v_sid FROM public.suppliers s WHERE s.code = v_code;
  IF v_sid IS NULL THEN
    RAISE EXCEPTION 'fn_alerta_estoque_fornecedor_parado: fornecedor % nao encontrado em suppliers', v_code;
  END IF;

  SELECT max(t.captured_at) INTO v_snap
    FROM public.stock_snapshots t
   WHERE t.supplier_id = v_sid AND t.change_type IN ('stock', 'both');

  SELECT max(v.last_synced_at) INTO v_vss
    FROM public.variant_supplier_sources v
   WHERE v.supplier_id = v_sid AND v.last_synced_at <= now();

  v_ultimo   := GREATEST(v_snap, v_vss);   -- GREATEST ignora NULL; NULL so se as duas forem nulas
  v_parado   := v_ultimo IS NULL OR v_ultimo < now() - v_horas * interval '1 hour';
  v_atraso_h := CASE WHEN v_ultimo IS NULL THEN NULL
                     ELSE round(EXTRACT(EPOCH FROM (now() - v_ultimo)) / 3600.0, 1) END;
  v_kind     := lower(v_code) || '_stock_stale';
  v_chave    := COALESCE(to_char(v_ultimo AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISSUS'), 'nunca');
  v_quando   := COALESCE(to_char(v_ultimo AT TIME ZONE 'America/Sao_Paulo', 'DD/MM "as" HH24:MI'), 'nunca');

  IF v_parado THEN
    INSERT INTO public.workspace_notifications
      (user_id, title, message, type, category, action_url, metadata, idempotency_key)
    SELECT d.user_id,
           'Estoque da ' || v_nome || ' parado há mais de ' || trim_scale(v_horas)::text || ' h',
           CASE WHEN v_ultimo IS NULL
                THEN 'Nenhum estoque da ' || v_nome || ' chegou até agora.'
                ELSE 'O último estoque da ' || v_nome || ' chegou em ' || v_quando || ' (há ' || v_atraso_h::text || ' h).'
           END || ' O estoque da ' || v_nome || ' costuma chegar uma vez por dia, por volta de ' || v_hora_feed
               || ' (Brasília); os saldos do site ficam velhos até voltar.',
           'error', 'integrations', '/admin/conexoes',
           jsonb_build_object('kind', v_kind, 'source', 'fn_alerta_estoque_fornecedor_parado',
                              'fornecedor', v_code, 'severity', 'P0', 'last_ok_at', v_ultimo,
                              'last_ok_key', v_chave, 'limite_horas', v_horas, 'atraso_horas', v_atraso_h),
           v_kind || ':' || d.user_id::text || ':' || v_chave
      FROM (SELECT DISTINCT ur.user_id
              FROM public.user_roles ur
              JOIN public.profiles p ON p.user_id = ur.user_id AND COALESCE(p.is_active, true)
             WHERE ur.role IN ('dev'::public.app_role, 'admin'::public.app_role)) d
    ON CONFLICT (idempotency_key) DO NOTHING;
    GET DIAGNOSTICS v_novas = ROW_COUNT;

    IF v_novas > 0 THEN
      RAISE WARNING 'ALERT[%]: estoque da % sem chegar desde % (limite % h); % usuario(s) avisado(s)',
        v_kind, v_nome, v_quando, v_horas, v_novas;
    END IF;
  ELSE
    -- Voltou: fecha os alertas abertos deste fornecedor e avisa quem os recebeu (uma vez por incidente).
    WITH fechadas AS (
      UPDATE public.workspace_notifications n
         SET is_read = true,
             metadata = n.metadata || jsonb_build_object('resolved_at', now())
       WHERE n.category = 'integrations'
         AND n.metadata ->> 'kind' = v_kind
         AND NOT (n.metadata ? 'resolved_at')
      RETURNING n.user_id, n.metadata ->> 'last_ok_key' AS chave
    ), avisos AS (
      INSERT INTO public.workspace_notifications
        (user_id, title, message, type, category, action_url, metadata, idempotency_key)
      SELECT f.user_id,
             'Estoque da ' || v_nome || ' voltou',
             'O estoque da ' || v_nome || ' voltou a chegar (último em ' || v_quando || '). O alerta de estoque parado foi encerrado.',
             'success', 'integrations', '/admin/conexoes',
             jsonb_build_object('kind', lower(v_code) || '_stock_recovered', 'source', 'fn_alerta_estoque_fornecedor_parado',
                                'fornecedor', v_code, 'last_ok_at', v_ultimo, 'last_ok_key', f.chave),
             lower(v_code) || '_stock_recovered:' || f.user_id::text || ':' || COALESCE(f.chave, 'x')
        FROM (SELECT DISTINCT user_id, chave FROM fechadas) f
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING 1
    )
    SELECT (SELECT count(*) FROM fechadas), (SELECT count(*) FROM avisos)
      INTO v_resolvidas, v_voltou;
  END IF;

  SELECT count(DISTINCT ur.user_id) INTO v_destino
    FROM public.user_roles ur
    JOIN public.profiles p ON p.user_id = ur.user_id AND COALESCE(p.is_active, true)
   WHERE ur.role IN ('dev'::public.app_role, 'admin'::public.app_role);

  RETURN jsonb_build_object(
    'fornecedor', v_code, 'parado', v_parado, 'limite_horas', v_horas,
    'ultimo_estoque_em', v_ultimo, 'ultimo_snapshot', v_snap, 'ultimo_vss', v_vss,
    'atraso_horas', v_atraso_h, 'destinatarios', v_destino,
    'alertas_novos', v_novas, 'alertas_encerrados', v_resolvidas, 'avisos_de_volta', v_voltou,
    'checked_at', now());
END;
$fn$;

COMMENT ON FUNCTION public.fn_alerta_estoque_fornecedor_parado(text, numeric) IS
  'Para XBZ ou SOMARCAS: se o ultimo estoque que chegou (max de stock_snapshots stock/both e variant_supplier_sources.last_synced_at) tem mais que o limite (default XBZ 60 h, Só Marcas 78 h = maior intervalo normal medido + folga), grava 1 notificacao no sino (workspace_notifications, categoria integrations) para cada dev/admin ativo, sem duplicar; quando volta, encerra o alerta e avisa. Crons xbz-estoque-parado-alerta e somarcas-estoque-parado-alerta (30 em 30 min).';

REVOKE ALL ON FUNCTION public.fn_alerta_estoque_fornecedor_parado(text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_alerta_estoque_fornecedor_parado(text, numeric) TO service_role, postgres;

DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job
   WHERE jobname IN ('xbz-estoque-parado-alerta', 'somarcas-estoque-parado-alerta');
  PERFORM cron.schedule(
    'xbz-estoque-parado-alerta',
    '3,33 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(311211::bigint, $q$SELECT public.fn_alerta_estoque_fornecedor_parado('XBZ');$q$, 30000, 'xbz-estoque-parado');$cmd$
  );
  PERFORM cron.schedule(
    'somarcas-estoque-parado-alerta',
    '6,36 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(311212::bigint, $q$SELECT public.fn_alerta_estoque_fornecedor_parado('SOMARCAS');$q$, 30000, 'somarcas-estoque-parado');$cmd$
  );
END $sched$;
