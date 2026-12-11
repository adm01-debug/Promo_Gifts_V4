CREATE OR REPLACE FUNCTION public.fn_padronizacao_decidir_tecnica(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  s        public.produtos_padronizacao%ROWTYPE;
  v_locked text[];
  v_gold   text;
  v_cod    text := NULL;
  v_origem text := NULL;
BEGIN
  SELECT * INTO s FROM public.produtos_padronizacao WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT locked_fields, engraving_type INTO v_locked, v_gold
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  v_locked := COALESCE(v_locked, '{}');

  IF 'engraving_type' = ANY(v_locked) THEN
    -- trava humana no produto: a tecnica e a que ele ja tem; a promocao nao a sobrescreve. So conta como
    -- codigo Promo se existir em tecnicas_gravacao (o resto do que esta travado fica so no Ouro).
    SELECT t.codigo INTO v_cod FROM public.tecnicas_gravacao t WHERE t.codigo = v_gold;
    IF v_cod IS NOT NULL THEN
      v_origem := 'humano';
    END IF;
  ELSIF s.tecnica_origem = 'humano' AND s.tecnica_codigo IS NOT NULL THEN
    RETURN s.tecnica_codigo;                      -- escolha feita na propria Prata: vale como esta
  ELSE
    -- de-para do fornecedor: so vale se o destino existir em tecnicas_gravacao
    SELECT t.codigo INTO v_cod
      FROM public.supplier_value_mappings m
      JOIN public.tecnicas_gravacao t ON t.codigo = m.target_value
     WHERE m.supplier_id = s.supplier_id AND m.field_type = 'technique' AND m.is_active
       AND lower(btrim(m.source_value)) = lower(btrim(s.engraving_type))
     ORDER BY m.sort_order NULLS LAST, m.id
     LIMIT 1;
    IF v_cod IS NOT NULL THEN
      v_origem := 'depara';
    ELSE
      -- o texto do fornecedor ja e um codigo Promo
      SELECT t.codigo INTO v_cod FROM public.tecnicas_gravacao t WHERE t.codigo = s.engraving_type;
      IF v_cod IS NOT NULL THEN
        v_origem := 'fornecedor';
      END IF;
    END IF;
  END IF;

  IF s.tecnica_codigo IS DISTINCT FROM v_cod OR s.tecnica_origem IS DISTINCT FROM v_origem THEN
    PERFORM set_config('app.tecnica_decisor', 'on', true);
    UPDATE public.produtos_padronizacao
       SET tecnica_codigo      = v_cod,
           tecnica_origem      = v_origem,
           tecnica_decidida_em = CASE WHEN v_cod IS NULL THEN NULL ELSE now() END
     WHERE id = p_id;
    PERFORM set_config('app.tecnica_decisor', 'off', true);
  END IF;

  RETURN v_cod;
END;
$function$
