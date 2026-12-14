CREATE OR REPLACE FUNCTION public.fn_product_code_registry_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
  v_last   integer;
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'livro de códigos é só-inclusão: % recusado', TG_OP USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - 'voided_at' - 'void_reason') IS DISTINCT FROM (to_jsonb(OLD) - 'voided_at' - 'void_reason') THEN
      RAISE EXCEPTION 'livro de códigos: só voided_at/void_reason podem mudar' USING ERRCODE = 'P0001';
    END IF;
    IF OLD.voided_at IS NOT NULL THEN
      RAISE EXCEPTION 'livro de códigos: código % já anulado, não muda mais', OLD.code USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  -- INSERT: só emite sigla aprovada e com número já reservado no contador.
  SELECT status INTO v_status FROM public.product_families WHERE code = NEW.family_code;
  IF v_status IS DISTINCT FROM 'aprovada' THEN
    RAISE EXCEPTION 'sigla % não está aprovada (status %): não emite', NEW.family_code, COALESCE(v_status, 'inexistente')
      USING ERRCODE = 'P0001';
  END IF;
  IF NEW.kind = 'produto' THEN
    SELECT last_seq INTO v_last FROM public.product_code_counters WHERE family_code = NEW.family_code;
    IF v_last IS NULL OR NEW.seq > v_last THEN
      RAISE EXCEPTION 'número % da sigla % não foi reservado no contador (último: %)', NEW.seq, NEW.family_code, COALESCE(v_last, 0)
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
