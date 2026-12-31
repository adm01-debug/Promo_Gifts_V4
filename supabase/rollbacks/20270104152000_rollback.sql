-- Rollback de 20270104152000_prata_leitura_so_supervisor.sql
-- Devolve as policies da prata ao texto da 20270102120000 (is_admin_or_above), que e o que o replay
-- produz apos a 120000 e o que estava no ar antes desta migration. NAO devolve ao USING (true): esse
-- era o texto da foto de 29/12 (antes da 120000). Reaplicavel.
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS pad_authenticated_read ON public.produtos_padronizacao;
CREATE POLICY pad_authenticated_read ON public.produtos_padronizacao FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS pad_var_authenticated_read ON public.produtos_padronizacao_variantes;
CREATE POLICY pad_var_authenticated_read ON public.produtos_padronizacao_variantes FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));

COMMIT;
