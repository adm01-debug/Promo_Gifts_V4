-- Migration: 20261207172000_grant_select_views_auditoria_gravacao
-- Libera leitura das três views de auditoria de gravação para usuários logados.
--
-- Rollback: supabase/rollbacks/20261207172000_rollback.sql
-- transaction: none
-- approved-by: adm01-debug
-- (o arquivo traz BEGIN/COMMIT proprios; sem este cabecalho o Apply usa
--  psql -1 e o Preflight bloqueia a transacao de topo. Atomicidade mantida.)
-- (REVOKE do mesmo SELECT; nenhum dado é tocado, nenhuma política é alterada.)
--
-- Causa: as views já existem e já agregam, mas estão sem GRANT para
-- `authenticated` — hoje só `service_role` lê. Medido em produção
-- (doufsxqlfjyuvxuezpln, 2026-12-07):
--
--   view                          authenticated SELECT   anon SELECT   linhas
--   v_gravacao_cobertura          false                  false         92
--   v_audit_cobertura_tecnicas    false                  false         17
--   v_audit_paradoxos_gravacao    false                  false         4390
--
-- Sem este GRANT o painel de cobertura de gravação
-- (src/components/engraving/EngravingCoveragePanel.tsx) recebe
-- "permission denied for view" para todo usuário logado, e os 4.390 defeitos
-- de configuração continuam invisíveis — todos do código P2, "produto ativo
-- sem técnica configurada", um por produto.
--
-- Por que é seguro: as três views são `security_invoker = true` e todas as
-- cinco tabelas-base têm RLS habilitada (products, print_area_techniques,
-- tabela_preco_gravacao_oficial, tabela_preco_gravacao_oficial_faixa,
-- tecnicas_gravacao). O GRANT permite executar a consulta; quais linhas cada
-- pessoa vê continua decidido pelas políticas já existentes nas bases. Nada é
-- liberado para `anon`.

BEGIN;

GRANT SELECT ON public.v_gravacao_cobertura TO authenticated;
GRANT SELECT ON public.v_audit_cobertura_tecnicas TO authenticated;
GRANT SELECT ON public.v_audit_paradoxos_gravacao TO authenticated;

COMMIT;
