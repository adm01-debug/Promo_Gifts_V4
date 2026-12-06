CREATE OR REPLACE FUNCTION public.fn_pkc_auto_inherit_material()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_new_material UUID;
  v_new_secondary UUID;
  v_old_default_material UUID;
  v_dic_material UUID;
  v_dic_secondary UUID;
  v_supplier UUID;
BEGIN
  -- 1) Texto do fornecedor pelo dicionario (novo). Vale no INSERT e quando o
  --    texto muda, mas so se ninguem escolheu o material a mao nesta operacao.
  IF COALESCE(trim(NEW.material), '') <> ''
     AND (TG_OP = 'INSERT' OR NEW.material IS DISTINCT FROM OLD.material)
     AND (TG_OP = 'INSERT' OR NEW.material_type_id IS NOT DISTINCT FROM OLD.material_type_id)
  THEN
    SELECT p.supplier_id INTO v_supplier FROM products p WHERE p.id = NEW.kit_product_id;
    SELECT r.material_type_id, r.secondary_material_type_id
      INTO v_dic_material, v_dic_secondary
      FROM fn_kit_material_resolve(NEW.material, v_supplier) r;
    IF v_dic_material IS NOT NULL THEN
      IF TG_OP = 'INSERT' AND NEW.material_type_id IS NOT NULL THEN
        NULL; -- material informado explicitamente no INSERT: respeita
      ELSE
        -- Peca de dois materiais: se o material atual (ou o padrao do tipo) e uma
        -- das partes, ele continua principal (ex.: faca "Madeira/Inox" = Aco Inox
        -- + Madeira), e a outra parte vira secundaria.
        SELECT COALESCE(NEW.material_type_id, k.default_material_type_id) INTO v_new_material
          FROM (SELECT 1) x LEFT JOIN kit_component_types k ON k.code = NEW.component_type_code;
        IF v_dic_secondary IS NOT NULL AND v_dic_secondary = v_new_material THEN
          v_dic_secondary := v_dic_material;
          v_dic_material := v_new_material;
        END IF;
        NEW.material_type_id := v_dic_material;
        NEW.secondary_material_type_id := COALESCE(v_dic_secondary, NEW.secondary_material_type_id);
        RETURN NEW;
      END IF;
    END IF;
  END IF;

  -- 2) Comportamento anterior: padrao do tipo de peca.
  IF NEW.component_type_code IS NOT NULL THEN
    SELECT default_material_type_id, secondary_material_type_id
      INTO v_new_material, v_new_secondary
      FROM kit_component_types
     WHERE code = NEW.component_type_code;

    IF NEW.material_type_id IS NULL THEN
      NEW.material_type_id := v_new_material;
      IF NEW.secondary_material_type_id IS NULL THEN
        NEW.secondary_material_type_id := v_new_secondary;
      END IF;
    ELSIF TG_OP = 'UPDATE'
      AND OLD.component_type_code IS DISTINCT FROM NEW.component_type_code
    THEN
      SELECT default_material_type_id INTO v_old_default_material
        FROM kit_component_types WHERE code = OLD.component_type_code;
      IF NEW.material_type_id = v_old_default_material THEN
        NEW.material_type_id := v_new_material;
        IF NEW.secondary_material_type_id IS NULL OR NEW.secondary_material_type_id = v_old_default_material THEN
          NEW.secondary_material_type_id := v_new_secondary;
        END IF;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
