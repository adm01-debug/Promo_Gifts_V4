-- Minimo de banco que a migration 20270107120000 depende (nao e o schema real: so o que ela toca).
create schema if not exists auth;
do $do$ begin
  if not has_schema_privilege(current_user, 'auth', 'CREATE') then begin
    execute format('create function auth.pg_temp_stub()');
  exception when insufficient_privilege then null; end; end if;
  execute $q$create or replace function auth.role() returns text language sql stable as $x$ select nullif(current_setting('request.jwt.claim.role', true), '') $x$ $q$;
  execute $q$create or replace function auth.uid() returns uuid language sql stable as $x$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $x$ $q$;
exception when insufficient_privilege then null;
end $do$;
grant usage on schema public to anon, authenticated, service_role;

-- (cron: ver fake_cron.sql na fase B; pg_cron real criado antes do fixture na fase A)
-- privilegios de uso do schema cron
do $gp$ begin
  if not has_schema_privilege('authenticated', 'cron', 'USAGE') then
    grant usage on schema cron to anon, authenticated, postgres, service_role;
  end if;
end $gp$;

create table public.profiles (user_id uuid primary key, is_active boolean default true);
create table public.user_roles (user_id uuid, role text, primary key (user_id, role));
create table public.workspace_notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid, title text, message text, type text, category text,
  is_read boolean default false, action_url text, metadata jsonb, created_at timestamptz default now(),
  idempotency_key text unique, dispatched_at timestamptz, dispatch_claim_expires_at timestamptz);
grant select on public.workspace_notifications to authenticated;
grant all on public.workspace_notifications to service_role;

insert into public.profiles values
  ('00000000-0000-0000-0000-0000000000d1', true),   -- dev ativo
  ('00000000-0000-0000-0000-0000000000d2', true),   -- admin ativo
  ('00000000-0000-0000-0000-0000000000d3', false),  -- admin inativo
  ('00000000-0000-0000-0000-0000000000d4', true);   -- vendedor comum
insert into public.user_roles values
  ('00000000-0000-0000-0000-0000000000d1', 'dev'),
  ('00000000-0000-0000-0000-0000000000d2', 'admin'),
  ('00000000-0000-0000-0000-0000000000d3', 'admin'),
  ('00000000-0000-0000-0000-0000000000d4', 'vendedor');

-- funcoes reais da main: corpo integral de producao ja com a correcao da E161 aplicada (derivado do corpo
-- real lido em somente leitura + trocas da migration). E o estado esperado DEPOIS de aplicar a migration.
create table public.ip_access_control (
  id uuid primary key default gen_random_uuid(), ip_address inet, list_type text, reason text, expires_at timestamptz, created_by uuid,
  unique (ip_address, list_type));
create function public.auto_block_extreme_offenders()
returns jsonb language plpgsql security definer set search_path = public as $fn$
DECLARE
  _row record;
  _admin record;
  _blocked_count int := 0;
  _system_uid uuid;
  _expires timestamptz := now() + interval '6 hours';
BEGIN
  -- created_by precisa de uuid; usa o primeiro admin como ator do sistema
  SELECT user_id INTO _system_uid
  FROM public.user_roles
  WHERE role = 'admin'
  ORDER BY created_at ASC
  LIMIT 1;

  IF _system_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_admin_for_system_actor');
  END IF;

  FOR _row IN
    WITH offenders AS (
      SELECT ip_address, count(*) AS cnt
      FROM (
        SELECT ip_address FROM public.login_attempts
          WHERE success = false AND created_at > now() - interval '1 hour' AND ip_address IS NOT NULL AND ip_address <> 'unknown'
        UNION ALL
        SELECT ip_address FROM public.public_token_failures
          WHERE created_at > now() - interval '1 hour' AND ip_address IS NOT NULL
        UNION ALL
        SELECT ip_address FROM public.bot_detection_log
          WHERE blocked = true AND created_at > now() - interval '1 hour' AND ip_address IS NOT NULL
      ) s
      GROUP BY ip_address
      HAVING count(*) >= 30
    )
    SELECT o.ip_address, o.cnt
    FROM offenders o
    WHERE NOT EXISTS (
      SELECT 1 FROM public.ip_access_control iac
      WHERE iac.ip_address = o.ip_address
        AND iac.list_type = 'block'
        AND (iac.expires_at IS NULL OR iac.expires_at > now())
    )
  LOOP
    INSERT INTO public.ip_access_control (
      ip_address, list_type, reason, expires_at, created_by
    ) VALUES (
      _row.ip_address,
      'block',
      format('Auto-bloqueio: %s ofensas em 1h', _row.cnt),
      _expires,
      _system_uid
    )
    ON CONFLICT (ip_address, list_type) DO UPDATE
      SET reason = EXCLUDED.reason,
          expires_at = EXCLUDED.expires_at,
          created_by = EXCLUDED.created_by;

    INSERT INTO public.admin_audit_log (
      user_id, action, resource_type, resource_id, ip_address, details
    ) VALUES (
      _system_uid,
      'auto_ip_block',
      'ip_access_control',
      _row.ip_address,
      _row.ip_address,
      jsonb_build_object('offense_count', _row.cnt, 'expires_at', _expires, 'window', '1h')
    );

    -- Notifica admins (dedupe por IP em 1h)
    FOR _admin IN SELECT user_id FROM public.user_roles WHERE role = 'admin' LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.workspace_notifications
        WHERE user_id = _admin.user_id
          AND category = 'security'
          AND title = '🛡️ IP auto-bloqueado'
          AND metadata->>'ip' = _row.ip_address
          AND created_at > now() - interval '1 hour'
      ) THEN
        INSERT INTO public.workspace_notifications (
          user_id, title, message, type, category, action_url, metadata
        ) VALUES (
          _admin.user_id,
          '🛡️ IP auto-bloqueado',
          format('IP %s bloqueado por 6h após %s ofensas em 1h.', _row.ip_address, _row.cnt),
          'warning',
          'security',
          '/admin/seguranca-acesso',
          jsonb_build_object('ip', _row.ip_address, 'offense_count', _row.cnt, 'expires_at', _expires)
        );
      END IF;
    END LOOP;

    _blocked_count := _blocked_count + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'blocked', _blocked_count, 'ran_at', now());
END;
$fn$;

create table public.products (
  id uuid primary key default gen_random_uuid(), is_active boolean default true, is_deleted boolean default false,
  price_updated_at timestamptz, price_verified_at timestamptz);
create table public.supplier_products_raw (supplier_id uuid, supplier_sku text, product_id uuid, updated_at timestamptz);
create table public.product_variants (id uuid primary key default gen_random_uuid(), product_id uuid, supplier_sku text);
create function public.fn_confirmar_preco_pela_api(p_limite integer DEFAULT 1500)
returns jsonb language plpgsql security definer set search_path = public as $fn$
DECLARE
  v_n integer;
BEGIN
  -- Origem automatica: nao trava campo (fn_products_capture_manual_edits) e o modo lote poupa os gatilhos pesados.
  PERFORM set_config('app.write_source', 'derivado', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  DECLARE
    v_tentativa int := 0;
  BEGIN
    LOOP
      BEGIN
        WITH l AS (
          SELECT r.product_id AS pid, max(r.updated_at) AS u
            FROM public.supplier_products_raw r
           WHERE r.product_id IS NOT NULL AND r.updated_at > now() - interval '3 days'
           GROUP BY 1
          UNION ALL
          SELECT v.product_id, max(r.updated_at)
            FROM public.supplier_products_raw r
            JOIN public.product_variants v ON v.supplier_sku = r.supplier_sku
            JOIN public.products p ON p.id = v.product_id AND p.supplier_id = r.supplier_id
           WHERE r.updated_at > now() - interval '3 days'
           GROUP BY 1
        ), u AS (
          SELECT pid, least(max(u), now()) AS u FROM l GROUP BY 1
        ), alvo AS (
          SELECT p.id, u.u
            FROM public.products p
            JOIN u ON u.pid = p.id
           WHERE p.is_active AND p.is_deleted IS NOT TRUE
             AND (p.price_updated_at IS NULL OR u.u > p.price_updated_at + interval '20 hours')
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
  END IF;

  RETURN jsonb_build_object('confirmados', v_n, 'ts', now());
END;
$fn$;

-- textos de estoque (base de producao: falam em chegada; a migration troca por mudanca de saldo)
create function public.fn_alerta_estoque_fornecedor_parado(p_fornecedor text, p_horas numeric DEFAULT 24)
returns jsonb language plpgsql as $fn$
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
                THEN 'Nenhuma mudança de saldo da ' || v_nome || ' registrada até agora.'
                ELSE 'A última mudança de saldo da ' || v_nome || ' foi em ' || v_quando || ' (há ' || v_atraso_h::text || ' h).'
           END || ' O estoque da ' || v_nome || ' costuma mudar uma vez por dia, por volta de ' || v_hora_feed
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
      RAISE WARNING 'ALERT[%]: estoque da % sem mudança de saldo desde % (limite % h); % usuario(s) avisado(s)',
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
             'O estoque da ' || v_nome || ' voltou a mudar (última mudança em ' || v_quando || '). O alerta de estoque parado foi encerrado.',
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
create function public.fn_alerta_estoque_spot_parado(p_horas numeric DEFAULT 24)
returns jsonb language plpgsql as $fn$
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
                THEN 'Nenhuma mudanca de saldo da SPOT registrada ate agora.'
                ELSE 'A ultima mudanca de saldo da SPOT foi em ' || v_quando || ' (ha ' || v_atraso_h::text || ' h).'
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
      RAISE WARNING 'ALERT[spot_stock_stale]: estoque da SPOT sem mudanca de saldo desde % (limite % h); % usuario(s) avisado(s)',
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
             'O estoque da SPOT voltou a mudar (ultima mudanca em ' || v_quando || '). O alerta de estoque parado foi encerrado.',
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
$fn$;