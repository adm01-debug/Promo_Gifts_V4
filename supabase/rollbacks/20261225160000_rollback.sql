-- Rollback de 20261225160000_rotinas_que_falham_em_silencio.sql
-- Volta fn_check_dead_letters e a lista de segredos. process_notifications_queue fica sem o DELETE por idade
-- de proposito: a versao anterior falhava em toda execucao.
DO $rb$
BEGIN
  EXECUTE replace(pg_get_functiondef('public.fn_check_dead_letters(integer)'::regprocedure), 'AND received_at >=', 'AND created_at >=');
  EXECUTE replace(pg_get_functiondef('public.get_edge_function_secret(text)'::regprocedure), E',\n    ''CI_VITALITY_SECRET''', '');
END
$rb$;
