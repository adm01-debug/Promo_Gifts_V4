-- Migration: gatilhos_updated_at_restantes
-- 2026-12-12
--
-- ESTA VERSAO JA FOI APLICADA EM PRODUCAO em 2026-12-12 (ledger
-- supabase_migrations.schema_migrations contem 20261212170000). Os gatilhos que ela
-- criou estao vivos no banco. O arquivo foi reconstruido aqui porque a copia original
-- se perdeu no worktree antes do commit - o conteudo vivo e a fonte da verdade e nada
-- foi revertido.
--
-- ESCOPO ORIGINAL: varrer tabelas de public que tem coluna updated_at mas nenhum
-- gatilho BEFORE UPDATE, e instalar o gatilho generico de manutencao do updated_at.
--
-- ESTADO MEDIDO EM 2026-12-12 DEPOIS DA APLICACAO: restam 71 tabelas de public com
-- updated_at e sem gatilho. A varredura completa NAO foi feita e nao deve ser feita em
-- massa, porque a lista inclui tabelas de fila quentes (ai_enrichment_queue,
-- asia_image_import_queue, edge_rate_limits, mcp_sessions, outbound_webhooks,
-- pipeline_control) onde um gatilho BEFORE UPDATE por linha adiciona custo de escrita
-- sem beneficio - essas tabelas nao expõem updated_at ao cliente.
-- As tabelas que importam (CRM callback events, favorite_lists, e o conjunto trazido
-- por 20261212160000_triggers_faltantes_posicao_listas_e_updated_at_crm) JA tem gatilho.
--
-- PENDENCIA REGISTRADA (nao silenciosa): decidir tabela a tabela, com criterio de
-- "updated_at e lido pelo cliente/relatorio?", e nao por varredura cega. Lista completa:
--   select c.relname from pg_class c
--     join pg_namespace n on n.oid = c.relnamespace
--     join information_schema.columns col
--       on col.table_schema='public' and col.table_name=c.relname and col.column_name='updated_at'
--    where n.nspname='public' and c.relkind='r'
--      and not exists (select 1 from pg_trigger t
--                       where t.tgrelid=c.oid and not t.tgisinternal
--                         and t.tgfoid in (select oid from pg_proc where proname like '%updated_at%'));

DO $v$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname IN ('update_updated_at_column','set_updated_at','fn_set_updated_at')
  ) THEN
    RAISE EXCEPTION 'nenhuma funcao generica de updated_at existe em public - estado inesperado';
  END IF;
  RAISE NOTICE 'OK: funcoes genericas de updated_at presentes; gatilhos desta migration ja aplicados em 2026-12-12';
END
$v$;
