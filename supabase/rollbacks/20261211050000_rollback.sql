-- Rollback: 20261211050000_f4e_purge_stock_snapshots_arquiva_em_vez_de_apagar
-- Devolve o corpo anterior de public.fn_purge_old_stock_snapshots(integer, integer) (o de 26/06/2026, M10b,
-- md5 do pg_get_functiondef = 7c39c89cf10295cb1156b3b51acb51a0, igual ao lido em produção em 13/12/2026).
--
-- ATENÇÃO: o corpo antigo faz DELETE de verdade em public.stock_snapshots (apaga histórico). Só use se a
-- função nova estiver causando falha no cron e o dono autorizar voltar.
--
-- REGRA DO DONO (nada se apaga): este rollback NÃO derruba a tabela public.stock_snapshots_archive e NÃO
-- apaga linha dela. O que já foi arquivado fica lá. A tabela e suas políticas continuam existindo.
-- ACL e agenda do cron não mudam (CREATE OR REPLACE preserva o ACL).

CREATE OR REPLACE FUNCTION public.fn_purge_old_stock_snapshots(p_retention_days integer DEFAULT 60, p_batch integer DEFAULT 500000)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_cutoff timestamptz := now() - make_interval(days => GREATEST(p_retention_days, 31));
  v_deleted integer := 0;
BEGIN
  -- fix_version: purge_stock_snapshots_bounded_daily_v1
  -- lock transacional: se outra execucao roda, sai sem erro
  IF NOT pg_try_advisory_xact_lock(91010060) THEN
    RETURN jsonb_build_object('status','skipped_locked','ts',now());
  END IF;

  -- piso de seguranca: nunca apaga abaixo de 31 dias (protege o lookback de 30d do forecast)
  DELETE FROM public.stock_snapshots
   WHERE id IN (
     SELECT id FROM public.stock_snapshots
      WHERE captured_at < v_cutoff
      ORDER BY captured_at
      LIMIT GREATEST(p_batch, 1)
   );
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  RETURN jsonb_build_object(
    'status','ok',
    'cutoff', v_cutoff,
    'retention_days_efetivo', GREATEST(p_retention_days, 31),
    'batch', GREATEST(p_batch, 1),
    'deletados', v_deleted,
    'ts', now()
  );
END
$function$;

COMMENT ON FUNCTION public.fn_purge_old_stock_snapshots(integer, integer) IS NULL;
