-- Migration: 20261227152000_spot_harvest_janela_de_leitura_90min
-- Rollback: supabase/rollbacks/20261227152000_rollback.sql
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
  -- fase 'auth': a 20261225100000 ja converteu 'stocks', mas esta continuou em 60.
  v_c    constant text := E'l.phase = ''auth'' AND l.status = ''pending''\n       AND l.started_at > now() - interval ''60 minutes''';
  v_c2   constant text := E'l.phase = ''auth'' AND l.status = ''pending''\n       AND l.started_at > now() - interval ''90 minutes''';
BEGIN
  v_def := pg_get_functiondef('public.fn_spot_stock_collect_harvest()'::regprocedure);

  -- O md5 de referencia so vale na base original. A 20261225100000 (resgate da
  -- #5518) ja trocou dois dos tres trechos, entao o guard aqui e pelo conteudo
  -- que resta: nao pode sobrar nenhuma janela de 60 minutos apos as trocas.
  IF md5(v_def) NOT IN ('8b2a0a88771444bb2ac621c962055f33',
                        'c220b884518b64624fbd807355f405b5',
                        'fb8b4db7c3c64db61af474204633a7e4') THEN
    RAISE EXCEPTION 'deriva: fn_spot_stock_collect_harvest() vivo tem md5 % inesperado', md5(v_def);
  END IF;

  v_new := v_def;

  -- 'stocks' (pendente): troca se ainda estiver em 60
  IF (length(v_new) - length(replace(v_new, v_a, ''))) = length(v_a) THEN
    v_new := replace(v_new, v_a, v_a2);
  END IF;

  -- expiracao: troca se ainda estiver em 60
  IF (length(v_new) - length(replace(v_new, v_b, ''))) = length(v_b) THEN
    v_new := replace(v_new, v_b, v_b2);
  END IF;

  -- 'auth' (pendente): o trecho que ficou para tras
  IF (length(v_new) - length(replace(v_new, v_c, ''))) = length(v_c) THEN
    v_new := replace(v_new, v_c, v_c2);
  END IF;

  -- apos as trocas, nenhuma janela de 60 minutos pode restar
  IF position('interval ''60 minutes''' in v_new) > 0 THEN
    RAISE EXCEPTION 'ainda restou janela de 60 minutos nao mapeada em fn_spot_stock_collect_harvest()';
  END IF;

  EXECUTE v_new;
END
$mig$;
