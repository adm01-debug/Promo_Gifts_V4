-- Migration: 20261206175000_material_borossilicato_pelo_texto
-- Rollback: supabase/rollbacks/20261206175000_rollback.sql
--
-- Produto cujo nome ou descrição diz "borossilicato" passa a ter o material Vidro Borossilicado
-- ativo. Achado de 06/12/2026 (13-O-QUE-FOI-DEFINIDO.md, lista dos 48): na cópia de 02/12, 28
-- produtos ativos (fora kits) citam borossilicato, mas nenhum material ativo deles é Vidro
-- Borossilicado. Três situações:
-- 0. já tem Vidro Borossilicado, mas desligado (o preenchimento "Auto" de 28/02/2026 desligou o
--    vidro e deixou outro material a 100%, ex.: CV300P ficou só bambu): religa;
-- 1. tem "Vidro" (ligado ou desligado): esse material vira Vidro Borossilicado, ligado;
-- 2. não tem vidro nenhum (ex.: "Garrafa em vidro borosilicato com tampa de cortiça" só com
--    cortiça): ganha Vidro Borossilicado no corpo.
-- Em todos, o borossilicato fica como material principal do corpo (sort_order 0). Linha religada
-- ou nova fica sem percentual (o gatilho validate_material_percentages não deixa passar de 100%);
-- os outros materiais ficam como estão.
-- Kits ficam de fora: material de kit segue a regra dos kits (item 8 do 13-O-QUE-FOI-DEFINIDO).
-- Por quê: a regra do decalque em borossilicato (aprovada pelo dono em 06/12/2026) e o modelo de
-- Squeeze | Garrafas (20261206180000) escolhem a técnica pelo material do corpo. Com o material
-- errado, a garrafa recebe técnica de cortiça/plástico/inox, ou decalque sem a trava do borossilicato.
-- Aplicar ANTES da 20261206180000. Cópia em public._bkp_material_boro_20261206 para o rollback.

CREATE TEMP TABLE _alvo_boro ON COMMIT DROP AS
SELECT p.id AS product_id
  FROM public.products p
 WHERE p.is_active
   AND lower(p.name || ' ' || COALESCE(p.description, '')) ~ '(borossilic|borosilic)'
   AND p.name !~* '^\s*kit\M'
   AND NOT EXISTS (SELECT 1 FROM public.product_materials pm
                     JOIN public.material_types mt ON mt.id = pm.material_id
                    WHERE pm.product_id = p.id AND mt.slug = 'vidro-borossilicado'
                      AND COALESCE(pm.is_active, true));

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_material_boro_20261206 AS
SELECT pm.id, pm.product_id, pm.material_id, pm.part, pm.percentage, pm.sort_order, pm.is_active,
       pm.notes, now() AS saved_at
  FROM public.product_materials pm
  JOIN _alvo_boro a ON a.product_id = pm.product_id;

ALTER TABLE public._bkp_material_boro_20261206 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_material_boro_20261206 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_material_boro_20261206 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_material_boro_20261206 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_material_boro_20261206 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_material_boro_20261206 IS
  'Copia dos materiais dos produtos que citam borossilicato, antes da 20261206175000 (rollback). Sem acesso pelo app.';

-- 0. Vidro Borossilicado já cadastrado, mas desligado: religa
UPDATE public.product_materials pm
   SET is_active = true, sort_order = 0, percentage = NULL, part = 'corpo', updated_at = now(),
       notes = concat_ws(' · ', NULLIF(pm.notes, ''), 'texto do produto cita borossilicato (20261206175000)')
  FROM _alvo_boro a, public.material_types boro
 WHERE pm.product_id = a.product_id AND boro.id = pm.material_id AND boro.slug = 'vidro-borossilicado'
   AND NOT COALESCE(pm.is_active, true);

-- 1. "Vidro" vira "Vidro Borossilicado" (mesma organização do tipo), se ainda não há borossilicato
UPDATE public.product_materials pm
   SET material_id = boro.id, is_active = true, sort_order = 0, part = 'corpo', updated_at = now(),
       percentage = CASE WHEN COALESCE(pm.is_active, true) THEN pm.percentage END,
       notes = concat_ws(' · ', NULLIF(pm.notes, ''), 'texto do produto cita borossilicato (20261206175000)')
  FROM _alvo_boro a, public.material_types vidro, public.material_types boro
 WHERE pm.product_id = a.product_id
   AND vidro.id = pm.material_id AND vidro.slug = 'vidro'
   AND NOT EXISTS (SELECT 1 FROM public.product_materials x
                     JOIN public.material_types mt ON mt.id = x.material_id
                    WHERE x.product_id = a.product_id AND mt.slug = 'vidro-borossilicado')
   AND boro.slug = 'vidro-borossilicado' AND boro.organization_id IS NOT DISTINCT FROM vidro.organization_id;

-- 2. Sem vidro cadastrado: Vidro Borossilicado entra no corpo
INSERT INTO public.product_materials (organization_id, product_id, material_id, part, sort_order, is_active, notes)
SELECT DISTINCT ON (a.product_id)
       pm.organization_id, a.product_id, boro.id, 'corpo', 0, true,
       'texto do produto cita borossilicato (20261206175000)'
  FROM _alvo_boro a
  JOIN public.product_materials pm ON pm.product_id = a.product_id
  JOIN public.material_types boro ON boro.slug = 'vidro-borossilicado'
       AND boro.organization_id IS NOT DISTINCT FROM pm.organization_id
 WHERE NOT EXISTS (SELECT 1 FROM public.product_materials x
                     JOIN public.material_types mt ON mt.id = x.material_id
                    WHERE x.product_id = a.product_id AND mt.slug = 'vidro-borossilicado')
 ORDER BY a.product_id, pm.sort_order NULLS LAST, pm.created_at;

DO $$
DECLARE v_alvo integer; v_trocados integer; v_novos integer; v_faltam integer;
BEGIN
  SELECT count(*) INTO v_alvo FROM _alvo_boro;
  -- trocados = linhas que já existiam (Vidro trocado ou borossilicato religado)
  SELECT count(*) INTO v_trocados FROM public.product_materials
   WHERE notes LIKE '%(20261206175000)%' AND id IN (SELECT id FROM public._bkp_material_boro_20261206);
  SELECT count(*) INTO v_novos FROM public.product_materials
   WHERE notes = 'texto do produto cita borossilicato (20261206175000)'
     AND id NOT IN (SELECT id FROM public._bkp_material_boro_20261206);
  -- produto do alvo sem nenhum material cadastrado fica de fora (não há organização para copiar)
  SELECT count(*) INTO v_faltam FROM _alvo_boro a
   WHERE EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.product_id = a.product_id)
     AND NOT EXISTS (SELECT 1 FROM public.product_materials pm
                       JOIN public.material_types mt ON mt.id = pm.material_id
                      WHERE pm.product_id = a.product_id AND mt.slug = 'vidro-borossilicado'
                        AND pm.is_active);
  IF v_faltam > 0 THEN
    RAISE EXCEPTION 'Borossilicato: % produto(s) do alvo ainda sem o material ligado', v_faltam;
  END IF;
  RAISE NOTICE 'Borossilicato pelo texto: % produtos; % materiais trocados ou religados; % materiais novos no corpo',
    v_alvo, v_trocados, v_novos;
END $$;
