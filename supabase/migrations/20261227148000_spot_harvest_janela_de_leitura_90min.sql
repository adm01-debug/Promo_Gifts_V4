-- Migration: 20261227148000_spot_harvest_janela_de_leitura_90min
-- Rollback: supabase/rollbacks/20261227148000_rollback.sql
--
-- CAUSA (medida em producao, 15/12/2026, spot_stock_collect_log fase 'stocks', 3 dias):
--   38 coletas 'error' ("sem resposta do pg_net (timeout)") e 28 'ok'. TODAS as 38 com erro tem
--   finished_at - started_at >= 3600,002 s e TODAS as 28 ok tem < 3600 s.
--   A resposta de /stocks e pedida pelo harvest (cron :25) e lida pelo harvest da hora seguinte,
--   mas a leitura (fase 2) e a expiracao so olham linhas com started_at dentro de 60 min, que e
--   exatamente o periodo do cron. Se o harvest seguinte comeca alguns milissegundos depois da
--   hora cheia + 25 min, a linha ja saiu da janela: nunca e lida e e marcada como timeout.
--   O alerta "estoque da SPOT parado" abre e fecha em ciclo por isso.
--
-- CORRECAO: janela de leitura e de expiracao de 60 para 90 min (folga de meio periodo).
--   Dispatch (cron :05) so olha pendentes dos ultimos 30 min: nao muda.
--   A fase 1 (auth) nao muda: a resposta e lida 20 min depois, longe do limite.
--
-- Nao muda assinatura, grants, search_path nem logica de importacao: so duas constantes,
-- por substituicao textual com guarda de md5 (padrao das migrations do esteira).

DO $mig$
DECLARE
  v_def  text;
  v_new  text;
  v_a    constant text := E'l.phase = ''stocks'' AND l.status = ''pending''\n       AND l.started_at > now() - interval ''60 minutes''';
  v_a2   constant text := E'l.phase = ''stocks'' AND l.status = ''pending''\n       AND l.started_at > now() - interval ''90 minutes''';
  v_b    constant text := 'AND started_at < now() - interval ''60 minutes''';
  v_b2   constant text := 'AND started_at < now() - interval ''90 minutes''';
BEGIN
  v_def := pg_get_functiondef('public.fn_spot_stock_collect_harvest()'::regprocedure);

  IF md5(v_def) <> '8b2a0a88771444bb2ac621c962055f33' THEN
    RAISE EXCEPTION 'deriva: fn_spot_stock_collect_harvest() vivo tem md5 % (esperado 8b2a0a88771444bb2ac621c962055f33)', md5(v_def);
  END IF;

  IF (length(v_def) - length(replace(v_def, v_a, ''))) <> length(v_a)
     OR (length(v_def) - length(replace(v_def, v_b, ''))) <> length(v_b) THEN
    RAISE EXCEPTION 'trecho da janela nao encontrado exatamente uma vez';
  END IF;

  v_new := replace(replace(v_def, v_a, v_a2), v_b, v_b2);
  EXECUTE v_new;
END
$mig$;
