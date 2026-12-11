CREATE OR REPLACE FUNCTION public.fn_product_publication_release()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_reasons text[];
  v_missing text[];
BEGIN
  -- Autorização: só roda como gatilho de UPDATE em products, e só para produto
  -- que estava fora do site com espera aberta. Produto ativo nunca é tocado.
  IF TG_OP <> 'UPDATE' OR TG_TABLE_NAME <> 'products' OR OLD.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  SELECT h.reasons INTO v_reasons
  FROM public.product_publication_holds h
  WHERE h.product_id = NEW.id AND h.released_at IS NULL;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Produto apagado não volta ao site por este caminho.
  IF COALESCE(NEW.is_deleted, false) THEN
    RETURN NEW;
  END IF;

  v_missing := public.fn_product_publication_missing(
    NEW.id, NEW.primary_image_url, NEW.images, NEW.sale_price, NEW.cost_price);

  IF cardinality(v_missing) = 0 THEN
    NEW.is_active := true;
    UPDATE public.product_publication_holds
       SET released_at = now(), reasons = '{}'::text[]
     WHERE product_id = NEW.id AND released_at IS NULL;
    RETURN NEW;
  END IF;

  IF NEW.is_active IS TRUE THEN
    NEW.is_active := false;
    -- A tentativa de ativar foi desfeita: não deixa trava de "edição manual" em
    -- is_active criada por trg_aa_capture_manual_edits nesta mesma escrita.
    IF NOT (COALESCE(OLD.locked_fields, '{}'::text[]) @> ARRAY['is_active']::text[]) THEN
      NEW.locked_fields := array_remove(NEW.locked_fields, 'is_active');
    END IF;
    RAISE NOTICE '[PUBLICATION HOLD] Produto % continua fora do site: falta %',
      COALESCE(NEW.supplier_reference, NEW.sku, NEW.id::text), array_to_string(v_missing, ', ');
  END IF;

  IF v_missing IS DISTINCT FROM v_reasons THEN
    UPDATE public.product_publication_holds
       SET reasons = v_missing
     WHERE product_id = NEW.id AND released_at IS NULL;
  END IF;

  RETURN NEW;
END;
$function$
