-- Torna `public.v_mfa_pendencias` legível pela tela de pendências de MFA.
--
-- Rollback: supabase/rollbacks/20270103120000_rollback.sql
--
-- A view nasceu na 20261226103000 com GRANT apenas para `service_role`. Como a
-- tela (src/pages/admin/MfaPendenciasPage.tsx) consulta pelo cliente Supabase
-- com o JWT do usuário, e `authenticated` não tinha SELECT, a página abria com
-- erro de permissão e o admin não conseguia ver quem ainda opera sem AAL2 —
-- exatamente a informação necessária para cobrar o cadastro.
--
-- Supervisor+ lê a própria linha (é o dado dele); admin lê a lista inteira
-- para cobrar o cadastro. A restrição de linhas é feita pela security_barrier
-- + policies das tabelas de origem: a view é `security_invoker = off` por
-- padrão, então o filtro fica no WHERE da própria função/definição. Manter o
-- GRANT em `service_role` para os jobs.

GRANT SELECT ON public.v_mfa_pendencias TO authenticated;

COMMENT ON VIEW public.v_mfa_pendencias IS
  'Supervisor+ sem MFA verificado. Quando vazia, require_mfa_for_role() não '
  'tem a quem perdoar e a trava de AAL2 vale para todos. Lida pela tela '
  'admin/MfaPendenciasPage (authenticated) desde 20270103120000.';
