-- Migration: 20261206176900_material_auto_2802_incertos_pesquisados
-- Rollback: supabase/rollbacks/20261206176900_rollback.sql
--
-- Segunda parte da correção do preenchimento "Auto" de 28/02/2026 (a primeira é a 20261206176000).
-- Os 126 casos que o nome não decidia foram pesquisados um a um (nome, descrição, NCM e ficha no site
-- da Asia Import; 115 conferidos no site). Decisões e evidências:
--   ~/projetos/_tmp/claude/auto-28-02-decisao.tsv (fora do repositório; resumo abaixo).
--   manter o Auto: 62 (ex.: garrafa de inox cujo plástico era só a tampa; caneta de alumínio)
--   voltar o material de antes: 27 (ex.: "Sacola TNT" que virou poliéster -> TNT; "Garrafa em
--     alumínio" que virou inox -> alumínio; bolsa de TNT que virou algodão, que é só o forro)
--   trocar por outro material: 28 (ex.: copo/garrafa RPET -> rPET; mini caderno de papelão; estojo de
--     alumínio que estava EVA; copo de parede dupla com exterior PP)
--   criar material: 5 (Juta: 3 sacolas; Percalux: 2 cadernos)
--   incerto ou baixa confiança: 6, ficam como estão (CAD355, CB2260, CO9100, PCL100, GA8600, SVT010)
-- Aplica as 59 decisões de confiança alta e média. O material escolhido vira o principal do corpo
-- (sort_order 0, ligado); o secundário indicado (forro, alça, tampa) fica ligado com sort_order 1;
-- o material "Auto" que não é nenhum dos dois é desligado. Percentual das linhas tocadas fica vazio
-- (a soma antiga deixaria de valer). Nada é apagado. Cópia em _bkp_material_incertos_20261206.
-- Aplicar depois da 20261206176000 e antes da 20261206180000.

-- 1. Tipos novos (Juta em Tecidos; Percalux em Papéis e Derivados), na organização dos vizinhos
INSERT INTO public.material_types (organization_id, group_id, name, slug, description, is_active)
SELECT viz.organization_id, viz.group_id, n.nome, n.slug, n.descr, true
  FROM (VALUES ('Juta', 'juta', 'algodao', 'Fibra natural de juta (sacolas). Criado na 20261206176900.'),
               ('Percalux', 'percalux', 'cartao', 'Papel revestido com textura de tecido, para capa de caderno. Criado na 20261206176900.')
       ) n(nome, slug, vizinho, descr)
  JOIN public.material_types viz ON viz.slug = n.vizinho
 WHERE NOT EXISTS (SELECT 1 FROM public.material_types x WHERE x.slug = n.slug
                     AND x.organization_id IS NOT DISTINCT FROM viz.organization_id);

CREATE TEMP TABLE _dec (sku text, decisao text, corpo text, secundario text) ON COMMIT DROP;
INSERT INTO _dec VALUES
  ('BJT001P', 'criar_tipo', 'juta', 'algodao'),
  ('BJT002P', 'criar_tipo', 'juta', 'algodao'),
  ('BJT003P', 'criar_tipo', 'juta', 'algodao'),
  ('BL022', 'voltar_desligado', 'cartao', NULL),
  ('BL023', 'voltar_desligado', 'cartao', NULL),
  ('BL024', 'trocar_para', 'papelao', NULL),
  ('BL025', 'voltar_desligado', 'cartao', NULL),
  ('BL026', 'trocar_para', 'reciclado', NULL),
  ('BL031', 'trocar_para', 'papelao', NULL),
  ('BL032', 'trocar_para', 'papelao', NULL),
  ('BL033P', 'trocar_para', 'reciclado', 'cortica'),
  ('BL036', 'trocar_para', 'plastico-rpet', 'couro|sintetico|ecologico'),
  ('BT313P', 'voltar_desligado', 'poliester', NULL),
  ('BTN001', 'voltar_desligado', 'tnt-nowen', NULL),
  ('BTN080', 'voltar_desligado', 'tnt-nowen', NULL),
  ('BTN090', 'trocar_para', 'tnt-nowen-laminado', NULL),
  ('BTN120', 'trocar_para', 'tnt-nowen-laminado', NULL),
  ('BTN180', 'voltar_desligado', 'tnt-nowen', NULL),
  ('BTN200', 'voltar_desligado', 'tnt-nowen', 'algodao'),
  ('BTN201', 'voltar_desligado', 'tnt-nowen', 'algodao'),
  ('BTN202', 'voltar_desligado', 'poliester', 'algodao'),
  ('BTN203', 'voltar_desligado', 'tnt-nowen', 'algodao'),
  ('CAD006', 'voltar_desligado', 'kraft', NULL),
  ('CAD008', 'trocar_para', 'reciclado', NULL),
  ('CAD335', 'criar_tipo', 'percalux', 'cartao'),
  ('CAD420P', 'trocar_para', 'reciclado', 'bambu'),
  ('CAD437', 'criar_tipo', 'percalux', 'cartao'),
  ('CH7005P', 'voltar_desligado', 'metal|generico', NULL),
  ('CH7015P', 'voltar_desligado', 'metal|generico', NULL),
  ('CH7025P', 'voltar_desligado', 'metal|generico', NULL),
  ('CH7050P', 'voltar_desligado', 'metal|generico', 'bambu'),
  ('CH7060P', 'voltar_desligado', 'metal|generico', 'bambu'),
  ('CO023', 'voltar_desligado', 'plastico-rpet', 'silicone'),
  ('CO024', 'voltar_desligado', 'plastico-rpet', NULL),
  ('CO9550', 'trocar_para', 'polipropileno-pp', 'aco-inox'),
  ('CO9550B', 'trocar_para', 'polipropileno-pp', 'aco-inox'),
  ('CV300P', 'trocar_para', 'vidro-borossilicado', 'bambu'),
  ('EM0114P', 'trocar_para', 'papelao', NULL),
  ('EM0134P', 'trocar_para', 'aluminio', 'eva-acetato-de-vinila'),
  ('EM0135P', 'trocar_para', 'aluminio', 'eva-acetato-de-vinila'),
  ('GA4510', 'trocar_para', 'plastico-rpet', 'metal|generico'),
  ('GA5000P', 'trocar_para', 'polipropileno-pp', NULL),
  ('GA5800P', 'voltar_desligado', 'plastico|generico', NULL),
  ('GA5900P', 'voltar_desligado', 'plastico|generico', NULL),
  ('GA7500', 'trocar_para', 'plastico-rpet', 'metal|generico'),
  ('GA7520', 'trocar_para', 'plastico-rpet', NULL),
  ('GA7600', 'voltar_desligado', 'aluminio', 'aco-inox'),
  ('GA7950', 'voltar_desligado', 'aluminio', 'aco-inox'),
  ('GA9160', 'trocar_para', 'aco-inox-reciclado', 'polipropileno-pp'),
  ('GC1050', 'trocar_para', 'pongee', 'metal|generico'),
  ('GT200', 'trocar_para', 'polipropileno-pp', 'madeira'),
  ('LC210', 'trocar_para', 'plastico-rpet', 'bambu'),
  ('MC514P', 'voltar_desligado', 'poliester', 'couro|sintetico|ecologico'),
  ('ME540', 'trocar_para', 'poliester', NULL),
  ('ME570', 'voltar_desligado', 'algodao', 'poliester'),
  ('MP350P', 'trocar_para', 'borracha', 'bambu'),
  ('NE105', 'voltar_desligado', 'algodao', 'poliester'),
  ('PCA100', 'trocar_para', 'plastico-rpet', NULL),
  ('XC001', 'trocar_para', 'plastico-rpet', NULL);

CREATE TEMP TABLE _alvo_inc ON COMMIT DROP AS
SELECT p.id AS product_id, d.decisao, d.corpo, d.secundario
  FROM _dec d JOIN public.products p ON p.sku = d.sku AND p.is_active;

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_material_incertos_20261206 AS
SELECT pm.id, pm.product_id, pm.material_id, pm.part, pm.percentage, pm.sort_order, pm.is_active,
       pm.notes, now() AS saved_at
  FROM public.product_materials pm JOIN _alvo_inc a ON a.product_id = pm.product_id;
ALTER TABLE public._bkp_material_incertos_20261206 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_material_incertos_20261206 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_material_incertos_20261206 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_material_incertos_20261206 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_material_incertos_20261206 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_material_incertos_20261206 IS
  'Copia dos materiais dos 59 produtos corrigidos pela 20261206176900 (Auto de 28/02, casos pesquisados). Rollback. Sem acesso pelo app.';

-- 2. Desliga o que não é corpo nem secundário (primeiro, por causa do gatilho de percentuais)
UPDATE public.product_materials pm
   SET is_active = false, updated_at = now(),
       notes = concat_ws(' · ', NULLIF(pm.notes, ''), 'desligado: pesquisa do Auto 28/02 (20261206176900)')
  FROM _alvo_inc a, public.material_types mt
 WHERE pm.product_id = a.product_id AND mt.id = pm.material_id AND pm.is_active
   AND mt.slug <> a.corpo AND mt.slug IS DISTINCT FROM a.secundario;

-- 3. Corpo e secundário que já existem: ligados, sem percentual, na ordem certa
UPDATE public.product_materials pm
   SET is_active = true, percentage = NULL, part = 'corpo', updated_at = now(),
       sort_order = CASE WHEN mt.slug = a.corpo THEN 0 ELSE 1 END,
       notes = concat_ws(' · ', NULLIF(pm.notes, ''),
                         CASE WHEN mt.slug = a.corpo THEN 'corpo' ELSE 'secundario' END
                         || ': pesquisa do Auto 28/02 (20261206176900)')
  FROM _alvo_inc a, public.material_types mt
 WHERE pm.product_id = a.product_id AND mt.id = pm.material_id
   AND (mt.slug = a.corpo OR mt.slug = a.secundario);

-- 4. Corpo que não existe no produto: cria
INSERT INTO public.product_materials (organization_id, product_id, material_id, part, sort_order, is_active, notes)
SELECT DISTINCT ON (a.product_id) pm.organization_id, a.product_id, mt.id, 'corpo', 0, true,
       'corpo: pesquisa do Auto 28/02 (20261206176900)'
  FROM _alvo_inc a
  JOIN public.product_materials pm ON pm.product_id = a.product_id
  JOIN public.material_types mt ON mt.slug = a.corpo AND mt.organization_id IS NOT DISTINCT FROM pm.organization_id
 WHERE NOT EXISTS (SELECT 1 FROM public.product_materials x JOIN public.material_types y ON y.id = x.material_id
                    WHERE x.product_id = a.product_id AND y.slug = a.corpo)
 ORDER BY a.product_id, pm.created_at;

DO $$
DECLARE v_dec integer; v_prod integer; v_ok integer; v_novos integer; v_tipos integer;
BEGIN
  SELECT count(*) INTO v_dec FROM _dec;
  SELECT count(*) INTO v_prod FROM _alvo_inc;
  SELECT count(*) INTO v_ok FROM _alvo_inc a
   WHERE (SELECT mt.slug FROM public.product_materials pm JOIN public.material_types mt ON mt.id = pm.material_id
           WHERE pm.product_id = a.product_id AND pm.is_active
           ORDER BY (pm.part = 'corpo') DESC NULLS LAST, pm.sort_order NULLS LAST, pm.created_at LIMIT 1) = a.corpo;
  SELECT count(*) INTO v_novos FROM public.product_materials
   WHERE notes = 'corpo: pesquisa do Auto 28/02 (20261206176900)'
     AND id NOT IN (SELECT id FROM public._bkp_material_incertos_20261206);
  SELECT count(*) INTO v_tipos FROM public.material_types WHERE slug IN ('juta', 'percalux');
  IF v_ok <> v_prod THEN
    RAISE EXCEPTION 'Auto 28/02 pesquisados: so % de % produtos ficaram com o corpo certo', v_ok, v_prod;
  END IF;
  RAISE NOTICE 'Auto 28/02 pesquisados: % decisoes; % produtos ativos corrigidos (corpo certo em todos); % materiais novos; tipos juta/percalux: %',
    v_dec, v_prod, v_novos, v_tipos;
END $$;
