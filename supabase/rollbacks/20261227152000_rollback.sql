-- Rollback de 20261227152000_spot_harvest_janela_de_leitura_90min.sql
-- Volta a janela de leitura/expiracao do harvest de 90 para 60 minutos.
DO $rb$
DECLARE
  v_def text;
BEGIN
  v_def := pg_get_functiondef('public.fn_spot_stock_collect_harvest()'::regprocedure);
  v_def := replace(v_def, E'l.phase = ''stocks'' AND l.status = ''pending''\n       AND l.started_at > now() - interval ''90 minutes''',
                          E'l.phase = ''stocks'' AND l.status = ''pending''\n       AND l.started_at > now() - interval ''60 minutes''');
  v_def := replace(v_def, 'AND started_at < now() - interval ''90 minutes''', 'AND started_at < now() - interval ''60 minutes''');
  EXECUTE v_def;
END
$rb$;
