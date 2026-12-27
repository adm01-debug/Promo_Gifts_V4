CREATE OR REPLACE FUNCTION public.is_crm_stage(p_stage text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT p_stage = ANY (ARRAY[
    'new', 'qualified', 'proposal_sent', 'negotiation', 'won', 'lost'
  ]);
$function$
