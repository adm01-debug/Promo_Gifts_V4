-- Rollback de 20261202040000_drop_mal_public_select_active
-- Recria a policy exatamente como estava em producao em 2026-12-02
-- (pg_policies: cmd=SELECT, roles={anon}, qual="(is_active = true)").
-- Sem GRANT de SELECT para anon ela continua inerte; recriar nao reabre leitura
-- anonima por si so.

DROP POLICY IF EXISTS "mal_public_select_active" ON public.mockup_approval_links;
CREATE POLICY "mal_public_select_active" ON public.mockup_approval_links
  FOR SELECT
  TO anon
  USING (is_active = true);
