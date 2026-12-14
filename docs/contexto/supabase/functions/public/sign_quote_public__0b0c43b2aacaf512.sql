CREATE OR REPLACE FUNCTION public.sign_quote_public(_token text, _signer_name text, _signer_document text, _signature_hash text, _user_agent text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Validação de entrada: assinatura sem nome/documento não tem valor probatório
  -- (MP 2.200-2/2001) e não pode gravar estado parcial.
  IF _signer_name IS NULL OR pg_catalog.btrim(_signer_name) = '' THEN
    RAISE EXCEPTION 'signer_name obrigatorio' USING ERRCODE = '22023';
  END IF;
  IF _signer_document IS NULL OR pg_catalog.length(pg_catalog.regexp_replace(_signer_document, '\D', '', 'g')) < 11 THEN
    RAISE EXCEPTION 'signer_document invalido' USING ERRCODE = '22023';
  END IF;
  IF _signature_hash IS NULL OR pg_catalog.length(_signature_hash) < 32 THEN
    RAISE EXCEPTION 'signature_hash invalido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.quote_approval_tokens
     SET signer_name      = pg_catalog.btrim(_signer_name),
         signer_document  = pg_catalog.regexp_replace(_signer_document, '\D', '', 'g'),
         signature_hash   = _signature_hash,
         signer_user_agent = _user_agent,
         signed_at        = pg_catalog.now(),
         updated_at       = pg_catalog.now()
   WHERE token = _token
     AND status = 'active'
     AND (expires_at IS NULL OR expires_at > pg_catalog.now())
     -- GUARD: assinatura é imutável. Sem o filtro, reenviar o formulário
     -- sobrescreveria a prova já registrada.
     AND signed_at IS NULL;

  RETURN FOUND;
END;
$function$
