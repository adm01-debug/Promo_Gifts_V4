-- Migration: 20261211010000_alerta_spot_mede_estoque_no_ouro
-- Rollback: supabase/rollbacks/20261211010000_rollback.sql
--
-- O alerta "Estoque da SPOT parado" (20261210160000) media a chegada da resposta da SPOT
-- (spot_stock_collect_log phase='stocks' ok) e o stock_synced_at do Bronze. Em 13/12/2026 as duas
-- estavam em dia (3.776 itens por rodada) enquanto o import para o Ouro falhava em todas as rodadas
-- (fn_spot_stock_fast_sync: record "new" has no field "source_id") e o alerta nao avisou ninguem.
-- Agora o alerta decide pelo estoque gravado no Ouro: max(variant_supplier_sources.last_synced_at) da
-- SPOT/Stricker. Mesma assinatura, mesmo limite de 3 h, mesmos destinatarios (admin e dev), mesmo cron.
-- O retorno ganha 'ultimo_ouro' e mantem 'ultimo_log_ok' e 'ultimo_bronze' para diagnostico.

CREATE OR REPLACE FUNCTION public.fn_alerta_estoque_spot_parado(p_horas numeric DEFAULT 3)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ids        uuid[];
  v_log_ok     timestamptz;
  v_bronze     timestamptz;
  v_ultimo     timestamptz;
  v_ouro       timestamptz;
  v_parado     boolean;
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
    RAISE EXCEPTION 'fn_alerta_estoque_spot_parado: acesso negado' USING ERRCODE = '42501';
  END IF;
  IF p_horas IS NULL OR p_horas <= 0 THEN
    RAISE EXCEPTION 'fn_alerta_estoque_spot_parado: p_horas deve ser > 0' USING ERRCODE = '22023';
  END IF;

  -- Mesmo criterio de fn_import_stock_from_spot para achar o fornecedor SPOT/Stricker.
  SELECT array_agg(s.id) INTO v_ids
    FROM public.suppliers s
   WHERE s.code IN ('STRICKER', 'SPOT') OR s.name ILIKE '%spot%';
  IF v_ids IS NULL THEN
    RAISE EXCEPTION 'fn_alerta_estoque_spot_parado: fornecedor SPOT/Stricker nao encontrado';
  END IF;

  SELECT max(COALESCE(l.finished_at, l.started_at)) INTO v_log_ok
    FROM public.spot_stock_collect_log l
   WHERE l.phase = 'stocks' AND l.status = 'ok';

  SELECT max(r.stock_synced_at) INTO v_bronze
    FROM public.supplier_products_raw r
   WHERE r.supplier_id = ANY (v_ids);

  -- Estoque gravado no Ouro: a fn_spot_stock_fast_sync atualiza variant_supplier_sources.last_synced_at.
  -- 'stocks ok' no log e stock_synced_at do Bronze so provam que a resposta da SPOT chegou; ficam no
  -- retorno para diagnostico, mas nao decidem mais se o estoque esta parado (13/12: Bronze em dia,
  -- Ouro parado desde 03:25 e o alerta dizia que estava tudo certo).
  SELECT max(vss.last_synced_at) INTO v_ouro
    FROM public.variant_supplier_sources vss
   WHERE vss.supplier_id = ANY (v_ids);

  v_ultimo   := v_ouro;
  v_parado   := v_ultimo IS NULL OR v_ultimo < now() - p_horas * interval '1 hour';
  v_atraso_h := CASE WHEN v_ultimo IS NULL THEN NULL
                     ELSE round(EXTRACT(EPOCH FROM (now() - v_ultimo)) / 3600.0, 1) END;
  v_chave    := COALESCE(to_char(v_ultimo AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISSUS'), 'nunca');
  v_quando   := COALESCE(to_char(v_ultimo AT TIME ZONE 'America/Sao_Paulo', 'DD/MM "as" HH24:MI'), 'nunca');

  IF v_parado THEN
    INSERT INTO public.workspace_notifications
      (user_id, title, message, type, category, action_url, metadata, idempotency_key)
    SELECT d.user_id,
           'Estoque da SPOT parado ha mais de ' || trim_scale(p_horas)::text || ' h',
           CASE WHEN v_ultimo IS NULL
                THEN 'Nenhum estoque da SPOT chegou ate agora.'
                ELSE 'O ultimo estoque da SPOT chegou em ' || v_quando || ' (ha ' || v_atraso_h::text || ' h).'
           END || ' A coleta horaria (spot-stock-collect-dispatch/harvest) nao esta trazendo estoque; os saldos do site ficam velhos ate voltar.',
           'error', 'integrations', '/admin/conexoes',
           jsonb_build_object('kind', 'spot_stock_stale', 'source', 'fn_alerta_estoque_spot_parado',
                              'severity', 'P0', 'last_ok_at', v_ultimo, 'last_ok_key', v_chave,
                              'limite_horas', p_horas, 'atraso_horas', v_atraso_h),
           'spot_stock_stale:' || d.user_id::text || ':' || v_chave
      FROM (SELECT DISTINCT ur.user_id
              FROM public.user_roles ur
              JOIN public.profiles p ON p.user_id = ur.user_id AND COALESCE(p.is_active, true)
             WHERE ur.role IN ('dev'::public.app_role, 'admin'::public.app_role)) d
    ON CONFLICT (idempotency_key) DO NOTHING;
    GET DIAGNOSTICS v_novas = ROW_COUNT;

    IF v_novas > 0 THEN
      RAISE WARNING 'ALERT[spot_stock_stale]: estoque da SPOT sem chegar desde % (limite % h); % usuario(s) avisado(s)',
        v_quando, p_horas, v_novas;
    END IF;
  ELSE
    -- Voltou: fecha os alertas abertos e avisa quem os recebeu (uma vez por incidente).
    WITH fechadas AS (
      UPDATE public.workspace_notifications n
         SET is_read = true,
             metadata = n.metadata || jsonb_build_object('resolved_at', now())
       WHERE n.category = 'integrations'
         AND n.metadata ->> 'kind' = 'spot_stock_stale'
         AND NOT (n.metadata ? 'resolved_at')
      RETURNING n.user_id, n.metadata ->> 'last_ok_key' AS chave
    ), avisos AS (
      INSERT INTO public.workspace_notifications
        (user_id, title, message, type, category, action_url, metadata, idempotency_key)
      SELECT f.user_id,
             'Estoque da SPOT voltou',
             'O estoque da SPOT voltou a chegar (ultimo em ' || v_quando || '). O alerta de estoque parado foi encerrado.',
             'success', 'integrations', '/admin/conexoes',
             jsonb_build_object('kind', 'spot_stock_recovered', 'source', 'fn_alerta_estoque_spot_parado',
                                'last_ok_at', v_ultimo, 'last_ok_key', f.chave),
             'spot_stock_recovered:' || f.user_id::text || ':' || COALESCE(f.chave, 'x')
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
    'parado', v_parado, 'limite_horas', p_horas,
    'ultimo_estoque_em', v_ultimo, 'ultimo_ouro', v_ouro, 'ultimo_log_ok', v_log_ok, 'ultimo_bronze', v_bronze,
    'atraso_horas', v_atraso_h, 'destinatarios', v_destino,
    'alertas_novos', v_novas, 'alertas_encerrados', v_resolvidas, 'avisos_de_volta', v_voltou,
    'checked_at', now());
END;
$function$;
