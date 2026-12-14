CREATE OR REPLACE FUNCTION public.fn_novelty_set_flags(p_novelty_id uuid, p_is_highlighted boolean DEFAULT NULL::boolean, p_is_active boolean DEFAULT NULL::boolean, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row public.product_novelties;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  IF p_is_highlighted IS NULL AND p_is_active IS NULL AND p_notes IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'nada a alterar');
  END IF;

  BEGIN
    UPDATE public.product_novelties n
       SET is_highlighted = COALESCE(p_is_highlighted, n.is_highlighted),
           is_active      = COALESCE(p_is_active, n.is_active),
           notes          = COALESCE(p_notes, n.notes)
     WHERE n.id = p_novelty_id
    RETURNING n.* INTO v_row;
  EXCEPTION WHEN unique_violation THEN
    -- uq_pn_product_one_active: ja existe outro registro ativo do mesmo produto
    RETURN jsonb_build_object(
      'success', false,
      'error', 'este produto já tem outra novidade ativa; desligue a outra antes de reativar esta'
    );
  END;

  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'novidade não encontrada');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'novelty_id', v_row.id,
    'is_highlighted', v_row.is_highlighted,
    'is_active', v_row.is_active
  );
END;
$function$
