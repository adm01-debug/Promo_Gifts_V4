CREATE OR REPLACE FUNCTION public.fn_log_price_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'products' THEN
    -- Preço de venda: linha pública (catálogo). NUNCA leva custo no JSON.
    IF NEW.sale_price IS DISTINCT FROM OLD.sale_price THEN
      INSERT INTO public.price_history (
        variant_id, change_type, old_values, new_values, change_reason, changed_by, source
      )
      SELECT
        pv.id,
        'manual_adjustment',
        jsonb_build_object('price', OLD.sale_price, 'sale_price', OLD.sale_price),
        jsonb_build_object('price', NEW.sale_price, 'sale_price', NEW.sale_price),
        'Alteração em products.sale_price',
        auth.uid(),
        'trigger'
      FROM public.product_variants pv
      WHERE pv.product_id = NEW.id;
    END IF;

    -- Custo: linha separada, legível só por admin (policy do catálogo filtra
    -- change_type = 'manual_adjustment').
    IF NEW.cost_price IS DISTINCT FROM OLD.cost_price THEN
      INSERT INTO public.price_history (
        variant_id, change_type, old_values, new_values, change_reason, changed_by, source
      )
      SELECT
        pv.id,
        'cost_update',
        jsonb_build_object('cost', OLD.cost_price),
        jsonb_build_object('cost', NEW.cost_price),
        'Alteração em products.cost_price',
        auth.uid(),
        'trigger'
      FROM public.product_variants pv
      WHERE pv.product_id = NEW.id;
    END IF;

  ELSE
    -- Alteração direta na variante (ex.: stock/campos). Sem coluna de preço
    -- na própria linha, nada de preço muda aqui; mantém o retorno.
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$
