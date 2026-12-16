-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Policy de leitura em ai_insights_cache.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- public.ai_insights_cache e uma VIEW sobre dashboard_insights_cache (relkind 'v'), e VIEW nao
-- aceita CREATE POLICY - por isso o original falha. O objetivo (authenticated ler insights
-- cacheados) ja e cumprido pelo GRANT SELECT TO authenticated que existe na view, e o RLS real
-- fica na tabela base dashboard_insights_cache. Ver a versao posterior 20260715164347.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260612113723_2e0aa953-c30f-4659-85f5-7c484bac804a.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE n.nspname='public' AND c.relname='ai_insights_cache' AND c.relkind='v')
     AND has_table_privilege('authenticated','public.ai_insights_cache','SELECT') THEN
    RAISE NOTICE 'no-op confirmado: view legivel por authenticated (policy impossivel em view)';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (view legivel por authenticated (policy impossivel em view)) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
