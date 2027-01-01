-- Rollback de 20270104152000_prata_leitura_so_supervisor.sql
-- Volta as duas policies da prata para is_admin_or_above, escritas como estao no ar em producao
-- (20270102120000, aplicada em 31/12): USING ((SELECT public.is_admin_or_above((SELECT auth.uid() AS uid)))).
-- Nao devolve ao USING (true) da foto de 29/12: esse era o estado antes da 120000. Reaplicavel.
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS pad_authenticated_read ON public.produtos_padronizacao;
CREATE POLICY pad_authenticated_read ON public.produtos_padronizacao FOR SELECT TO authenticated
  USING ((SELECT public.is_admin_or_above((SELECT auth.uid() AS uid))));

DROP POLICY IF EXISTS pad_var_authenticated_read ON public.produtos_padronizacao_variantes;
CREATE POLICY pad_var_authenticated_read ON public.produtos_padronizacao_variantes FOR SELECT TO authenticated
  USING ((SELECT public.is_admin_or_above((SELECT auth.uid() AS uid))));

COMMIT;
