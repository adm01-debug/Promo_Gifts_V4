-- Rollback: supabase/rollbacks/20261211100400_rollback.sql
-- Bloco 3.1 item 5 (Medallion v3.3): login_attempts, SELECT sem filtro (300 chamadas, média
-- 20,7 s, 70 mil linhas; pg_stat_statements de produção, 13/12).
--
-- Causa: a policy "Devs can view login attempts" é can_view_audit_logs((SELECT auth.uid())).
-- O (SELECT auth.uid()) virou InitPlan, mas a chamada da função continua no filtro e é
-- reavaliada LINHA A LINHA (can_view_audit_logs -> is_dev -> has_role: uma consulta a
-- user_roles por linha). Para quem NÃO é dev (resposta vazia), o Postgres varre a tabela
-- inteira chamando a função em cada linha. Cópia local, papel authenticated sem papel dev:
-- 50.450 linhas removidas pelo filtro, 151.769 buffers, 5.154 ms (produção, 70 mil linhas: ~20 s).
--
-- Correção: a mesma condição embrulhada em (SELECT ...) vira um único InitPlan avaliado uma vez.
-- Semântica idêntica (mesma função, mesmo argumento, mesmo papel; quem é dev continua vendo
-- tudo, quem não é continua sem ver nada). Medido na cópia: não-dev 5.154 ms -> 13 ms
-- (buffers 153.411 -> 1.898); dev 1.000 linhas em 0,9 ms (antes 90 ms, mesma contagem).
-- Só ALTER POLICY da policy existente; nenhuma outra policy, grant ou dado é tocado.
ALTER POLICY "Devs can view login attempts" ON public.login_attempts
  USING ((SELECT public.can_view_audit_logs((SELECT auth.uid()))));
