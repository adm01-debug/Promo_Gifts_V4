CREATE OR REPLACE FUNCTION public.fn_quotes_block_champions_owned_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.status IS NULL OR NEW.status NOT IN ('approved', 'rejected', 'converted') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  -- GUARD: única porta liberada = public.fn_apply_crm_callback (retorno do
  -- Promo Champions). Ela liga a flag local e roda como dono; um usuário logado
  -- (current_user = authenticated/anon) nunca passa, mesmo com a flag.
  IF pg_catalog.current_setting('promo.quote_status_from_champions', true) = 'on'
     AND current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Aprovação, recusa e pedido ficam no Promo Champions: o Gifts não grava o status % (orçamento %)',
    NEW.status, COALESCE(NEW.quote_number, NEW.id::text)
    USING ERRCODE = '42501',
          HINT = 'O status oficial chega pelo retorno do Champions (receive-crm-callback -> fn_apply_crm_callback).';
END;
$function$
