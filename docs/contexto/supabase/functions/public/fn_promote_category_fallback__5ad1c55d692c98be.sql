CREATE OR REPLACE FUNCTION public.fn_promote_category_fallback(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; v_sub uuid;
BEGIN
  BEGIN
    SELECT c.category_id INTO v_id
    FROM public.classify_xbz_category(p_name) c
    ORDER BY CASE c.confidence WHEN 'alta' THEN 1 WHEN 'média' THEN 2 ELSE 3 END
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN v_id := NULL;
  END;
  IF v_id IS NULL THEN
    v_id := public.fn_classify_category_residual(p_name);
  END IF;
  -- GUARD (F4a): categoria desativada nao pode receber produto novo. Troca pelo ancestral ativo mais proximo que
  -- seja final (sem filha ativa); sem ele, sem categoria (o produto fica para revisao). ANTI-REGRESSAO: NAO REMOVER.
  IF v_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = v_id AND c.is_active AND c.deleted_at IS NULL) THEN
    WITH RECURSIVE up AS (
      SELECT k.id, k.parent_id, 1 AS n FROM public.categories k WHERE k.id = v_id
      UNION ALL
      SELECT k.id, k.parent_id, u.n + 1 FROM up u JOIN public.categories k ON k.id = u.parent_id WHERE u.n < 10
    )
    SELECT u.id INTO v_sub
      FROM up u JOIN public.categories c ON c.id = u.id AND c.is_active AND c.deleted_at IS NULL
     WHERE u.n > 1
       AND NOT EXISTS (SELECT 1 FROM public.categories f WHERE f.parent_id = u.id AND f.is_active AND f.deleted_at IS NULL)
     ORDER BY u.n LIMIT 1;
    v_id := v_sub;
  END IF;
  RETURN v_id;
END;
$function$
