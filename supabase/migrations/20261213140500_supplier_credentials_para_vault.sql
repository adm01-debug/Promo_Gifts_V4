-- ============================================================
-- Credenciais de fornecedores fora do Vault (anexo A linha 31)
-- ============================================================
-- CAUSA: public.suppliers.api_credentials guardava, em texto puro, senha e
--   token de integracao dos fornecedores. A migration
--   20261107180000_security_fix_suppliers_authenticated_credential_leak_v2.sql
--   fechou a LEITURA (REVOKE SELECT da coluna para anon/authenticated), mas o
--   valor continuou em texto puro na tabela e qualquer UPDATE/INSERT de
--   authenticated ainda podia gravar um segredo novo ali (sem SELECT, sem
--   leitura, mas o dado fica exposto a backup/dump/log de auditoria).
--
--   Medido em producao (2026-12-13, doufsxqlfjyuvxuezpln):
--     suppliers total = 5, com credencial preenchida = 3
--     XBZ Brindes -> auth_method, client_code, sync_config, clientes_rate_limit
--     So Marcas   -> password (8 chars), username, token_base64 (48 chars),
--                    default_state
--   Nenhum consumidor de codigo le api_credentials: o app usa
--   v_suppliers_public (sem a coluna) e as integracoes leem do Vault
--   (sm_session_cookie, jina_api_key, CF_API_TOKEN...). Nenhuma funcao SQL e
--   nenhuma view usam a coluna (medido em pg_proc e
--   information_schema.view_column_usage).
--
-- FIX:
--   1) copia o JSON de cada fornecedor para vault.secrets como
--      supplier_credentials_<slug>_<id8> (criptografado em repouso);
--   2) troca o valor da coluna por {"vault_ref": "<nome do segredo>",
--      "migrated_at": "<timestamp>"} -- referencia, nunca o segredo;
--   3) trigger BEFORE INSERT/UPDATE em suppliers recusa chave com cara de
--      segredo em api_credentials (guarda contra reincidencia);
--   4) leitura legitima continua por public.get_vault_secret(nome) / edges com
--      service_role. Nao foi criada RPC nova: o caminho ja existe.
--
-- Rollback: supabase/rollbacks/20261213140500_rollback.sql (devolve o JSON de
--   api_credentials a partir do Vault e remove os segredos criados).
-- ============================================================

DO $$
DECLARE
  s          record;
  v_slug     text;
  v_ref      text;
  v_id       uuid;
  v_migrados int := 0;
BEGIN
  FOR s IN
    SELECT id, name, api_credentials
      FROM public.suppliers
     WHERE api_credentials IS NOT NULL
       AND api_credentials <> '{}'::jsonb
       AND NOT (api_credentials ? 'vault_ref')
     ORDER BY name
  LOOP
    v_slug := nullif(
      regexp_replace(lower(s.name), '[^a-z0-9]+', '_', 'g'),
      '');
    v_slug := coalesce(v_slug, 'supplier');
    v_ref  := 'supplier_credentials_' || left(v_slug, 24) || '_'
              || left(replace(s.id::text, '-', ''), 8);

    SELECT id INTO v_id FROM vault.secrets WHERE name = v_ref LIMIT 1;

    IF v_id IS NULL THEN
      PERFORM vault.create_secret(
        s.api_credentials::text,
        v_ref,
        'Credenciais do fornecedor ' || s.name ||
        ' (migrado de public.suppliers.api_credentials em 2026-12-13)'
      );
    ELSE
      PERFORM vault.update_secret(
        v_id, s.api_credentials::text, v_ref,
        'Credenciais do fornecedor ' || s.name ||
        ' (migrado de public.suppliers.api_credentials em 2026-12-13)'
      );
    END IF;

    UPDATE public.suppliers
       SET api_credentials = jsonb_build_object(
             'vault_ref',  v_ref,
             'migrated_at', to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
           )
     WHERE id = s.id;

    v_migrados := v_migrados + 1;
  END LOOP;

  RAISE NOTICE 'supplier_credentials_para_vault: % fornecedor(es) migrado(s) para o Vault', v_migrados;
END $$;

-- ------------------------------------------------------------
-- Guarda contra reincidencia: segredo em texto puro nao entra mais.
-- Chaves aceitas: metadados nao sensiveis (auth_method, username,
-- client_code, default_state, sync_config...) e a referencia ao Vault.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.suppliers_api_credentials_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.api_credentials IS NULL OR NEW.api_credentials = '{}'::jsonb THEN
    RETURN NEW;
  END IF;

  -- Chave com cara de segredo em qualquer nivel do JSON.
  IF NEW.api_credentials::text ~*
     '"(password|passwd|senha|token|token_base64|access_token|refresh_token|auth_token|api_token|api_key|apikey|secret|client_secret|session_cookie|cookie|secret_value|credential|credentials)"\s*:'
  THEN
    RAISE EXCEPTION
      'suppliers.api_credentials nao pode guardar segredo em texto puro (chave proibida no JSON)'
      USING ERRCODE = '23514',
            HINT = 'Grave o valor no Vault com public.vault_set_secret(nome, valor, descricao) e deixe api_credentials = {"vault_ref": "<nome>"}.';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS suppliers_api_credentials_guard_trg ON public.suppliers;
CREATE TRIGGER suppliers_api_credentials_guard_trg
  BEFORE INSERT OR UPDATE OF api_credentials ON public.suppliers
  FOR EACH ROW
  EXECUTE FUNCTION public.suppliers_api_credentials_guard();

COMMENT ON FUNCTION public.suppliers_api_credentials_guard() IS
  'Bloqueia segredo em texto puro em suppliers.api_credentials; o valor vive no Vault e a coluna guarda apenas {"vault_ref": ...}.';

-- Pos-condicao: nenhum segredo em texto puro restou.
DO $$
DECLARE
  v_pendentes int;
BEGIN
  SELECT count(*) INTO v_pendentes
    FROM public.suppliers
   WHERE api_credentials IS NOT NULL
     AND api_credentials <> '{}'::jsonb
     AND NOT (api_credentials ? 'vault_ref');
  IF v_pendentes > 0 THEN
    RAISE EXCEPTION 'supplier_credentials_para_vault: % fornecedor(es) ainda com api_credentials literal', v_pendentes;
  END IF;
END $$;
