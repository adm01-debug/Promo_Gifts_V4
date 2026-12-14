CREATE OR REPLACE FUNCTION public.fn_f3c_desfaz_recalculo(p_executado_em timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_exec     timestamptz := clock_timestamp();
  v_prev_src text;
  v_n_bkp    integer;
  v_n_upd    integer;
  v_origem   integer;
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'fn_f3c_desfaz_recalculo: sem permissão (%).', current_user USING ERRCODE = '42501';
  END IF;
  IF p_executado_em IS NULL THEN
    RAISE EXCEPTION 'fn_f3c_desfaz_recalculo: p_executado_em é obrigatório.' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_origem FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em = p_executado_em;
  IF v_origem = 0 THEN
    RETURN jsonb_build_object('status', 'nada_a_desfazer', 'alterou', false, 'executado_em', p_executado_em);
  END IF;

  PERFORM 1 FROM public.products p
   WHERE p.id IN (SELECT product_id FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em = p_executado_em)
   ORDER BY p.id FOR UPDATE;

  -- restaurado = travas de antes (na ordem original) + travas que existem agora e não estavam em "antes"
  -- (trava criada por pessoa depois do recálculo nunca se perde)
  CREATE TEMP TABLE _f3c_volta ON COMMIT DROP AS
    SELECT p.id AS product_id, p.locked_fields AS atual,
           b.locked_fields_antes
             || ARRAY(SELECT x FROM unnest(p.locked_fields) WITH ORDINALITY u(x, n) WHERE x <> ALL (b.locked_fields_antes) ORDER BY n) AS novo
      FROM public.products p
      JOIN public._bkp_f3c_locked_fields b ON b.product_id = p.id AND b.acao = 'recalculo' AND b.executado_em = p_executado_em;
  DELETE FROM _f3c_volta WHERE atual IS NOT DISTINCT FROM novo;

  INSERT INTO public._bkp_f3c_locked_fields (product_id, locked_fields_antes, locked_fields_depois, executado_em, acao, desfaz_de)
  SELECT product_id, atual, novo, v_exec, 'desfaz', p_executado_em FROM _f3c_volta;
  GET DIAGNOSTICS v_n_bkp = ROW_COUNT;

  v_prev_src := current_setting('app.write_source', true);
  PERFORM set_config('app.write_source', 'migration', true);
  UPDATE public.products p SET locked_fields = v.novo FROM _f3c_volta v WHERE p.id = v.product_id;
  GET DIAGNOSTICS v_n_upd = ROW_COUNT;
  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);
  DROP TABLE _f3c_volta;

  IF v_n_upd <> v_n_bkp THEN
    RAISE EXCEPTION 'fn_f3c_desfaz_recalculo: backup (%) e atualização (%) divergem; nada foi gravado.', v_n_bkp, v_n_upd;
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok', 'alterou', v_n_upd > 0, 'executado_em', p_executado_em, 'desfeito_em', v_exec,
    'produtos_no_backup', v_origem, 'produtos_restaurados', v_n_upd);
END;
$function$
