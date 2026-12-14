CREATE OR REPLACE FUNCTION public.fn_correct_promo_code(p_product_id uuid, p_new_family text, p_reason text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid    uuid := auth.uid();
  v_old    text;
  v_status text;
  v_seq    integer;
  v_new    text;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden: só administrador corrige código Promo' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RAISE EXCEPTION 'informe o motivo da correção' USING ERRCODE = '22023';
  END IF;

  SELECT promo_code INTO v_old FROM public.products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'produto % não encontrado', p_product_id USING ERRCODE = '22023';
  END IF;
  IF v_old IS NULL THEN
    RAISE EXCEPTION 'produto % ainda não tem código Promo: não há o que corrigir (emissão é outra função)', p_product_id
      USING ERRCODE = '22023';
  END IF;

  -- D5 (aprovada): "apareceu em orçamento" = orçamento, pedido ou revista publicada.
  IF EXISTS (SELECT 1 FROM public.quote_items WHERE product_id = p_product_id)
     OR EXISTS (SELECT 1 FROM public.order_items WHERE product_id = p_product_id)
     OR EXISTS (SELECT 1 FROM public.magazine_items mi
                  JOIN public.magazines m ON m.id = mi.magazine_id
                 WHERE mi.product_id = p_product_id AND m.status = 'published') THEN
    RAISE EXCEPTION 'produto % já apareceu em orçamento, pedido ou revista publicada: código não se corrige', p_product_id
      USING ERRCODE = 'P0001';
  END IF;
  -- O código da variante carrega o do produto; corrigir o produto com variante já codificada exige corrigir as variantes.
  IF EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = p_product_id AND promo_code IS NOT NULL) THEN
    RAISE EXCEPTION 'produto % tem variantes com código Promo: corrija pela rotina de variantes', p_product_id
      USING ERRCODE = 'P0001';
  END IF;

  SELECT status INTO v_status FROM public.product_families WHERE code = p_new_family FOR SHARE;
  IF v_status IS DISTINCT FROM 'aprovada' THEN
    RAISE EXCEPTION 'sigla % não está aprovada', p_new_family USING ERRCODE = '22023';
  END IF;
  IF left(v_old, length(p_new_family) + 1) = p_new_family || '-' THEN
    RAISE EXCEPTION 'produto % já pertence à sigla %', p_product_id, p_new_family USING ERRCODE = '22023';
  END IF;

  -- Número novo pelo contador (trava a linha até o fim da transação) e conferido contra o livro.
  INSERT INTO public.product_code_counters AS c (family_code, last_seq)
  VALUES (p_new_family, 1)
  ON CONFLICT (family_code) DO UPDATE SET last_seq = c.last_seq + 1, updated_at = now()
  RETURNING last_seq INTO v_seq;
  IF v_seq <= COALESCE((SELECT max(seq) FROM public.product_code_registry
                         WHERE family_code = p_new_family AND kind = 'produto'), 0) THEN
    RAISE EXCEPTION 'contador atrás do livro (%): recusado', p_new_family USING ERRCODE = 'P0001';
  END IF;
  v_new := p_new_family || '-' || repeat('0', greatest(4 - length(v_seq::text), 0)) || v_seq::text;

  INSERT INTO public.product_code_registry (code, kind, product_id, family_code, seq, issued_by)
  VALUES (v_new, 'produto', p_product_id, p_new_family, v_seq, v_uid);

  PERFORM set_config('app.promo_code_correction', 'on', true);
  UPDATE public.products SET promo_code = v_new WHERE id = p_product_id;
  PERFORM set_config('app.promo_code_correction', 'off', true);

  UPDATE public.product_code_registry
     SET voided_at = now(), void_reason = 'corrigido por fn_correct_promo_code: ' || btrim(p_reason)
   WHERE code = v_old;
  INSERT INTO public.product_code_aliases (product_id, alias_code, alias_kind, source)
  VALUES (p_product_id, v_old, 'promo_anterior', 'fn_correct_promo_code');
  INSERT INTO public.product_code_correction_log (product_id, code_old, code_new, reason, done_by)
  VALUES (p_product_id, v_old, v_new, btrim(p_reason), v_uid);

  RETURN v_new;
END;
$function$
