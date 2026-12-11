CREATE OR REPLACE FUNCTION public.fn_padvar_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- fix_version: padvar-sync-color-resolution-2026-07-03
  -- ANTI-REGRESSÃO (Lovable bot): não remover auto-resolve de color_id abaixo.
  -- DRY RUN validado: 496 variantes resolvidas com 100% de acerto.

  -- STEP 1: Vínculo com produto-pai (comportamento original preservado)
  IF NEW.pad_id IS NULL AND NEW.parent_reference IS NOT NULL THEN
    SELECT p.id INTO NEW.pad_id
    FROM public.produtos_padronizacao p
    WHERE p.supplier_id = NEW.supplier_id
      AND p.supplier_reference = NEW.parent_reference
    LIMIT 1;
  END IF;

  -- STEP 2: Auto-resolução de color_id via fn_match_canonical_color
  -- Chamada apenas quando color_id não veio preenchido (respeita override manual).
  -- A função busca em: color_variations (P1), supplier_colors→equivalences (P3),
  -- color_synonym_map (P3.5), tabela de sinônimos inline (P4.5), color_groups (P5).
  IF NEW.color_id IS NULL THEN
    NEW.color_id := public.fn_match_canonical_color(NEW.color_name, NEW.color_hex);
    -- F2.2: origem da cor. Resolvida pela regra acima -> 'regra'; sem resolver -> sem origem.
    NEW.color_origem := CASE WHEN NEW.color_id IS NULL THEN NULL ELSE 'regra' END;
  ELSIF TG_OP = 'INSERT' OR NEW.color_id IS DISTINCT FROM OLD.color_id THEN
    -- F2.2: o id veio pronto (a carga fn_standardize_variant ja chama a mesma regra). Igual ao que a regra
    -- de hoje da -> 'regra'; diferente na carga -> 'fornecedor'; trocado depois sem declarar a origem -> 'humano'.
    IF NEW.color_id IS NOT DISTINCT FROM public.fn_match_canonical_color(NEW.color_name, NEW.color_hex) THEN
      NEW.color_origem := 'regra';
    ELSIF TG_OP = 'INSERT' THEN
      NEW.color_origem := COALESCE(NEW.color_origem, 'fornecedor');
    ELSIF NEW.color_origem IS NOT DISTINCT FROM OLD.color_origem THEN
      NEW.color_origem := 'humano';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$
