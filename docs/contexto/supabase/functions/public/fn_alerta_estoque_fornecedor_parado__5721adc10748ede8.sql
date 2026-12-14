CREATE OR REPLACE FUNCTION public.fn_alerta_estoque_fornecedor_parado(p_fornecedor text, p_horas numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
