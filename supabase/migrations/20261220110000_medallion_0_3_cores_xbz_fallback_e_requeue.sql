-- Rollback: supabase/rollbacks/20261220110000_rollback.sql
--
-- Bloco 0.3 do plano Medallion (opção A) — destravar os SKUs XBZ em quarentena por cor (chk_padvar_color_id_requer_nome).
-- EMPILHADA sobre o Bloco 0.2 (versão 20261220100000, fn_standardize_variant já com a leitura de estoque do Bronze):
-- esta migration parte do md5 que fn_standardize_variant tem DEPOIS da 0.2 e não deve ser aplicada antes dela.
--
-- CAUSA: a API XBZ manda CorWebPrincipal = '' e CorWebPrincipalId = 0 em SKUs com sufixo -CRU, -FOS, -BRI, -FBA
-- (CodigoComposto). fn_standardize_variant grava color_name = '' no ON CONFLICT DO UPDATE enquanto color_id mantém o
-- UUID antigo via COALESCE(EXCLUDED.color_id, pv.color_id): viola CHECK (color_id IS NULL OR length(trim(color_name)) > 0),
-- o raw vai para failed/quarantined e não sai mais (criterio: process_errors cita chk_padvar_color_id_requer_nome).
--
-- O QUE FAZ:
--   1. Trava de deriva: fn_standardize_variant em produção deve ter o md5 pós-0.2 (ou o pós-0.3, se reaplicada).
--   2. fn_standardize_variant, bloco XBZ: CorWebPrincipal vazio e CorWebPrincipalId '0' viram NULL; sem nome, busca
--      CorPredominante.NomeCor, e usa SiglaCor / sufixo do CodigoComposto como código (casa com supplier_colors por
--      código); se mesmo assim não houver nome, usa CorWebSecundaria / CorDetalhes.NomeCor e casa de novo.
--      Cor vinda desses campos alternativos usa antes o de-para supplier_colors.color_variation_id do mesmo fornecedor
--      (nome/hex da color_variation), ex.: BEGE -> Bege Nude.
--   5. Decisão do dono (10/12): supplier_colors XBZ 'CREME' passa de Branco Off White (125eeab7-...) para Natural
--      (0ee9d87f-...), com backup em public._bkp_supplier_colors_cor_20261220, antes do requeue (esperado 1 linha).
--   3. ON CONFLICT (todos os fornecedores): color_name/color_code/color_hex vazios não apagam o valor gravado;
--      color_id só existe com nome (resolve o CHECK na origem).
--   4. Requeue dos raws travados por ESTE erro: guarda o estado anterior em public._bkp_spr_cor_requeue_20261220 e volta status='pending',
--      attempts=0, process_errors=NULL (last_error fica como histórico). Critério determinístico: status failed ou
--      quarantined E process_errors citando chk_padvar_color_id_requer_nome. Idempotente (2ª aplicação não acha linhas).
--      Depois do requeue chama fn_standardize_variant(raw) para cada um (o gatilho fn_spr_before_write promoveria a processed
--      sem reprocessar os raws com product_id): guarda a linha da Prata antes em public._bkp_ppv_cor_requeue_20261220; erro de
--      um raw vai para o process_errors dele e não aborta a migration.
--   NÃO faz seed de supplier_colors: a planilha XBZ_CORES_EQUIVALENCIAS_COMPLETO.xlsx não traz CRU/FOS/BRI/FBA nem
--   "36 CREME" (ver corpo da PR); sem nome oficial a seed seria invenção. A cadeia de fallback acima resolve os SKUs.

-- ── trava de deriva ────────────────────────────────────────────────────────
DO $deriva$
DECLARE
  v_md5 text;
BEGIN
  SELECT md5(pg_get_functiondef('public.fn_standardize_variant(uuid)'::regprocedure)) INTO v_md5;
  IF v_md5 NOT IN ('739f3540a84ae2bf924c421f77b4d2d4', '38c0436e21741c108157e644893a3c8f') THEN
    RAISE EXCEPTION 'deriva: fn_standardize_variant em producao difere da base usada (esperado 739f3540a84ae2bf924c421f77b4d2d4 = versao pos-Bloco 0.2, veio %). Aplique antes a migration 20261220100000.', v_md5;
  END IF;
END
$deriva$;

-- ── fn_standardize_variant: cor XBZ com fallback + ON CONFLICT sem apagar cor ──
CREATE OR REPLACE FUNCTION public.fn_standardize_variant(p_raw_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r             public.supplier_products_raw%ROWTYPE;
  v_parent      text; v_code text; v_apiid text; v_cname text; v_chex text;
  v_col         RECORD;
  v_sku         text; v_supplier_sku text; v_stock integer; v_cost numeric; v_var_id uuid;
  v_fname       text; v_fcode text; v_fhex text; v_canonical_id uuid;
  v_fb          boolean := false; v_cv_id uuid; v_cv_name text; v_cv_hex text;
  v_cp1 numeric; v_cp2 numeric; v_cp3 numeric; v_cp4 numeric; v_cp5 numeric;
  v_mq1 int;    v_mq2 int;    v_mq3 int;    v_mq4 int;    v_mq5 int;
  v_nq1 int;    v_nq2 int;    v_nq3 int;
  v_nd1 date;   v_nd2 date;   v_nd3 date;
  v_mult        int;
  v_thumb       text;
  v_images      jsonb;
  v_videos      jsonb;
  v_cap_ml      int;
  -- M1/M2 2026-06-11: tamanho têxtil canônico + dimensões por SKU
  v_size_code   text;
  v_slen        numeric;
  v_swid        numeric;
  v_SPOT        uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_XBZ         uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_ASIA        uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_SM          uuid := '841cd690-210a-422a-908c-7676828db272';
  m             RECORD; v_val text; v_tx text;
  v_pv_assigns  jsonb := '{}'::jsonb;
  v_vss_assigns jsonb := '{}'::jsonb;
BEGIN
  SELECT * INTO r FROM public.supplier_products_raw WHERE id = p_raw_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'error','raw_nao_encontrado'); END IF;
  v_parent := public.fn_derive_parent_ref(r.supplier_id, r.supplier_reference, r.raw_data);

  IF r.supplier_id = v_SPOT THEN
    -- M1 2026-06-11: removidos length_cm/width_cm da exclusão (mappings repontuados
    -- para size_length_cm/size_width_cm e reativados). size_id segue excluído
    -- (catálogo variation_values não-canônico; size_code texto é o padrão).
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=v_SPOT AND sfm.target_table IN('product_variants','variant_supplier_sources')
               AND sfm.is_active=TRUE AND sfm.target_field NOT IN('color_id','size_id','web_sku')
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,v_SPOT);
      EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_supplier_sku:=v_pv_assigns->>'supplier_sku'; v_code:=v_pv_assigns->>'color_code';
    v_cname:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_name'),''),r.raw_data->>'ColorDesc1');
    v_chex:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_hex'),''),r.raw_data->>'ColorHex1');
    v_thumb:=COALESCE(v_pv_assigns->>'selected_thumbnail',v_vss_assigns->>'supplier_thumbnail');
    v_sku:=r.supplier_reference;
    BEGIN v_images:=COALESCE(CASE WHEN v_pv_assigns?'images' THEN(v_pv_assigns->>'images')::jsonb END,CASE WHEN v_vss_assigns?'supplier_images' THEN(v_vss_assigns->>'supplier_images')::jsonb END,'[]'::jsonb); EXCEPTION WHEN OTHERS THEN v_images:='[]'::jsonb; END;
    BEGIN v_videos:=CASE WHEN v_vss_assigns?'supplier_videos' THEN(v_vss_assigns->>'supplier_videos')::jsonb END; EXCEPTION WHEN OTHERS THEN v_videos:=NULL; END;
    v_stock:=public.fn_safe_int(COALESCE(v_vss_assigns->>'quantity',v_vss_assigns->>'stock_main_warehouse',r.stock_data->>'Quantity',r.raw_data->>'StockQuantity'));
    v_cost:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price',r.raw_data->>'Price1'));
    v_cp1:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price_1',r.raw_data->>'Price1'));
    v_cp2:=public.fn_safe_num(v_vss_assigns->>'cost_price_2'); v_cp3:=public.fn_safe_num(v_vss_assigns->>'cost_price_3');
    v_cp4:=public.fn_safe_num(v_vss_assigns->>'cost_price_4'); v_cp5:=public.fn_safe_num(v_vss_assigns->>'cost_price_5');
    v_mq1:=public.fn_safe_int(v_vss_assigns->>'min_qty_1'); v_mq2:=public.fn_safe_int(v_vss_assigns->>'min_qty_2');
    v_mq3:=public.fn_safe_int(v_vss_assigns->>'min_qty_3'); v_mq4:=public.fn_safe_int(v_vss_assigns->>'min_qty_4'); v_mq5:=public.fn_safe_int(v_vss_assigns->>'min_qty_5');
    v_mult:=public.fn_safe_int(COALESCE(v_vss_assigns->>'sale_multiplier',r.raw_data->>'Multiplier'));
    v_nq1:=public.fn_safe_int(v_vss_assigns->>'next_quantity_1'); v_nq2:=public.fn_safe_int(v_vss_assigns->>'next_quantity_2'); v_nq3:=public.fn_safe_int(v_vss_assigns->>'next_quantity_3');
    v_nd1:=CASE WHEN v_vss_assigns->>'next_date_1'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_1',10)::date END;
    v_nd2:=CASE WHEN v_vss_assigns->>'next_date_2'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_2',10)::date END;
    v_nd3:=CASE WHEN v_vss_assigns->>'next_date_3'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_3',10)::date END;
    -- M1/M2 2026-06-11: tamanho + dims têxteis + capacity (mapping ativo era descartado)
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');
    v_slen:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_length_cm',',','.'));
    v_swid:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_width_cm',',','.'));
    v_cap_ml:=COALESCE(public.fn_safe_int(v_pv_assigns->>'capacity_ml'),
                       public.fn_parse_capacity_ml(NULLIF(TRIM(r.raw_data->>'Capacity'),'')));

  ELSIF r.supplier_id = v_SM THEN
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=v_SM AND sfm.target_table IN('product_variants','variant_supplier_sources') AND sfm.is_active=TRUE
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,v_SM); EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_cname:=public.fn_extract_color_from_title(r.raw_data->>'titulo');
    v_chex:=(SELECT split_part(item,'|',2) FROM unnest(string_to_array(r.raw_data->>'produtos_similares',';')) item WHERE split_part(item,'|',1)=r.supplier_reference AND split_part(item,'|',2)~*'^#[0-9a-f]{6}$' LIMIT 1);
    v_supplier_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'supplier_sku'),''),r.supplier_reference);
    v_sku:=r.supplier_reference;
    v_stock:=public.fn_safe_int(COALESCE(v_pv_assigns->>'stock_quantity',r.raw_data->>'estoque'));
    v_cost:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price',r.raw_data->>'preco_sem_gravacao_sem_impostos'));
    v_cp1:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_1',r.raw_data->>'preco_sem_gravacao_sem_impostos'));
    v_cp2:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_2',r.raw_data->>'preco_com_gravacao_sem_impostos'));
    v_cp3:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_3',r.raw_data->>'preco_sem_gravacao_com_impostos'));
    v_cp4:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_4',r.raw_data->>'preco_com_gravacao_com_impostos'));
    v_mq1:=public.fn_safe_int(COALESCE(v_pv_assigns->>'min_qty_1',r.raw_data->>'quantidade_minima_sugerida'));
    v_thumb:=NULLIF(TRIM(COALESCE(v_pv_assigns->>'supplier_thumbnail',r.raw_data->>'url_foto')),'');
    BEGIN v_images:=CASE WHEN v_pv_assigns?'supplier_images' THEN(v_pv_assigns->>'supplier_images')::jsonb ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_images:=NULL; END;
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');

  ELSIF r.supplier_id = v_XBZ THEN
    -- Bloco 0.3: a API manda CorWebPrincipal = '' e CorWebPrincipalId = 0 em alguns SKUs (sufixos -CRU, -FOS, -BRI,
    -- -FBA). Vazio/zero viram NULL (nunca nome em branco com cor) e a cor é buscada nos campos alternativos.
    v_apiid        := NULLIF(NULLIF(TRIM(r.raw_data->>'CorWebPrincipalId'),''),'0');
    v_cname        := NULLIF(TRIM(r.raw_data->>'CorWebPrincipal'),'');
    IF v_cname IS NULL THEN
      v_cname := NULLIF(TRIM(r.raw_data->'CorPredominante'->>'NomeCor'),'');
      v_fb    := v_cname IS NOT NULL;
      -- código da cor: sigla da API, senão o sufixo do CodigoComposto (antes de '/', depois do último '-')
      v_code  := COALESCE(NULLIF(TRIM(r.raw_data->'CorPredominante'->>'SiglaCor'),''),
                          upper(substring(split_part(r.raw_data->>'CodigoComposto','/',1) from '-([A-Za-z0-9]{1,10})$')));
    END IF;
    v_supplier_sku := r.raw_data->>'CodigoComposto';
    -- ESTOQUE (Bloco 0.2, opção A): Bronze 'stock_data.Quantity' manda; depois a API v6 (QtdDisponivel e
    -- QtdDisponivelExibicao, em pt-BR '8.044': o MAIOR dos dois, porque a API já devolveu QtdDisponivel=0 com
    -- Exibicao='8.044'); por último o campo antigo QuantidadeDisponivel. Quantity JSON null/vazio cai no próximo.
    v_stock        := GREATEST(0,COALESCE(
                        public.fn_safe_int(NULLIF(r.stock_data->>'Quantity','')),
                        GREATEST(public.fn_safe_int(NULLIF(r.raw_data->>'QtdDisponivel','')),
                                 public.fn_safe_int(NULLIF(replace(r.raw_data->>'QtdDisponivelExibicao','.',''),''))),
                        public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),
                        0));
    v_cost         := public.fn_safe_num(r.raw_data->>'PrecoVenda');
    v_sku          := 'XBZ-'||r.supplier_reference;
    v_mult         := CASE WHEN public.fn_safe_int(r.raw_data->>'Multiplos')>0 THEN public.fn_safe_int(r.raw_data->>'Multiplos') ELSE NULL END;
    v_mq1          := CASE WHEN public.fn_safe_int(r.raw_data->>'VendaMinima')>0 THEN public.fn_safe_int(r.raw_data->>'VendaMinima') ELSE NULL END;
    v_cap_ml := CASE
        WHEN r.raw_data->>'Nome' IS NOT NULL
         AND r.raw_data->>'Nome' !~* '(127v|220v|led|lampada|lâmpada|pisca)'
        THEN public.extract_capacity_ml(r.raw_data->>'Nome')
        ELSE NULL
    END;
    v_thumb := CASE
        WHEN r.raw_data->>'ImageLink' LIKE 'https://%' OR r.raw_data->>'ImageLink' LIKE 'http://%' THEN r.raw_data->>'ImageLink'
        WHEN r.raw_data->>'ImageLink' LIKE 'hhttps://%' THEN SUBSTRING(r.raw_data->>'ImageLink' FROM 2)
        WHEN r.raw_data->>'ImageLink' LIKE 'htt%brindes.com.br%' THEN 'https://cdn.xbzbrindes.com.br'||SUBSTRING(r.raw_data->>'ImageLink' FROM POSITION('brindes.com.br' IN r.raw_data->>'ImageLink')+14)
        ELSE NULL END;
    BEGIN v_images:=CASE WHEN r.site_data->'imagens' IS NOT NULL AND jsonb_array_length(r.site_data->'imagens')>0 THEN r.site_data->'imagens' ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_images:=NULL; END;
    BEGIN v_videos:=CASE WHEN (r.site_data->'video'->>'indicador')::boolean=true AND r.site_data->'video'->>'embed_id' IS NOT NULL
        THEN jsonb_build_array(jsonb_build_object('embed_id',r.site_data->'video'->>'embed_id','embed_url',r.site_data->'video'->>'embed_url','watch_url',r.site_data->'video'->>'watch_url','plataforma','youtube','indicador',true))
        ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_videos:=NULL; END;
    v_nd1:=CASE WHEN r.raw_data->>'ReposicaoDataPrevista' IS NOT NULL AND LEFT(r.raw_data->>'ReposicaoDataPrevista',4)!='0001' THEN LEFT(r.raw_data->>'ReposicaoDataPrevista',10)::date ELSE NULL END;
    v_nq1:=CASE WHEN r.raw_data->>'QuantidadeDisponivelEstoquePrincipal' IS NOT NULL AND GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0))>GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivelEstoquePrincipal'),0)) THEN GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0)-GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivelEstoquePrincipal'),0))) ELSE NULL END;

  ELSIF r.supplier_id = v_ASIA THEN
    v_cname:=r.raw_data->>'var_cor_nome'; v_chex:=r.raw_data->>'var_cor_hex';
    v_supplier_sku:=COALESCE(r.raw_data->>'var_referencia',r.supplier_reference);
    v_stock:=public.fn_safe_int(COALESCE(r.stock_data->>'qtd_estoque',r.raw_data->>'var_estoque'));
    v_cost:=public.fn_safe_num(r.raw_data->>'preco'); v_sku:='ASIA-'||r.supplier_reference;
    v_nd1:=CASE WHEN COALESCE(r.stock_data->'previsao_entrega'->0->>'data',r.raw_data->'previsao_entrega'->0->>'data')~'^\d{4}-\d{2}-\d{2}' THEN LEFT(COALESCE(r.stock_data->'previsao_entrega'->0->>'data',r.raw_data->'previsao_entrega'->0->>'data'),10)::date END;
    v_nq1:=public.fn_safe_int(COALESCE(r.stock_data->'previsao_entrega'->0->>'quantidade',r.raw_data->'previsao_entrega'->0->>'quantidade'));
  ELSE
    -- DE-PARA genérico (2026-06-11, Fase 6): fornecedores sem branch dedicado
    -- leem supplier_field_mappings (product_variants/VSS) como SPOT/SM,
    -- com fallback nas chaves convencionais do feed.
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=r.supplier_id AND sfm.target_table IN('product_variants','variant_supplier_sources') AND sfm.is_active=TRUE
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,r.supplier_id); EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_cname:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_name'),''),r.raw_data->>'cor');
    v_chex:=NULLIF(TRIM(v_pv_assigns->>'color_hex'),'');
    v_supplier_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'supplier_sku'),''),NULLIF(TRIM(r.raw_data->>'sku_fornecedor'),''),r.supplier_reference);
    v_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'sku'),''),r.supplier_reference);
    v_stock:=public.fn_safe_int(COALESCE(v_pv_assigns->>'stock_quantity',v_vss_assigns->>'quantity',r.raw_data->>'estoque'));
    v_cost:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price',v_pv_assigns->>'cost_price',r.raw_data->>'preco_custo',r.raw_data->>'preco_base',r.raw_data->>'preco'));
    v_cp1:=v_cost;
    v_thumb:=NULLIF(TRIM(COALESCE(v_pv_assigns->>'supplier_thumbnail',v_vss_assigns->>'supplier_thumbnail',r.raw_data->>'imagem_principal',r.raw_data->>'url_foto')),'');
    -- M2 2026-06-11: fornecedores genéricos também herdam size via de-para
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');
    v_slen:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_length_cm',',','.'));
    v_swid:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_width_cm',',','.'));
    v_cap_ml:=COALESCE(v_cap_ml,public.fn_safe_int(v_pv_assigns->>'capacity_ml'));
  END IF;

  -- CLAMPS universais (2026-06-11, achados #5/#6 da simulação):
  -- estoque negativo não existe no domínio; custo fora de (0, 999999.9999]
  -- (teto do VSS numeric(10,4)) é lixo de feed e não entra na Silver.
  v_stock := GREATEST(0, v_stock);
  IF v_cost  IS NOT NULL AND (v_cost  < 0 OR v_cost  > 999999.9999) THEN v_cost  := NULL; END IF;
  IF v_cp1   IS NOT NULL AND (v_cp1   < 0 OR v_cp1   > 999999.9999) THEN v_cp1   := NULL; END IF;
  IF v_cp2   IS NOT NULL AND (v_cp2   < 0 OR v_cp2   > 999999.9999) THEN v_cp2   := NULL; END IF;
  IF v_cp3   IS NOT NULL AND (v_cp3   < 0 OR v_cp3   > 999999.9999) THEN v_cp3   := NULL; END IF;
  IF v_cp4   IS NOT NULL AND (v_cp4   < 0 OR v_cp4   > 999999.9999) THEN v_cp4   := NULL; END IF;
  IF v_cp5   IS NOT NULL AND (v_cp5   < 0 OR v_cp5   > 999999.9999) THEN v_cp5   := NULL; END IF;
  -- CLAMPS M1/M2 (2026-06-11, simulação 54 casos adversariais):
  -- dims têxteis fora de (0, 300] cm e capacidade fora de (0, 100000] mL são lixo de feed.
  IF v_slen IS NOT NULL AND (v_slen <= 0 OR v_slen > 300) THEN v_slen := NULL; END IF;
  IF v_swid IS NOT NULL AND (v_swid <= 0 OR v_swid > 300) THEN v_swid := NULL; END IF;
  IF v_cap_ml IS NOT NULL AND (v_cap_ml <= 0 OR v_cap_ml > 100000) THEN v_cap_ml := NULL; END IF;
  IF v_size_code IS NOT NULL AND length(v_size_code) > 10 THEN v_size_code := NULL; END IF;

  SELECT * INTO v_col FROM public.fn_match_supplier_color(r.supplier_id,v_code,v_apiid,v_cname,v_chex);
  -- FIX 2026-06-11: as 3 atribuições abaixo estavam na MESMA linha de um
  -- comentário `--` (patch 2026-06-09) e nunca executavam; color_code e
  -- color_hex saíam NULL. Agora em linhas próprias.
  -- Bloco 0.3 (XBZ): sem nome de cor pela cadeia principal, tenta a cor secundária / detalhe da API e casa de novo.
  IF r.supplier_id = v_XBZ AND NULLIF(TRIM(COALESCE(v_col.color_name,v_cname)),'') IS NULL THEN
    v_cname := COALESCE(NULLIF(TRIM(r.raw_data->>'CorWebSecundaria'),''),
                        NULLIF(TRIM(r.raw_data->'CorDetalhes'->>'NomeCor'),''));
    IF v_cname IS NOT NULL THEN
      v_fb := true;
      SELECT * INTO v_col FROM public.fn_match_supplier_color(r.supplier_id,v_code,v_apiid,v_cname,v_chex);
    END IF;
  END IF;
  -- Cor vinda dos campos alternativos: antes de casar por nome em color_variations, usa o de-para do MESMO fornecedor
  -- (supplier_colors.color_variation_id, ex.: BEGE -> Bege Nude). Linhas que já resolvem pelo caminho atual não passam aqui.
  IF v_fb AND NULLIF(TRIM(v_cname),'') IS NOT NULL THEN
    SELECT cv.id, cv.name::text, cv.hex_code::text INTO v_cv_id, v_cv_name, v_cv_hex
      FROM public.supplier_colors sc
      JOIN public.color_variations cv ON cv.id = sc.color_variation_id AND cv.is_active = TRUE
     WHERE sc.supplier_id = r.supplier_id AND sc.is_active = TRUE
       AND UPPER(TRIM(sc.name)) = UPPER(TRIM(v_cname))
     ORDER BY sc.updated_at DESC NULLS LAST, sc.id
     LIMIT 1;
  END IF;
  v_fname:=public.fn_normalize_product_name(COALESCE(v_col.color_name,v_cname));
  v_fcode:=COALESCE(v_col.color_code,v_code);
  v_fhex:=COALESCE(v_col.color_hex,v_chex);
  -- SPOT CANONICAL CODE GUARD (pipeline-proof 2026-06-09):
  -- Preserva código 3-dígitos da API quando fn_match_supplier_color
  -- retorna código legado 2-dígitos via fallback de nome.
  IF r.supplier_id = v_SPOT AND v_code IS NOT NULL
     AND length(v_code) = 3 AND COALESCE(length(v_fcode), 0) < 3 THEN
    v_fcode := v_code;
  END IF;
  v_canonical_id:=public.fn_match_canonical_color(v_fname,v_fhex);
  IF v_cv_id IS NOT NULL THEN
    v_canonical_id := v_cv_id;
    v_fname := public.fn_normalize_product_name(v_cv_name);
    v_fhex  := COALESCE(NULLIF(TRIM(v_cv_hex),''), v_fhex);
  END IF;

  INSERT INTO public.produtos_padronizacao_variantes AS pv (
    raw_id,supplier_id,parent_reference,variant_reference,sku,supplier_sku,color_name,color_code,color_hex,color_id,
    stock_quantity,cost_price,is_active,status,capacity_ml,
    cost_price_1,cost_price_2,cost_price_3,cost_price_4,cost_price_5,
    min_qty_1,min_qty_2,min_qty_3,min_qty_4,min_qty_5,
    next_quantity_1,next_quantity_2,next_quantity_3,next_date_1,next_date_2,next_date_3,
    sale_multiplier,supplier_thumbnail,supplier_images,supplier_videos,
    size_code,size_length_cm,size_width_cm
  ) VALUES (
    r.id,r.supplier_id,v_parent,r.supplier_reference,v_sku,v_supplier_sku,v_fname,v_fcode,v_fhex,v_canonical_id,
    v_stock,v_cost,true,'standardized'::public.produtos_padronizacao_status,v_cap_ml,
    v_cp1,v_cp2,v_cp3,v_cp4,v_cp5,
    v_mq1,v_mq2,v_mq3,v_mq4,v_mq5,
    v_nq1,v_nq2,v_nq3,v_nd1,v_nd2,v_nd3,
    v_mult,v_thumb,v_images,v_videos,
    v_size_code,v_slen,v_swid
  )
  ON CONFLICT (supplier_id,variant_reference) DO UPDATE SET
    raw_id=EXCLUDED.raw_id,parent_reference=EXCLUDED.parent_reference,sku=EXCLUDED.sku,supplier_sku=EXCLUDED.supplier_sku,
    -- Bloco 0.3 (todos os fornecedores): valor vazio da API não apaga a cor já gravada, e color_id só existe com nome
    -- (CHECK chk_padvar_color_id_requer_nome).
    color_name=COALESCE(NULLIF(TRIM(EXCLUDED.color_name),''),pv.color_name),
    color_code=COALESCE(NULLIF(TRIM(EXCLUDED.color_code),''),pv.color_code),
    color_hex=COALESCE(NULLIF(TRIM(EXCLUDED.color_hex),''),pv.color_hex),
    color_id=CASE WHEN COALESCE(NULLIF(TRIM(EXCLUDED.color_name),''),pv.color_name) IS NOT NULL
                  THEN COALESCE(EXCLUDED.color_id,pv.color_id) ELSE NULL END,
    stock_quantity=EXCLUDED.stock_quantity,cost_price=EXCLUDED.cost_price,is_active=EXCLUDED.is_active,status=EXCLUDED.status,
    capacity_ml=COALESCE(EXCLUDED.capacity_ml, pv.capacity_ml),
    cost_price_1=EXCLUDED.cost_price_1,cost_price_2=EXCLUDED.cost_price_2,cost_price_3=EXCLUDED.cost_price_3,
    cost_price_4=EXCLUDED.cost_price_4,cost_price_5=EXCLUDED.cost_price_5,
    min_qty_1=EXCLUDED.min_qty_1,min_qty_2=EXCLUDED.min_qty_2,min_qty_3=EXCLUDED.min_qty_3,
    min_qty_4=EXCLUDED.min_qty_4,min_qty_5=EXCLUDED.min_qty_5,
    next_quantity_1=EXCLUDED.next_quantity_1,next_quantity_2=EXCLUDED.next_quantity_2,next_quantity_3=EXCLUDED.next_quantity_3,
    next_date_1=EXCLUDED.next_date_1,next_date_2=EXCLUDED.next_date_2,next_date_3=EXCLUDED.next_date_3,
    sale_multiplier=EXCLUDED.sale_multiplier,
    supplier_thumbnail=EXCLUDED.supplier_thumbnail,supplier_images=EXCLUDED.supplier_images,supplier_videos=EXCLUDED.supplier_videos,
    size_code=COALESCE(EXCLUDED.size_code, pv.size_code),
    size_length_cm=COALESCE(EXCLUDED.size_length_cm, pv.size_length_cm),
    size_width_cm=COALESCE(EXCLUDED.size_width_cm, pv.size_width_cm),
    updated_at=now()
  RETURNING pv.id INTO v_var_id;

  RETURN jsonb_build_object(
    'success',true,'variante_id',v_var_id,'parent',v_parent,'cor',v_fname,
    'capacity_ml',v_cap_ml,'thumbnail',v_thumb IS NOT NULL,
    'images_count',CASE WHEN v_images IS NOT NULL THEN jsonb_array_length(v_images) ELSE 0 END,
    'has_video',v_videos IS NOT NULL,'cost_price',v_cost,'sale_multiplier',v_mult,'min_qty_1',v_mq1,
    'next_date_1',v_nd1,'next_quantity_1',v_nq1,
    'size_code',v_size_code,'size_length_cm',v_slen,'size_width_cm',v_swid
  );
END;
$function$;

-- ── backup do estado anterior dos raws travados (R3c: dado alterado guarda o estado antigo) ──
-- soft-delete-exempt: cópia de segurança do estado dos raws antes do requeue, só para o rollback (append-only, sem uso do app)
CREATE TABLE IF NOT EXISTS public._bkp_spr_cor_requeue_20261220 (
  id                 uuid PRIMARY KEY,
  supplier_id        uuid NOT NULL,
  supplier_reference text NOT NULL,
  status             public.supplier_raw_status NOT NULL,
  attempts           integer NOT NULL,
  process_errors     jsonb,
  last_error         jsonb,
  processed_at       timestamptz,
  product_id         uuid,
  saved_at           timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_spr_cor_requeue_20261220 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_spr_cor_requeue_20261220 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_spr_cor_requeue_20261220 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_spr_cor_requeue_20261220 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_spr_cor_requeue_20261220 TO service_role;
    DROP POLICY IF EXISTS _bkp_spr_cor_requeue_20261220_service_select ON public._bkp_spr_cor_requeue_20261220;
    CREATE POLICY _bkp_spr_cor_requeue_20261220_service_select ON public._bkp_spr_cor_requeue_20261220 FOR SELECT TO service_role USING (true);
  END IF;
END
$$;

-- ── backup da Prata (variantes que serão repadronizadas) ───────────────────
-- soft-delete-exempt: cópia de segurança da linha da Prata antes da repadronização, só para o rollback (append-only, sem uso do app)
CREATE TABLE IF NOT EXISTS public._bkp_ppv_cor_requeue_20261220 (
  ppv_id             uuid PRIMARY KEY,
  raw_id             uuid NOT NULL,
  supplier_id        uuid NOT NULL,
  variant_reference  text NOT NULL,
  snapshot           jsonb NOT NULL,
  saved_at           timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_ppv_cor_requeue_20261220 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_ppv_cor_requeue_20261220 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_ppv_cor_requeue_20261220 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_ppv_cor_requeue_20261220 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_ppv_cor_requeue_20261220 TO service_role;
    DROP POLICY IF EXISTS _bkp_ppv_cor_requeue_20261220_service_select ON public._bkp_ppv_cor_requeue_20261220;
    CREATE POLICY _bkp_ppv_cor_requeue_20261220_service_select ON public._bkp_ppv_cor_requeue_20261220 FOR SELECT TO service_role USING (true);
  END IF;
END
$$;

-- ── decisão do dono (10/12): CREME da XBZ passa a ser a cor padronizada "Natural" ────────────────
-- supplier_colors XBZ 'CREME' apontava para 'Branco Off White' (125eeab7-...); passa a 'Natural' (0ee9d87f-...).
-- Antes de trocar guarda o estado anterior; só troca se ainda estiver no valor antigo; não apaga nada.
-- soft-delete-exempt: cópia de segurança do de-para de cor antes da troca, só para o rollback (append-only, sem uso do app)
CREATE TABLE IF NOT EXISTS public._bkp_supplier_colors_cor_20261220 (
  id                  uuid PRIMARY KEY,
  supplier_id         uuid NOT NULL,
  name                text NOT NULL,
  color_variation_id  uuid,
  saved_at            timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_supplier_colors_cor_20261220 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_supplier_colors_cor_20261220 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_supplier_colors_cor_20261220 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_supplier_colors_cor_20261220 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_supplier_colors_cor_20261220 TO service_role;
    DROP POLICY IF EXISTS _bkp_supplier_colors_cor_20261220_service_select ON public._bkp_supplier_colors_cor_20261220;
    CREATE POLICY _bkp_supplier_colors_cor_20261220_service_select ON public._bkp_supplier_colors_cor_20261220 FOR SELECT TO service_role USING (true);
  END IF;
END
$$;

DO $creme$
DECLARE
  v_xbz constant uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_antigo constant uuid := '125eeab7-0a7c-49e6-b9e5-73cacc34e330';  -- Branco Off White
  v_novo constant uuid := '0ee9d87f-9a1f-4d8f-b54a-a66ea06bab86';    -- Natural
  v_salvos int := 0;
  v_trocados int := 0;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.color_variations WHERE id = v_novo) THEN
    RAISE WARNING 'creme->natural: color_variations % (Natural) nao existe; de-para NAO alterado', v_novo;
    RETURN;
  END IF;
  INSERT INTO public._bkp_supplier_colors_cor_20261220 (id, supplier_id, name, color_variation_id)
  SELECT sc.id, sc.supplier_id, sc.name, sc.color_variation_id
    FROM public.supplier_colors sc
   WHERE sc.supplier_id = v_xbz AND upper(trim(sc.name)) = 'CREME' AND sc.color_variation_id = v_antigo
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_salvos = ROW_COUNT;
  UPDATE public.supplier_colors sc
     SET color_variation_id = v_novo
   WHERE sc.supplier_id = v_xbz AND upper(trim(sc.name)) = 'CREME' AND sc.color_variation_id = v_antigo;
  GET DIAGNOSTICS v_trocados = ROW_COUNT;
  RAISE NOTICE 'creme->natural: % estado(s) salvo(s) em _bkp_supplier_colors_cor_20261220, % linha(s) de supplier_colors trocada(s) (esperado 1)', v_salvos, v_trocados;
END
$creme$;

-- ── requeue + repadronização dos raws travados por chk_padvar_color_id_requer_nome ──
-- Só o requeue não basta: raw com product_id preenchido e content_hash igual que volta a pending é promovido a
-- processed pelo gatilho fn_spr_before_write (reland guard) SEM reprocessar. Por isso, depois do requeue, cada raw
-- é repadronizado explicitamente por fn_standardize_variant (a Prata recebe a cor nova). Erro de um raw é gravado
-- no process_errors dele e não aborta a migration.
DO $requeue$
DECLARE
  v_salvos int;
  v_ids uuid[];
  v_id uuid;
  v_res jsonb;
  v_ok int := 0;
  v_erro int := 0;
BEGIN
  WITH alvo AS (
    SELECT spr.id, spr.supplier_id, spr.supplier_reference::text AS supplier_reference, spr.status, spr.attempts,
           spr.process_errors, spr.last_error, spr.processed_at, spr.product_id
      FROM public.supplier_products_raw spr
     WHERE spr.status IN ('failed'::public.supplier_raw_status, 'quarantined'::public.supplier_raw_status)
       AND spr.process_errors IS NOT NULL
       AND spr.process_errors::text LIKE '%chk_padvar_color_id_requer_nome%'
  ), ins AS (
    INSERT INTO public._bkp_spr_cor_requeue_20261220 (id, supplier_id, supplier_reference, status, attempts, process_errors, last_error, processed_at, product_id)
    SELECT id, supplier_id, supplier_reference, status, attempts, process_errors, last_error, processed_at, product_id FROM alvo
    ON CONFLICT (id) DO NOTHING
    RETURNING id
  )
  SELECT count(*) INTO v_salvos FROM ins;

  -- estado anterior da Prata dessas variantes (antes de qualquer repadronização)
  INSERT INTO public._bkp_ppv_cor_requeue_20261220 (ppv_id, raw_id, supplier_id, variant_reference, snapshot)
  SELECT pv.id, b.id, pv.supplier_id, pv.variant_reference, to_jsonb(pv)
    FROM public._bkp_spr_cor_requeue_20261220 b
    JOIN public.supplier_products_raw spr ON spr.id = b.id
    JOIN public.produtos_padronizacao_variantes pv
      ON pv.supplier_id = spr.supplier_id AND pv.variant_reference = spr.supplier_reference::text
   WHERE spr.status IN ('failed'::public.supplier_raw_status, 'quarantined'::public.supplier_raw_status)
     AND spr.process_errors IS NOT NULL
     AND spr.process_errors::text LIKE '%chk_padvar_color_id_requer_nome%'
  ON CONFLICT (ppv_id) DO NOTHING;

  WITH upd AS (
    UPDATE public.supplier_products_raw spr
       SET status = 'pending'::public.supplier_raw_status, attempts = 0, process_errors = NULL
     WHERE spr.id IN (SELECT b.id FROM public._bkp_spr_cor_requeue_20261220 b)
       AND spr.status IN ('failed'::public.supplier_raw_status, 'quarantined'::public.supplier_raw_status)
       AND spr.process_errors IS NOT NULL
       AND spr.process_errors::text LIKE '%chk_padvar_color_id_requer_nome%'
    RETURNING spr.id
  )
  SELECT COALESCE(array_agg(id ORDER BY id), ARRAY[]::uuid[]) INTO v_ids FROM upd;

  -- origem de escrita da esteira (como o cron): não cria trava falsa em locked_fields
  PERFORM set_config('app.write_source', 'pipeline', true);
  FOREACH v_id IN ARRAY v_ids LOOP
    BEGIN
      v_res := public.fn_standardize_variant(v_id);
      IF NOT COALESCE((v_res->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'variante_falhou:%', COALESCE(v_res->>'error', 'desconhecido');
      END IF;
      v_ok := v_ok + 1;
    EXCEPTION WHEN OTHERS THEN
      v_erro := v_erro + 1;
      RAISE NOTICE 'requeue cor: raw % falhou: %', v_id, SQLERRM;
      -- status 'failed' junto: o gatilho já pode ter promovido o raw a processed (chk_spr_no_processed_with_errors)
      BEGIN
        UPDATE public.supplier_products_raw
           SET status = 'failed'::public.supplier_raw_status,
               process_errors = jsonb_build_object('stage','requeue_cor_0_3','erro',SQLERRM,'at',now())
         WHERE id = v_id;
      EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'requeue cor: nao consegui gravar o erro do raw %: %', v_id, SQLERRM;
      END;
    END;
  END LOOP;
  RAISE NOTICE 'requeue cor: % estado(s) salvo(s) em _bkp_spr_cor_requeue_20261220, % raw(s) devolvido(s) a pending, % repadronizado(s) ok, % com erro',
    v_salvos, COALESCE(array_length(v_ids, 1), 0), v_ok, v_erro;
END
$requeue$;
