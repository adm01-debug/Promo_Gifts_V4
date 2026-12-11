CREATE OR REPLACE FUNCTION public.fn_padronizacao_decidir_material(p_id uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  s        public.produtos_padronizacao%ROWTYPE;
  v_pid    uuid;
  v_locked text[];
  v_gold   uuid[] := '{}';
  v_ids    uuid[] := NULL;
  v_origem text   := NULL;
BEGIN
  SELECT * INTO s FROM public.produtos_padronizacao WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT id, locked_fields INTO v_pid, v_locked
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  v_locked := COALESCE(v_locked, '{}');

  IF v_pid IS NOT NULL THEN
    v_gold := ARRAY(SELECT pm.material_id FROM public.product_materials pm
                     WHERE pm.product_id = v_pid AND pm.is_active
                     ORDER BY pm.sort_order NULLS LAST, pm.created_at, pm.material_id);
  END IF;

  IF 'materials' = ANY(v_locked) THEN
    -- trava humana no produto: os vinculos sao os que ele ja tem; a promocao nao mexe
    IF cardinality(v_gold) > 0 THEN
      v_ids := v_gold;
      v_origem := 'humano';
    END IF;
  ELSIF s.material_origem = 'humano' AND s.material_type_ids IS NOT NULL THEN
    RETURN s.material_type_ids;                   -- escolha feita na propria Prata: vale como esta
  ELSIF cardinality(v_gold) > 0 THEN
    v_ids := v_gold;                              -- o Ouro ja liga (extratores): a Prata guarda o que ficou
    v_origem := 'regra';
  ELSIF jsonb_typeof(s.materials) = 'array' THEN
    -- sem vinculo no Ouro: nomes da Prata pelo dicionario do fornecedor (a mesma ligacao de
    -- fn_link_product_materials) ou pelo nome do tipo
    SELECT array_agg(r.tid ORDER BY r.ord) INTO v_ids
      FROM (
        SELECT DISTINCT ON (x.tid) x.tid, x.ord
          FROM (
            SELECT COALESCE(
                     (SELECT me.promo_type_id
                        FROM public.supplier_materials sm
                        JOIN public.material_equivalences me ON me.supplier_material_id = sm.id
                       WHERE sm.supplier_id = s.supplier_id
                         AND lower(btrim(sm.api_material_name)) = lower(btrim(n.nome))
                         AND me.promo_type_id IS NOT NULL
                       ORDER BY me.confidence_score DESC NULLS LAST, me.id
                       LIMIT 1),
                     (SELECT mt.id FROM public.material_types mt
                       WHERE lower(btrim(mt.name)) = lower(btrim(n.nome)) AND mt.is_active
                       ORDER BY mt.id
                       LIMIT 1)
                   ) AS tid,
                   n.ord
              FROM jsonb_array_elements_text(s.materials) WITH ORDINALITY AS n(nome, ord)
          ) x
         WHERE x.tid IS NOT NULL
         ORDER BY x.tid, x.ord
      ) r;
    IF v_ids IS NOT NULL THEN
      v_origem := 'depara';
    END IF;
  END IF;

  IF s.material_type_ids IS DISTINCT FROM v_ids OR s.material_origem IS DISTINCT FROM v_origem THEN
    PERFORM set_config('app.material_decisor', 'on', true);
    UPDATE public.produtos_padronizacao
       SET material_type_ids    = v_ids,
           material_origem      = v_origem,
           material_decidido_em = CASE WHEN v_ids IS NULL THEN NULL ELSE now() END
     WHERE id = p_id;
    PERFORM set_config('app.material_decisor', 'off', true);
  END IF;

  RETURN v_ids;
END;
$function$
