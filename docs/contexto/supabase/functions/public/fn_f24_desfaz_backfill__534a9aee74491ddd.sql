CREATE OR REPLACE FUNCTION public.fn_f24_desfaz_backfill(p_lote uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ws_antes text := current_setting('app.write_source', true);
  v_f23_antes text := current_setting('app.f23_nao_reabrir', true);
  v_trg_pad  text[];
  v_trg_ppv  text[];
  v_t        text;
  r          record;
  v_n        bigint;
  v_feitos   bigint := 0;
  v_pend     bigint;
BEGIN
  PERFORM set_config('lock_timeout', '60s', true);
  PERFORM set_config('app.write_source', 'migration', true);
  -- F2.3 (20261211030000): o gatilho que reabre a Prata 'promoted' quando muda campo que o Ouro consome não pode disparar
  -- promoção em massa por causa deste backfill (vale também se a F2.3 for aplicada antes desta migration)
  PERFORM set_config('app.f23_nao_reabrir', 'on', true);

  SELECT array_agg(tgname::text) INTO v_trg_pad FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao'::regclass AND NOT tgisinternal AND tgenabled = 'O';
  SELECT array_agg(tgname::text) INTO v_trg_ppv FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao_variantes'::regclass AND NOT tgisinternal AND tgenabled = 'O';
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER USER;
  ALTER TABLE public.produtos_padronizacao_variantes DISABLE TRIGGER USER;

  -- ordem inversa da gravação: color_id antes de color_name (CHECK chk_padvar_color_id_requer_nome)
  FOR r IN
    SELECT tabela, campo FROM public._bkp_f24_backfill_prata_20261211
     WHERE desfeito_em IS NULL AND (p_lote IS NULL OR lote = p_lote)
     GROUP BY tabela, campo
     ORDER BY tabela, CASE campo WHEN 'color_id' THEN 0 WHEN 'color_name' THEN 2 ELSE 1 END, campo
  LOOP
    -- só devolve a célula que ainda vale o "depois" (não desfaz o que uma pessoa ou rotina mudou depois)
    EXECUTE format(
      'WITH alvo AS (SELECT id, linha_id, valor_antes, valor_depois FROM public._bkp_f24_backfill_prata_20261211 '
      '               WHERE tabela = %1$L AND campo = %2$L AND desfeito_em IS NULL AND ($1 IS NULL OR lote = $1)), '
      'upd AS (UPDATE public.%1$I t SET %2$I = (jsonb_populate_record(NULL::public.%1$I, jsonb_build_object(%2$L, a.valor_antes))).%2$I '
      '         FROM alvo a WHERE a.linha_id = t.id AND (to_jsonb(t) -> %2$L) IS NOT DISTINCT FROM a.valor_depois RETURNING a.id) '
      'UPDATE public._bkp_f24_backfill_prata_20261211 b SET desfeito_em = now() FROM upd WHERE b.id = upd.id',
      r.tabela, r.campo) USING p_lote;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_feitos := v_feitos + v_n;
  END LOOP;

  SELECT count(*) INTO v_pend FROM public._bkp_f24_backfill_prata_20261211
   WHERE desfeito_em IS NULL AND (p_lote IS NULL OR lote = p_lote);

  FOREACH v_t IN ARRAY COALESCE(v_trg_pad, '{}'::text[]) LOOP
    EXECUTE format('ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER %I', v_t);
  END LOOP;
  FOREACH v_t IN ARRAY COALESCE(v_trg_ppv, '{}'::text[]) LOOP
    EXECUTE format('ALTER TABLE public.produtos_padronizacao_variantes ENABLE TRIGGER %I', v_t);
  END LOOP;
  PERFORM set_config('app.write_source', COALESCE(v_ws_antes, ''), true);
  PERFORM set_config('app.f23_nao_reabrir', COALESCE(v_f23_antes, ''), true);

  RETURN jsonb_build_object('restauradas', v_feitos, 'nao_restauradas', v_pend);
END;
$function$
