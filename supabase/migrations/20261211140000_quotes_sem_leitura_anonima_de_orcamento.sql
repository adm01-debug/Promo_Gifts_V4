-- Migration: 20261211140000_quotes_sem_leitura_anonima_de_orcamento
-- Alinha o repositorio com o banco canonico: a policy
-- "Public can view quotes with valid token" (criada em 20250103110000) NAO
-- existe em producao (`pg_policies` de `public.quotes`, lido em 11/12/2026:
-- so `quotes_select_scope`, TO authenticated). A reconstrucao por arquivo do
-- gate Q05 (`scripts/check-sensitive-tables-rls.mjs`) montava essa policy como
-- estado final e a fonte viva acusava a divergencia (declaracao morta em
-- `.security/sensitive-tables-rls.json`).
--
-- O predicado original era `USING (approval_token IS NOT NULL)` para PUBLIC:
-- qualquer anonimo leria TODO orcamento com token preenchido — vazamento de
-- preco negociado e de dado do cliente. Este app nao tem rota publica de
-- aprovacao de orcamento (nenhum consumidor anonimo em `src/` nem em
-- `supabase/functions/`), entao a leitura anonima de `quotes` fica fechada.
--
-- Idempotente e no-op em producao (a policy ja nao existe la).
--
-- Rollback: supabase/rollbacks/20261211140000_rollback.sql
-- approved-by: adm01-debug

DROP POLICY IF EXISTS "Public can view quotes with valid token" ON public.quotes;

-- Verificacao pos-apply: deve retornar 0 linhas.
--   SELECT policyname FROM pg_policies
--   WHERE schemaname='public' AND tablename='quotes'
--     AND (roles::text ~ 'anon' OR roles::text ~ 'public');
