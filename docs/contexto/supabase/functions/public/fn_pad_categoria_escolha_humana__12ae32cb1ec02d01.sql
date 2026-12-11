CREATE OR REPLACE FUNCTION public.fn_pad_categoria_escolha_humana()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_setting('app.categoria_decisor', true) = 'on' THEN
    RETURN NEW;                                   -- veio da fn_padronizacao_decidir_categoria
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.categoria_id IS NOT DISTINCT FROM OLD.categoria_id THEN
    RETURN NEW;
  END IF;
  IF NEW.categoria_id IS NULL THEN                -- limpar = devolver a decisao para a regra
    NEW.categoria_origem := NULL;
    NEW.categoria_decidida_em := NULL;
    RETURN NEW;
  END IF;
  IF NEW.categoria_origem IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.categoria_origem IS NOT DISTINCT FROM OLD.categoria_origem) THEN
    NEW.categoria_origem := 'humano';
  END IF;
  NEW.categoria_decidida_em := now();
  RETURN NEW;
END;
$function$
