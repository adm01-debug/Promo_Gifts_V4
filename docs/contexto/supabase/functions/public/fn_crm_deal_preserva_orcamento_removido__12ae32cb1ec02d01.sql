CREATE OR REPLACE FUNCTION public.fn_crm_deal_preserva_orcamento_removido()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  NEW.source := 'manual';
  -- Sem orcamento a etapa nao pode continuar dizendo que veio de um ('quote'),
  -- senao o negocio fica com dono de etapa fantasma.
  NEW.stage_source := 'manual';
  NEW.quote_deleted_at := coalesce(NEW.quote_deleted_at, now());
  NEW.quote_number := coalesce(NEW.quote_number, OLD.quote_number);
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$
