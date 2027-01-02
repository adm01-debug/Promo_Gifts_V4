-- Migration: 20270107120000_rotinas_que_falham_caladas
-- Rollback: supabase/rollbacks/20270107120000_rollback.sql
--
-- E161 - rotinas agendadas que falham em silencio (medido em producao, somente leitura, 02/01/2027):
--   (a) auto-block-offenders: bloqueio antigo expirado do mesmo IP/list_type ainda existe na tabela e o
--       INSERT do novo bloqueio viola o par unico (ip_address, list_type). A rotina falha em toda
--       tentativa de rebloquear o mesmo IP. O INSERT passa a atualizar o registro existente.
--   (b) preco-conferido-api: o UPDATE em products sofre deadlock (40P01) concorrendo com a gravacao do
--       catalogo. Passa a repetir o UPDATE ate 3 vezes com espera crescente; o alvo e idempotente.
--   (c) alertas de estoque parado (XBZ/SOMARCAS e SPOT): o texto dizia "chegou/chegar" quando o que a
--       rotina mede e mudanca de saldo. O texto passa a falar em mudanca de saldo.
--   (d) NAO existia aviso no sino para falha de rotina nem para rotina que deixou de rodar: v_system_alerts
--       e tela sob demanda. Nova fn_monitor_rotinas_agendadas() + tabela de estado cron_monitor_estado +
--       agendamento 'monitor-rotinas-agendadas' (a cada hora, minuto 8) gravam aviso no sino interno
--       (workspace_notifications) para dev/admin ativos, com entrega registrada e nova tentativa controlada.
--   (e) horarios amontoados: varios jobs diarios/horarios no mesmo minuto (30 3 * * * = 5 jobs; 5 * * * * = 4;
--       47 * * * * e 23 * * * * e 0 4 * * * = 3). Mudam so os de manutencao sem dependencia entre si.
--
-- FALHA DE SEGURANCA? Nao. Assinaturas, search_path e permissoes existentes nao mudam (CREATE OR REPLACE preserva ACL).

DO $deriva$
DECLARE
  r record;
BEGIN
  -- Teste local (pg-descartavel) usa corpos-referencia sem md5 igual ao de producao: pula so a conferencia de deriva.
  IF current_setting('promo.e161_skip_deriva', true) = 'on' THEN
    RAISE NOTICE 'deriva: conferencia dispensada por promo.e161_skip_deriva (somente teste local)';
    RETURN;
  END IF;
  -- Pos-correcao (reaplicacao idempotente): aceita tambem o corpo ja corrigido.
  FOR r IN SELECT * FROM (VALUES
    ('public.fn_alerta_estoque_fornecedor_parado(text,numeric)', '7de73e3cbc43f1549f8679a40eb34aff', '0eb03a6ef260378bb32aeaf3c85f952f'),
    ('public.fn_alerta_estoque_spot_parado(numeric)',             '1ef6ef081a4295285f26ffd079b38ee8', 'ca6ff83fd1ff31e71387f67659fcc461'),
    ('public.auto_block_extreme_offenders()',                     'e0631455a54277d6a11128fbbdf58db3', 'b4f9c81008ec61ae4ec7cbfefcb2762b'),
    ('public.fn_confirmar_preco_pela_api(integer)',               'b9a690b5daa244eba1a099d3476f56d7', '590c863f7038b9c0aeb917807ad3b07a')
  ) AS t(fn, esperado, corrigido) LOOP
    IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = r.fn::regprocedure) NOT IN (r.esperado, r.corrigido) THEN
      RAISE EXCEPTION 'deriva: o corpo de % difere do esperado (% ou %) obtido %', r.fn, r.esperado, r.corrigido, (SELECT md5(prosrc) FROM pg_proc WHERE oid = r.fn::regprocedure);
    END IF;
  END LOOP;
END
$deriva$;

-- (c) textos de estoque: mudanca de saldo, nao chegada ------------------------------------------------
DO $estoque$
DECLARE
  v_def text;
BEGIN
  -- XBZ / SOMARCAS (fornecedor)
  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.fn_alerta_estoque_fornecedor_parado(text,numeric)'::regprocedure;
  v_def := replace(v_def,
    'THEN ''Nenhum estoque da '' || v_nome || '' chegou até agora.''',
    'THEN ''Nenhuma mudança de saldo da '' || v_nome || '' registrada até agora.''');
  v_def := replace(v_def,
    'ELSE ''O último estoque da '' || v_nome || '' chegou em '' || v_quando || '' (há '' || v_atraso_h::text || '' h).''',
    'ELSE ''A última mudança de saldo da '' || v_nome || '' foi em '' || v_quando || '' (há '' || v_atraso_h::text || '' h).''');
  v_def := replace(v_def,
    'costuma chegar uma vez por dia',
    'costuma mudar uma vez por dia');
  v_def := replace(v_def,
    'estoque da % sem chegar desde %',
    'estoque da % sem mudança de saldo desde %');
  v_def := replace(v_def,
    '''O estoque da '' || v_nome || '' voltou a chegar (último em ''',
    '''O estoque da '' || v_nome || '' voltou a mudar (última mudança em ''');
  UPDATE pg_proc SET prosrc = v_def
   WHERE oid = 'public.fn_alerta_estoque_fornecedor_parado(text,numeric)'::regprocedure;

  -- SPOT (sem acento no corpo original)
  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.fn_alerta_estoque_spot_parado(numeric)'::regprocedure;
  v_def := replace(v_def,
    'THEN ''Nenhum estoque da SPOT chegou ate agora.''',
    'THEN ''Nenhuma mudanca de saldo da SPOT registrada ate agora.''');
  v_def := replace(v_def,
    'ELSE ''O ultimo estoque da SPOT chegou em '' || v_quando || '' (ha '' || v_atraso_h::text || '' h).''',
    'ELSE ''A ultima mudanca de saldo da SPOT foi em '' || v_quando || '' (ha '' || v_atraso_h::text || '' h).''');
  v_def := replace(v_def,
    'estoque da SPOT sem chegar desde %',
    'estoque da SPOT sem mudanca de saldo desde %');
  v_def := replace(v_def,
    '''O estoque da SPOT voltou a chegar (ultimo em ''',
    '''O estoque da SPOT voltou a mudar (ultima mudanca em ''');
  UPDATE pg_proc SET prosrc = v_def
   WHERE oid = 'public.fn_alerta_estoque_spot_parado(numeric)'::regprocedure;
END
$estoque$;

-- (a) auto-block: upsert do bloqueio em vez de INSERT que colide com bloqueio anterior do mesmo par ---
DO $autoblock$
DECLARE
  v_def text;
  v_old text := '    INSERT INTO public.ip_access_control (
      ip_address, list_type, reason, expires_at, created_by
    ) VALUES (
      _row.ip_address,
      ''block'',
      format(''Auto-bloqueio: %s ofensas em 1h'', _row.cnt),
      _expires,
      _system_uid
    );';
  v_new text := '    INSERT INTO public.ip_access_control (
      ip_address, list_type, reason, expires_at, created_by
    ) VALUES (
      _row.ip_address,
      ''block'',
      format(''Auto-bloqueio: %s ofensas em 1h'', _row.cnt),
      _expires,
      _system_uid
    )
    ON CONFLICT (ip_address, list_type) DO UPDATE
      SET reason = EXCLUDED.reason,
          expires_at = EXCLUDED.expires_at,
          created_by = EXCLUDED.created_by;';
BEGIN
  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.auto_block_extreme_offenders()'::regprocedure;
  IF length(v_def) - length(replace(v_def, v_old, '')) = length(v_old) THEN
    v_def := replace(v_def, v_old, v_new);
  ELSIF position(v_new IN v_def) = 0 THEN
    RAISE EXCEPTION 'auto_block: trecho do INSERT de bloqueio nao encontrado exatamente uma vez';
  END IF;
  UPDATE pg_proc SET prosrc = v_def WHERE oid = 'public.auto_block_extreme_offenders()'::regprocedure;
END
$autoblock$;

-- (b) preco-conferido-api: repete o UPDATE ate 3 vezes em deadlock (40P01) ------------------------------
DO $preco$
DECLARE
  v_def text;
  v_old text := '  WITH l AS (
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
  v_new text := '  DECLARE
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
        v_tentativa := v_tentativa + 1;
        IF v_tentativa >= 3 THEN
          RAISE;
        END IF;
        PERFORM pg_sleep(0.5 * v_tentativa);
      END;
    END LOOP;
  END;
  IF p_limite < 0 THEN
    RETURN jsonb_build_object(''confirmados'', 0, ''ts'', now());
  END IF;';
BEGIN
  SELECT prosrc INTO v_def FROM pg_proc WHERE oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure;
  IF length(v_def) - length(replace(v_def, v_old, '')) = length(v_old) THEN
    v_def := replace(v_def, v_old, v_new);
  ELSIF position(v_new IN v_def) = 0 THEN
    RAISE EXCEPTION 'fn_confirmar_preco_pela_api: trecho do UPDATE nao encontrado exatamente uma vez';
  END IF;
  UPDATE pg_proc SET prosrc = v_def WHERE oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure;
END
$preco$;

-- ====================================================================================================
-- (d) MONITOR DE ROTINAS AGENDADAS -> aviso no sino interno (workspace_notifications)
-- ====================================================================================================
-- Por que um so: o passo 8 da E161 provou que v_system_alerts e fn_system_alerts_list sao tela sob
-- demanda (AdminAlertasPage) e CRON_FAIL_RECENT cobre so a ultima hora; nao existe aviso no sino nem
-- rotina que procure rotina parada ou que falhou; nao ha tabela de estado de monitor. Um unico monitor
-- novo: fn_monitor_rotinas_agendadas() + cron_monitor_estado (estado dos incidentes) + agendamento
-- 'monitor-rotinas-agendadas' (a cada hora no minuto 8, livre na camada horaria).
--
-- Regras (E161 secoes 4 e 5):
--   * Falha: a ultima execucao CONCLUIDA do job tem status 'failed'. 'connecting' e transitorio, nao e falha.
--   * Ausencia: job ativo COM historico cujo ultimo inicio passou do limite = agora > ultimo inicio +
--     tolerancia, calculada por fn_cron_tol_secs(schedule) a partir de fn_cron_intervalo(schedule).
--     Job sem historico nunca avisa (pode ser novo ou fora da retencao). Schedule que o parser nao
--     entende, ou diario com janela de horas (ex.: 9 1-8 * * *), ou com dia-da-semana/dia-do-mes
--     restrito (semanal/mensal): nao avisa (nunca inventa alarme). Job diario (hora fixa, todo dia)
--     => 26 h; job de hora em hora => 2 h; job que roda varias vezes por hora => maior entre
--     2 x intervalo e 15 min. Exemplos: * * * * * => 15 min; */15 => 30 min; */10 => 20 min;
--     0,10,...,50 => 20 min; 6,36 => 1 h; 5,20,35,50 => 30 min; 52 * * * * => 2 h; */4 horas => 8 h;
--     30 3 * * * => 26 h; 0 4 * * * => 26 h; @daily => 26 h; @hourly => 2 h; semanal/mensal => NULL.
--     Fronteira: idade <= tolerancia => ainda no prazo; idade > tolerancia => avisa ("logo apos o limite").
--   * Uma queda gera UM aviso por job: idempotency_key = 'cron-monitor:' || jobid || ':' || chave (runid
--     da execucao que falhou, ou instante do ultimo inicio no caso ausente), indice unico
--     uq_workspace_notifications_idempotency, ON CONFLICT DO NOTHING. Duas execucoes simultaneas do
--     monitor: pg_advisory_xact_lock(9261227) serializa; a segunda le o estado gravado pela primeira.
--   * Recuperacao: o job tem execucao 'succeeded' depois da execucao que quebrou => incidente vira
--     'recuperado' (resolvido_em). Se cair de novo (outra ultima execucao falha/ausente), chave nova =>
--     aviso novo.
--   * Entrega: o aviso segue a fila normal do sino (process_notifications_queue -> confirm_notifications_dispatched,
--     que grava dispatched_at). O monitor registra em cron_monitor_estado.entrega_estado:
--       pendente -> aviso criado, aguardando a fila (dispatched_at IS NULL)
--       entregue -> dispatched_at preenchido
--       falhou   -> aviso SEM dispatched_at e alem do lease de 15 min da fila => visivel para o
--                   responsavel (entrega_falha_em, entrega_estado='falhou'). A cada execucao o monitor
--                   reavalia: se o lease expirou, a fila normal reclama a linha de novo
--                   (process_notifications_queue: dispatch_claim_expires_at < NOW()); o estado volta a
--                   'pendente' e depois 'entregue'. Nova tentativa controlada (uma avaliacao por hora,
--                   sem criar aviso duplicado).
--   * Destinatarios: dev e admin ATIVOS (user_roles.role IN ('dev','admin') + profiles.is_active).
--     Aviso interno; nao vai a cliente. No texto: nome do job, horario (America/Sao_Paulo) e motivo
--     resumido (return_message sanitizado: sem sequencia longa de digitos, ate 200 caracteres).
-- ====================================================================================================

CREATE TABLE IF NOT EXISTS public.cron_monitor_estado (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jobid              bigint NOT NULL,
  jobname            text   NOT NULL,
  chave              text   NOT NULL,
  tipo               text   NOT NULL CHECK (tipo IN ('falhou','ausente')),
  ultima_execucao    timestamptz,
  runid              bigint,
  motivo             text,
  avisado_em         timestamptz NOT NULL DEFAULT now(),
  estado             text   NOT NULL DEFAULT 'aviso' CHECK (estado IN ('aviso','recuperado')),
  resolvido_em       timestamptz,
  entrega_estado     text   NOT NULL DEFAULT 'pendente' CHECK (entrega_estado IN ('pendente','entregue','falhou')),
  entrega_falha_em   timestamptz,
  entrega_tentativas int    NOT NULL DEFAULT 0,
  atualizado_em      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_cron_monitor_estado_chave UNIQUE (chave)
);
CREATE INDEX IF NOT EXISTS idx_cron_monitor_estado_job ON public.cron_monitor_estado (jobid, avisado_em DESC);
CREATE INDEX IF NOT EXISTS idx_cron_monitor_estado_entrega ON public.cron_monitor_estado (entrega_estado, avisado_em) WHERE entrega_estado <> 'entregue';

COMMENT ON TABLE public.cron_monitor_estado IS
  'Estado dos incidentes de rotina detectados por fn_monitor_rotinas_agendadas (E161). Uso interno (dev/admin). Nao apagar.';

ALTER TABLE public.cron_monitor_estado ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cron_monitor_estado leitura dev e admin" ON public.cron_monitor_estado;
CREATE POLICY "cron_monitor_estado leitura dev e admin"
  ON public.cron_monitor_estado
  FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.user_roles ur
     WHERE ur.user_id = auth.uid()
       AND ur.role::text IN ('dev', 'admin')
  ));

REVOKE ALL ON TABLE public.cron_monitor_estado FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.cron_monitor_estado TO authenticated;
GRANT ALL ON TABLE public.cron_monitor_estado TO service_role, postgres;

-- ----------------------------------------------------------------------------------------------------
-- fn_cron_intervalo(schedule): menor intervalo (segundos) entre execucoes consecutivas do schedule,
-- pelo calendario de America/Sao_Paulo. NULL quando o formato nao e suportado (nunca inventa alarme).
-- Suporta so o que existe em cron.job hoje: *, */n, listas a,b, ranges a-b. Nomes (MON, JAN) ou
-- formatos especiais (@daily, 6 campos) => NULL.
-- ----------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_cron_intervalo(p_schedule text)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $fn$
DECLARE
  v_campos text[];
  v_min int[]; v_hor int[]; v_dia int[]; v_mes int[]; v_dow int[];
  v_rdia boolean; v_rdow boolean;
  v_cursor timestamp; v_ant timestamp;
  v_menor integer := NULL; v_atual integer;
  v_limite timestamp;
  v_futuro timestamp;
  v_tok text; v_i int; v_tmp text[];
BEGIN
  IF p_schedule IS NULL OR trim(p_schedule) = '' OR p_schedule !~ '^[0-9*,/ -]+$' THEN RETURN NULL; END IF;
  v_campos := regexp_split_to_array(btrim(p_schedule), '\s+');
  IF cardinality(v_campos) <> 5 THEN RETURN NULL; END IF;

  FOREACH v_tok IN ARRAY regexp_split_to_array(v_campos[1], ',') LOOP
    IF v_tok = '*' THEN v_min := ARRAY(SELECT generate_series(0,59));
    ELSIF v_tok ~ '^\*/[0-9]+$' THEN IF substr(v_tok,3)::int < 1 THEN RETURN NULL; END IF; v_min := ARRAY(SELECT b FROM generate_series(0,59) b WHERE b % substr(v_tok,3)::int = 0);
    ELSIF v_tok ~ '^[0-9]+$' THEN IF v_tok::int > 59 THEN RETURN NULL; END IF; v_min := v_min || v_tok::int;
    ELSE RETURN NULL; END IF;
  END LOOP;
  FOREACH v_tok IN ARRAY regexp_split_to_array(v_campos[2], ',') LOOP
    IF v_tok = '*' THEN v_hor := ARRAY(SELECT generate_series(0,23));
    ELSIF v_tok ~ '^\*/[0-9]+$' THEN IF substr(v_tok,3)::int < 1 THEN RETURN NULL; END IF; v_hor := ARRAY(SELECT b FROM generate_series(0,23) b WHERE b % substr(v_tok,3)::int = 0);
    ELSIF v_tok ~ '^[0-9]+$' THEN IF v_tok::int > 23 THEN RETURN NULL; END IF; v_hor := v_hor || v_tok::int;
    ELSE RETURN NULL; END IF;
  END LOOP;
  FOREACH v_tok IN ARRAY regexp_split_to_array(v_campos[3], ',') LOOP
    IF v_tok = '*' THEN v_rdia := false;
    ELSIF v_tok ~ '^\*/[0-9]+$' THEN v_rdia := true; IF substr(v_tok,3)::int < 1 OR substr(v_tok,3)::int > 31 THEN RETURN NULL; END IF; v_dia := v_dia || ARRAY(SELECT b FROM generate_series(1,31) b WHERE (b - 1) % substr(v_tok,3)::int = 0);
    ELSIF v_tok ~ '^[0-9]+$' THEN v_rdia := true; v_dia := v_dia || v_tok::int;
    ELSIF v_tok ~ '^[0-9]+-[0-9]+$' THEN v_rdia := true; v_dia := v_dia || ARRAY(SELECT generate_series(split_part(v_tok,'-',1)::int, split_part(v_tok,'-',2)::int));
    ELSE RETURN NULL; END IF;
  END LOOP;
  FOREACH v_tok IN ARRAY regexp_split_to_array(v_campos[4], ',') LOOP
    IF v_tok = '*' THEN v_mes := ARRAY(SELECT generate_series(1,12));
    ELSIF v_tok ~ '^[0-9]+$' THEN v_mes := v_mes || v_tok::int;
    ELSIF v_tok ~ '^[0-9]+-[0-9]+$' THEN v_mes := v_mes || ARRAY(SELECT generate_series(split_part(v_tok,'-',1)::int, split_part(v_tok,'-',2)::int));
    ELSE RETURN NULL; END IF;
  END LOOP;
  IF v_campos[5] = '*' THEN v_rdow := false;
  ELSE
    v_rdow := true;
    FOREACH v_tok IN ARRAY regexp_split_to_array(replace(v_campos[5], '7', '0'), ',') LOOP
      IF v_tok ~ '^[0-6]$' THEN v_dow := v_dow || v_tok::int;
      ELSIF v_tok ~ '^[0-6]-[0-6]$' THEN v_dow := v_dow || ARRAY(SELECT generate_series(split_part(v_tok,'-',1)::int, split_part(v_tok,'-',2)::int));
      ELSE RETURN NULL; END IF;
    END LOOP;
  END IF;
  IF v_rdia AND (cardinality(v_dia) = 0 OR v_dia[1] < 1) THEN RETURN NULL; END IF;
  IF cardinality(v_min) = 0 OR cardinality(v_hor) = 0 THEN RETURN NULL; END IF;
  IF cardinality(v_mes) = 0 OR v_mes[1] < 1 OR v_mes[cardinality(v_mes)] > 12 THEN RETURN NULL; END IF;
  IF v_rdow AND cardinality(v_dow) = 0 THEN RETURN NULL; END IF;

  v_cursor := timestamp '2027-01-04 00:00:00'; -- segunda-feira
  v_limite := v_cursor + interval '400 days';
  v_ant := NULL;
  WHILE v_cursor <= v_limite LOOP
    IF NOT (EXTRACT(MONTH FROM v_cursor)::int = ANY(v_mes)) THEN
      v_futuro := date_trunc('month', v_cursor) + interval '1 month';
      IF v_futuro <= v_cursor THEN EXIT; END IF;
      v_cursor := v_futuro; CONTINUE;
    END IF;
    IF v_rdia AND v_rdow THEN
      IF NOT (EXTRACT(DAY FROM v_cursor)::int = ANY(v_dia) OR EXTRACT(DOW FROM v_cursor)::int = ANY(v_dow)) THEN
        v_futuro := date_trunc('day', v_cursor) + interval '1 day';
        IF v_futuro <= v_cursor THEN EXIT; END IF;
        v_cursor := v_futuro; CONTINUE;
      END IF;
    ELSIF v_rdia THEN
      IF NOT (EXTRACT(DAY FROM v_cursor)::int = ANY(v_dia)) THEN
        v_futuro := date_trunc('day', v_cursor) + interval '1 day';
        IF v_futuro <= v_cursor THEN EXIT; END IF;
        v_cursor := v_futuro; CONTINUE;
      END IF;
    ELSIF v_rdow THEN
      IF NOT (EXTRACT(DOW FROM v_cursor)::int = ANY(v_dow)) THEN
        v_futuro := date_trunc('day', v_cursor) + interval '1 day';
        IF v_futuro <= v_cursor THEN EXIT; END IF;
        v_cursor := v_futuro; CONTINUE;
      END IF;
    END IF;
    IF NOT (EXTRACT(HOUR FROM v_cursor)::int = ANY(v_hor)) THEN
      v_futuro := date_trunc('hour', v_cursor) + interval '1 hour';
      IF v_futuro <= v_cursor THEN EXIT; END IF;
      v_cursor := v_futuro; CONTINUE;
    END IF;
    IF NOT (EXTRACT(MINUTE FROM v_cursor)::int = ANY(v_min)) THEN
      v_futuro := v_cursor + interval '1 minute';
      IF v_futuro <= v_cursor THEN EXIT; END IF;
      v_cursor := v_futuro; CONTINUE;
    END IF;
    IF v_ant IS NOT NULL THEN
      v_atual := EXTRACT(EPOCH FROM (v_cursor - v_ant))::int;
      IF v_menor IS NULL OR v_atual < v_menor THEN v_menor := v_atual; END IF;
    END IF;
    v_ant := v_cursor;
    v_futuro := v_cursor + interval '1 minute';
    IF v_futuro <= v_cursor THEN EXIT; END IF;
    v_cursor := v_futuro;
  END LOOP;
  RETURN v_menor;
END;
$fn$;


-- ----------------------------------------------------------------------------------------------------
-- fn_cron_tol_secs(schedule): tolerancia (segundos) antes de considerar uma rotina atrasada.
--   * schedule diario (hora fixa/listada, todo dia): 26 h (deixa a execucao atrasar sem alarme falso).
--   * schedule de hora em hora (minuto fixo/listado, hora *): 2 h.
--   * schedule especial @daily/@hourly: 26 h / 2 h.
--   * schedule continuo com hora */n ou todas as horas (minuto * ou */n ou lista): maior entre
--     2 x intervalo e 15 min.
--   * semanal/mensal (dia-do-mes ou dia-da-semana restrito), diario com janela de horas
--     (ex.: 9 1-8 * * *) ou formato nao entendido: NULL -> o monitor nao acusa ausencia.
-- ----------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_cron_tol_secs(p_schedule text)
RETURNS bigint
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $fn$
DECLARE
  v_s text := lower(btrim(COALESCE(p_schedule, '')));
  v_partes text[];
  v_hora text;
  v_dow text;
  v_min text;
  v_int bigint;
BEGIN
  IF v_s = '@daily' OR v_s = '@midnight' THEN RETURN 93600; END IF;
  IF v_s = '@hourly' THEN RETURN 7200; END IF;
  IF v_s <> '' AND left(v_s, 1) = '@' THEN RETURN NULL; END IF;
  v_partes := regexp_split_to_array(v_s, '\s+');
  IF array_length(v_partes, 1) <> 5 THEN RETURN NULL; END IF;
  IF v_partes[3] <> '*' OR v_partes[4] <> '*' THEN RETURN NULL; END IF;   -- dia-do-mes / mes fixos
  IF v_partes[5] <> '*' THEN RETURN NULL; END IF;                                   -- dia-da-semana fixo
  v_min := v_partes[1];
  v_hora := v_partes[2];
  -- mes restrito (ex.: * * * 1,7 *) tambem nao gera alarme
  IF v_partes[4] <> '*' THEN RETURN NULL; END IF;
  v_int := public.fn_cron_intervalo(p_schedule);
  IF v_int IS NULL THEN RETURN NULL; END IF;

  IF v_hora = '*' THEN
    -- minuto fixo/listado => uma vez por hora; minuto */n ou * => cadencia dentro da hora
    IF v_min ~ '^[0-9]{1,2}(,[0-9]{1,2})*$' THEN RETURN 7200; END IF;
    RETURN GREATEST(v_int * 2, 900);
  END IF;
  IF v_hora ~ '^\*/[0-9]{1,2}$' THEN
    RETURN GREATEST(v_int * 2, 900);
  END IF;
  -- hora fixa/listada/range: so e cadencia diaria confiavel se for UMA hora por dia (ou todas as
  -- horas listadas); janelas (1-8) ou listas parciais (1,4,7) ficam sem tolerancia (NULL).
  IF v_hora ~ '^[0-9]{1,2}(,[0-9]{1,2})*$' THEN
    IF v_hora !~ ',' THEN RETURN 93600; END IF;
    -- varias horas fixas: se o intervalo calculado for de 1 dia => diario; senao janela -> NULL
    IF v_int BETWEEN 82800 AND 86400 THEN RETURN 93600; END IF;
    RETURN NULL;
  END IF;
  RETURN NULL;
END;
$fn$;
-- fn_monitor_rotinas_agendadas(): detecta rotina que falhou (ultima execucao concluida = failed) ou
-- que deixou de rodar (passou da tolerancia do schedule) e grava aviso unico no sino para dev/admin
-- ativos. Tambem fecha incidente quando a rotina volta a rodar com sucesso e atualiza a entrega.
-- Retorna jsonb com contadores; nunca devolve motivo de outro job nem dado pessoal.
-- ----------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_monitor_rotinas_agendadas()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $fn$
DECLARE
  v_quebras int := 0;
  v_avisos int := 0;
  v_recuperados int := 0;
  v_entregues int := 0;
  v_falhas_entrega int := 0;
  v_pendentes int := 0;
  v_agora timestamptz := now();
  r record;
  v_ult record;
  v_chave text;
  v_motivo text;
  v_falha_em timestamptz;
  v_tipo text;
  v_estado public.cron_monitor_estado%rowtype;
  v_uid uuid;
  v_titulo text;
  v_msg text;
  v_quando text;
    v_tol bigint;
  v_desp int;
  v_pend int;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND session_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'acesso negado ao monitor de rotinas' USING ERRCODE = '42501';
  END IF;

  -- serializa execucoes simultaneas: a segunda espera e le o estado ja gravado pela primeira.
  PERFORM pg_advisory_xact_lock(9261227);

  ---------------------------------------------------------------------------------------------
  -- 1) Fecha incidentes recuperados: incidente em aviso e job com sucesso DEPOIS da quebra.
  ---------------------------------------------------------------------------------------------
  WITH ult AS (
    SELECT DISTINCT ON (d.jobid) d.jobid, d.runid, d.status, d.start_time
      FROM cron.job_run_details d
     WHERE d.status IN ('succeeded', 'failed') AND d.start_time IS NOT NULL
     ORDER BY d.jobid, d.start_time DESC, d.runid DESC
  )
  UPDATE public.cron_monitor_estado e
     SET estado = 'recuperado', resolvido_em = v_agora, atualizado_em = v_agora
    FROM ult
   WHERE e.estado = 'aviso'
     AND ult.jobid = e.jobid
     AND ult.status = 'succeeded'
     AND (e.ultima_execucao IS NULL OR ult.start_time > e.ultima_execucao);
  GET DIAGNOSTICS v_recuperados = ROW_COUNT;



  ---------------------------------------------------------------------------------------------
  -- 3) Avalia cada job ativo. Prioridade da quebra: ultima execucao concluida = failed; depois
  --    ausencia (se o schedule tem tolerancia e existe historico).
  ---------------------------------------------------------------------------------------------
  FOR r IN
    SELECT j.jobid, j.jobname, j.schedule,
           u.status AS ultimo_status, u.start_time AS ultimo_inicio, u.runid AS ultimo_runid, u.return_message AS ultimo_retorno
      FROM cron.job j
      LEFT JOIN LATERAL (
        SELECT d.status, d.start_time, d.runid, d.return_message
          FROM cron.job_run_details d
         WHERE d.jobid = j.jobid AND d.status IN ('succeeded', 'failed') AND d.start_time IS NOT NULL
         ORDER BY d.start_time DESC, d.runid DESC
         LIMIT 1
      ) u ON true
     WHERE j.active
     ORDER BY j.jobid
  LOOP
    v_tipo := NULL;
    IF r.ultimo_status = 'failed' THEN
      v_tipo := 'falhou';
      v_falha_em := r.ultimo_inicio;
      v_chave := r.jobid::text || ':falhou:' || COALESCE(r.ultimo_runid::text, to_char(r.ultimo_inicio AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISS'));
    ELSIF r.ultimo_status = 'succeeded' THEN
      v_tol := public.fn_cron_tol_secs(r.schedule);
      IF v_tol IS NOT NULL AND v_agora > r.ultimo_inicio + make_interval(secs => v_tol) THEN
        v_tipo := 'ausente';
        v_falha_em := r.ultimo_inicio;
        -- ausencia repetida nao muda de chave a cada hora: a chave e o ultimo inicio (a rotina
        -- nao executou de novo). Quando voltar e cair outra vez, o inicio e outro => chave nova.
        v_chave := r.jobid::text || ':ausente:' || to_char(r.ultimo_inicio AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISS');
      END IF;
    END IF;

    CONTINUE WHEN v_tipo IS NULL;

    -- ja existe incidente para esta mesma chave?
    SELECT * INTO v_estado FROM public.cron_monitor_estado WHERE chave = v_chave;
    IF NOT FOUND THEN
      v_quebras := v_quebras + 1;
      v_motivo := CASE WHEN v_tipo = 'falhou' THEN 'a rotina terminou com erro' ELSE 'a rotina nao roda desde ' || to_char(v_falha_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM "as" HH24:MI') END;
      IF v_tipo = 'falhou' AND r.ultimo_retorno IS NOT NULL THEN
        v_motivo := left(regexp_replace(regexp_replace(r.ultimo_retorno, '[[:digit:]]{6,}', '***', 'g'), '\s+', ' ', 'g'), 160);
        v_motivo := 'motivo resumido: ' || v_motivo;
      END IF;
      v_quando := to_char(v_falha_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY "as" HH24:MI');
      v_titulo := CASE WHEN v_tipo = 'falhou'
                       THEN 'Rotina "' || r.jobname || '" parou por erro em ' || v_quando
                       ELSE 'Rotina "' || r.jobname || '" deixou de rodar (sem execucao desde ' || v_quando || ')' END;
      v_msg := CASE WHEN v_tipo = 'falhou'
                    THEN 'A rotina agendada "' || r.jobname || '" falhou em ' || v_quando || ' (horario de Brasilia). ' || v_motivo || '.'
                    ELSE 'A rotina agendada "' || r.jobname || '" (' || r.schedule || ') nao tem execucao desde ' || v_quando || ' (horario de Brasilia), alem do tempo tolerado de ' || public.fn_cron_tol_secs(r.schedule) || ' segundos.' END;

      INSERT INTO public.cron_monitor_estado (jobid, jobname, chave, tipo, ultima_execucao, runid, motivo, avisado_em)
      VALUES (r.jobid, r.jobname, v_chave, v_tipo, v_falha_em, r.ultimo_runid, v_motivo, v_agora)
      ON CONFLICT (chave) DO NOTHING;

      -- um aviso por destinatario interno ativo (dev/admin); idempotency_key garante um so.
      FOR v_uid IN
        SELECT DISTINCT ur.user_id
          FROM public.user_roles ur
          JOIN public.profiles p ON p.user_id = ur.user_id AND COALESCE(p.is_active, true)
         WHERE ur.role::text IN ('dev', 'admin')
      LOOP
        INSERT INTO public.workspace_notifications
          (user_id, title, message, type, category, action_url, metadata, idempotency_key)
        VALUES
          (v_uid, v_titulo, v_msg,
           CASE WHEN v_tipo = 'falhou' THEN 'error' ELSE 'warning' END,
           'system', '/admin/alertas',
           jsonb_build_object('kind', 'rotina_' || v_tipo, 'source', 'cron-monitor', 'jobname', r.jobname, 'jobid', r.jobid,
                              'falha_em', v_falha_em, 'motivo_resumido', v_motivo),
           'cron-monitor:' || r.jobid::text || ':' || v_chave)
        ON CONFLICT (idempotency_key) DO NOTHING;
        IF FOUND THEN v_avisos := v_avisos + 1; END IF;
      END LOOP;

      -- sem destinatario interno ativo (ou insercao falhou): o incidente fica sem aviso e visivel no estado.
      IF NOT EXISTS (SELECT 1 FROM public.workspace_notifications wn WHERE wn.idempotency_key = 'cron-monitor:' || r.jobid::text || ':' || v_chave) THEN
        UPDATE public.cron_monitor_estado SET entrega_estado = 'falhou', entrega_falha_em = v_agora WHERE chave = v_chave;
      END IF;
    END IF;
  END LOOP;

  ---------------------------------------------------------------------------------------------
  -- 4) Entrega dos avisos: le dispatched_at da notificacao (confirm_notifications_dispatched).
  --    Pendente enquanto a fila normal ainda tem o lease de 15 min; passou disso sem dispatched_at
  --    => 'falhou' (visivel para o responsavel). A fila reaproveita a linha quando o lease expira;
  --    na proxima avaliacao (uma por hora) volta a 'pendente'/'entregue'. Sem aviso duplicado.
  ---------------------------------------------------------------------------------------------
  WITH disp AS (
    SELECT d.idempotency_key,
           count(*) AS total,
           count(*) FILTER (WHERE d.dispatched_at IS NOT NULL) AS entregues
      FROM public.workspace_notifications d
     WHERE d.idempotency_key LIKE 'cron-monitor:%'
     GROUP BY d.idempotency_key
  )
  UPDATE public.cron_monitor_estado e
     SET entrega_estado = CASE
           WHEN disp.total > 0 AND disp.entregues = disp.total THEN 'entregue'
           WHEN v_agora < e.avisado_em + interval '15 minutes' THEN 'pendente'
           ELSE 'falhou' END,
         entrega_falha_em = CASE WHEN disp.entregues < disp.total AND v_agora >= e.avisado_em + interval '15 minutes'
                                 THEN COALESCE(e.entrega_falha_em, v_agora) ELSE e.entrega_falha_em END,
         entrega_tentativas = e.entrega_tentativas + 1,
         atualizado_em = v_agora
    FROM disp
   WHERE disp.idempotency_key = 'cron-monitor:' || e.jobid::text || ':' || e.chave
     AND e.entrega_estado <> 'entregue';
  SELECT count(*) FILTER (WHERE entrega_estado = 'falhou'),
         count(*) FILTER (WHERE entrega_estado = 'pendente'),
         count(*) FILTER (WHERE entrega_estado = 'entregue')
    INTO v_falhas_entrega, v_pendentes, v_entregues
    FROM public.cron_monitor_estado;

  RETURN jsonb_build_object('ok', true, 'quebras', v_quebras, 'avisos', v_avisos, 'recuperados', v_recuperados,
                            'entrega_falhou', v_falhas_entrega, 'entrega_pendente', v_pendentes, 'entregues', v_entregues, 'ts', v_agora);
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_monitor_rotinas_agendadas() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_monitor_rotinas_agendadas() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_monitor_rotinas_agendadas() TO service_role, postgres;

REVOKE ALL ON FUNCTION public.fn_cron_intervalo(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_cron_intervalo(text) TO service_role, postgres;
REVOKE ALL ON FUNCTION public.fn_cron_tol_secs(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_cron_tol_secs(text) TO service_role, postgres;

-- agendamento do monitor (verifica antes se ja existe; nunca duplica)
DO $agenda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron ausente: agendamento do monitor fica para o ambiente com pg_cron';
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'monitor-rotinas-agendadas') THEN
    PERFORM cron.unschedule((SELECT jobid FROM cron.job WHERE jobname = 'monitor-rotinas-agendadas'));
  END IF;
  PERFORM cron.schedule('monitor-rotinas-agendadas', '8 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(9261227::bigint, $q$SELECT public.fn_monitor_rotinas_agendadas();$q$, 60000, 'monitor-rotinas');$cmd$);
END
$agenda$;

-- ====================================================================================================
-- (e) ESPALHAR HORARIOS AMONTOADOS (passo 14): preserva frequencia (mesmo cron por hora/dia) e nao
--     mexe em rotinas com dependencia entre si (dispatch/harvest, * * * * * e os 5 * * * * que incluem
--     spot-stock-collect-dispatch -> harvest 25 * * * *). Cada alteracao so acontece se o job ainda
--     estiver no horario antigo (idempotente; nunca sobrescreve mudanca de outro).
--   Antes: 30 3 * * * = 5 jobs; 0 4 * * * = 3; 47 * * * * = 3; 23 * * * * = 2; 5 * * * * = 4.
--   Depois: cada um desses horarios mantem 1 job e os outros ganham minutos livres.
--   Minutos livres na camada horaria (* * * * *): 8, 9, 12, 21, 22, 27, 30, 31, 32, 35, 36, 39, 41, 42,
--   43, 45, 49, 50, 54, 55, 56, 58 (8 fica para o monitor-rotinas-agendadas).
-- ====================================================================================================
DO $stagger$
DECLARE
  r record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron ausente: espalhamento de horarios fica para o ambiente com pg_cron';
    RETURN;
  END IF;

  FOR r IN SELECT * FROM (VALUES
    -- camada diaria de 03:xx (mantem purge-spr-history-daily em 30 3 * * *)
    ('cleanup-security-logs',                  '30 3 * * *', '9 3 * * *'),
    ('sm-url-map-rebuild',                     '30 3 * * *', '12 3 * * *'),
    ('vacuum-request-rate-limits',             '30 3 * * *', '18 3 * * *'),
    ('daily-expire-quotes',                    '30 3 * * *', '22 3 * * *'),
    -- camada diaria de 04:xx (mantem cleanup-expired-auth-sessions em 0 4 * * *)
    ('magazine-partition-maintenance',         '0 4 * * *',  '8 4 * * *'),
    ('supplier-history-partition-maintenance', '0 4 * * *',  '12 4 * * *'),
    -- camada horaria (mantem cleanup-webhook-delivery-locks-hourly em 47 * * * *)
    ('process-pending-products',               '47 * * * *', '27 * * * *'),
    ('preco-conferido-api',                    '47 * * * *', '43 * * * *'),
    -- camada horaria de minuto 23 (mantem refresh-mv-supplier-reliability em 23 * * * *)
    ('cleanup-request-rate-limits',            '23 * * * *', '30 * * * *'),
    -- camada horaria de minuto 5: magazine/novelties nao tem dependencia de populacao
    ('magazine-view-rollup-hourly',            '5 * * * *',  '21 * * * *'),
    ('novelties-safeguard-hourly',             '5 * * * *',  '58 * * * *')
  ) AS t(jobname, de_sched, para_sched) LOOP
    UPDATE cron.job SET schedule = r.para_sched WHERE jobname = r.jobname AND schedule = r.de_sched;
  END LOOP;
END
$stagger$;
-- Conferencia pos-aplicacao (somente leitura). Imprime 'CHECK APPLY: OK' quando a agenda e os objetos esperados existem.
DO $check$
DECLARE
  r record;
  v_count int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'CHECK APPLY pulado: pg_cron ausente';
    RETURN;
  END IF;
  SELECT * INTO r FROM cron.job WHERE jobname = 'monitor-rotinas-agendadas';
  IF r.jobid IS NULL THEN
    RAISE EXCEPTION 'CHECK APPLY falhou: monitor-rotinas-agendadas nao agendado';
  END IF;
  IF r.schedule <> '8 * * * *' THEN
    RAISE EXCEPTION 'CHECK APPLY falhou: monitor com schedule % (esperado 8 * * * *)', r.schedule;
  END IF;
  IF position('SELECT public.fn_cron_safe_run(9261227::bigint,' in r.command) <> 1 OR position('fn_monitor_rotinas_agendadas()' in r.command) = 0 THEN
    RAISE EXCEPTION 'CHECK APPLY falhou: comando do monitor inesperado: %', r.command;
  END IF;
  SELECT count(*) INTO v_count FROM cron.job WHERE jobname = 'monitor-rotinas-agendadas';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK APPLY falhou: monitor duplicado (%)', v_count;
  END IF;
  SELECT count(*) INTO v_count FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname IN ('fn_monitor_rotinas_agendadas','fn_cron_tol_secs','fn_cron_intervalo');
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'CHECK APPLY falhou: funcoes do monitor em falta (%)', v_count;
  END IF;
  IF to_regclass('public.cron_monitor_estado') IS NULL THEN
    RAISE EXCEPTION 'CHECK APPLY falhou: tabela cron_monitor_estado ausente';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.cron_monitor_estado'::regclass) THEN
    RAISE EXCEPTION 'CHECK APPLY falhou: RLS desligada em cron_monitor_estado';
  END IF;
  IF has_function_privilege('anon', 'public.fn_monitor_rotinas_agendadas()', 'execute') THEN
    RAISE EXCEPTION 'CHECK APPLY falhou: anon pode executar fn_monitor_rotinas_agendadas';
  END IF;
  -- idempotencia com o mesmo resultado: se o corpo ja e exatamente o pos-correcao, confere e sai sem tocar.
  DECLARE
    v_md5 text;
    v_src text;
  BEGIN
    IF to_regprocedure('public.fn_alerta_estoque_fornecedor_parado(text,numeric)') IS NOT NULL THEN
      SELECT md5(prosrc), prosrc INTO v_md5, v_src FROM pg_proc WHERE oid = 'public.fn_alerta_estoque_fornecedor_parado(text,numeric)'::regprocedure;
      IF v_md5 NOT IN ('7de73e3cbc43f1549f8679a40eb34aff', '0eb03a6ef260378bb32aeaf3c85f952f') THEN
        RAISE EXCEPTION 'CHECK APPLY falhou: fn_alerta_estoque_fornecedor_parado com corpo inesperado (%)', v_md5;
      END IF;
      IF v_md5 = '0eb03a6ef260378bb32aeaf3c85f952f' AND (v_src LIKE '%voltar a chegar%' OR v_src LIKE '%costuma chegar%') THEN
        RAISE EXCEPTION 'CHECK APPLY falhou: fn_alerta_estoque_fornecedor_parado ainda fala em chegada';
      END IF;
    END IF;
    IF to_regprocedure('public.fn_alerta_estoque_spot_parado(numeric)') IS NOT NULL THEN
      SELECT md5(prosrc), prosrc INTO v_md5, v_src FROM pg_proc WHERE oid = 'public.fn_alerta_estoque_spot_parado(numeric)'::regprocedure;
      IF v_md5 NOT IN ('1ef6ef081a4295285f26ffd079b38ee8', 'ca6ff83fd1ff31e71387f67659fcc461') THEN
        RAISE EXCEPTION 'CHECK APPLY falhou: fn_alerta_estoque_spot_parado com corpo inesperado (%)', v_md5;
      END IF;
      IF v_md5 = 'ca6ff83fd1ff31e71387f67659fcc461' AND (v_src LIKE '%chegou ate agora%' OR v_src LIKE '%chegou em %' OR v_src LIKE '%sem chegar desde%' OR v_src LIKE '%voltou a chegar%') THEN
        RAISE EXCEPTION 'CHECK APPLY falhou: fn_alerta_estoque_spot_parado ainda fala em chegada';
      END IF;
    END IF;
    IF to_regprocedure('public.auto_block_extreme_offenders()') IS NOT NULL THEN
      SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = 'public.auto_block_extreme_offenders()'::regprocedure;
      IF v_md5 NOT IN ('e0631455a54277d6a11128fbbdf58db3', 'b4f9c81008ec61ae4ec7cbfefcb2762b') THEN
        RAISE EXCEPTION 'CHECK APPLY falhou: auto_block_extreme_offenders com corpo inesperado (%)', v_md5;
      END IF;
      IF v_md5 = 'e0631455a54277d6a11128fbbdf58db3' THEN
        RAISE EXCEPTION 'CHECK APPLY falhou: auto_block_extreme_offenders continua sem upsert';
      END IF;
    END IF;
    IF to_regprocedure('public.fn_confirmar_preco_pela_api(integer)') IS NOT NULL THEN
      SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure;
      IF v_md5 NOT IN ('b9a690b5daa244eba1a099d3476f56d7', '590c863f7038b9c0aeb917807ad3b07a') THEN
        RAISE EXCEPTION 'CHECK APPLY falhou: fn_confirmar_preco_pela_api com corpo inesperado (%)', v_md5;
      END IF;
      IF v_md5 = 'b9a690b5daa244eba1a099d3476f56d7' THEN
        RAISE EXCEPTION 'CHECK APPLY falhou: fn_confirmar_preco_pela_api continua sem retry de deadlock';
      END IF;
    END IF;
  END;  RAISE NOTICE 'CHECK APPLY: OK';
END
$check$;