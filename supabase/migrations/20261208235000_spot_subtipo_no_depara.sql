-- Migration: 20261208235000_spot_subtipo_no_depara
-- Rollback: supabase/rollbacks/20261208235000_rollback.sql
-- Depende de: 20261208230000 (fn_depara_categoria e o campo de categoria da Spot), que vem depois da
-- 20261208210000 e da 20261208160000 (categorias etapa 4).
--
-- Regra morta da Spot | Stricker (aprovado pelo dono em 08/12/2026). public.supplier_subtype_category_map
-- (98 subtipos da Spot, chave supplier_id + subtype_desc) so e lida pelo 2o UPDATE de fn_spot_gold_enrich,
-- que casa lower(unaccent(subtype_desc)) com produtos_padronizacao.supplier_subtype (= raw_data SubType) e
-- so age em produto SEM categoria. fn_spot_process_ref chama fn_promote_padronizacao antes, e ela sempre
-- deixa categoria (de-para, fallback por nome ou 'Outros'); por isso a tabela nunca age.
-- Em vez de apagar, o conteudo dela passa a valer no motor de de-para (fn_depara_categoria):
-- 1. Campo SubType da Spot entra como 3o campo de categoria (direct), com prioridade 24: o motor continua
--    ficando com o no mais fundo; em empate de nivel valem os codigos TypeCode_SubTypeCode e TypeCode (23).
-- 2. Cada subtipo vira um codigo da Spot em supplier_categories (supplier_code = texto exato do SubType do
--    raw; os 98 batem com o raw sem precisar de lower/unaccent) com o destino revisado em depara_revisao.tsv:
--    36 OK e 35 MAE mantem o destino da tabela antiga, 9 TROCAR vao para o destino revisado e 18 GENERICO
--    (subtipos que misturam tipos de produto) ficam marcados para ignorar. Destino resolvido pelo caminho
--    (full_path_readable) na hora de aplicar; o que nao for achado sai num NOTICE e o subtipo fica de fora
--    (3 TROCAR dependem da 20261208160000).
--    Corrigido depois da simulacao: 6 subtipos que, nos produtos em que mudariam o destino, levam mais para
--    destino errado do que certo ou tiram produto de destino certo (Acessorios, Artigos para cafe, Chapeus,
--    Conjuntos de Escrita, Sacos Tipo Mochila, Tabuas de Cozinha) tambem ficam marcados para ignorar.
-- 3. supplier_subtype_category_map e fn_spot_gold_enrich ficam de pe (a funcao segue gravando taxonomia,
--    SEO e extras); so ganham COMMENT dizendo que a fonte do de-para da Spot passou a ser
--    supplier_categories/supplier_category_mappings via fn_promote_padronizacao.
-- Simulacao na copia do banco (02/12, com 160000+210000+230000), 1233 produtos Spot: o de-para muda o destino
-- de 35 (T-Shirts 16, Marmitas 13, Memorias Flash 3, Sacos de Compras Algodao 2, Artigos para Vinhos 1),
-- sempre para um no mais fundo; 32 batem com a decisao da etapa 3 ou com a subcategoria final atual, 3 nao
-- (Marmitas 2, Sacos de Compras Algodao 1; os 3 estavam sem destino). Nenhum produto existente muda na
-- importacao (1227 ja estao em subcategoria final e a regra so aprofunda); o ganho vale para produto novo.
-- Produtos com category_id travado ou ja em subcategoria final nao mudam (regra da 20261208230000).

-- copia do de-para da Spot antes da mudanca (rollback)
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_depara_spot_subtipo_20261208 AS
SELECT sc.supplier_id, sc.id AS supplier_category_id, sc.supplier_code, sc.ignorar_na_categorizacao,
       scm.id AS mapping_id, scm.category_id
  FROM public.supplier_categories sc
  LEFT JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
 WHERE sc.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
ALTER TABLE public._bkp_depara_spot_subtipo_20261208 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_depara_spot_subtipo_20261208 FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_spot constant uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  -- corrigidos depois da simulacao (ver cabecalho): ficam gravados, mas marcados para ignorar
  v_ign_sim constant text[] := ARRAY['Acessórios', 'Artigos para café', 'Chapéus', 'Conjuntos de Escrita',
                                     'Sacos Tipo Mochila', 'Tábuas de Cozinha'];
  v_ok int := 0; v_ign int := 0; v_n int; v_ignora boolean;
  v_faltou text := ''; v_faltou_nova text := ''; v_existia text := '';
  x record; v_sc uuid; v_cat uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = v_spot) THEN
    RAISE NOTICE 'Fornecedor Spot | Stricker nao encontrado: nada a fazer';
    RETURN;
  END IF;

  -- 1. campo SubType do raw como campo de categoria (o marcador em transform_config permite o rollback)
  INSERT INTO public.supplier_field_mappings
    (supplier_id, source_field, source_path, target_table, target_field, transform_type, transform_config, is_active, priority)
  VALUES (v_spot, 'SubType', NULL, 'product_categories', 'categories', 'direct',
          '{"migration": "20261208235000"}'::jsonb, true, 24)
  ON CONFLICT (supplier_id, source_field, target_table, target_field) DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 0 THEN
    RAISE NOTICE 'Campo de categoria SubType da Spot ja existia: mantido como estava';
  END IF;

  -- 2. subtipos da tabela antiga como codigos do de-para, com a revisao aplicada
  FOR x IN SELECT * FROM (VALUES
    ('Canecas Térmicas', 'TROCAR', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', false),
    ('Canivetes', 'TROCAR', 'AGRO > CUTELARIA > CANIVETES | IMPORTADOS', false),
    ('Garrafas e Termos', 'TROCAR', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', false),
    ('Garrafas térmicas', 'TROCAR', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', false),
    ('Jogos de Praia', 'TROCAR', 'JOGOS E BRINQUEDOS > BRINQUEDOS | RECREAÇÃO', true),
    ('Lápis de cor', 'TROCAR', 'PAPELARIA | ESCRITÓRIO > MATERIAL ESCOLAR', true),
    ('Panamás', 'TROCAR', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS > BONÉS > CHAPÉU | PANAMÁ', true),
    ('Porta-Cartões', 'TROCAR', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS > CARTEIRA | PORTA CARTÃO | COURO ECOLÓGICO', false),
    ('Porta-Chaves com Função', 'TROCAR', 'CHAVEIROS > CHAVEIROS | METAL', false),
    ('Anti-estress', 'OK', 'MOTIVACIONAL | PREMIAÇÕES', false),
    ('Artigos para café', 'OK', 'BAR | COZINHA > ARTIGOS | CAFÉ > ACESSÓRIOS | CAFÉ', false),
    ('Auscultadores', 'OK', 'TECNOLOGIA | ELETRÔNICOS > FONE DE OUVIDO', false),
    ('Baterias', 'OK', 'TECNOLOGIA | ELETRÔNICOS > CARREGADOR PORTÁTIL (POWERBANK)', false),
    ('Bolsas de Cosméticos', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > NECESSAIRE > NECESSAIRE | BOLSA DE COSMÉTICOS', false),
    ('Caixas de Comprimidos', 'OK', 'SAÚDE | BELEZA | BEM ESTAR > PORTA COMPRIMIDO', false),
    ('Canecas de Vidro', 'OK', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO', false),
    ('Capas de Chuva', 'OK', 'GUARDA CHUVA', false),
    ('Chapéus de Palha', 'OK', 'AGRO > CHAPÉUS > CHAPÉU | PALHA', false),
    ('Coletes', 'OK', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ROUPAS > COLETE | PUFF', false),
    ('Esferográficas em Plástico', 'OK', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | PLÁSTICO', false),
    ('Esferográficas em Plástico e Metal', 'OK', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | SEMI METAL', false),
    ('Ferramentas', 'OK', 'FERRAMENTAS | UTILIDADES > KIT FERRAMENTAS', false),
    ('Garrafas', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', false),
    ('Garrafas - Outros', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > ACADEMIA | FITNESS > SQUEEZE | GARRAFAS', false),
    ('Guarda-Chuvas', 'OK', 'GUARDA CHUVA', false),
    ('Guarda-Chuvas Automáticos', 'OK', 'GUARDA CHUVA', false),
    ('Guarda-Chuvas Manuais', 'OK', 'GUARDA CHUVA', false),
    ('Guarda-Chuvas Retrácteis', 'OK', 'GUARDA CHUVA', false),
    ('Guarda-Sol', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > GUARDA SOL', false),
    ('Lanternas', 'OK', 'FERRAMENTAS | UTILIDADES > LANTERNAS', false),
    ('Mantas', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > MANTA | MINI COBERTOR', false),
    ('Marmitas', 'OK', 'BAR | COZINHA > MARMITAS | LANCHEIRAS', false),
    ('Memórias Flash', 'OK', 'TECNOLOGIA | ELETRÔNICOS > PEN DRIVE', false),
    ('Mochilas para PC/ Tablet', 'OK', 'PAPELARIA | ESCRITÓRIO > MOCHILAS > MOCHILA NOTEBOOK', false),
    ('Porta-Chaves com Lanterna', 'OK', 'CHAVEIROS > CHAVEIROS | MULTI FUNCIONAL', false),
    ('Porta-Chaves em Metal', 'OK', 'CHAVEIROS > CHAVEIROS | METAL', false),
    ('Porta-Chaves em PU', 'OK', 'CHAVEIROS > CHAVEIROS | COURO ECOLÓGICO', false),
    ('Porta-Esferográficas', 'OK', 'PAPELARIA | ESCRITÓRIO > PORTA CANETA (ORGANIZADOR)', false),
    ('Roller em Metal', 'OK', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | METAL > CANETAS | METAL | ROLLER', false),
    ('Sacos de Compras Algodão', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | ALGODÃO', false),
    ('Sacos de Compras Algodão - Dobráveis', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | ALGODÃO', false),
    ('Sacos de Compras Non-woven', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | TNT (NON-WOVEN)', false),
    ('Sacos de Compras Non-woven - Dobráveis', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG > SACOLA | ECOBAG | TNT (NON-WOVEN)', false),
    ('Toalhas de Praia', 'OK', 'ESPORTES | AVENTURA | LAZER | VIAGEM > TOALHAS | PRAIA', false),
    ('Tábuas de Cozinha', 'OK', 'BAR | COZINHA > ARTIGOS | CHURRASCO > ACESSÓRIOS | CHURRASCO > TÁBUA COZINHA', false),
    ('Acessórios', 'MAE', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS', false),
    ('Acessórios de Escrita – Caixas', 'MAE', 'EMBALAGENS > EMBALAGEM | CANETAS', false),
    ('Agendas', 'MAE', 'PAPELARIA | ESCRITÓRIO > AGENDAS', false),
    ('Artigos para Vinhos', 'MAE', 'BAR | COZINHA > ARTIGOS | VINHO', false),
    ('Aventais', 'MAE', 'BAR | COZINHA', false),
    ('Barbecue', 'MAE', 'BAR | COZINHA > ARTIGOS | CHURRASCO', false),
    ('Blocos de Plástico', 'MAE', 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > BLOCOS', false),
    ('Bonés', 'MAE', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS > BONÉS', false),
    ('Canecas', 'MAE', 'BAR | COZINHA > CANECAS', false),
    ('Canecas - Outras', 'MAE', 'BAR | COZINHA > CANECAS', false),
    ('Chapéus', 'MAE', 'AGRO > CHAPÉUS', false),
    ('Conjuntos com 2 postos', 'MAE', 'PAPELARIA | ESCRITÓRIO > CANETAS', false),
    ('Conjuntos de Escrita', 'MAE', 'PAPELARIA | ESCRITÓRIO > CANETAS', false),
    ('Conjuntos de Vinho', 'MAE', 'BAR | COZINHA > ARTIGOS | VINHO > KIT VINHO', false),
    ('Embalagens', 'MAE', 'EMBALAGENS', false),
    ('Escrita', 'MAE', 'PAPELARIA | ESCRITÓRIO > CANETAS', false),
    ('Esferográficas', 'MAE', 'PAPELARIA | ESCRITÓRIO > CANETAS', false),
    ('Esferográficas Ecológicas', 'MAE', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | ECOLÓGICAS', false),
    ('Esferográficas em Metal', 'MAE', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | METAL', false),
    ('Lápis', 'MAE', 'PAPELARIA | ESCRITÓRIO > LÁPIS', false),
    ('Lápis com Bonecos', 'MAE', 'PAPELARIA | ESCRITÓRIO > LÁPIS', false),
    ('Lápis e Lapiseiras', 'MAE', 'PAPELARIA | ESCRITÓRIO > LÁPIS', false),
    ('Mini Colunas', 'MAE', 'TECNOLOGIA | ELETRÔNICOS', false),
    ('Mochilas', 'MAE', 'PAPELARIA | ESCRITÓRIO > MOCHILAS', false),
    ('Notas Adesivas', 'MAE', 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > BLOCOS', false),
    ('Porta-Chaves', 'MAE', 'CHAVEIROS', false),
    ('Porta-Chaves e Lanyards', 'MAE', 'CHAVEIROS', false),
    ('Porta-Chaves em Madeira', 'MAE', 'CHAVEIROS', false),
    ('Porta-Chaves em Plástico', 'MAE', 'CHAVEIROS', false),
    ('Saca Rolhas', 'MAE', 'BAR | COZINHA > ARTIGOS | VINHO', false),
    ('Sacos Tipo Mochila', 'MAE', 'ESPORTES | AVENTURA | LAZER | VIAGEM > ESPORTES > SACOCHILA (MOCHILA SACO)', false),
    ('Sacos de Compras', 'MAE', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG', false),
    ('Sacos de Compras Ecológicos', 'MAE', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG', false),
    ('Suportes para Telemóvel', 'MAE', 'TECNOLOGIA | ELETRÔNICOS', false),
    ('T-Shirts', 'MAE', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ROUPAS > CAMISETAS', false),
    ('Acessórios - Verão', 'GENERICO', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS', false),
    ('Acessórios – Outros', 'GENERICO', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS', false),
    ('Agendas e Blocos', 'GENERICO', 'PAPELARIA | ESCRITÓRIO > AGENDAS', false),
    ('Artigos para chá/café', 'GENERICO', 'BAR | COZINHA > ARTIGOS | CAFÉ', false),
    ('Blocos', 'GENERICO', 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > BLOCOS', false),
    ('Blocos Ecológicos', 'GENERICO', 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > BLOCOS > BLOCOS | ECOLÓGICOS', false),
    ('Blocos com Função', 'GENERICO', 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > BLOCOS', false),
    ('Bolsas Multiusos', 'GENERICO', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > NECESSAIRE > NECESSAIRE | TECIDO', false),
    ('Bolsas Térmicas', 'GENERICO', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > TÉRMICOS | COSTURÁVEIS > BOLSA TÉRMICA', false),
    ('Bolsas Térmicas e Outras Bolsas', 'GENERICO', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > TÉRMICOS | COSTURÁVEIS > BOLSA TÉRMICA', false),
    ('Canecas de Viagem', 'GENERICO', 'BAR | COZINHA > CANECAS', false),
    ('Carregadores e adaptadores', 'GENERICO', 'TECNOLOGIA | ELETRÔNICOS > CARREGADOR PORTÁTIL (POWERBANK)', false),
    ('Esferográficas em Metal e Outros', 'GENERICO', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | SEMI METAL', false),
    ('Espelhos e Escovas', 'GENERICO', 'SAÚDE | BELEZA | BEM ESTAR > ESPELHOS > ESPELHO | BOLSA', false),
    ('Malas e Sacos', 'GENERICO', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > MALAS', false),
    ('Porta-Chaves em Metal e Outro', 'GENERICO', 'CHAVEIROS > CHAVEIROS | METAL', false),
    ('Trolleys', 'GENERICO', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > MALAS', false),
    ('Utilitários de Viagem', 'GENERICO', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > NECESSAIRE > NECESSAIRE | PVC', false)
  ) AS t(subtipo, veredito, caminho, nova) LOOP
    SELECT id INTO v_cat FROM public.categories
     WHERE is_active AND upper(full_path_readable) = upper(x.caminho) LIMIT 1;
    IF v_cat IS NULL THEN
      IF x.nova THEN v_faltou_nova := v_faltou_nova || x.subtipo || ' -> ' || x.caminho || '; ';
      ELSE v_faltou := v_faltou || x.subtipo || ' -> ' || x.caminho || '; '; END IF;
      CONTINUE;
    END IF;
    v_sc := NULL;
    v_ignora := x.veredito = 'GENERICO' OR x.subtipo = ANY(v_ign_sim);
    INSERT INTO public.supplier_categories (supplier_id, supplier_code, supplier_name, level, raw_data, ignorar_na_categorizacao)
    VALUES (v_spot, x.subtipo, x.subtipo, 1,
            jsonb_build_object('origem', 'supplier_subtype_category_map', 'campo_raw', 'SubType',
                               'veredito', x.veredito, 'ignorado_pela_simulacao', x.subtipo = ANY(v_ign_sim),
                               'migration', '20261208235000'),
            v_ignora)
    ON CONFLICT (supplier_id, supplier_code) DO NOTHING
    RETURNING id INTO v_sc;
    IF v_sc IS NULL THEN
      v_existia := v_existia || x.subtipo || '; ';
      CONTINUE;
    END IF;
    INSERT INTO public.supplier_category_mappings (supplier_category_id, category_id, confidence)
    VALUES (v_sc, v_cat, 1.00);
    IF v_ignora THEN v_ign := v_ign + 1; ELSE v_ok := v_ok + 1; END IF;
  END LOOP;

  RAISE NOTICE 'De-para Spot por subtipo: % subtipos ligados, % marcados para ignorar', v_ok, v_ign;
  IF v_faltou_nova <> '' THEN
    RAISE NOTICE 'Destino ainda nao existe (depende da 20261208160000, categorias etapa 4); subtipo fora: %', v_faltou_nova;
  END IF;
  IF v_faltou <> '' THEN
    RAISE NOTICE 'Destino nao encontrado; subtipo fora: %', v_faltou;
  END IF;
  IF v_existia <> '' THEN
    RAISE NOTICE 'Codigo ja existia na Spot; mantido como estava: %', v_existia;
  END IF;
END $$;

COMMENT ON TABLE public.supplier_subtype_category_map IS
  'HISTORICO (desde a migration 20261208235000). Nao e mais a fonte do de-para de categoria da Spot | Stricker: os 98 subtipos foram levados, com a revisao de 08/12/2026, para supplier_categories/supplier_category_mappings (supplier_code = texto do SubType do raw, campo SubType em supplier_field_mappings), que fn_promote_padronizacao le via fn_depara_categoria. Mudar destino de subtipo: la, nao aqui. Esta tabela so e lida pelo 2o UPDATE de fn_spot_gold_enrich, que so age em produto sem categoria (nao acontece depois da promocao) e pelo smoke test T24.';
COMMENT ON FUNCTION public.fn_spot_gold_enrich(uuid, text) IS
  'Enriquecimento Gold da Spot | Stricker (chamada por fn_spot_process_ref depois de fn_promote_padronizacao): grava em products a taxonomia do fornecedor (supplier_type/subtype e codigos, supplier_categories), SEO e campos extras. O UPDATE de categoria por supplier_subtype_category_map so age em produto sem categoria, o que nao acontece depois da promocao; desde a migration 20261208235000 a categoria da Spot vem do de-para em supplier_categories/supplier_category_mappings (fn_depara_categoria, campos TypeCode_SubTypeCode, TypeCode e SubType) e a tabela antiga e so historico.';
