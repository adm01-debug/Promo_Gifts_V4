CREATE OR REPLACE FUNCTION public.fn_pad_material_escolha_humana()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_setting('app.material_decisor', true) = 'on' THEN
    RETURN NEW;                                   -- veio da fn_padronizacao_decidir_material
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.material_type_ids IS NOT DISTINCT FROM OLD.material_type_ids THEN
    RETURN NEW;
  END IF;
  IF NEW.material_type_ids IS NOT NULL AND cardinality(NEW.material_type_ids) = 0 THEN
    NEW.material_type_ids := NULL;                -- vazio = devolver a decisao para a regra
  END IF;
  IF NEW.material_type_ids IS NULL THEN
    NEW.material_origem := NULL;
    NEW.material_decidido_em := NULL;
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(NEW.material_type_ids) AS m(id)
              WHERE m.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.material_types t WHERE t.id = m.id)) THEN
    RAISE EXCEPTION 'material_type_ids tem id que nao existe em material_types' USING ERRCODE = '23503';
  END IF;
  IF NEW.material_origem IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.material_origem IS NOT DISTINCT FROM OLD.material_origem) THEN
    NEW.material_origem := 'humano';
  END IF;
  NEW.material_decidido_em := now();
  RETURN NEW;
END;
$function$
