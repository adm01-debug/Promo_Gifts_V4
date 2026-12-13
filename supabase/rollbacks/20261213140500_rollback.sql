-- Rollback de 20261213140500_supplier_credentials_para_vault.sql
-- Devolve o JSON original para public.suppliers.api_credentials (lendo o valor
-- do Vault, entao nenhum segredo se perde), remove a guarda e os segredos
-- criados por esta migration.

-- A guarda sai ANTES da restauracao: ela recusa justamente o texto puro
-- que o rollback precisa gravar de volta.
DROP TRIGGER IF EXISTS suppliers_api_credentials_guard_trg ON public.suppliers;
DROP FUNCTION IF EXISTS public.suppliers_api_credentials_guard();


DO $$
DECLARE
  s        record;
  v_ref    text;
  v_valor  text;
  v_volta  int := 0;
BEGIN
  FOR s IN
    SELECT id, api_credentials->>'vault_ref' AS vault_ref
      FROM public.suppliers
     WHERE api_credentials ? 'vault_ref'
  LOOP
    v_ref := s.vault_ref;
    SELECT decrypted_secret INTO v_valor
      FROM vault.decrypted_secrets
     WHERE name = v_ref
     LIMIT 1;

    IF v_valor IS NOT NULL THEN
      UPDATE public.suppliers
         SET api_credentials = v_valor::jsonb
       WHERE id = s.id;
      v_volta := v_volta + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'rollback supplier_credentials_para_vault: % fornecedor(es) restaurado(s)', v_volta;
END $$;

DO $$
DECLARE
  v_id uuid;
BEGIN
  FOR v_id IN
    SELECT id FROM vault.secrets WHERE name LIKE 'supplier_credentials_%'
  LOOP
    DELETE FROM vault.secrets WHERE id = v_id;
  END LOOP;
END $$;
