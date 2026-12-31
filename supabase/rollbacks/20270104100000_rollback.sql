-- Rollback da 20270104100000: volta a regra da 20270102151000 (supervisor ou acima).
-- Atualize .security/policies-baseline.json junto, senao o Gate 1.13 acusa diferenca.
ALTER POLICY pad_authenticated_read ON public.produtos_padronizacao
  USING (public.is_supervisor_or_above((SELECT auth.uid())));
ALTER POLICY pad_var_authenticated_read ON public.produtos_padronizacao_variantes
  USING (public.is_supervisor_or_above((SELECT auth.uid())));
