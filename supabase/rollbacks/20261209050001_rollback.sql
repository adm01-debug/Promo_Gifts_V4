-- Rollback de 20261209050001_fn_dev_ops_connection_health.sql
-- Remove a RPC e devolve a policy de leitura aberta a qualquer usuário logado (estado anterior).
-- Atenção: o estado anterior expõe top_users (papéis de banco) a qualquer authenticated.

DROP FUNCTION IF EXISTS public.fn_dev_ops_connection_health(integer);

DROP POLICY IF EXISTS dcs_select_authenticated ON public.db_connection_snapshots;
CREATE POLICY dcs_select_authenticated ON public.db_connection_snapshots
  FOR SELECT TO authenticated
  USING (true);
