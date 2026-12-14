CREATE OR REPLACE FUNCTION public.fn_f23_prata_valida_e_reabre()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_reabre boolean := false;
  v_valida boolean := false;
BEGIN
  -- Gravação feita só para registrar a validação: nada mais mudou, então o carimbo de hora não anda.
  IF COALESCE(current_setting('app.f23_validando', true), '') = 'on' THEN
    NEW.updated_at := OLD.updated_at;
    RETURN NEW;
  END IF;

  -- Reabertura: Prata promovida cujo conteúdo que o Ouro consome mudou. A promoção em si passa com
  -- OLD.status = 'standardized' e nunca cai aqui.
  IF OLD.status = 'promoted' AND NEW.status = 'promoted'
     AND COALESCE(current_setting('app.f23_nao_reabrir', true), '') <> 'on'
     AND (
       -- campos que fn_promote_padronizacao copia da Prata para products (estoque fica de fora de propósito)
       (OLD.name, OLD.description, OLD.short_description, OLD.cost_price, OLD.suggested_price, OLD.min_quantity,
        OLD.primary_image_url, OLD.images, OLD.ncm_code, OLD.weight_g, OLD.height_cm, OLD.width_cm, OLD.length_cm,
        OLD.circumference_cm, OLD.diameter_cm, OLD.dimensions_display, OLD.box_length_cm, OLD.box_width_cm,
        OLD.box_height_cm, OLD.box_weight_kg, OLD.box_volume_cm3, OLD.box_quantity, OLD.box_inner_quantity,
        OLD.brand, OLD.packing_type, OLD.repacking_type, OLD.capacities, OLD.capacity_ml, OLD.ipi_rate,
        OLD.engraving_type, OLD.colors, OLD.combined_sizes, OLD.box_image, OLD.is_textil)
       IS DISTINCT FROM
       (NEW.name, NEW.description, NEW.short_description, NEW.cost_price, NEW.suggested_price, NEW.min_quantity,
        NEW.primary_image_url, NEW.images, NEW.ncm_code, NEW.weight_g, NEW.height_cm, NEW.width_cm, NEW.length_cm,
        NEW.circumference_cm, NEW.diameter_cm, NEW.dimensions_display, NEW.box_length_cm, NEW.box_width_cm,
        NEW.box_height_cm, NEW.box_weight_kg, NEW.box_volume_cm3, NEW.box_quantity, NEW.box_inner_quantity,
        NEW.brand, NEW.packing_type, NEW.repacking_type, NEW.capacities, NEW.capacity_ml, NEW.ipi_rate,
        NEW.engraving_type, NEW.colors, NEW.combined_sizes, NEW.box_image, NEW.is_textil)
       -- decisões da Prata que a promoção copia (a origem/data da decisão não conta)
       OR (OLD.categoria_id, OLD.tecnica_codigo, OLD.material_type_ids)
          IS DISTINCT FROM (NEW.categoria_id, NEW.tecnica_codigo, NEW.material_type_ids)
     )
  THEN
    NEW.status := 'standardized';
    NEW.standardized_at := now();
    v_reabre := true;
  END IF;

  -- Validação (só registra): Prata promovida ou recém-reaberta, quando algo que ela mede mudou.
  IF v_reabre THEN
    v_valida := true;
  ELSIF NEW.status = 'promoted' THEN
    v_valida := OLD.status IS DISTINCT FROM 'promoted'
      OR (OLD.name, OLD.primary_image_url, OLD.images, OLD.cost_price, OLD.suggested_price, OLD.categoria_id, OLD.product_id)
         IS DISTINCT FROM
         (NEW.name, NEW.primary_image_url, NEW.images, NEW.cost_price, NEW.suggested_price, NEW.categoria_id, NEW.product_id);
  END IF;

  IF v_valida THEN
    BEGIN
      NEW.validation_errors := public.fn_f23_prata_faltas(NEW);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'F2.3: validação da Prata % falhou e foi ignorada: %', NEW.id, SQLERRM;
    END;
  END IF;

  RETURN NEW;
END
$function$
