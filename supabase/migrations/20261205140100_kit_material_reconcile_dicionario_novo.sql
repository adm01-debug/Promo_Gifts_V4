-- Migration: 20261205140100_kit_material_reconcile_dicionario_novo
-- Rollback: supabase/rollbacks/20261205140100_rollback.sql
--
-- Depois do dicionario completado (20261205140000), aplica a correcao de material
-- nas pecas de kit que ficaram de fora da 20261205103100 (textos que dependiam de
-- entrada nova). Mesma regra: so pecas com material = padrao do tipo; guarda ouro
-- e prata em public._bkp_kit_material_20261205b para o rollback.
-- Ficam de fora os textos marcados "conferir" na lista 09 (Natural, Cera, Variado,
-- fibra de carbono, tecido sem tipo): a busca por nome daria material errado.
-- Depende de 20261205103000 (fn_kit_material_reconcile).

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_kit_material_20261205b AS
WITH alvo AS (SELECT r.kit_component_id FROM public.fn_kit_material_reconcile(false, ARRAY['Natural', 'Cera', 'Variado', 'Madeira/Fibra de Carbono', 'Tecido/Metal/Madeira']::text[]) r)
SELECT 'ouro'::text AS camada, c.id AS row_id, c.id AS kit_component_id,
       c.material_type_id, c.secondary_material_type_id, now() AS saved_at
  FROM public.product_kit_components c WHERE c.id IN (SELECT kit_component_id FROM alvo)
UNION ALL
SELECT 'prata', s.id, s.kit_component_id, s.material_type_id, s.secondary_material_type_id, now()
  FROM public.kit_component_padronizacao s WHERE s.kit_component_id IN (SELECT kit_component_id FROM alvo);

ALTER TABLE public._bkp_kit_material_20261205b ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_kit_material_20261205b FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_kit_material_20261205b FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_kit_material_20261205b FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_kit_material_20261205b TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_kit_material_20261205b IS
  'Copia do material das pecas de kit antes da 20261205140100 (rollback). Sem acesso pelo app.';

DO $$
DECLARE v_n integer; v_bkp integer;
BEGIN
  SELECT count(*) INTO v_bkp FROM public._bkp_kit_material_20261205b WHERE camada = 'ouro';
  SELECT count(*) INTO v_n FROM public.fn_kit_material_reconcile(true, ARRAY['Natural', 'Cera', 'Variado', 'Madeira/Fibra de Carbono', 'Tecido/Metal/Madeira']::text[]);
  IF v_n <> v_bkp THEN
    RAISE EXCEPTION 'Correcao aplicou % pecas, mas a copia tem %', v_n, v_bkp;
  END IF;
  RAISE NOTICE 'Material corrigido em % pecas de kit', v_n;
END $$;

-- Palha de trigo = Plasticos Ecologicos (decisao do dono em 06/12/2026). A 20261205103100
-- ja tinha gravado Fibras Naturais em pecas com "trigo" no texto, e a correcao acima so mexe
-- em pecas que ainda estao com o padrao do tipo; por isso estas sao trocadas aqui, com copia
-- na mesma tabela do rollback. Embalagens ficam de fora, como no resto da correcao.
DO $$
DECLARE v_fn uuid; v_pe uuid; v_n integer;
BEGIN
  SELECT id INTO v_fn FROM public.material_types WHERE slug = 'fibras|naturais';
  SELECT id INTO v_pe FROM public.material_types WHERE slug = 'plasticos|ecologicos';
  IF v_fn IS NULL OR v_pe IS NULL THEN
    RAISE NOTICE 'Palha de trigo: tipo de material nao encontrado, nada a trocar';
    RETURN;
  END IF;

  INSERT INTO public._bkp_kit_material_20261205b
  SELECT 'ouro', c.id, c.id, c.material_type_id, c.secondary_material_type_id, now()
    FROM public.product_kit_components c
   WHERE NOT c.is_packaging AND c.material ILIKE '%trigo%'
     AND v_fn IN (c.material_type_id, c.secondary_material_type_id);
  INSERT INTO public._bkp_kit_material_20261205b
  SELECT 'prata', s.id, s.kit_component_id, s.material_type_id, s.secondary_material_type_id, now()
    FROM public.kit_component_padronizacao s JOIN public.product_kit_components c ON c.id = s.kit_component_id
   WHERE NOT c.is_packaging AND c.material ILIKE '%trigo%'
     AND v_fn IN (c.material_type_id, c.secondary_material_type_id);

  UPDATE public.kit_component_padronizacao s
     SET material_type_id = CASE WHEN c.material_type_id = v_fn THEN v_pe ELSE c.material_type_id END,
         secondary_material_type_id = CASE WHEN c.secondary_material_type_id = v_fn THEN v_pe ELSE c.secondary_material_type_id END,
         updated_at = now()
    FROM public.product_kit_components c
   WHERE c.id = s.kit_component_id AND NOT c.is_packaging AND c.material ILIKE '%trigo%'
     AND v_fn IN (c.material_type_id, c.secondary_material_type_id);
  UPDATE public.product_kit_components c
     SET material_type_id = CASE WHEN c.material_type_id = v_fn THEN v_pe ELSE c.material_type_id END,
         secondary_material_type_id = CASE WHEN c.secondary_material_type_id = v_fn THEN v_pe ELSE c.secondary_material_type_id END,
         updated_at = now()
   WHERE NOT c.is_packaging AND c.material ILIKE '%trigo%'
     AND v_fn IN (c.material_type_id, c.secondary_material_type_id);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'Palha de trigo: % pecas trocadas de Fibras Naturais para Plasticos Ecologicos', v_n;
END $$;
