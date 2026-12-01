CREATE OR REPLACE FUNCTION public.fn_quotes_block_delete_protected()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Limpeza de dados de teste/E2E e rls-audit rodam como service_role.
  IF auth.role() = 'service_role' THEN
    RETURN OLD;
  END IF;

  IF OLD.status IN ('approved', 'converted') THEN
    RAISE EXCEPTION 'Orçamento % está com status % e não pode ser excluído.',
      COALESCE(OLD.quote_number, OLD.id::text), OLD.status
      USING ERRCODE = '23514',
            HINT = 'Orçamentos aprovados ou convertidos são histórico. Use outro status ou crie um novo orçamento.';
  END IF;

  RETURN OLD;
END;
$function$
