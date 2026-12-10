-- Migration: 20261206185000_biblioteca_pecas_kit
-- Rollback: supabase/rollbacks/20261206185000_rollback.sql
--
-- Item 8 do plano de padronização (02-MODELOS-DE-GRAVACAO.md §4, aprovado pelo dono em 04 e 05/12/2026):
-- biblioteca de peças de kit. Cada TIPO de peça + MATERIAL é configurado uma vez e vale em todos os kits.
-- Hoje a técnica das peças foi copiada e está errada: tábua de bambu, taça de vidro e caneca de porcelana
-- com Laser Fiber, que só marca metal (R9.7).
--
-- Biblioteca (só o que está aprovado):
--   Tábua e petisqueira · madeiras/bambu .... Laser CO2 plano · UV Digital plano
--   Taça, pote, caneca, copo · vidro ........ Laser UV · Decalque vidro · Serigrafia epóxi · Jato de areia
--                                               (plano ou rotativo/cilíndrico conforme a área)
--   Caneca, xícara, pires · cerâmica/porcelana Decalque porcelana · Serigrafia em cerâmica
--   Caderno · papel ......................... Hot Stamping com e sem fita · UV Digital plano · Laser CO2 · Serigrafia plana
--   Caderno · couro sintético ............... Hot Stamping com e sem fita · Laser CO2 · UV Digital plano
--   Garrafa, squeeze, coqueteleira · metal .. modelo de metal do Squeeze (Fiber · UV Digital · Serigrafia UV · Tampografia)
-- Fora (de propósito): talheres de inox e avental (ficam como estão), caneta e copo de plástico
-- (material a corrigir antes), sublimação (só peça marcada "preparada"; nenhuma peça de kit diz isso).
--
-- Aplicação: a área (local e medidas) continua a da peça; muda só a técnica. Em cada área ativa da peça,
-- as técnicas da biblioteca ficam ligadas e as outras são desligadas (nada é apagado).
-- Cópia em public._bkp_kit_print_areas_20261206 para o rollback.
-- Depende da 20261206170000 (tabelas Serigrafia epóxi, Jato de areia, Serigrafia em cerâmica).

-- 1. Tabela da biblioteca
CREATE TABLE IF NOT EXISTS public.kit_component_print_library (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  component_type_code text NOT NULL,
  materiais           text[] NOT NULL,
  forma               text NOT NULL DEFAULT 'qualquer' CHECK (forma IN ('plana', 'cilindrica', 'qualquer')),
  tabela_preco_id     uuid NOT NULL REFERENCES public.tabela_preco_gravacao_oficial(id),
  technique_order     integer NOT NULL DEFAULT 1,
  is_active           boolean NOT NULL DEFAULT true,
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  updated_by          uuid,
  deleted_at          timestamptz,
  CONSTRAINT uq_kit_print_library UNIQUE (component_type_code, materiais, forma, tabela_preco_id)
);
COMMENT ON TABLE public.kit_component_print_library IS
  'Biblioteca de pecas de kit (R9.7b): tecnica por tipo de peca + material (slug do tipo ou do grupo). forma: plana, cilindrica (area curva) ou qualquer.';

CREATE INDEX IF NOT EXISTS idx_kit_component_print_library_ativos ON public.kit_component_print_library (id)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_kit_print_library_updated_at ON public.kit_component_print_library;
CREATE TRIGGER trg_kit_print_library_updated_at BEFORE UPDATE ON public.kit_component_print_library
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.kit_component_print_library ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kit_component_print_library FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.kit_component_print_library TO authenticated;
GRANT ALL ON public.kit_component_print_library TO service_role;
DROP POLICY IF EXISTS kcpl_select_auth ON public.kit_component_print_library;
CREATE POLICY kcpl_select_auth ON public.kit_component_print_library FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS kcpl_admin_insert ON public.kit_component_print_library;
CREATE POLICY kcpl_admin_insert ON public.kit_component_print_library FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));
DROP POLICY IF EXISTS kcpl_admin_update ON public.kit_component_print_library;
CREATE POLICY kcpl_admin_update ON public.kit_component_print_library FOR UPDATE TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));
DROP POLICY IF EXISTS kcpl_all_service ON public.kit_component_print_library;
CREATE POLICY kcpl_all_service ON public.kit_component_print_library TO service_role USING (true) WITH CHECK (true);

-- 2. Conteúdo aprovado
DO $$
DECLARE v_falta text;
BEGIN
  CREATE TEMP TABLE _lib (tipo text, materiais text[], forma text, codigo text, ord integer) ON COMMIT DROP;
  INSERT INTO _lib
  SELECT t.tipo, l.materiais, l.forma, l.codigo, l.ord
    FROM unnest(ARRAY['TABUA','PETISQUEIRA']) t(tipo),
         (VALUES (ARRAY['madeiras|e|derivados'], 'qualquer', 'CO2-PL-01', 1),
                 (ARRAY['madeiras|e|derivados'], 'qualquer', 'UVDIG-PL-02', 2)) l(materiais, forma, codigo, ord)
  UNION ALL
  SELECT t.tipo, ARRAY['vidro','vidro-borossilicado'], l.forma, l.codigo, l.ord
    FROM unnest(ARRAY['TACA_VINHO','TACA','POTE','CANECA','COPO','XICARA']) t(tipo),
         (VALUES ('plana', 'LUV-PL-01', 1), ('plana', 'DECAL-VIDR-01', 2), ('plana', 'SERIEPOXI-PL-01', 3), ('plana', 'JATO-PL-01', 4),
                 ('cilindrica', 'LUV-ROT-01', 1), ('cilindrica', 'DECAL-VIDR-01', 2), ('cilindrica', 'SERIEPOXI-CIL-01', 3), ('cilindrica', 'JATO-CIL-01', 4)
         ) l(forma, codigo, ord)
  UNION ALL
  SELECT t.tipo, ARRAY['ceramicas|e|porcelanas'], 'qualquer', l.codigo, l.ord
    FROM unnest(ARRAY['CANECA','XICARA','PIRES']) t(tipo),
         (VALUES ('DECAL-PORC-01', 1), ('SERI-CER-01', 2)) l(codigo, ord)
  UNION ALL
  SELECT 'CADERNO', ARRAY['papeis|e|derivados'], 'qualquer', l.codigo, l.ord
    FROM (VALUES ('HS-COMFITA-01', 1), ('HS-SEMFITA-01', 2), ('UVDIG-PL-02', 3), ('CO2-PL-01', 4), ('SERIUV-PL-01', 5)) l(codigo, ord)
  UNION ALL
  SELECT 'CADERNO', ARRAY['couro|sintetico|ecologico'], 'qualquer', l.codigo, l.ord
    FROM (VALUES ('HS-COMFITA-01', 1), ('HS-SEMFITA-01', 2), ('CO2-PL-01', 3), ('UVDIG-PL-02', 4)) l(codigo, ord)
  UNION ALL
  SELECT t.tipo, ARRAY['metais'], 'qualquer', l.codigo, l.ord
    FROM unnest(ARRAY['GARRAFA','SQUEEZE','COQUETELEIRA']) t(tipo),
         (VALUES ('FIBER-PL-01', 1), ('UVDIG-PL-01', 2), ('SERIUV-CIL-01', 3), ('TAMPO-MT-01', 4)) l(codigo, ord);

  SELECT string_agg(DISTINCT l.codigo, ', ') INTO v_falta
    FROM _lib l
   WHERE NOT EXISTS (SELECT 1 FROM public.tabela_preco_gravacao_oficial t WHERE t.codigo = l.codigo);
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'Biblioteca de kit: tabela(s) inexistente(s): % (falta aplicar a 20261206170000?)', v_falta;
  END IF;

  INSERT INTO public.kit_component_print_library (component_type_code, materiais, forma, tabela_preco_id, technique_order, notes)
  SELECT l.tipo, l.materiais, l.forma, t.id, l.ord, 'Plano de padronizacao item 8 (20261206185000)'
    FROM _lib l JOIN public.tabela_preco_gravacao_oficial t ON t.codigo = l.codigo
  ON CONFLICT ON CONSTRAINT uq_kit_print_library DO NOTHING;
END $$;

-- 3. Técnicas da biblioteca para uma peça (material = tipo ou grupo do material principal da peça)
CREATE OR REPLACE FUNCTION public.fn_kit_component_library_techniques(p_kit_component_id uuid)
RETURNS TABLE (forma text, tabela_preco_id uuid, technique_order integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT l.forma, l.tabela_preco_id, l.technique_order
    FROM public.product_kit_components c
    JOIN public.material_types mt ON mt.id = c.material_type_id
    LEFT JOIN public.material_groups mg ON mg.id = mt.group_id
    JOIN public.kit_component_print_library l
      ON l.is_active AND l.deleted_at IS NULL AND l.component_type_code = c.component_type_code
     AND (mt.slug = ANY (l.materiais) OR mg.slug = ANY (l.materiais))
   WHERE c.id = p_kit_component_id AND NOT COALESCE(c.is_packaging, false);
$$;
REVOKE ALL ON FUNCTION public.fn_kit_component_library_techniques(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_kit_component_library_techniques(uuid) TO authenticated, service_role;

-- 4. Aplica a biblioteca numa peça: em cada área ativa, liga as técnicas da biblioteca e desliga as outras.
--    Retorna o número de áreas tratadas (0 = peça fora da biblioteca ou sem área).
CREATE OR REPLACE FUNCTION public.fn_apply_kit_print_library(p_kit_component_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_areas integer := 0; r record;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Sem permissao para aplicar a biblioteca de pecas de kit' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.fn_kit_component_library_techniques(p_kit_component_id)) THEN
    RETURN 0;
  END IF;
  FOR r IN
    SELECT DISTINCT ON (a.location_code) a.location_code, a.location_name, a.location_order, a.max_width,
           a.max_height, a.shape, a.is_curved,
           CASE WHEN COALESCE(a.is_curved, false) THEN 'cilindrica' ELSE 'plana' END AS forma_area
      FROM public.kit_component_print_areas a
     WHERE a.kit_component_id = p_kit_component_id AND a.is_active
     ORDER BY a.location_code, a.technique_order NULLS LAST, a.created_at
  LOOP
    UPDATE public.kit_component_print_areas a
       SET is_active = false, updated_at = now()
     WHERE a.kit_component_id = p_kit_component_id AND a.location_code = r.location_code AND a.is_active
       AND a.tabela_preco_id NOT IN (SELECT b.tabela_preco_id FROM public.fn_kit_component_library_techniques(p_kit_component_id) b
                                      WHERE b.forma IN (r.forma_area, 'qualquer'));
    INSERT INTO public.kit_component_print_areas
      (kit_component_id, tabela_preco_id, location_code, location_name, location_order, max_width, max_height,
       shape, is_curved, technique_order, is_active)
    SELECT p_kit_component_id, b.tabela_preco_id, r.location_code, r.location_name, r.location_order, r.max_width,
           r.max_height, r.shape, r.is_curved, b.technique_order, true
      FROM public.fn_kit_component_library_techniques(p_kit_component_id) b
     WHERE b.forma IN (r.forma_area, 'qualquer')
    ON CONFLICT (kit_component_id, location_code, tabela_preco_id)
      DO UPDATE SET is_active = true, technique_order = EXCLUDED.technique_order, updated_at = now();
    v_areas := v_areas + 1;
  END LOOP;
  RETURN v_areas;
END $$;
REVOKE ALL ON FUNCTION public.fn_apply_kit_print_library(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_apply_kit_print_library(uuid) TO authenticated, service_role;

-- 5. Cópia para o rollback e aplicação nas peças dos kits
CREATE TEMP TABLE _pecas_lib ON COMMIT DROP AS
SELECT c.id
  FROM public.product_kit_components c
 WHERE EXISTS (SELECT 1 FROM public.fn_kit_component_library_techniques(c.id));

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_kit_print_areas_20261206 AS
SELECT a.id, a.kit_component_id, a.tabela_preco_id, a.location_code, a.is_active, a.technique_order, now() AS saved_at
  FROM public.kit_component_print_areas a
  JOIN _pecas_lib p ON p.id = a.kit_component_id;
ALTER TABLE public._bkp_kit_print_areas_20261206 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_kit_print_areas_20261206 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_kit_print_areas_20261206 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_kit_print_areas_20261206 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_kit_print_areas_20261206 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_kit_print_areas_20261206 IS
  'Copia da gravacao (kit_component_print_areas) das pecas de kit cobertas pela biblioteca, antes da 20261206185000 (rollback). Sem acesso pelo app.';

DO $$
DECLARE v_pecas integer; v_com_area integer; v_sem_area integer; v_lib integer; v_lig integer; v_desl integer;
BEGIN
  SELECT count(*) INTO v_lib FROM public.kit_component_print_library;
  SELECT count(*) INTO v_pecas FROM _pecas_lib;
  SELECT count(*) FILTER (WHERE public.fn_apply_kit_print_library(p.id) > 0) INTO v_com_area FROM _pecas_lib p;
  v_sem_area := v_pecas - v_com_area;
  SELECT count(*) INTO v_lig FROM public.kit_component_print_areas a JOIN _pecas_lib p ON p.id = a.kit_component_id
   WHERE a.is_active AND NOT EXISTS (SELECT 1 FROM public._bkp_kit_print_areas_20261206 b WHERE b.id = a.id AND b.is_active);
  SELECT count(*) INTO v_desl FROM public.kit_component_print_areas a JOIN public._bkp_kit_print_areas_20261206 b ON b.id = a.id
   WHERE b.is_active AND NOT a.is_active;
  IF v_lib <> 79 THEN
    RAISE EXCEPTION 'Biblioteca de kit: so % linhas (esperado 79)', v_lib;
  END IF;
  RAISE NOTICE 'Biblioteca de pecas de kit: % linhas; % pecas cobertas, % com area tratada, % sem area (ficam como estao); % tecnicas ligadas; % desligadas',
    v_lib, v_pecas, v_com_area, v_sem_area, v_lig, v_desl;
END $$;
