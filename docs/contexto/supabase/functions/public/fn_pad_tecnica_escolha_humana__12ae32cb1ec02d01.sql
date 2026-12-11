CREATE OR REPLACE FUNCTION public.fn_pad_tecnica_escolha_humana()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_setting('app.tecnica_decisor', true) = 'on' THEN
    RETURN NEW;                                   -- veio da fn_padronizacao_decidir_tecnica
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.tecnica_codigo IS NOT DISTINCT FROM OLD.tecnica_codigo THEN
    RETURN NEW;
  END IF;
  IF NEW.tecnica_codigo IS NULL THEN
    NEW.tecnica_origem := NULL;
    NEW.tecnica_decidida_em := NULL;
    RETURN NEW;
  END IF;
  IF NEW.tecnica_origem IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.tecnica_origem IS NOT DISTINCT FROM OLD.tecnica_origem) THEN
    NEW.tecnica_origem := 'humano';
  END IF;
  NEW.tecnica_decidida_em := now();
  RETURN NEW;
END;
$function$
