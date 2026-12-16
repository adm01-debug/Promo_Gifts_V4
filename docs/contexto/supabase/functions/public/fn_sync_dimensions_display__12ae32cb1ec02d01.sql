CREATE OR REPLACE FUNCTION public.fn_sync_dimensions_display()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    v_curto text := NEW.dimensions_display;
BEGIN
    -- products.combined_sizes aceita 200 caracteres: guarda as pecas completas que cabem
    IF TG_TABLE_NAME = 'products' AND length(v_curto) > 200 THEN
        v_curto := regexp_replace(left(v_curto, 200), '\s*;[^;]*$', '');
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Se dimensions_display foi atualizado → espelhar em combined_sizes
        IF NEW.dimensions_display IS DISTINCT FROM OLD.dimensions_display THEN
            NEW.combined_sizes := v_curto;
        -- Se combined_sizes foi atualizado → espelhar em dimensions_display, menos quando ele ja e o
        -- proprio dimensions_display encurtado
        ELSIF NEW.combined_sizes IS DISTINCT FROM OLD.combined_sizes
          AND NEW.combined_sizes IS DISTINCT FROM v_curto THEN
            NEW.dimensions_display := NEW.combined_sizes;
        END IF;
    -- INSERT: garantir que ambos estejam alinhados
    ELSIF TG_OP = 'INSERT' THEN
        IF NEW.dimensions_display IS NOT NULL AND NEW.combined_sizes IS NULL THEN
            NEW.combined_sizes := v_curto;
        ELSIF NEW.combined_sizes IS NOT NULL AND NEW.dimensions_display IS NULL THEN
            NEW.dimensions_display := NEW.combined_sizes;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$
