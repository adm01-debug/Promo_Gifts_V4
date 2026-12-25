-- Rollback de 20261227140000_rotinas_que_falham_em_silencio.sql
-- Volta fn_check_dead_letters e a lista de segredos. process_notifications_queue fica sem o DELETE por idade
-- de proposito: a versao anterior falhava em toda execucao.
DO $rb$
DECLARE
  v_def text;
BEGIN
  v_def := pg_get_functiondef('public.fn_check_dead_letters(integer)'::regprocedure);
  IF position('AND received_at >=' in v_def) > 0 THEN
    EXECUTE replace(v_def, 'AND received_at >=', 'AND created_at >=');
  END IF;

  v_def := pg_get_functiondef('public.get_edge_function_secret(text)'::regprocedure);
  IF position('''CI_VITALITY_SECRET''' in v_def) > 0 THEN
    EXECUTE replace(v_def, E',\n    ''CI_VITALITY_SECRET''', '');
  END IF;
END
$rb$;
