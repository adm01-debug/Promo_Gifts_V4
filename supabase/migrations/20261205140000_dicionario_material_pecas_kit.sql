-- Migration: 20261205140000_dicionario_material_pecas_kit
-- Rollback: supabase/rollbacks/20261205140000_rollback.sql
--
-- Completa o dicionario de material do fornecedor (supplier_materials ->
-- material_equivalences) com as partes de texto que aparecem nas pecas de kit e
-- que o dicionario nao conhecia. Lista aprovada pelo dono em 05/12/2026
-- (_docs/Promo_Gifts_V4/analise-padronizacao-2026-12-03/09-DICIONARIO-MATERIAL-A-COMPLETAR.md).
--
-- - Uma entrada por (fornecedor, parte do texto); "Madeira/Inox" ja e separado
--   por fn_split_materials, entao o dicionario guarda "Madeira" e "Inox".
-- - Fibras de bambu, cafe e trigo = "Plasticos Ecologicos" (plastico composto,
--   nao aceita laser de madeira). "Reciclado" nao e material: vira o material base.
-- - Cria o 11o grupo de material, "Pedras" (decisao do dono em 06/12/2026: pedra nao e
--   ceramica; grava como madeira, com laser e UV), com os tipos Pedra, Pedra-sabao,
--   Marmore, Ardosia e Granito. Lixa de pedra = Pedra; pedra de gelo = Pedra-sabao.
-- - Ficam de fora (a conferir): Cera, Fibra de carbono, Natural, Tecido, Variado.
-- - Nao toca pecas: a aplicacao nas pecas e a migration 20261205140100.

INSERT INTO public.material_groups (organization_id, name, slug, description, sort_order, is_active)
SELECT g.organization_id, 'Pedras', 'pedras',
       'Pedras naturais (marmore, ardosia, granito, pedra-sabao). Criado na 20261205140000.', 1000, true
  FROM public.material_groups g
 WHERE g.name = 'Cerâmicas e Porcelanas'
ON CONFLICT (organization_id, slug) DO NOTHING;

INSERT INTO public.material_types (organization_id, group_id, name, slug, description)
SELECT g.organization_id, g.id, t.name, t.slug, t.description || ' Criado na 20261205140000.'
  FROM public.material_groups g
 CROSS JOIN (VALUES
   ('Pedra', 'pedra', 'Pedra natural sem tipo informado (ex.: lixa de pedra).'),
   ('Pedra-sabão', 'pedra-sabao', 'Pedra-sabao (ex.: pedra de gelo para whisky).'),
   ('Mármore', 'marmore', 'Marmore (ex.: porta-copos, tabua).'),
   ('Ardósia', 'ardosia', 'Ardosia (ex.: quadro de giz, porta-copos).'),
   ('Granito', 'granito', 'Granito.')
 ) AS t(name, slug, description)
 WHERE g.slug = 'pedras'
ON CONFLICT (organization_id, slug) DO NOTHING;

WITH novos(supplier_id, api_material_key, api_material_name, promo_slug, nota) AS (VALUES
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-ABS-RECICLAVEL', 'ABS reciclável', 'abs-acrilonitrila-butadieno-estireno', 'correcao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-ACO-CARBONO', 'Aço Carbono', 'metal|generico', 'correcao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-ACO-INOX', 'Aço inox', 'aco-inox', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-ACO-INOX', 'Aço Inox', 'aco-inox', 'sugestao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-ACO-INOX', 'Aço Inox', 'aco-inox', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-ACO-INOX-2CR13', 'Aço Inox 2CR13', 'aco-inox', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-ALUMINIO-ESMALTADO', 'Alumínio Esmaltado', 'aluminio', 'correcao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-BRIM', 'Brim', 'brim', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-CORVIM', 'Corvim', 'couro|sintetico|ecologico', 'correcao aprovada lista 09'),
    ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, 'PROMO-KIT-FIBRA-BAMBU', 'Fibra bambu', 'plasticos|ecologicos', 'correcao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-FIBRA-CAFE', 'Fibra café', 'plasticos|ecologicos', 'correcao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-FIBRA-DE-BAMBU', 'Fibra de Bambu', 'plasticos|ecologicos', 'correcao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-FIBRA-DE-CAFE', 'Fibra de Café', 'plasticos|ecologicos', 'correcao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-FIBRA-DE-TRIGO', 'Fibra de Trigo', 'plasticos|ecologicos', 'sugestao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-FIBRA-DE-TRIGO', 'Fibra de Trigo', 'plasticos|ecologicos', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-INOX', 'Inox', 'aco-inox', 'sugestao aprovada lista 09'),
    ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, 'PROMO-KIT-INOX', 'Inox', 'aco-inox', 'sugestao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-INOX', 'Inox', 'aco-inox', 'sugestao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-LIGA-METALICA', 'Liga metálica', 'metal|generico', 'correcao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-LINHO', 'Linho', 'fibras|naturais', 'sugestao aprovada lista 09'),
    ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, 'PROMO-KIT-MADEIRA-EUCALIPTO', 'Madeira eucalipto', 'madeira', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-METAL-CROMADO', 'Metal Cromado', 'metal|generico', 'correcao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-NYLON-190T', 'Nylon 190T', 'nylon', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-PALHA', 'Palha', 'fibras|naturais', 'sugestao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-PALHA-DE-TRIGO', 'Palha de Trigo', 'plasticos|ecologicos', 'decisao do dono 06/12'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-PAPEL-RECICLADO', 'Papel reciclado', 'papel|generico', 'correcao aprovada lista 09'),
    ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, 'PROMO-KIT-PAPEL-RECICLADO', 'Papel reciclado', 'papel|generico', 'correcao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-PAPELAO-RECICLADO', 'Papelão reciclado', 'papelao', 'correcao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-PAPELAO-RECICLADO', 'Papelão Reciclado', 'papelao', 'correcao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-PEDRA', 'Pedra', 'pedra', 'correcao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-PEDRA-SABAO', 'Pedra-sabão', 'pedra-sabao', 'correcao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-PEDRA-SABAO', 'Pedra-sabão', 'pedra-sabao', 'correcao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-PET-RECICLADO', 'PET reciclado', 'plastico-rpet', 'correcao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-PLA', 'PLA', 'plastico|generico', 'correcao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-PLASTICO-PALHA-DE-TRIGO', 'Plástico Palha de Trigo', 'plasticos|ecologicos', 'decisao do dono 06/12'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-PLASTICO-PP', 'Plástico PP', 'polipropileno-pp', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-PLASTICO-PS', 'Plástico PS', 'poliestireno-ps', 'correcao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-PLASTICO-RECICLADO', 'Plástico reciclado', 'plastico|generico', 'correcao aprovada lista 09'),
    ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, 'PROMO-KIT-POLIAMIDA', 'Poliamida', 'poliamida', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-POLIESTIRENO', 'Poliestireno', 'poliestireno-ps', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-POLIPROPILENO', 'Polipropileno', 'polipropileno-pp', 'sugestao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-PP', 'PP', 'polipropileno-pp', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-PP', 'PP', 'polipropileno-pp', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-PTFE', 'PTFE', 'plastico|generico', 'correcao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-PU', 'PU', 'couro|sintetico|ecologico', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-PU', 'PU', 'couro|sintetico|ecologico', 'sugestao aprovada lista 09'),
    ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'PROMO-KIT-RPET', 'rPET', 'plastico-rpet', 'sugestao aprovada lista 09'),
    ('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, 'PROMO-KIT-RPET', 'RPET', 'plastico-rpet', 'sugestao aprovada lista 09'),
    ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PROMO-KIT-SINTETICO', 'Sintético', 'couro|sintetico|ecologico', 'sugestao aprovada lista 09')
), alvo AS (
  SELECT n.*, mt.id AS promo_type_id, mt.group_id AS promo_group_id, upper(mg.name) AS grupo
    FROM novos n
    JOIN public.material_types mt ON mt.slug = n.promo_slug
    JOIN public.material_groups mg ON mg.id = mt.group_id
), sm AS (
  INSERT INTO public.supplier_materials (supplier_id, api_material_key, api_material_name, api_material_group, raw_data)
  SELECT supplier_id, api_material_key, api_material_name, grupo,
         jsonb_build_object('origem', '20261205140000_dicionario_material_pecas_kit')
    FROM alvo
  ON CONFLICT (supplier_id, api_material_key) DO NOTHING
  RETURNING id, supplier_id, api_material_key
)
INSERT INTO public.material_equivalences
  (supplier_material_id, promo_type_id, promo_group_id, match_level, match_quality, confidence_score, notes)
SELECT sm.id, a.promo_type_id, a.promo_group_id, 'type', 'manual', 1.0,
       'Kit: ' || a.api_material_name || ' -> ' || a.promo_slug || ' (' || a.nota || ', 05/12/2026)'
  FROM sm JOIN alvo a ON a.supplier_id = sm.supplier_id AND a.api_material_key = sm.api_material_key
ON CONFLICT (supplier_material_id) DO NOTHING;

DO $$
DECLARE v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.supplier_materials
   WHERE raw_data->>'origem' = '20261205140000_dicionario_material_pecas_kit';
  -- So confere onde ha catalogo de material: o replay do E40 roda sobre um banco so com schema.
  IF v_n <> 49 AND EXISTS (SELECT 1 FROM public.material_types) THEN
    RAISE EXCEPTION 'Dicionario: esperava 49 entradas novas, achou %', v_n;
  END IF;
END $$;
