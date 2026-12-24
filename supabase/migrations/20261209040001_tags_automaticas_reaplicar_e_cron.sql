-- Migration: 20261209040001_tags_automaticas_reaplicar_e_cron
-- Rollback: supabase/rollbacks/20261209040001_rollback.sql
--
-- Causa (medida em produção, 2026-12-09):
--   O motor de tags automáticas existe e as 77 regras de `auto_tag_rules` estão cadastradas, mas
--   NINGUÉM dispara o motor: `fn_backfill_all_product_tags` -> `fn_tag_product_complete` ->
--   `fn_apply_auto_tag_rules` têm EXECUTE só para service_role, não há cron, gatilho em `products`,
--   edge function nem tela. Resultado: 770 dos 8.047 produtos ativos estão sem nenhuma tag e produto
--   novo nunca recebe tag automática.
--
-- Correção:
--   1. `fn_admin_reapply_product_tags(p_limit, p_after_id, p_only_empty)`: wrapper SECURITY DEFINER para a
--      tela /admin/tags-automaticas. Guarda de papel dentro da função (is_admin_or_above), delega em
--      `fn_backfill_all_product_tags` (só ADICIONA tags, ON CONFLICT DO NOTHING; nunca remove).
--      EXECUTE só para authenticated/service_role.
--   2. Cron `tags-auto-incremental` (a cada 30 min): processa só produtos ativos sem nenhuma tag
--      (p_only_empty = true), idempotente. Janela de 2000 produtos por rodada, porque produto que
--      nenhuma regra alcança continua "sem tag" e ocupa o início da fila (ordem por id).
--      Chave de lock 4401 (livre: as usadas em cron.job vão até 300).

CREATE OR REPLACE FUNCTION public.fn_admin_reapply_product_tags(
  p_limit integer DEFAULT 500,
  p_after_id uuid DEFAULT NULL,
  p_only_empty boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 500), 1), 1000);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  RETURN public.fn_backfill_all_product_tags(v_limit, COALESCE(p_only_empty, false), p_after_id);
END;
$$;

REVOKE ALL ON FUNCTION public.fn_admin_reapply_product_tags(integer, uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_admin_reapply_product_tags(integer, uuid, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_reapply_product_tags(integer, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_admin_reapply_product_tags(integer, uuid, boolean) TO service_role;

COMMENT ON FUNCTION public.fn_admin_reapply_product_tags(integer, uuid, boolean) IS
  'Tela /admin/tags-automaticas: reaplica as regras de auto_tag_rules em lote (so adiciona tags). Admin+; devolve processed, tags_added, errors, last_id para a tela paginar por last_id.';

DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'tags-auto-incremental';

  PERFORM cron.schedule(
    'tags-auto-incremental',
    '7,37 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(4401::bigint, 'SELECT public.fn_backfill_all_product_tags(2000, true, NULL)', 120000, 'tags-auto-incremental');$cmd$
  );
END $sched$;
