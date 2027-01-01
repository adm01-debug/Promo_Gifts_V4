-- Migration: 20270104152000_prata_leitura_so_supervisor
-- Rollback: supabase/rollbacks/20270104152000_rollback.sql
--
-- A preparacao do catalogo (public.produtos_padronizacao e public.produtos_padronizacao_variantes) tem
-- colunas de custo (cost_price, cost_price_1..5, your_price, list_price, suggested_price, price_tiers)
-- e GRANT SELECT, MAINTAIN para authenticated. A unica barreira de custo nessas tabelas e a policy de
-- leitura. A 20270102120000 reescreveu as duas para is_admin_or_above e foi aplicada em producao em
-- 31/12, depois da 20270102151000 (aplicada em 30/12), que e a regra certa: supervisor ou acima.
-- Producao ficou com administrador no lugar de supervisor. Esta migration devolve o predicado da
-- 20270102151000 (l. 135-140): is_supervisor_or_above. Nao muda dado, nao mexe em privilegio de
-- tabela nem em GRANT de coluna. Reaplicavel.

DROP POLICY IF EXISTS pad_authenticated_read ON public.produtos_padronizacao;
CREATE POLICY pad_authenticated_read ON public.produtos_padronizacao FOR SELECT TO authenticated
  USING (public.is_supervisor_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS pad_var_authenticated_read ON public.produtos_padronizacao_variantes;
CREATE POLICY pad_var_authenticated_read ON public.produtos_padronizacao_variantes FOR SELECT TO authenticated
  USING (public.is_supervisor_or_above((SELECT auth.uid())));

DO $mig$
DECLARE
  v_ok int;
BEGIN
  SELECT count(*) INTO v_ok
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN ('produtos_padronizacao', 'produtos_padronizacao_variantes')
    AND policyname IN ('pad_authenticated_read', 'pad_var_authenticated_read')
    AND qual LIKE '%is_supervisor_or_above%';
  IF v_ok <> 2 THEN
    RAISE EXCEPTION 'pos-check: policies da prata nao ficaram com is_supervisor_or_above (achou %)', v_ok;
  END IF;
END
$mig$;
