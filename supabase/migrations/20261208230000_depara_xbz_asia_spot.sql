-- Migration: 20261208230000_depara_xbz_asia_spot
-- Rollback: supabase/rollbacks/20261208230000_rollback.sql
-- Depende de: 20261208210000 (coluna supplier_categories.ignorar_na_categorizacao e motor do de-para).
--
-- Etapa 5c da categorizacao (aprovada pelo dono em 08/12/2026): XBZ, Asia Import e Spot | Stricker no
-- motor de de-para de categoria. Analise em ~/projetos/_tmp/claude/depara_0812 (revisao) e depara_5c.
-- Os tres fornecedores chegam em products por fn_promote_padronizacao (fn_promote_supplier,
-- fn_pipeline_promote_tick, process_pending_batches e fn_spot_process_ref chamam essa funcao), mas o
-- de-para deles nunca era lido: so a So Marcas tinha o campo de categoria em supplier_field_mappings, e o
-- motor so sabia ler um campo texto do raw separado por '|'. O codigo de cada um esta em outro formato:
-- - Asia Import: chaves do objeto raw_data->'categorias' (ex.: {"120": "Canetas", "196": "Escritorio"});
-- - Spot | Stricker: raw_data TypeCode + '_' + SubTypeCode (ex.: 10_1010) e TypeCode sozinho (ex.: 10);
-- - XBZ: o raw nao traz categoria (WebTipo vazio); o caminho do site fica na padronizacao, em
--   produtos_padronizacao.supplier_categories[*].path (ex.: /brindes/Canetas).
-- O que muda:
-- 1. fn_depara_categoria: le os codigos conforme supplier_field_mappings.transform_type (split_pipe,
--    json_object_keys, concat, direct, padronizacao_json_array) e devolve o destino mais especifico.
--    fn_promote_padronizacao passa a chamar essa funcao; a regra continua a da 20261208210000 (ignora
--    codigos marcados, fica com o no mais fundo, nunca tira produto de subcategoria final, WARNING em
--    erro). So Marcas: mesmo campo, mesma separacao por '|', mesmo resultado.
-- 2. Campo de categoria cadastrado para os 3 fornecedores.
-- 3. Revisao do de-para (depara_revisao.tsv): codigos TROCAR religados ao destino revisado; codigos
--    GENERICO (vitrines e codigos que misturam tipos de produto) marcados para ignorar; codigos MAE
--    mantidos (o produto fica na categoria-mae e vai para a fila de revisao humana).
--    Corrigido depois da simulacao: Spot 5, 7, 9 e 0038 (linhas que misturam mochila/mala/pasta,
--    chaveiro/porta-cartao e sacola/bolsa termica) tambem ignorados; Asia 105 (Mochilas) sai da folha
--    Mochila Notebook para a mae Mochilas. Os codigos xbz-* (nome da nossa propria categoria) nao sao lidos.
-- Destinos que so existem depois da 20261208160000 (categorias etapa 4) sao resolvidos na hora; o que
-- nao for achado sai num NOTICE e o codigo fica como estava (19 destinos dependem dela).
-- Simulacao na copia do banco (02/12, com 160000+210000) contra as decisoes produto a produto da etapa 3:
-- subcategoria final certa XBZ 14/31, Asia 15/30, Spot 140/154; categoria-mae no ramo certo XBZ 286/324,
-- Asia 82/98, Spot 298/319. So Marcas: o de-para escolhe o mesmo destino para os 1402 produtos.
-- Produtos com category_id travado nao sao tocados (regra de sempre).

-- copia do de-para dos 3 fornecedores antes da mudanca (rollback)
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_depara_xbz_asia_spot_20261208 AS
SELECT sc.supplier_id, sc.id AS supplier_category_id, sc.supplier_code, sc.ignorar_na_categorizacao,
       scm.id AS mapping_id, scm.category_id
  FROM public.supplier_categories sc
  LEFT JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
 WHERE sc.supplier_id IN ('d6718a29-e954-4c1b-bd84-03ea24884900',
                          'd2734e23-d633-4819-bb15-e51aa44e2118',
                          'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0');
ALTER TABLE public._bkp_depara_xbz_asia_spot_20261208 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_depara_xbz_asia_spot_20261208 FROM PUBLIC, anon, authenticated;

-- Destino do de-para para um produto (sem olhar a categoria atual). Usada por fn_promote_padronizacao.
CREATE OR REPLACE FUNCTION public.fn_depara_categoria(p_supplier_id uuid, p_raw jsonb, p_pad jsonb)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH m AS (
    SELECT sfm.source_field, sfm.transform_type, sfm.transform_config, COALESCE(sfm.priority, 100) AS prio
      FROM public.supplier_field_mappings sfm
     WHERE sfm.supplier_id = p_supplier_id
       AND sfm.target_field = 'categories'
  ), codigos AS (
    -- campo texto do raw com varios codigos separados por '|' (So Marcas: matriz_de_categorias, split_pipe).
    -- E o comportamento de antes para qualquer outro transform_type.
    SELECT e.code, m.prio, e.ord
      FROM m, unnest(string_to_array(COALESCE(p_raw ->> m.source_field, ''), '|')) WITH ORDINALITY AS e(code, ord)
     WHERE COALESCE(m.transform_type, '') NOT IN ('json_object_keys', 'concat', 'direct', 'padronizacao_json_array')
    UNION ALL
    -- chaves de um objeto do raw (Asia Import: categorias)
    SELECT k.code, m.prio, k.ord
      FROM m, jsonb_object_keys(CASE WHEN jsonb_typeof(p_raw -> m.source_field) = 'object'
                                     THEN p_raw -> m.source_field ELSE '{}'::jsonb END) WITH ORDINALITY AS k(code, ord)
     WHERE m.transform_type = 'json_object_keys'
    UNION ALL
    -- campos do raw unidos por um separador; vazio se faltar algum (Spot: TypeCode_SubTypeCode)
    SELECT (SELECT CASE WHEN bool_and(NULLIF(BTRIM(p_raw ->> f.campo), '') IS NOT NULL)
                        THEN string_agg(BTRIM(p_raw ->> f.campo), COALESCE(m.transform_config ->> 'separador', '_') ORDER BY f.o) END
              FROM jsonb_array_elements_text(m.transform_config -> 'campos') WITH ORDINALITY AS f(campo, o)),
           m.prio, 1
      FROM m
     WHERE m.transform_type = 'concat'
    UNION ALL
    -- um campo do raw como esta (Spot: TypeCode)
    SELECT p_raw ->> m.source_field, m.prio, 1
      FROM m
     WHERE m.transform_type = 'direct'
    UNION ALL
    -- uma chave de cada elemento de uma lista jsonb da padronizacao (XBZ: supplier_categories[*].path)
    SELECT a.el ->> (m.transform_config ->> 'chave'), m.prio, a.ord
      FROM m, jsonb_array_elements(CASE WHEN jsonb_typeof(p_pad -> m.source_field) = 'array'
                                        THEN p_pad -> m.source_field ELSE '[]'::jsonb END) WITH ORDINALITY AS a(el, ord)
     WHERE m.transform_type = 'padronizacao_json_array'
  )
  SELECT scm.category_id
    FROM codigos e
    JOIN public.supplier_categories sc
      ON sc.supplier_id = p_supplier_id AND TRIM(sc.supplier_code) = TRIM(e.code)
     AND NOT sc.ignorar_na_categorizacao
    JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
    JOIN public.categories c ON c.id = scm.category_id AND c.is_active
   WHERE TRIM(COALESCE(e.code, '')) <> ''
   ORDER BY c.level DESC NULLS LAST, e.prio, e.ord
   LIMIT 1;
$$;
COMMENT ON FUNCTION public.fn_depara_categoria(uuid, jsonb, jsonb) IS
  'De-para de categoria do fornecedor: le os codigos do campo de categoria (supplier_field_mappings, target_field=categories) e devolve o destino mais especifico, ignorando codigos marcados. Nao olha a categoria atual do produto.';
REVOKE ALL ON FUNCTION public.fn_depara_categoria(uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_depara_categoria(uuid, jsonb, jsonb) TO service_role;

DO $$
DECLARE
  v_xbz  constant uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_asia constant uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_spot constant uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_campos int := 0; v_ign int := 0; v_troca int := 0; v_n int;
  v_faltou text := ''; v_faltou_nova text := ''; v_sem_codigo text := '';
  x record; v_sup uuid; v_sc uuid; v_cat uuid;
BEGIN
  -- 1. campo de categoria de cada fornecedor (o marcador em transform_config permite o rollback)
  FOR x IN SELECT * FROM (VALUES
    (v_asia, 'categorias', 'json_object_keys', '{}'::jsonb, 23),
    (v_spot, 'TypeCode_SubTypeCode', 'concat', '{"campos": ["TypeCode", "SubTypeCode"], "separador": "_"}'::jsonb, 22),  -- par (mais especifico) vence o empate
    (v_spot, 'TypeCode', 'direct', '{}'::jsonb, 23),
    (v_xbz, 'supplier_categories', 'padronizacao_json_array', '{"chave": "path"}'::jsonb, 23)
  ) AS t(sup, campo, tipo, cfg, prio) LOOP
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = x.sup);
    INSERT INTO public.supplier_field_mappings
      (supplier_id, source_field, source_path, target_table, target_field, transform_type, transform_config, is_active, priority)
    VALUES (x.sup, x.campo, NULL, 'product_categories', 'categories', x.tipo,
            x.cfg || '{"migration": "20261208230000"}'::jsonb, true, x.prio)
    ON CONFLICT (supplier_id, source_field, target_table, target_field) DO NOTHING;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n = 0 THEN
      RAISE NOTICE 'Campo de categoria % do fornecedor % ja existia: mantido como estava', x.campo, x.sup;
    END IF;
    v_campos := v_campos + v_n;
  END LOOP;

  -- 2. codigos GENERICO da revisao: vitrines e codigos que misturam tipos de produto
  UPDATE public.supplier_categories sc SET ignorar_na_categorizacao = true
    FROM (VALUES
    ('a', '186'),
    ('a', '190'),
    ('a', '120'),
    ('a', '123'),
    ('a', '191'),
    ('a', '138'),
    ('a', '374'),
    ('a', '320'),
    ('a', '137'),
    ('a', '289'),
    ('a', '388'),
    ('a', '396'),
    ('a', '155'),
    ('a', '301'),
    ('a', '15'),
    ('a', '277'),
    ('a', '157'),
    ('s', '10'),
    ('s', '5'),
    ('s', '9'),
    ('s', '7'),
    ('s', '11'),
    ('s', '6'),
    ('s', '0028'),
    ('s', '4_163'),
    ('s', '10_1004'),
    ('s', '12'),
    ('s', '3_132'),
    ('s', '0032'),
    ('s', '4_16'),
    ('s', '0033'),
    ('s', '9_1050'),
    ('s', '0037'),
    ('s', '3_139'),
    ('s', '4_1631'),
    ('s', '0038'),
    ('s', '2_01301'),
    ('s', '0034'),
    ('s', '4_1630'),
    ('s', '5_200'),
    ('s', '7_08122'),
    ('s', '6_23'),
    ('s', '0040'),
    ('s', '11_0290'),
    ('s', '0039'),
    ('s', '0030_1631'),
    ('s', '5_1130'),
    ('s', '0028_0910'),
    ('s', '0029_132'),
    ('s', '0029_139'),
    ('s', '8_104'),
    ('s', '9_204'),
    ('s', '0030_1630'),
    ('s', '0033_1050'),
    ('s', '0034_029'),
    ('s', '0037_231'),
    ('s', '10_104'),
    ('s', '19'),
    ('s', '6_1130'),
    ('s', '7_011'),
    ('s', '8_2049'),
    ('s', '0028_029'),
    ('s', '0028_50'),
    ('s', '0030_163'),
    ('s', '0033_190'),
    ('s', '0036_1030'),
    ('s', '0037_029'),
    ('s', '0038_08122'),
    ('s', '10_1033'),
    ('s', '3_151'),
    ('s', '5_173'),
    ('s', '5_174'),
    ('s', '5_2040'),
    ('s', '8_1033'),
    ('s', '8_231'),
    ('s', '9_105'),
    ('s', '0028_242'),
    ('s', '0032_1130'),
    ('s', '0032_17'),
    ('s', '0032_170'),
    ('s', '0032_200'),
    ('s', '0033_11'),
    ('s', '0034_1130'),
    ('s', '0035_1004'),
    ('s', '0035_104'),
    ('s', '0036_50'),
    ('s', '0037_1130'),
    ('s', '0037_23'),
    ('s', '0039_072'),
    ('s', '12_011'),
    ('s', '19_1004'),
    ('s', '4_011'),
    ('s', '5_105'),
    ('s', '5_170'),
    ('s', '5_20'),
    ('s', '6_11'),
    ('s', '7_104'),
    ('s', '7_153'),
    ('s', '8_50'),
    ('s', '0'),
    ('s', '0_50'),
    ('s', '9999'),
    ('s', '9999_50'),
    ('x', '/brindes/Linha-Ecologica'),
    ('x', '/brindes/Malas-Mochilas-Bolsas'),
    ('x', '/brindes/Blocos-e-Cadernetas'),
    ('x', '/brindes/Copos'),
    ('x', '/brindes/Necessaires'),
    ('x', '/brindes/Sacolas-e-Sacochilas'),
    ('x', '/brindes/Bar-e-Bebidas'),
    ('x', '/brindes/Estojos'),
    ('x', '/brindes/Canecas'),
    ('x', '/brindes/Linha-Feminina'),
    ('x', '/brindes/Cuidados-Pessoais'),
    ('x', '/brindes/Informatica-e-Telefonia'),
    ('x', '/brindes/Ferramentas'),
    ('x', '/brindes/Kit-Churrasco'),
    ('x', '/brindes/Verao'),
    ('x', '/brindes/Porta-documentos-e-ID'),
    ('x', '/brindes/Lanternas-e-Luminarias'),
    ('x', '/brindes/Pastas'),
    ('x', '/brindes/Linha-Pet'),
    ('x', '/brindes/Linha-Masculina')
    ) AS t(f, code)
   WHERE sc.supplier_id = CASE t.f WHEN 'x' THEN v_xbz WHEN 'a' THEN v_asia ELSE v_spot END
     AND sc.supplier_code = t.code
     AND NOT sc.ignorar_na_categorizacao;
  GET DIAGNOSTICS v_ign = ROW_COUNT;

  -- 3. codigos TROCAR da revisao: um destino por codigo, resolvido pelo caminho na hora de aplicar
  FOR x IN SELECT * FROM (VALUES
    ('a', '105', 'PAPELARIA | ESCRITÓRIO > MOCHILAS', False),
    ('a', '400', 'BAR | COZINHA > CANECAS > CANECAS | INOX | METAL', False),
    ('a', '129', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > BOLSAS DE VIAGEM', False),
    ('a', '401', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO', False),
    ('a', '402', 'BAR | COZINHA > CANECAS > CANECAS | PLÁSTICO', False),
    ('a', '144', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > TÉRMICOS | COSTURÁVEIS > MOCHILA TÉRMICA', False),
    ('s', '10_1010', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '5_1731', 'PAPELARIA | ESCRITÓRIO > MOCHILAS > MOCHILA NOTEBOOK', False),
    ('s', '9_193', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | TNT (NON-WOVEN)', False),
    ('s', '0028_1201', 'AGRO > CUTELARIA > CANIVETES | IMPORTADOS', False),
    ('s', '0035_1010', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '9_19', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | ALGODÃO', False),
    ('s', '0032_1731', 'PAPELARIA | ESCRITÓRIO > MOCHILAS > MOCHILA NOTEBOOK', False),
    ('s', '4_172', 'PAPELARIA | ESCRITÓRIO > PASTAS | DOCUMENTOS', True),
    ('s', '5_2042', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > BOLSAS DE VIAGEM', False),
    ('s', '12_01601', 'PAPELARIA | ESCRITÓRIO > MATERIAL ESCOLAR', True),
    ('s', '7_0810', 'CHAVEIROS > CHAVEIROS | METAL', False),
    ('s', '0033_193', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | TNT (NON-WOVEN)', False),
    ('s', '10_10112', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '3_111', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS > CARTEIRA | PORTA CARTÃO | COURO ECOLÓGICO', False),
    ('s', '7_111', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS > CARTEIRA | PORTA CARTÃO | COURO ECOLÓGICO', False),
    ('s', '8_031', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > MANTA | MINI COBERTOR', False),
    ('s', '0033_19', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | ALGODÃO', False),
    ('s', '0034_1201', 'AGRO > CUTELARIA > CANIVETES | IMPORTADOS', False),
    ('s', '10_101', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '12_016', 'PAPELARIA | ESCRITÓRIO > LÁPIS > LÁPIS COM BORRACHA', False),
    ('s', '2_017', 'EMBALAGENS > EMBALAGEM | CANETAS > CAIXA EM PAPEL CARTÃO', False),
    ('s', '5_1730', 'PAPELARIA | ESCRITÓRIO > PASTAS | NOTEBOOK | TABLET', True),
    ('s', '0028_00421', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > ACESSÓRIOS | TREINO', True),
    ('s', '0028_230', 'VEÍCULOS', False),
    ('s', '0029_1131', 'TECNOLOGIA | ELETRÔNICOS > BOLSAS | ESTOJOS | ELETRÔNICOS', True),
    ('s', '0029_174', 'TECNOLOGIA | ELETRÔNICOS > BOLSAS | ESTOJOS | ELETRÔNICOS', True),
    ('s', '0032_1730', 'PAPELARIA | ESCRITÓRIO > PASTAS | NOTEBOOK | TABLET', True),
    ('s', '10_10111', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '11_0911', 'JOGOS E BRINQUEDOS > BRINQUEDOS | RECREAÇÃO', True),
    ('s', '12_1591', 'JOGOS E BRINQUEDOS > EDUCATIVOS | COLORIR', True),
    ('s', '0028_031', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > MANTA | MINI COBERTOR', False),
    ('s', '0028_101', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '0028_1010', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '0028_120', 'AGRO > CUTELARIA > CANIVETES | IMPORTADOS', False),
    ('s', '0028_180', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > CORRIDA', False),
    ('s', '0029_061', 'UTENSÍLIOS | DECORAÇÃO > RELÓGIOS | MESA', False),
    ('s', '0030_172', 'PAPELARIA | ESCRITÓRIO > PASTAS | DOCUMENTOS', True),
    ('s', '0031_1571', 'PAPELARIA | ESCRITÓRIO > MATERIAL ESCOLAR', True),
    ('s', '0032_171', 'PAPELARIA | ESCRITÓRIO > PASTAS | CONVENÇÃO', True),
    ('s', '0032_2042', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > BOLSAS DE VIAGEM', False),
    ('s', '0036_031', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > MANTA | MINI COBERTOR', False),
    ('s', '0036_1010', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '0036_1201', 'AGRO > CUTELARIA > CANIVETES | IMPORTADOS', False),
    ('s', '0036_19', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | ALGODÃO', False),
    ('s', '0037_031', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > MANTA | MINI COBERTOR', False),
    ('s', '0038_0270', 'FESTAS | EVENTOS', False),
    ('s', '0039_1571', 'PAPELARIA | ESCRITÓRIO > MATERIAL ESCOLAR', True),
    ('s', '0039_1591', 'JOGOS E BRINQUEDOS > EDUCATIVOS | COLORIR', True),
    ('s', '10_1012', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SHAKEIRA | COQUETELEIRA', False),
    ('s', '11_0253', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS > BONÉS > CHAPÉU | PANAMÁ', True),
    ('s', '11_1131', 'TECNOLOGIA | ELETRÔNICOS > BOLSAS | ESTOJOS | ELETRÔNICOS', True),
    ('s', '12_1010', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '19_193', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | TNT (NON-WOVEN)', False),
    ('s', '2_150', 'EMBALAGENS > EMBALAGEM | CANETAS > CAIXA EM PAPEL CARTÃO', False),
    ('s', '2_1531', 'PAPELARIA | ESCRITÓRIO > PORTA CANETA (ORGANIZADOR)', False),
    ('s', '4_175', 'PAPELARIA | ESCRITÓRIO > PASTAS | DOCUMENTOS', True),
    ('s', '5_171', 'PAPELARIA | ESCRITÓRIO > PASTAS | CONVENÇÃO', True),
    ('s', '5_19', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | ALGODÃO', False),
    ('s', '6_0522', 'SAÚDE | BELEZA | BEM ESTAR > KIT BANHO | KIT SPA', False),
    ('s', '6_19', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | ALGODÃO', False),
    ('s', '7_0417', 'UTENSÍLIOS | DECORAÇÃO > LUMINÁRIAS', False),
    ('s', '8_1010', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', False),
    ('s', '0038_080', 'PAPELARIA | ESCRITÓRIO > IDENTIFICAÇÃO > CORDÃO | CRACHÁ', False),
    ('s', '2_016', 'PAPELARIA | ESCRITÓRIO > LÁPIS > LÁPIS COM BORRACHA', False),
    ('s', '2_1571', 'PAPELARIA | ESCRITÓRIO > MATERIAL ESCOLAR', True),
    ('x', '/brindes/Bolsas-Termicas', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > TÉRMICOS | COSTURÁVEIS > BOLSA TÉRMICA', False),
    ('x', '/brindes/Lapis-e-Lapiseiras', 'PAPELARIA | ESCRITÓRIO > LÁPIS > LÁPIS COM BORRACHA', False)
  ) AS t(f, code, caminho, nova) LOOP
    v_sup := CASE x.f WHEN 'x' THEN v_xbz WHEN 'a' THEN v_asia ELSE v_spot END;
    SELECT id INTO v_sc FROM public.supplier_categories WHERE supplier_id = v_sup AND supplier_code = x.code;
    IF v_sc IS NULL THEN v_sem_codigo := v_sem_codigo || x.f || ':' || x.code || '; '; CONTINUE; END IF;
    SELECT id INTO v_cat FROM public.categories
     WHERE is_active AND upper(full_path_readable) = upper(x.caminho) LIMIT 1;
    IF v_cat IS NULL THEN
      IF x.nova THEN v_faltou_nova := v_faltou_nova || x.f || ':' || x.code || ' -> ' || x.caminho || '; ';
      ELSE v_faltou := v_faltou || x.f || ':' || x.code || ' -> ' || x.caminho || '; '; END IF;
      CONTINUE;
    END IF;
    UPDATE public.supplier_category_mappings SET category_id = v_cat
     WHERE id = (SELECT id FROM public.supplier_category_mappings WHERE supplier_category_id = v_sc ORDER BY created_at LIMIT 1);
    IF NOT FOUND THEN
      INSERT INTO public.supplier_category_mappings (supplier_category_id, category_id, confidence)
      VALUES (v_sc, v_cat, 1.00);
    END IF;
    v_troca := v_troca + 1;
  END LOOP;

  RAISE NOTICE 'De-para XBZ/Asia/Spot: % campos de categoria cadastrados, % codigos marcados para ignorar, % codigos religados',
    v_campos, v_ign, v_troca;
  IF v_faltou_nova <> '' THEN
    RAISE NOTICE 'Destino ainda nao existe (depende da 20261208160000, categorias etapa 4); codigo mantido: %', v_faltou_nova;
  END IF;
  IF v_faltou <> '' THEN
    RAISE NOTICE 'Destino nao encontrado; codigo mantido: %', v_faltou;
  END IF;
  IF v_sem_codigo <> '' THEN
    RAISE NOTICE 'Codigo do fornecedor nao encontrado: %', v_sem_codigo;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION "public"."fn_promote_padronizacao"("p_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  s        public.produtos_padronizacao%ROWTYPE;
  v_pid    uuid;
  v_org    uuid;
  v_locked text[];
  v_is_new boolean := false;
  v_cat_id   uuid    := NULL;
  v_raw      jsonb;
  v_existing_cat uuid := NULL;
  v_min_qty  integer := NULL;
  v_display_name text;
BEGIN
  SELECT * INTO s FROM public.produtos_padronizacao WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'padronizacao_nao_encontrada', 'id', p_id);
  END IF;
  IF s.status <> 'standardized' THEN
    RETURN jsonb_build_object('success', false, 'error', 'status_invalido', 'status', s.status);
  END IF;

  PERFORM set_config('app.write_source',     'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true',     true);

  v_display_name := public.fn_display_product_name(s.name);

  SELECT id, locked_fields, category_id INTO v_pid, v_locked, v_existing_cat
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  IF v_pid IS NULL THEN
    v_is_new := true;
    SELECT organization_id INTO v_org FROM public.suppliers WHERE id = s.supplier_id;
    INSERT INTO public.products (organization_id, supplier_id, supplier_reference, sku, name, is_active, product_type, category_id)
    VALUES (v_org, s.supplier_id, s.supplier_reference,
            COALESCE(s.supplier_reference, s.name),
            COALESCE(v_display_name, s.name, 'Produto ' || s.supplier_reference),
            true, 'product', 'c0000000-0000-0000-0000-000000000000')
    RETURNING id, locked_fields INTO v_pid, v_locked;
  END IF;

  v_locked := COALESCE(v_locked, '{}');

  -- Categoria pelo de-para do fornecedor (20261208210000; leitura dos codigos em fn_depara_categoria desde a
  -- 20261208230000). Le todos os codigos do campo de categoria do fornecedor, no formato de cada um
  -- (supplier_field_mappings.transform_type), ignora os codigos marcados em
  -- supplier_categories.ignorar_na_categorizacao (vitrines comerciais e codigos que misturam tipos de
  -- produto) e fica com o destino mais especifico (nivel mais fundo; empate: ordem do fornecedor).
  IF NOT ('category_id' = ANY(v_locked)) THEN
    BEGIN
      IF s.raw_id IS NOT NULL THEN
        SELECT spr.raw_data INTO v_raw FROM public.supplier_products_raw spr WHERE spr.id = s.raw_id;
      END IF;
      v_cat_id := public.fn_depara_categoria(s.supplier_id, v_raw, to_jsonb(s));
    EXCEPTION WHEN OTHERS THEN
      -- nao derruba a importacao, mas deixa rastro no log do banco (antes era engolido em silencio)
      RAISE WARNING 'fn_promote_padronizacao: de-para de categoria falhou (padronizacao %): %', p_id, SQLERRM;
      v_cat_id := NULL;
    END;
  END IF;

  -- O de-para so aprofunda: com categoria atual, so aceita destino que fique EMBAIXO dela (mais
  -- especifico, mesmo ramo). Nunca tira produto de subcategoria final, nunca sobe de nivel e nunca
  -- troca de ramo sozinho; o que nao chega a uma subcategoria final fica para revisao humana.
  -- "Outros" (c0000000-...0000, sem subcategorias) e categoria desativada contam como SEM categoria:
  -- senao o produto que caiu ali nunca sai, mesmo depois de cadastrar o codigo do fornecedor.
  IF v_cat_id IS NOT NULL AND v_existing_cat IS NOT NULL AND v_cat_id <> v_existing_cat
     AND v_existing_cat <> 'c0000000-0000-0000-0000-000000000000'::uuid
     AND EXISTS (SELECT 1 FROM public.categories ce WHERE ce.id = v_existing_cat AND ce.is_active)
     AND NOT EXISTS (
       WITH RECURSIVE acima AS (
         SELECT k.id, k.parent_id, 1 AS n FROM public.categories k WHERE k.id = v_cat_id
         UNION ALL
         SELECT c.id, c.parent_id, a.n + 1 FROM public.categories c JOIN acima a ON c.id = a.parent_id WHERE a.n < 20
       )
       SELECT 1 FROM acima WHERE acima.parent_id = v_existing_cat
     ) THEN
    v_cat_id := NULL;
  END IF;

  IF v_cat_id IS NULL AND v_existing_cat IS NULL AND NOT ('category_id' = ANY(v_locked)) THEN
    v_cat_id := public.fn_promote_category_fallback(s.name);
  END IF;

  IF s.min_quantity IS NOT NULL THEN
    SELECT GREATEST(s.min_quantity, COALESCE(c.min_order_quantity, 1))
    INTO v_min_qty
    FROM public.categories c
    WHERE c.id = COALESCE(v_cat_id,
        (SELECT category_id FROM public.products WHERE id = v_pid));
    v_min_qty := COALESCE(v_min_qty, s.min_quantity);
  END IF;

  UPDATE public.products p SET
    sku                = COALESCE(p.sku, s.supplier_reference, s.name),
    name               = CASE WHEN 'name'               = ANY(v_locked) THEN p.name               ELSE COALESCE(v_display_name, s.name, p.name)           END,
    description        = CASE WHEN 'description'        = ANY(v_locked) THEN p.description        ELSE COALESCE(s.description,        p.description)        END,
    short_description  = CASE WHEN 'short_description'  = ANY(v_locked) THEN p.short_description  ELSE COALESCE(s.short_description,  p.short_description)  END,
    cost_price         = CASE WHEN 'cost_price'         = ANY(v_locked) THEN p.cost_price         ELSE COALESCE(NULLIF(s.cost_price,      0), p.cost_price)      END,
    suggested_price    = CASE WHEN 'suggested_price'    = ANY(v_locked) THEN p.suggested_price    ELSE COALESCE(NULLIF(s.suggested_price, 0), p.suggested_price) END,
    stock_quantity     = CASE WHEN 'stock_quantity'     = ANY(v_locked) THEN p.stock_quantity     ELSE COALESCE(s.stock_quantity,     p.stock_quantity)     END,
    min_quantity       = CASE WHEN 'min_quantity'       = ANY(v_locked) THEN p.min_quantity
                              WHEN v_min_qty IS NOT NULL                THEN v_min_qty
                              ELSE COALESCE(s.min_quantity, p.min_quantity)              END,
    primary_image_url  = CASE
      WHEN 'primary_image_url' = ANY(v_locked)        THEN p.primary_image_url
      WHEN p.primary_image_url LIKE '%imagedelivery%' THEN p.primary_image_url
      ELSE COALESCE(s.primary_image_url, p.primary_image_url)
    END,
    images             = CASE WHEN 'images'             = ANY(v_locked) THEN p.images             ELSE COALESCE(s.images,             p.images)             END,
    ncm_code           = CASE WHEN 'ncm_code'           = ANY(v_locked) THEN p.ncm_code           ELSE COALESCE(NULLIF(s.ncm_code,'00000000'), p.ncm_code)  END,
    weight_g           = CASE WHEN 'weight_g'           = ANY(v_locked) THEN p.weight_g           ELSE COALESCE(NULLIF(s.weight_g,   0), p.weight_g)   END,
    height_cm          = CASE WHEN 'height_cm'          = ANY(v_locked) THEN p.height_cm          ELSE COALESCE(NULLIF(s.height_cm,  0), p.height_cm)  END,
    width_cm           = CASE WHEN 'width_cm'           = ANY(v_locked) THEN p.width_cm           ELSE COALESCE(NULLIF(s.width_cm,   0), p.width_cm)   END,
    length_cm          = CASE WHEN 'length_cm'          = ANY(v_locked) THEN p.length_cm          ELSE COALESCE(NULLIF(s.length_cm,  0), p.length_cm)  END,
    circumference_cm   = CASE WHEN 'circumference_cm'   = ANY(v_locked) THEN p.circumference_cm   ELSE COALESCE(NULLIF(s.circumference_cm, 0), p.circumference_cm) END,
    diameter_cm        = CASE WHEN 'diameter_cm'        = ANY(v_locked) THEN p.diameter_cm        ELSE COALESCE(NULLIF(s.diameter_cm, 0), p.diameter_cm) END,
    dimensions_display = CASE WHEN 'dimensions_display' = ANY(v_locked) THEN p.dimensions_display ELSE COALESCE(s.dimensions_display, p.dimensions_display) END,
    box_length_cm      = CASE WHEN 'box_length_cm'      = ANY(v_locked) THEN p.box_length_cm      ELSE COALESCE(s.box_length_cm,      p.box_length_cm)      END,
    box_width_cm       = CASE WHEN 'box_width_cm'       = ANY(v_locked) THEN p.box_width_cm       ELSE COALESCE(s.box_width_cm,       p.box_width_cm)       END,
    box_height_cm      = CASE WHEN 'box_height_cm'      = ANY(v_locked) THEN p.box_height_cm      ELSE COALESCE(s.box_height_cm,      p.box_height_cm)      END,
    box_weight_kg      = CASE WHEN 'box_weight_kg'      = ANY(v_locked) THEN p.box_weight_kg      ELSE COALESCE(s.box_weight_kg,      p.box_weight_kg)      END,
    box_volume_cm3     = CASE WHEN 'box_volume_cm3'     = ANY(v_locked) THEN p.box_volume_cm3     ELSE COALESCE(s.box_volume_cm3,     p.box_volume_cm3)     END,
    box_quantity       = CASE WHEN 'box_quantity'       = ANY(v_locked) THEN p.box_quantity       ELSE COALESCE(s.box_quantity,       p.box_quantity)       END,
    box_inner_quantity = CASE WHEN 'box_inner_quantity' = ANY(v_locked) THEN p.box_inner_quantity ELSE COALESCE(s.box_inner_quantity, p.box_inner_quantity) END,
    brand              = CASE WHEN 'brand'              = ANY(v_locked) THEN p.brand              ELSE COALESCE(s.brand,              p.brand)              END,
    packing_type       = CASE WHEN 'packing_type'       = ANY(v_locked) THEN p.packing_type       ELSE COALESCE(s.packing_type,       p.packing_type)       END,
    repacking_type     = CASE WHEN 'repacking_type'     = ANY(v_locked) THEN p.repacking_type     ELSE COALESCE(s.repacking_type,     p.repacking_type)     END,
    capacities         = CASE WHEN 'capacities'         = ANY(v_locked) THEN p.capacities         ELSE COALESCE(s.capacities,         p.capacities)         END,
    capacity_ml        = CASE WHEN 'capacity_ml'        = ANY(v_locked) THEN p.capacity_ml        ELSE COALESCE(NULLIF(s.capacity_ml, 0), p.capacity_ml) END,
    ipi_rate           = CASE WHEN 'ipi_rate'           = ANY(v_locked) THEN p.ipi_rate           ELSE COALESCE(s.ipi_rate,           p.ipi_rate)           END,
    engraving_type     = CASE WHEN 'engraving_type'     = ANY(v_locked) THEN p.engraving_type     ELSE COALESCE(s.engraving_type,     p.engraving_type)     END,
    colors             = CASE WHEN 'colors'             = ANY(v_locked) THEN p.colors             ELSE COALESCE(s.colors,             p.colors)             END,
    combined_sizes     = CASE WHEN 'combined_sizes'     = ANY(v_locked) THEN p.combined_sizes     ELSE COALESCE(s.combined_sizes,     p.combined_sizes)     END,
    box_image          = CASE WHEN 'box_image'          = ANY(v_locked) THEN p.box_image          ELSE COALESCE(s.box_image,          p.box_image)          END,
    is_textil          = CASE WHEN 'is_textil'          = ANY(v_locked) THEN p.is_textil          ELSE COALESCE(s.is_textil,          p.is_textil)          END,
    category_id        = CASE WHEN 'category_id'        = ANY(v_locked) THEN p.category_id        ELSE COALESCE(v_cat_id, v_existing_cat, p.category_id)     END,
    updated_at         = now()
  WHERE p.id = v_pid;

  INSERT INTO public.product_physical (product_id, weight_g, height_cm, width_cm, length_cm, diameter_cm, circumference_cm, capacity_ml)
  VALUES (v_pid, NULLIF(s.weight_g,0), NULLIF(s.height_cm,0), NULLIF(s.width_cm,0), NULLIF(s.length_cm,0), NULLIF(s.diameter_cm,0), NULLIF(s.circumference_cm,0), NULLIF(s.capacity_ml,0))
  ON CONFLICT (product_id) DO UPDATE SET
    weight_g         = COALESCE(public.product_physical.weight_g,         EXCLUDED.weight_g),
    height_cm        = COALESCE(public.product_physical.height_cm,        EXCLUDED.height_cm),
    width_cm         = COALESCE(public.product_physical.width_cm,         EXCLUDED.width_cm),
    length_cm        = COALESCE(public.product_physical.length_cm,        EXCLUDED.length_cm),
    diameter_cm      = COALESCE(public.product_physical.diameter_cm,      EXCLUDED.diameter_cm),
    circumference_cm = COALESCE(public.product_physical.circumference_cm, EXCLUDED.circumference_cm),
    capacity_ml      = COALESCE(public.product_physical.capacity_ml,      EXCLUDED.capacity_ml),
    updated_at       = now();

  UPDATE public.produtos_padronizacao SET status = 'promoted', product_id = v_pid, updated_at = now()
  WHERE id = p_id;

  RETURN jsonb_build_object('success', true, 'created', v_is_new, 'product_id', v_pid);
END;
$$;
