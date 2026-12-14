CREATE OR REPLACE FUNCTION public.fn_f3c_recalcula_travas(p_dry_run boolean DEFAULT true, p_janela_dias integer DEFAULT 30, p_limite integer DEFAULT 1000)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_primeira   timestamptz;
  v_dias       numeric;
  v_exec       timestamptz;
  v_prev_src   text;
  v_ids        uuid[];
  v_travados   uuid[];
  v_por_campo  jsonb;
  v_totais     jsonb;
  v_amostra    jsonb;
  v_humanas    bigint;
  v_n_bkp      integer;
  v_n_upd      integer;
  v_n_campos   integer;
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'fn_f3c_recalcula_travas: sem permissão (%).', current_user USING ERRCODE = '42501';
  END IF;
  IF p_dry_run IS NULL OR p_janela_dias IS NULL OR p_janela_dias < 0 OR p_limite IS NULL OR p_limite < 1 THEN
    RAISE EXCEPTION 'fn_f3c_recalcula_travas: parâmetros inválidos (dry_run %, janela_dias %, limite %).', p_dry_run, p_janela_dias, p_limite
      USING ERRCODE = '22023';
  END IF;
  -- GUARD (fix_version=2026-12-13_f3c_janela_minima): execução real nunca com janela menor que 30 dias (decisão do
  -- dono: observar a trilha antes de destravar). O dry-run aceita 0 para dimensionar o recálculo futuro.
  -- ANTI-REGRESSÃO: NÃO REMOVER.
  IF NOT p_dry_run AND p_janela_dias < 30 THEN
    RAISE EXCEPTION 'fn_f3c_recalcula_travas: execução real exige p_janela_dias >= 30 (recebido %).', p_janela_dias
      USING ERRCODE = '22023';
  END IF;

  SELECT min(created_at) INTO v_primeira FROM public.product_edit_audit WHERE classe = 'baseline';
  IF v_primeira IS NULL THEN
    RETURN jsonb_build_object('status', 'sem_baseline', 'dry_run', p_dry_run, 'alterou', false);
  END IF;
  v_dias := EXTRACT(EPOCH FROM (now() - v_primeira)) / 86400.0;
  -- (b) janela de observação da trilha
  IF now() < v_primeira + make_interval(days => p_janela_dias) THEN
    RETURN jsonb_build_object(
      'status', 'janela_nao_cumprida', 'dry_run', p_dry_run, 'alterou', false,
      'janela_dias', p_janela_dias, 'primeira_baseline', v_primeira,
      'dias_decorridos', round(v_dias, 2),
      'libera_em', v_primeira + make_interval(days => p_janela_dias));
  END IF;

  SELECT count(*) INTO v_humanas FROM public.product_edit_audit WHERE classe = 'humana' AND created_at >= v_primeira;

  IF p_dry_run THEN
    WITH r AS MATERIALIZED (SELECT * FROM public.fn_f3c_avaliar_travas(NULL)),
    por_campo AS (
      SELECT campo,
             count(*) FILTER (WHERE resultado = 'candidato')       AS candidatos,
             count(*) FILTER (WHERE resultado = 'divergente')      AS divergentes,
             count(*) FILTER (WHERE resultado = 'sem_par')         AS sem_par,
             count(*) FILTER (WHERE resultado = 'sem_valor_prata') AS sem_valor_prata
        FROM r GROUP BY campo),
    prods AS (SELECT DISTINCT product_id FROM r WHERE resultado = 'candidato')
    SELECT
      COALESCE((SELECT jsonb_object_agg(campo, jsonb_build_object(
                  'candidatos', candidatos, 'divergentes', divergentes, 'sem_par', sem_par, 'sem_valor_prata', sem_valor_prata))
                  FROM por_campo), '{}'::jsonb),
      jsonb_build_object(
        'campos_candidatos',   (SELECT count(*) FROM r WHERE resultado = 'candidato'),
        'campos_divergentes',  (SELECT count(*) FROM r WHERE resultado = 'divergente'),
        'campos_sem_par',      (SELECT count(*) FROM r WHERE resultado = 'sem_par'),
        'campos_sem_valor_prata', (SELECT count(*) FROM r WHERE resultado = 'sem_valor_prata'),
        'produtos_candidatos', (SELECT count(*) FROM prods),
        'pares_avaliados',     (SELECT count(*) FROM r)),
      COALESCE((SELECT jsonb_agg(product_id) FROM (SELECT product_id FROM prods ORDER BY product_id LIMIT 20) a), '[]'::jsonb)
    INTO v_por_campo, v_totais, v_amostra;

    RETURN jsonb_build_object(
      'status', 'ok', 'dry_run', true, 'alterou', false,
      'janela_dias', p_janela_dias, 'primeira_baseline', v_primeira, 'dias_decorridos', round(v_dias, 2),
      'edicoes_humanas_na_trilha', v_humanas,
      'por_campo', v_por_campo, 'totais', v_totais, 'amostra_ids', v_amostra);
  END IF;

  -- ── execução real ──
  v_exec := clock_timestamp();
  -- 1) escolhe até p_limite produtos com candidato (ordem estável por id)
  SELECT COALESCE(array_agg(product_id), '{}') INTO v_ids FROM (
    SELECT DISTINCT product_id FROM public.fn_f3c_avaliar_travas(NULL) WHERE resultado = 'candidato'
    ORDER BY product_id LIMIT p_limite) x;
  -- 2) trava a linha de cada produto (pula quem está sendo editado agora) e reavalia já com a linha travada:
  --    uma edição humana confirmada entre a escolha e o lock entra na avaliação e tira o campo da lista.
  SELECT COALESCE(array_agg(id), '{}') INTO v_travados FROM (
    SELECT id FROM public.products WHERE id = ANY (v_ids) ORDER BY id FOR UPDATE SKIP LOCKED) l;

  CREATE TEMP TABLE _f3c_alvo ON COMMIT DROP AS
    SELECT product_id, array_agg(campo ORDER BY campo) AS campos
      FROM public.fn_f3c_avaliar_travas(v_travados)
     WHERE resultado = 'candidato'
     GROUP BY product_id;

  -- 3) backup ANTES de mexer
  INSERT INTO public._bkp_f3c_locked_fields (product_id, locked_fields_antes, locked_fields_depois, executado_em, acao)
  SELECT p.id, p.locked_fields,
         ARRAY(SELECT x FROM unnest(p.locked_fields) WITH ORDINALITY u(x, n) WHERE x <> ALL (a.campos) ORDER BY n),
         v_exec, 'recalculo'
    FROM public.products p JOIN _f3c_alvo a ON a.product_id = p.id;
  GET DIAGNOSTICS v_n_bkp = ROW_COUNT;

  -- 4) remove só os campos candidatos; origem 'migration' = automática (não grava trilha nem cria trava)
  v_prev_src := current_setting('app.write_source', true);
  PERFORM set_config('app.write_source', 'migration', true);
  UPDATE public.products p
     SET locked_fields = ARRAY(SELECT x FROM unnest(p.locked_fields) WITH ORDINALITY u(x, n) WHERE x <> ALL (a.campos) ORDER BY n)
    FROM _f3c_alvo a
   WHERE p.id = a.product_id;
  GET DIAGNOSTICS v_n_upd = ROW_COUNT;
  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);

  IF v_n_upd <> v_n_bkp THEN
    RAISE EXCEPTION 'fn_f3c_recalcula_travas: backup (%) e atualização (%) divergem; nada foi gravado.', v_n_bkp, v_n_upd;
  END IF;

  SELECT COALESCE(sum(cardinality(campos)), 0) INTO v_n_campos FROM _f3c_alvo;
  SELECT COALESCE(jsonb_object_agg(campo, n), '{}'::jsonb) INTO v_por_campo FROM (
    SELECT c AS campo, count(*) AS n FROM _f3c_alvo a, unnest(a.campos) c GROUP BY c ORDER BY c) z;
  DROP TABLE _f3c_alvo;

  RETURN jsonb_build_object(
    'status', 'ok', 'dry_run', false, 'alterou', v_n_upd > 0,
    'executado_em', v_exec, 'janela_dias', p_janela_dias, 'primeira_baseline', v_primeira,
    'produtos_escolhidos', cardinality(v_ids), 'produtos_alterados', v_n_upd,
    'produtos_pulados_em_edicao', cardinality(v_ids) - cardinality(v_travados),
    'campos_destravados', v_n_campos, 'por_campo', v_por_campo);
END;
$function$
