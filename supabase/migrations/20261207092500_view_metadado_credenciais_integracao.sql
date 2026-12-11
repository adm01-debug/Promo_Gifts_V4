-- Migration: 20261207092500_view_metadado_credenciais_integracao
-- Tela "Status da sincronizacao" volta a carregar: metadado de integration_credentials
-- por view, sem expor secret_value.
--
-- Rollback: supabase/rollbacks/20261207092500_rollback.sql
-- (DROP VIEW public.v_integration_credentials_metadata; nenhum dado e tocado.)
--
-- Causa (evidencia medida no banco de producao doufsxqlfjyuvxuezpln):
--   has_table_privilege('authenticated','public.integration_credentials','SELECT') = false
--   enquanto a tabela tem RLS habilitada e 4 politicas para `authenticated`, todas com
--   qual is_admin_or_above((SELECT auth.uid())). Politica sem GRANT de tabela nunca
--   dispara: o Postgres checa o privilegio de tabela ANTES da RLS. Efeito em producao:
--   src/pages/admin/AdminConexoesStatusPage.tsx:75-86 recebe erro de permissao na
--   segunda query, cai no setError e renderiza o alerta vermelho com zero cards.
--
-- Por que view e nao GRANT na tabela:
--   integration_credentials.secret_value e text e esta preenchido nas 21 linhas. Um
--   GRANT SELECT na tabela colocaria o segredo bruto ao alcance do PostgREST, ou seja
--   do navegador. Esta view expoe apenas metadado e nunca secret_value, notes ou
--   metadata (as duas ultimas podem carregar segredo em texto livre).
--
-- Guarda de linha: security_invoker = false (a view le a tabela com os direitos do
--   owner, por isso o chamador nao precisa de GRANT na tabela) somado a
--   WHERE public.is_admin_or_above(), que e exatamente o qual da politica
--   "Admins can view integration credentials". A funcao e SECURITY DEFINER, STABLE,
--   search_path fixo em public, e sem JWT retorna false (verificado), portanto a view
--   devolve 0 linhas. Falha fechada: nenhum acesso novo alem do que a politica ja previa.
--   security_barrier = true impede que um filtro vazado do cliente seja avaliado antes
--   da guarda.

CREATE OR REPLACE VIEW public.v_integration_credentials_metadata
WITH (security_invoker = false, security_barrier = true) AS
SELECT
  ic.id,
  ic.secret_name,
  ic.provider,
  ic.credential_type,
  ic.description,
  ic.length,
  ic.masked_suffix,
  ic.is_active,
  ic.expires_at,
  ic.created_at,
  ic.updated_at
FROM public.integration_credentials ic
WHERE public.is_admin_or_above();

COMMENT ON VIEW public.v_integration_credentials_metadata IS
  'Metadado de integration_credentials para supervisor+ (nunca secret_value). Guarda de linha: public.is_admin_or_above(), o mesmo qual da politica "Admins can view integration credentials".';

REVOKE ALL ON public.v_integration_credentials_metadata FROM PUBLIC;
REVOKE ALL ON public.v_integration_credentials_metadata FROM anon;
GRANT SELECT ON public.v_integration_credentials_metadata TO authenticated;

-- Post-check: falha a migration se a view nascer insegura ou ilegivel.
DO $$
DECLARE
  v_oid      oid := 'public.v_integration_credentials_metadata'::regclass;
  v_invoker  text;
  v_def      text;
  v_cols     text[];
  v_count    bigint;
BEGIN
  SELECT o.option_value INTO v_invoker
  FROM pg_class c
  CROSS JOIN pg_options_to_table(c.reloptions) AS o(option_name, option_value)
  WHERE c.oid = v_oid AND o.option_name = 'security_invoker';

  IF coalesce(v_invoker, 'false') <> 'false' THEN
    RAISE EXCEPTION 'post-check: security_invoker deveria ser false, esta %', v_invoker;
  END IF;

  SELECT array_agg(attname ORDER BY attnum) INTO v_cols
  FROM pg_attribute
  WHERE attrelid = v_oid AND attnum > 0 AND NOT attisdropped;

  IF v_cols && ARRAY['secret_value', 'notes', 'metadata'] THEN
    RAISE EXCEPTION 'post-check: a view expoe coluna proibida. Colunas: %', v_cols;
  END IF;

  v_def := pg_get_viewdef(v_oid, true);
  IF position('is_admin_or_above' IN v_def) = 0 THEN
    RAISE EXCEPTION 'post-check: a view perdeu a guarda is_admin_or_above()';
  END IF;

  IF NOT has_table_privilege('authenticated', v_oid, 'SELECT') THEN
    RAISE EXCEPTION 'post-check: authenticated sem SELECT na view';
  END IF;

  IF has_table_privilege('anon', v_oid, 'SELECT') THEN
    RAISE EXCEPTION 'post-check: anon NAO deveria ter SELECT na view';
  END IF;

  BEGIN
    SET LOCAL ROLE authenticated;
    SELECT count(*) INTO v_count FROM public.v_integration_credentials_metadata;
    RESET ROLE;
  EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    RAISE EXCEPTION 'post-check: authenticated nao consegue ler a view: % (%)', SQLERRM, SQLSTATE;
  END;

  RAISE NOTICE 'post-check ok: view com % colunas, authenticated le (% linhas sem JWT, falha fechada)',
    array_length(v_cols, 1), v_count;
END $$;
