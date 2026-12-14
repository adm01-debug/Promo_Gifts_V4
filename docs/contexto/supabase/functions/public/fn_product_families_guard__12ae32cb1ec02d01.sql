CREATE OR REPLACE FUNCTION public.fn_product_families_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.code IS DISTINCT FROM OLD.code THEN
      RAISE EXCEPTION 'sigla % não pode ser renomeada: sigla nunca se reaproveita', OLD.code USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'product_families: TRUNCATE recusado' USING ERRCODE = 'P0001';
  END IF;

  IF OLD.status <> 'proposta' THEN
    RAISE EXCEPTION 'sigla % já foi % : só se desativa, nunca se apaga', OLD.code, OLD.status USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.product_code_registry WHERE family_code = OLD.code)
     OR EXISTS (SELECT 1 FROM public.product_code_counters WHERE family_code = OLD.code AND last_seq > 0) THEN
    RAISE EXCEPTION 'sigla % já tem código no livro: só se desativa, nunca se apaga', OLD.code USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END;
$function$
