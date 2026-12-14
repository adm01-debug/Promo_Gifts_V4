CREATE OR REPLACE FUNCTION public.fn_generated_mockups_ensure_job()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_job_id      uuid;
  v_technique   uuid;
  v_cor         jsonb;
  v_area        jsonb;
BEGIN
  IF NEW.job_id IS NOT NULL OR NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  BEGIN
    -- `generated_mockups.technique_id` as vezes carrega um id de tabela de
    -- preco (ver comentario em mockupGenerationService.ts); o job tem FK para
    -- personalization_techniques, entao so aproveita o id se ele existir la.
    SELECT pt.id INTO v_technique
    FROM public.personalization_techniques pt
    WHERE pt.id = NEW.technique_id;

    v_cor := jsonb_build_array(
      jsonb_strip_nulls(jsonb_build_object(
        'name', NULLIF(NEW.product_color_name, ''),
        'hex',  NULLIF(NEW.product_color_hex, '')
      ))
    );

    v_area := jsonb_build_array(
      COALESCE(
        NULLIF(NEW.area_config, '{}'::jsonb),
        jsonb_strip_nulls(jsonb_build_object('name', NULLIF(NEW.area_name, '')))
      )
    );

    INSERT INTO public.mockup_generation_jobs (
      user_id, product_id, product_name, product_sku,
      technique_id, technique_name,
      logo_url, product_colors, colors_count,
      areas_config, art_colors_count,
      ai_model, status, total_mockups
    ) VALUES (
      NEW.user_id,
      NEW.product_id,
      COALESCE(NULLIF(NEW.product_name, ''), 'Produto sem nome'),
      NULLIF(NEW.product_sku, ''),
      v_technique,
      COALESCE(NULLIF(NEW.technique_name, ''), 'Tecnica nao informada'),
      COALESCE(NEW.logo_url, ''),
      v_cor,
      1,
      v_area,
      1,
      CASE WHEN NEW.ai_model_used = 'standard' THEN 'standard' ELSE 'pro' END,
      'pending',
      1
    )
    RETURNING id INTO v_job_id;

    NEW.job_id := v_job_id;
  EXCEPTION WHEN OTHERS THEN
    -- Medicao nunca pode derrubar a geracao do mockup.
    RAISE WARNING 'fn_generated_mockups_ensure_job: job nao criado para o mockup de % (%): %',
      NEW.user_id, COALESCE(NEW.product_sku, '-'), SQLERRM;
  END;

  RETURN NEW;
END;
$function$
