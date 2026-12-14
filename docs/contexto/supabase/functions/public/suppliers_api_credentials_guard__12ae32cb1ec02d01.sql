CREATE OR REPLACE FUNCTION public.suppliers_api_credentials_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$
