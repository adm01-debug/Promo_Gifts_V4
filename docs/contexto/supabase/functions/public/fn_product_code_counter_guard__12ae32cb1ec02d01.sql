CREATE OR REPLACE FUNCTION public.fn_product_code_counter_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_max integer;
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'contador de códigos não se apaga: % recusado', TG_OP USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.family_code IS DISTINCT FROM OLD.family_code THEN
      RAISE EXCEPTION 'contador de códigos: a sigla não muda' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.last_seq < OLD.last_seq THEN
      RAISE EXCEPTION 'contador da sigla % não anda para trás (% -> %)', OLD.family_code, OLD.last_seq, NEW.last_seq
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  -- Depois da gravação (AFTER): o contador não pode ficar abaixo do maior número já no livro.
  IF TG_WHEN = 'AFTER' THEN
    SELECT COALESCE(max(seq), 0) INTO v_max
      FROM public.product_code_registry WHERE family_code = NEW.family_code AND kind = 'produto';
    IF NEW.last_seq < v_max THEN
      RAISE EXCEPTION 'contador da sigla % (%) está atrás do livro (%): recusado', NEW.family_code, NEW.last_seq, v_max
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
