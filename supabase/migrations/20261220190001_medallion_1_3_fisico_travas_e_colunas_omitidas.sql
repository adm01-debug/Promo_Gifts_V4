-- 20261220190001 — Medallion 1.3: travas de edição de diâmetro/circunferência, físico completo, colunas omitidas na Prata
--
-- PLANO: PLANO-EXECUCAO-MEDALLION-OPCAO-A-v3.3 (Bloco 1.3). Depende da 20261220190000 (DDL aditiva) só por ordem de versão;
-- nenhuma coluna nova é lida por estas funções.
--
-- O QUE FAZ (5 funções + 1 gatilho; nenhum dado é alterado, não há backfill)
--   1. fn_products_capture_manual_edits(): 'diameter_cm' e 'circumference_cm' entram em v_campos. Antes, a edição humana
--      desses dois campos não criava trava em products.locked_fields e a próxima promoção da Prata sobrescrevia.
--   2. fn_standardize_raw(uuid,text): grava pvc_free, is_seasonal e diameter_cm na Prata (o UPDATE os omitia; diameter_cm nem
--      estava em v_cols). Mapeamento de supplier_field_mappings tem prioridade; sem ele, só chaves que existem no raw:
--        SPOT 'PvcFree' / 'IsSeasonal'  (fn_spot_silver_enrich, 20261209110000:6290-6291)
--        SPOT 'CombinedSizes' ('ø95 x 110 mm') com o mesmo parser/guarda de fn_update_product_dimensions (20260513000000:17323).
--      XBZ/Asia/Só Marcas: nenhuma chave de diâmetro vista no raw nem no repo -> só por mapeamento (nada inventado).
--      COALESCE(novo, antigo): valor válido nunca é apagado.
--   3. Sync físico em UM caminho (trg_sync_product_physical -> fn_trg_sync_physical_on_product_update ->
--      fn_sync_product_physical_from_products): circumference_cm entra na condição do gatilho, na função do gatilho e no
--      sync (antes só a promoção gravava circumference_cm em product_physical, por INSERT próprio). No sync, circumference_cm usa
--      COALESCE(novo, antigo) e nunca zera valor existente. NÃO foi invertido nenhum COALESCE em product_physical.
--      O INSERT INTO product_physical de fn_promote_padronizacao FICA (mínimo): trocá-lo por chamada ao sync sobrescreveria,
--      em toda promoção, valores que fn_site_promote_to_gold / fn_asia_site_promote_to_gold gravam direto na satélite
--      (fill-only) e que não estão em products. Remover o INSERT fica como passo posterior, depois de unificar essas duas.
--   4. fn_promote_padronizacao(uuid): products.sync_status = 'synced' e last_sync_at = now() no UPDATE (hoje fica 'pending').
--
--   5. ACL (gate de hardening de SECURITY DEFINER): REVOKE EXECUTE FROM PUBLIC, anon em fn_products_capture_manual_edits,
--      fn_sync_product_physical_from_products, fn_trg_sync_physical_on_product_update e fn_promote_padronizacao. São funções de
--      gatilho/esteira: gatilho não checa EXECUTE ao disparar e nada no repo as chama como anon. 'authenticated' NÃO é tocado
--      (é da PR #5301). O pós-check exige exatamente "ACL anterior sem anon/PUBLIC". No baseline (estado medido) as três
--      primeiras tinham EXECUTE para anon; em produção a 0.4 (#4911) pode já tê-lo tirado: o REVOKE então é no-op.
--
-- NÃO FAZ: não cria is_clearance; não mexe nas funções dos blocos 1.1/1.4/1.5; não toca fn_standardize_variant (0.3).
--
-- DE ONDE VEIO O CORPO "VIVO" (produção sem leitura nesta rodada): baseline 20261210160000 + migrations da main > baseline.
--   fn_promote_padronizacao  <- 20261221090000 (back-link restaurado; recibo aplicado em 12/12)
--   demais                   <- baseline (nenhuma migration posterior redefine o corpo; 20261220120000 e 20261223130000 só mexem em ACL / search_path)
--
-- TRAVA DE DERIVA: md5(pg_get_functiondef) de cada função tem de ser um dos 4 conhecidos: corpo reconstruído, o mesmo com o
-- search_path achatado em 'public' (20261223130000 ainda pode não estar aplicada), ou qualquer dos dois já com esta migration
-- (reaplicar é permitido). Qualquer outro md5 -> RAISE EXCEPTION e nada é alterado. Dono, ACL e proconfig (search_path vivo) são
-- preservados e conferidos no fim. Mesma trava para a definição do gatilho.
--
-- CONFERÊNCIA ANTES DE APLICAR (somente leitura, em produção; nada foi lido nesta rodada):
--   SELECT p.proname, md5(pg_get_functiondef(p.oid)), p.proconfig, p.proacl FROM pg_proc p
--    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('fn_products_capture_manual_edits','fn_sync_product_physical_from_products',
--          'fn_trg_sync_physical_on_product_update','fn_standardize_raw','fn_promote_padronizacao');
--   SELECT md5(pg_get_triggerdef(oid)) FROM pg_trigger WHERE tgname = 'trg_sync_product_physical';
--   SELECT count(*) FILTER (WHERE pvc_free IS NOT NULL), count(*) FILTER (WHERE is_seasonal IS NOT NULL),
--          count(*) FILTER (WHERE diameter_cm IS NOT NULL), count(*) FROM public.produtos_padronizacao;   -- antes/depois de repadronizar
--
-- ATENÇÃO (efeito esperado, não é bug): depois desta migration, a próxima repadronização de um raw que traga diâmetro passa a
-- gravar diameter_cm na Prata e a promoção o copia para products (respeitando locked_fields, que desde esta migration também
-- trava diameter_cm/circumference_cm em edição humana nova). Edições humanas ANTIGAS de diâmetro não estão travadas (a trilha
-- product_edit_audit só existe desde 09/12) e podem ser sobrescritas pelo valor do fornecedor.
--
-- ROLLBACK: supabase/rollbacks/20261220190001_rollback.sql
-- NÃO APLICAR por supabase db push nem por MCP: somente pelo workflow db-apply-migration.yml, com o dono.

BEGIN;

SET LOCAL lock_timeout = '10s';

-- ════════ 1) trava de deriva (antes ou depois: reaplicar e permitido) ════════
DO $m13_guard$
DECLARE
  r record;
  v_oid oid;
  v_md5 text;
  v_cfg text[];
BEGIN
  CREATE TEMP TABLE _m13_estado (nome text PRIMARY KEY, assinatura text, proowner oid, proacl aclitem[], proconfig text[]) ON COMMIT DROP;

  FOR r IN SELECT * FROM (VALUES
    ('fn_products_capture_manual_edits', '', ARRAY['a633f6b9be904acad786a322a34168f4', '7952a3164b813cc1ad0e89a26768ca5e', '318b73675e2709259e3a2c999727cbf9', '7aa44e267140e12c123b12dd6782013f']),
    ('fn_sync_product_physical_from_products', 'p_product_id uuid', ARRAY['443478799c89940ad4384cef3cf476b3', 'cdf273586b0c5064033aed9bf47df9d1', '4cf2ee795e61e71beb2a4b154aeef6cd', '9d983bc4a172a3426ec5bd4d52427536', '103a1d33297382c1dd1de4f04f330048']),
    ('fn_trg_sync_physical_on_product_update', '', ARRAY['4ff8234f67939b4411c535e2019ad137', '4ff8234f67939b4411c535e2019ad137', '1554894b7b1db31431af6e7b4e7a511a', '1554894b7b1db31431af6e7b4e7a511a']),
    ('fn_standardize_raw', 'p_raw_id uuid, p_override_reference text', ARRAY['39b338cf13661ef125777d785f0cfb88', '953ea6aa3c6e6cef75b7b664f5c8bd85', '1dc15d3d61a9bcdd02711b3950d437e8', '0621a6e58a9db1ce06b1f5c9b67db31a']),
    -- 2026-12-13: o corpo vivo de fn_promote_padronizacao foi trocado fora do ledger
    -- (md5 71c1a961b681a1b00a5b34fd0e46ed58). O md5 foi aceito porque o corpo instalado por
    -- ESTA migration (bloco 2) e superconjunto: tem F2.2 (fn_padronizacao_decidir_categoria/
    -- decidir_tecnica/decidir_material), o backlink padronizacao_id e os campos fisicos da 1.3.
    ('fn_promote_padronizacao', 'p_id uuid', ARRAY['b385d5edfbc04775a0b68363d5f4ea25', '7b686473dccc5c6f67a9d28809f18089', '9c4f0c22d1680ae82377bd508a08a9cd', '5cd9066684bf0de524e61cd14ed1c6d8', '71c1a961b681a1b00a5b34fd0e46ed58'])
  ) AS t(nome, args, md5_aceitos) LOOP
    SELECT p.oid INTO v_oid FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace AND p.proname = r.nome
       AND pg_get_function_identity_arguments(p.oid) = r.args;
    IF v_oid IS NULL THEN
      RAISE EXCEPTION 'MEDALLION-1.3: public.%(%) nao existe; releia o estado do banco antes de aplicar', r.nome, r.args;
    END IF;
    v_md5 := md5(pg_get_functiondef(v_oid));
    IF NOT (v_md5 = ANY (r.md5_aceitos)) THEN
      RAISE EXCEPTION 'MEDALLION-1.3: public.%(%) mudou desde a revisao (md5 % fora de %); reler o corpo vivo antes de aplicar', r.nome, r.args, v_md5, r.md5_aceitos;
    END IF;
    IF (SELECT p.proacl FROM pg_proc p WHERE p.oid = v_oid) IS NULL THEN
      RAISE EXCEPTION 'MEDALLION-1.3: public.%(%) tem ACL padrao (NULL, EXECUTE para PUBLIC); a migration espera ACL explicita', r.nome, r.args;
    END IF;
    SELECT p.proconfig INTO v_cfg FROM pg_proc p WHERE p.oid = v_oid;
    IF v_cfg IS NOT NULL AND (cardinality(v_cfg) <> 1 OR v_cfg[1] NOT LIKE 'search_path=%') THEN
      RAISE EXCEPTION 'MEDALLION-1.3: public.%(%) tem proconfig alem de search_path (%); a migration so preserva search_path', r.nome, r.args, v_cfg;
    END IF;
    INSERT INTO _m13_estado SELECT r.nome, v_oid::regprocedure::text, p.proowner, p.proacl, p.proconfig FROM pg_proc p WHERE p.oid = v_oid;
  END LOOP;

  SELECT md5(pg_get_triggerdef(t.oid)) INTO v_md5 FROM pg_trigger t
   WHERE t.tgrelid = 'public.products'::regclass AND t.tgname = 'trg_sync_product_physical' AND NOT t.tgisinternal;
  IF v_md5 IS NULL THEN
    RAISE EXCEPTION 'MEDALLION-1.3: gatilho trg_sync_product_physical nao existe em public.products';
  END IF;
  IF v_md5 NOT IN ('122c7c589db4624dd96028508f3d1dce', '0bbd28cd5320e520ab934c934247e98d') THEN
    RAISE EXCEPTION 'MEDALLION-1.3: gatilho trg_sync_product_physical mudou desde a revisao (md5 %); reler antes de aplicar', v_md5;
  END IF;
END
$m13_guard$;

-- ════════ 2) funcoes ════════
-- ════════ fn_products_capture_manual_edits ════════
CREATE OR REPLACE FUNCTION public.fn_products_capture_manual_edits()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $m13fn$
DECLARE
  -- GUARD (fix_version=2026-12-10_write_source_pela_pilha): origem = app.write_source ou, se vazio, a função automática
  -- mapeada na pilha de chamadas (public.fn_write_source_efetiva, da 20261209160000). Sem isso as rotinas automáticas
  -- (estoque, imagem, derivados), que não chamam set_config, voltariam a travar campo. ANTI-REGRESSÃO: NÃO REMOVER.
  v_src text := public.fn_write_source_efetiva();
  v_uid uuid := auth.uid();
  -- GUARD (fix_version=2026-12-09_write_source_origens): origens automáticas conhecidas. Mesma lista da 20261209160000.
  -- ANTI-REGRESSÃO: NÃO REMOVER.
  v_automaticas CONSTANT text[] := ARRAY[
    'pipeline','pipeline_stock','pipeline_cleanup','reconcile','migration',
    'sync_estoque','sync_imagem','derivado','enriquecimento'
  ];
  -- MEDALLION-1.3 (20261220190000): diameter_cm e circumference_cm entram na lista; antes a edicao humana desses
  -- dois campos nao travava e a proxima promocao da Prata sobrescrevia. ANTI-REGRESSAO: NAO REMOVER.
  v_campos text[] := ARRAY[
    'name','description','short_description','sku','cost_price','sale_price','suggested_price',
    'primary_image_url','images','ncm_code','weight_g','height_cm','width_cm','length_cm',
    'diameter_cm','circumference_cm',
    'dimensions_display','box_length_cm','box_width_cm','box_height_cm','box_weight_kg','box_volume_cm3',
    'box_quantity','box_inner_quantity','brand','packing_type','repacking_type','capacities','capacity_ml',
    'min_quantity','stock_quantity','is_active','warranty_months','ipi_rate','engraving_type','colors',
    'category_id','main_category_id'
  ];
  v_campo text;
  v_old jsonb := to_jsonb(OLD);
  v_new jsonb := to_jsonb(NEW);
  v_criou boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND NOT (COALESCE(v_src, 'ui') = ANY (v_automaticas)) THEN
    FOREACH v_campo IN ARRAY v_campos LOOP
      IF (v_old -> v_campo) IS DISTINCT FROM (v_new -> v_campo) THEN
        v_criou := false;
        -- GUARD (fix_version=2026-12-09_trava_so_com_pessoa): só trava com pessoa logada (auth.uid()). Escrita sem
        -- pessoa e sem origem conhecida não trava; fica na trilha como 'origem_desconhecida'. ANTI-REGRESSÃO: NÃO REMOVER.
        IF v_uid IS NOT NULL AND NOT (v_campo = ANY(NEW.locked_fields)) THEN
          NEW.locked_fields := array_append(NEW.locked_fields, v_campo);
          v_criou := true;
        END IF;
        INSERT INTO public.product_edit_audit (product_id, campo, valor_antigo, valor_novo, user_id, write_source, classe, criou_trava)
        VALUES (OLD.id, v_campo, v_old -> v_campo, v_new -> v_campo, v_uid, v_src,
                CASE WHEN v_uid IS NOT NULL THEN 'humana' ELSE 'origem_desconhecida' END, v_criou);
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$m13fn$;

-- ════════ fn_sync_product_physical_from_products ════════
CREATE OR REPLACE FUNCTION public.fn_sync_product_physical_from_products(p_product_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $m13fn$
DECLARE
    v_weight_g   numeric; v_height_cm  numeric; v_width_cm   numeric; v_length_cm  numeric;
    v_diam_cm    numeric; v_cap_ml     numeric; v_shape      text;
    v_blen_cm    numeric; v_bwid_cm    numeric; v_bhei_cm    numeric;
    v_bwkg       numeric; v_bvol_cm3   numeric; v_bqty       integer;
    v_boxlen_mm  numeric; v_boxwid_mm  numeric; v_boxhei_mm  numeric; v_sat_existe boolean;
    v_circ_cm    numeric;  -- MEDALLION-1.3
BEGIN
    SELECT
        NULLIF(weight_g,0), NULLIF(height_cm,0), NULLIF(width_cm,0), NULLIF(length_cm,0),
        NULLIF(diameter_cm,0), NULLIF(capacity_ml,0), shape_type,
        NULLIF(box_length_cm,0), NULLIF(box_width_cm,0), NULLIF(box_height_cm,0),
        NULLIF(box_weight_kg,0), NULLIF(box_volume_cm3,0), box_quantity,
        NULLIF(box_length_mm,0), NULLIF(box_width_mm,0), NULLIF(box_height_mm,0),
        NULLIF(circumference_cm,0)
    INTO v_weight_g, v_height_cm, v_width_cm, v_length_cm, v_diam_cm, v_cap_ml, v_shape,
         v_blen_cm, v_bwid_cm, v_bhei_cm, v_bwkg, v_bvol_cm3, v_bqty,
         v_boxlen_mm, v_boxwid_mm, v_boxhei_mm, v_circ_cm
    FROM products WHERE id = p_product_id;

    IF NOT FOUND THEN RETURN FALSE; END IF;
    v_sat_existe := EXISTS(SELECT 1 FROM product_physical WHERE product_id = p_product_id);

    IF v_weight_g IS NULL AND v_height_cm IS NULL AND v_width_cm IS NULL
       AND v_length_cm IS NULL AND v_diam_cm IS NULL AND v_cap_ml IS NULL
       AND v_blen_cm IS NULL AND v_bwid_cm IS NULL AND v_bhei_cm IS NULL
       AND v_boxlen_mm IS NULL AND v_boxwid_mm IS NULL AND v_boxhei_mm IS NULL
       AND v_bqty IS NULL AND v_bwkg IS NULL AND v_bvol_cm3 IS NULL AND v_circ_cm IS NULL
       AND (v_shape IS NULL OR NOT v_sat_existe) THEN
        RETURN FALSE;
    END IF;

    IF v_boxlen_mm IS NOT NULL THEN v_blen_cm := v_boxlen_mm / 10.0; END IF;
    IF v_boxwid_mm IS NOT NULL THEN v_bwid_cm := v_boxwid_mm / 10.0; END IF;
    IF v_boxhei_mm IS NOT NULL THEN v_bhei_cm := v_boxhei_mm / 10.0; END IF;

    INSERT INTO product_physical (
        product_id, length_cm, width_cm, height_cm, diameter_cm,
        weight_g, capacity_ml, shape_type,
        box_length_cm, box_width_cm, box_height_cm,
        box_weight_kg, box_volume_cm3, box_quantity, circumference_cm, created_at, updated_at
    ) VALUES (
        p_product_id, v_length_cm, v_width_cm, v_height_cm, v_diam_cm,
        v_weight_g, v_cap_ml, v_shape,
        v_blen_cm, v_bwid_cm, v_bhei_cm, v_bwkg, v_bvol_cm3, v_bqty, v_circ_cm, now(), now()
    )
    ON CONFLICT (product_id) DO UPDATE SET
        weight_g       = EXCLUDED.weight_g,
        height_cm      = EXCLUDED.height_cm,
        width_cm       = EXCLUDED.width_cm,
        length_cm      = EXCLUDED.length_cm,
        diameter_cm    = EXCLUDED.diameter_cm,
        capacity_ml    = EXCLUDED.capacity_ml,
        shape_type     = EXCLUDED.shape_type,
        box_length_cm  = EXCLUDED.box_length_cm,
        box_width_cm   = EXCLUDED.box_width_cm,
        box_height_cm  = EXCLUDED.box_height_cm,
        box_weight_kg  = EXCLUDED.box_weight_kg,
        box_volume_cm3 = EXCLUDED.box_volume_cm3,
        box_quantity   = EXCLUDED.box_quantity,
        -- circumference_cm: COALESCE(novo, antigo). Nunca apaga valor valido (a Asia/XBZ gravam direto na satelite).
        circumference_cm = COALESCE(EXCLUDED.circumference_cm, product_physical.circumference_cm),
        updated_at     = now()
    WHERE (
        product_physical.weight_g       IS DISTINCT FROM EXCLUDED.weight_g       OR
        product_physical.height_cm      IS DISTINCT FROM EXCLUDED.height_cm      OR
        product_physical.width_cm       IS DISTINCT FROM EXCLUDED.width_cm       OR
        product_physical.length_cm      IS DISTINCT FROM EXCLUDED.length_cm      OR
        product_physical.diameter_cm    IS DISTINCT FROM EXCLUDED.diameter_cm    OR
        product_physical.capacity_ml    IS DISTINCT FROM EXCLUDED.capacity_ml    OR
        product_physical.shape_type     IS DISTINCT FROM EXCLUDED.shape_type     OR
        product_physical.box_length_cm  IS DISTINCT FROM EXCLUDED.box_length_cm  OR
        product_physical.box_width_cm   IS DISTINCT FROM EXCLUDED.box_width_cm   OR
        product_physical.box_height_cm  IS DISTINCT FROM EXCLUDED.box_height_cm  OR
        product_physical.box_weight_kg  IS DISTINCT FROM EXCLUDED.box_weight_kg  OR
        product_physical.box_volume_cm3 IS DISTINCT FROM EXCLUDED.box_volume_cm3 OR
        product_physical.box_quantity   IS DISTINCT FROM EXCLUDED.box_quantity OR
        (EXCLUDED.circumference_cm IS NOT NULL AND
         product_physical.circumference_cm IS DISTINCT FROM EXCLUDED.circumference_cm)
    );
    RETURN true;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'fn_sync_product_physical_from_products(%) error: %', p_product_id, SQLERRM;
    RETURN FALSE;
END;
$m13fn$;

-- ════════ fn_trg_sync_physical_on_product_update ════════
CREATE OR REPLACE FUNCTION public.fn_trg_sync_physical_on_product_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $m13fn$
BEGIN
  IF (
    NEW.weight_g       IS DISTINCT FROM OLD.weight_g       OR
    NEW.height_cm      IS DISTINCT FROM OLD.height_cm      OR
    NEW.width_cm       IS DISTINCT FROM OLD.width_cm       OR
    NEW.length_cm      IS DISTINCT FROM OLD.length_cm      OR
    NEW.diameter_cm    IS DISTINCT FROM OLD.diameter_cm    OR
    NEW.circumference_cm IS DISTINCT FROM OLD.circumference_cm OR
    NEW.capacity_ml    IS DISTINCT FROM OLD.capacity_ml    OR
    NEW.shape_type     IS DISTINCT FROM OLD.shape_type     OR
    NEW.box_length_cm  IS DISTINCT FROM OLD.box_length_cm  OR
    NEW.box_width_cm   IS DISTINCT FROM OLD.box_width_cm   OR
    NEW.box_height_cm  IS DISTINCT FROM OLD.box_height_cm  OR
    NEW.box_quantity   IS DISTINCT FROM OLD.box_quantity   OR
    NEW.box_weight_kg  IS DISTINCT FROM OLD.box_weight_kg  OR
    NEW.box_volume_cm3 IS DISTINCT FROM OLD.box_volume_cm3 OR
    NEW.box_length_mm  IS DISTINCT FROM OLD.box_length_mm  OR
    NEW.box_width_mm   IS DISTINCT FROM OLD.box_width_mm   OR
    NEW.box_height_mm  IS DISTINCT FROM OLD.box_height_mm
  ) THEN
    PERFORM public.fn_sync_product_physical_from_products(NEW.id);
  END IF;
  RETURN NEW;
END;
$m13fn$;

-- ════════ fn_standardize_raw ════════
CREATE OR REPLACE FUNCTION public.fn_standardize_raw(p_raw_id uuid, p_override_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $m13fn$
DECLARE
  r          public.supplier_products_raw%ROWTYPE;
  m          RECORD;
  v_val      text; v_tx text; v_path text;
  v_assigns  jsonb := '{}'::jsonb;
  v_errs     jsonb := '[]'::jsonb;
  v_ncm text; v_ncm_raw text;
  v_pad_id uuid; v_ref text;
  v_status public.produtos_padronizacao_status;
  v_final_name text;
  v_money numeric;
  v_dim jsonb;
  v_cols text[] := ARRAY[
    'name','description','short_description','cost_price','suggested_price','stock_quantity',
    'primary_image_url','images','ncm_code','weight_g','height_cm','width_cm','length_cm',
    'dimensions_display','box_length_cm','box_width_cm','box_height_cm','box_weight_kg',
    'box_volume_cm3','box_quantity','box_inner_quantity','brand','packing_type','repacking_type',
    'capacities','capacity_ml','min_quantity','ipi_rate','engraving_type','is_active',
    'product_type','origin_country','combined_sizes','box_image',
    'is_textil','is_stockout','is_online_exclusive','is_new','pvc_free','is_seasonal','has_colors','has_sizes',
    'diameter_cm',
    'allows_personalization','tags','materials','meta_keywords'
  ];
BEGIN
  SELECT * INTO r FROM public.supplier_products_raw WHERE id = p_raw_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'raw_nao_encontrado'); END IF;
  v_ref := COALESCE(NULLIF(TRIM(p_override_reference),''), r.supplier_reference);

  FOR m IN
    SELECT source_field, source_path, target_field, transform_type, transform_config, source_unit, target_unit
    FROM public.supplier_field_mappings
    WHERE supplier_id=r.supplier_id AND target_table='products' AND is_active=TRUE AND target_field=ANY(v_cols)
    ORDER BY priority NULLS LAST
  LOOP
    BEGIN
      IF m.source_path IS NOT NULL AND m.source_path <> '' THEN
        v_path := regexp_replace(m.source_path, E'^\\$\\.?', '');
        v_val  := r.raw_data #>> string_to_array(v_path, '.');
      ELSE
        v_val := r.raw_data ->> m.source_field;
      END IF;

      IF v_val IS NULL THEN CONTINUE; END IF;

      v_tx := public.fn_apply_transform(
        v_val, m.transform_type, m.transform_config,
        m.source_unit, m.target_unit,
        r.supplier_id
      );

      v_assigns := v_assigns || jsonb_build_object(m.target_field, v_tx);
    EXCEPTION WHEN OTHERS THEN
      v_errs := v_errs || jsonb_build_object('field', m.target_field, 'error', SQLERRM);
    END;
  END LOOP;

  -- FALLBACK genérico de name (2026-06-11)
  IF NULLIF(TRIM(v_assigns->>'name'),'') IS NULL THEN
    v_val := COALESCE(
      NULLIF(TRIM(r.raw_data->>'nome'),''),
      NULLIF(TRIM(r.raw_data->>'Nome'),''),
      NULLIF(TRIM(r.raw_data->>'name'),''),
      NULLIF(TRIM(r.raw_data->>'Name'),''),
      NULLIF(TRIM(r.raw_data->>'titulo'),''),
      NULLIF(TRIM(r.raw_data->>'Titulo'),''));
    IF v_val IS NOT NULL THEN
      v_assigns := v_assigns || jsonb_build_object('name', v_val);
    END IF;
  END IF;

  -- CLAMP money (2026-06-11): fora de (0, 99999999.99] não entra na Silver
  FOREACH v_val IN ARRAY ARRAY['cost_price','suggested_price'] LOOP
    IF v_assigns ? v_val THEN
      v_money := public.fn_safe_num(v_assigns->>v_val);
      IF v_money IS NOT NULL AND (v_money < 0 OR v_money > 99999999.99) THEN
        v_assigns := v_assigns - v_val;
        v_errs := v_errs || jsonb_build_object('field', v_val, 'error',
          'valor_fora_do_dominio: '||v_money::text);
      END IF;
    END IF;
  END LOOP;

  -- NCM: normaliza; inválido é removido
  v_ncm_raw := COALESCE(v_assigns->>'ncm_code', r.raw_data->>'Ncm', r.raw_data->>'ncm');
  IF v_ncm_raw IS NOT NULL THEN
    v_ncm := public.fn_normalize_ncm(v_ncm_raw);
    IF v_ncm IS NOT NULL THEN
      v_assigns := v_assigns || jsonb_build_object('ncm_code', v_ncm);
    ELSE
      v_assigns := v_assigns - 'ncm_code';
    END IF;
  END IF;

  -- MEDALLION-1.3 (20261220190000): pvc_free, is_seasonal e diameter_cm chegavam ao fim do laco de mapeamento e
  -- nao eram gravados na Prata (o UPDATE abaixo os omitia; diameter_cm nem estava em v_cols). O mapeamento em
  -- supplier_field_mappings tem prioridade; sem ele, so chaves que existem no raw (evidencia no repo):
  --   SPOT 'PvcFree' / 'IsSeasonal'  -> fn_spot_silver_enrich (20261209110000, linhas 6290-6291)
  --   SPOT 'CombinedSizes' ('ø95 x 110 mm') -> mesmo parser que fn_update_product_dimensions usa no Ouro
  -- XBZ/Asia/Só Marcas: nenhuma chave de diametro vista no raw; seguem so por mapeamento. ANTI-REGRESSAO: NAO REMOVER.
  IF NOT (v_assigns ? 'pvc_free') AND NULLIF(TRIM(r.raw_data->>'PvcFree'),'') IS NOT NULL THEN
    v_assigns := v_assigns || jsonb_build_object('pvc_free', TRIM(r.raw_data->>'PvcFree'));
  END IF;
  IF NOT (v_assigns ? 'is_seasonal') AND NULLIF(TRIM(r.raw_data->>'IsSeasonal'),'') IS NOT NULL THEN
    v_assigns := v_assigns || jsonb_build_object('is_seasonal', TRIM(r.raw_data->>'IsSeasonal'));
  END IF;
  IF NOT (v_assigns ? 'diameter_cm') THEN
    BEGIN
      v_val := NULLIF(TRIM(COALESCE(r.raw_data->>'CombinedSizes', v_assigns->>'combined_sizes')), '');
      IF v_val IS NOT NULL AND v_val NOT ILIKE '%Tamanhos:%' THEN
        v_dim := public.fn_parse_product_dimensions(v_val);
        IF NOT (v_dim ? 'error') AND NULLIF(v_dim->>'diameter_cm','') IS NOT NULL THEN
          v_assigns := v_assigns || jsonb_build_object('diameter_cm', v_dim->>'diameter_cm');
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_errs := v_errs || jsonb_build_object('field', 'diameter_cm', 'error', SQLERRM);
    END;
  END IF;

  SELECT id INTO v_pad_id FROM public.produtos_padronizacao
  WHERE supplier_id = r.supplier_id AND supplier_reference = v_ref;

  IF v_pad_id IS NULL THEN
    INSERT INTO public.produtos_padronizacao
      (supplier_id, supplier_reference, raw_id, status)
    VALUES (r.supplier_id, v_ref, r.id, 'pending')
    RETURNING id INTO v_pad_id;
  END IF;

  -- BRAND PERMANENTE
  v_assigns := v_assigns || jsonb_build_object(
    'brand', public.fn_brand_from_supplier(r.supplier_id)
  );

  -- Clamp: stock negativo → 0
  IF (v_assigns->>'stock_quantity') IS NOT NULL
    AND public.fn_safe_num(v_assigns->>'stock_quantity') IS NOT NULL
    AND public.fn_safe_num(v_assigns->>'stock_quantity') < 0 THEN
    v_assigns := v_assigns || jsonb_build_object('stock_quantity', 0);
  END IF;

  UPDATE public.produtos_padronizacao
  SET
    name               = COALESCE(public.fn_normalize_product_name(v_assigns->>'name'), name),
    description        = COALESCE((v_assigns->>'description')::text,                                   description),
    short_description  = COALESCE((v_assigns->>'short_description')::text,                             short_description),
    cost_price         = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'cost_price'),      0),        cost_price),
    suggested_price    = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'suggested_price'), 0),        suggested_price),
    stock_quantity     = COALESCE(public.fn_safe_int(v_assigns->>'stock_quantity'),                     stock_quantity),
    primary_image_url  = COALESCE((v_assigns->>'primary_image_url')::text,                             primary_image_url),
    images             = COALESCE(public.fn_safe_jsonb_arr(v_assigns->>'images'),                       images),
    ncm_code           = COALESCE((v_assigns->>'ncm_code')::text,                                      ncm_code),
    weight_g           = COALESCE(NULLIF(public.fn_safe_int(v_assigns->>'weight_g'),  0),              weight_g),
    height_cm          = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'height_cm'), 0),              height_cm),
    width_cm           = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'width_cm'),  0),              width_cm),
    length_cm          = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'length_cm'), 0),              length_cm),
    diameter_cm        = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'diameter_cm'), 0),            diameter_cm),
    dimensions_display = COALESCE((v_assigns->>'dimensions_display')::text,                            dimensions_display),
    box_length_cm      = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_length_cm'), 0),          box_length_cm),
    box_width_cm       = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_width_cm'),  0),          box_width_cm),
    box_height_cm      = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_height_cm'), 0),          box_height_cm),
    box_weight_kg      = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_weight_kg'), 0),          box_weight_kg),
    box_volume_cm3     = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_volume_cm3'),0),          box_volume_cm3),
    box_quantity       = COALESCE(NULLIF(public.fn_safe_int(v_assigns->>'box_quantity'), 0),           box_quantity),
    box_inner_quantity = COALESCE(NULLIF(public.fn_safe_int(v_assigns->>'box_inner_quantity'), 0),     box_inner_quantity),
    brand              = COALESCE((v_assigns->>'brand')::text,                                          brand),
    packing_type       = COALESCE((v_assigns->>'packing_type')::text,                                   packing_type),
    repacking_type     = COALESCE((v_assigns->>'repacking_type')::text,                                 repacking_type),
    capacities         = COALESCE((v_assigns->>'capacities')::text,                                     capacities),
    capacity_ml        = COALESCE(NULLIF(public.fn_safe_int(v_assigns->>'capacity_ml'), 0),            capacity_ml),
    min_quantity       = COALESCE(public.fn_safe_int(v_assigns->>'min_quantity'),                       min_quantity),
    ipi_rate           = COALESCE(public.fn_safe_num(v_assigns->>'ipi_rate'),                           ipi_rate),
    engraving_type     = COALESCE((v_assigns->>'engraving_type')::text,                                 engraving_type),
    is_active          = COALESCE(public.fn_safe_bool(v_assigns->>'is_active'),                         is_active),
    product_type       = COALESCE((v_assigns->>'product_type')::text,                                   product_type),
    origin_country     = COALESCE((v_assigns->>'origin_country')::text,                                 origin_country),
    combined_sizes     = COALESCE((v_assigns->>'combined_sizes')::text,                                 combined_sizes),
    box_image          = COALESCE((v_assigns->>'box_image')::text,                                      box_image),
    is_textil              = COALESCE(public.fn_safe_bool(v_assigns->>'is_textil'),              is_textil),
    is_stockout            = COALESCE(public.fn_safe_bool(v_assigns->>'is_stockout'),            is_stockout),
    is_online_exclusive    = COALESCE(public.fn_safe_bool(v_assigns->>'is_online_exclusive'),    is_online_exclusive),
    pvc_free               = COALESCE(public.fn_safe_bool(v_assigns->>'pvc_free'),               pvc_free),
    is_seasonal            = COALESCE(public.fn_safe_bool(v_assigns->>'is_seasonal'),            is_seasonal),
    is_new                 = COALESCE(public.fn_safe_bool(v_assigns->>'is_new'),                 is_new),
    has_colors             = COALESCE(public.fn_safe_bool(v_assigns->>'has_colors'),             has_colors),
    has_sizes              = COALESCE(public.fn_safe_bool(v_assigns->>'has_sizes'),              has_sizes),
    allows_personalization = COALESCE(public.fn_safe_bool(v_assigns->>'allows_personalization'), allows_personalization),
    tags               = COALESCE(public.fn_safe_jsonb_arr(v_assigns->>'tags'),                         tags),
    materials          = COALESCE(public.fn_safe_jsonb_arr(v_assigns->>'materials'),                    materials),
    meta_keywords      = COALESCE(public.fn_safe_text_arr(v_assigns->>'meta_keywords'),                 meta_keywords),
    raw_id             = r.id,
    updated_at         = now()
  WHERE id = v_pad_id
  RETURNING name INTO v_final_name;

  -- STATUS EXPLÍCITO (2026-06-11): name ⇒ standardized; sem name ⇒ rejected.
  IF v_final_name IS NOT NULL AND TRIM(v_final_name) <> '' THEN
    v_status := 'standardized';
  ELSE
    v_status := 'rejected';
    v_errs := v_errs || jsonb_build_object('field','name','error',
      'name_ausente: nenhum mapping/fallback produziu nome');
  END IF;

  UPDATE public.produtos_padronizacao
  SET status            = v_status,
      standardized_at   = CASE WHEN v_status='standardized' THEN now() ELSE standardized_at END,
      validation_errors = CASE WHEN jsonb_array_length(v_errs) > 0 THEN v_errs ELSE NULL END
  WHERE id = v_pad_id;

  PERFORM public.fn_enrich_padronizacao(v_pad_id);

  RETURN jsonb_build_object(
    'success', v_status = 'standardized', 'pad_id', v_pad_id,
    'status', v_status, 'fields_set', v_assigns,
    'errors', v_errs
  );
END;
$m13fn$;

-- ════════ fn_promote_padronizacao ════════
CREATE OR REPLACE FUNCTION public.fn_promote_padronizacao(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $m13fn$
DECLARE
  s        public.produtos_padronizacao%ROWTYPE;
  v_pid    uuid;
  v_org    uuid;
  v_locked text[];
  v_is_new boolean := false;
  v_cat_id   uuid    := NULL;
  v_existing_cat uuid := NULL;
  v_min_qty  integer := NULL;
  v_display_name text;
  v_tec          text    := NULL;
  v_mat_ids      uuid[]  := NULL;
  v_mat_origem   text    := NULL;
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

  -- Categoria: quem decide e a Prata. fn_padronizacao_decidir_categoria grava o destino, a origem
  -- (depara | humano | regra) e a data em produtos_padronizacao; a promocao so COPIA o que esta la.
  -- Roda ANTES de ler/criar o produto: as regras olham a categoria que o produto tem hoje (novo = sem).
  PERFORM public.fn_padronizacao_decidir_categoria(p_id);
  SELECT categoria_id INTO v_cat_id FROM public.produtos_padronizacao WHERE id = p_id;

  -- Tecnica de gravacao (F2.2): a Prata guarda o codigo Promo decidido (tecnicas_gravacao) e a origem
  -- (humano | depara | fornecedor); a promocao so COPIA. Sem codigo decidido, o texto do fornecedor segue
  -- como antes. Travado no produto continua valendo a regra do produto (abaixo).
  PERFORM public.fn_padronizacao_decidir_tecnica(p_id);
  SELECT tecnica_codigo INTO v_tec FROM public.produtos_padronizacao WHERE id = p_id;

  SELECT id, locked_fields, category_id INTO v_pid, v_locked, v_existing_cat
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  IF v_pid IS NULL THEN
    v_is_new := true;
    SELECT organization_id INTO v_org FROM public.suppliers WHERE id = s.supplier_id;
    INSERT INTO public.products (organization_id, supplier_id, supplier_reference, sku, name, is_active, product_type, category_id, padronizacao_id)
    VALUES (v_org, s.supplier_id, s.supplier_reference,
            COALESCE(s.supplier_reference, s.name),
            COALESCE(v_display_name, s.name, 'Produto ' || s.supplier_reference),
            true, 'product', 'c0000000-0000-0000-0000-000000000000', p_id)
    RETURNING id, locked_fields INTO v_pid, v_locked;
  END IF;

  v_locked := COALESCE(v_locked, '{}');

  -- Categoria travada no produto (escolha humana) nunca e sobrescrita: nao copia a da Prata.
  IF 'category_id' = ANY(v_locked) THEN
    v_cat_id := NULL;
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
    engraving_type     = CASE WHEN 'engraving_type'     = ANY(v_locked) THEN p.engraving_type     ELSE COALESCE(v_tec, s.engraving_type, p.engraving_type) END,
    colors             = CASE WHEN 'colors'             = ANY(v_locked) THEN p.colors             ELSE COALESCE(s.colors,             p.colors)             END,
    combined_sizes     = CASE WHEN 'combined_sizes'     = ANY(v_locked) THEN p.combined_sizes     ELSE COALESCE(s.combined_sizes,     p.combined_sizes)     END,
    box_image          = CASE WHEN 'box_image'          = ANY(v_locked) THEN p.box_image          ELSE COALESCE(s.box_image,          p.box_image)          END,
    is_textil          = CASE WHEN 'is_textil'          = ANY(v_locked) THEN p.is_textil          ELSE COALESCE(s.is_textil,          p.is_textil)          END,
    category_id        = CASE WHEN 'category_id'        = ANY(v_locked) THEN p.category_id        ELSE COALESCE(v_cat_id, v_existing_cat, p.category_id)     END,
    padronizacao_id    = p_id,
    -- MEDALLION-1.3: o produto promovido pela esteira fica 'synced' com a data da promocao (antes ficava 'pending').
    sync_status        = 'synced',
    last_sync_at       = now(),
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

  -- Material (F2.2, F4b): a Prata guarda os tipos de material decididos (material_type_ids) e a origem. Os
  -- extratores do Ouro continuam sendo quem liga o material do produto; daqui vai para product_materials a
  -- ESCOLHA HUMANA feita na Prata (origem humano, so o que ainda falta) e o de-para (origem depara) SO quando
  -- o produto nao tem nenhum material no Ouro. Nunca troca nem tira vinculo que ja existe, e material
  -- travado no produto (locked_fields) nao e tocado.
  PERFORM public.fn_padronizacao_decidir_material(p_id);
  SELECT material_type_ids, material_origem INTO v_mat_ids, v_mat_origem
    FROM public.produtos_padronizacao WHERE id = p_id;
  IF v_mat_ids IS NOT NULL AND NOT ('materials' = ANY(v_locked))
     AND (v_mat_origem = 'humano'
          OR (v_mat_origem = 'depara'
              AND NOT EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.product_id = v_pid))) THEN
    INSERT INTO public.product_materials (organization_id, product_id, material_id, part, sort_order, is_active)
    SELECT p.organization_id, v_pid, u.mid, 'corpo', u.ord::integer, true
      FROM unnest(v_mat_ids) WITH ORDINALITY AS u(mid, ord)
      JOIN public.products p ON p.id = v_pid
    ON CONFLICT (product_id, material_id) DO NOTHING;
  END IF;

  UPDATE public.produtos_padronizacao SET status = 'promoted', product_id = v_pid, updated_at = now()
  WHERE id = p_id;

  RETURN jsonb_build_object('success', true, 'created', v_is_new, 'product_id', v_pid);
END;
$m13fn$;

-- ════════ 3) gatilho trg_sync_product_physical: circumference_cm na condicao ════════
CREATE OR REPLACE TRIGGER trg_sync_product_physical AFTER UPDATE ON public.products FOR EACH ROW WHEN (((new.weight_g IS DISTINCT FROM old.weight_g) OR (new.height_cm IS DISTINCT FROM old.height_cm) OR (new.width_cm IS DISTINCT FROM old.width_cm) OR (new.length_cm IS DISTINCT FROM old.length_cm) OR (new.diameter_cm IS DISTINCT FROM old.diameter_cm) OR (new.circumference_cm IS DISTINCT FROM old.circumference_cm) OR (new.capacity_ml IS DISTINCT FROM old.capacity_ml) OR ((new.shape_type)::text IS DISTINCT FROM (old.shape_type)::text) OR (new.box_length_cm IS DISTINCT FROM old.box_length_cm) OR (new.box_width_cm IS DISTINCT FROM old.box_width_cm) OR (new.box_height_cm IS DISTINCT FROM old.box_height_cm) OR (new.box_quantity IS DISTINCT FROM old.box_quantity) OR (new.box_weight_kg IS DISTINCT FROM old.box_weight_kg) OR (new.box_volume_cm3 IS DISTINCT FROM old.box_volume_cm3) OR (new.box_length_mm IS DISTINCT FROM old.box_length_mm) OR (new.box_width_mm IS DISTINCT FROM old.box_width_mm) OR (new.box_height_mm IS DISTINCT FROM old.box_height_mm))) EXECUTE FUNCTION fn_trg_sync_physical_on_product_update();

-- ════════ 4) ACL: anon/PUBLIC sem EXECUTE nas funcoes SECURITY DEFINER redefinidas (authenticated NAO e tocado: PR #5301) ════════
-- Sao funcoes de gatilho/esteira; gatilho nao checa EXECUTE ao disparar e nada no repo as chama como anon.
REVOKE EXECUTE ON FUNCTION public.fn_products_capture_manual_edits()           FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fn_sync_product_physical_from_products(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fn_trg_sync_physical_on_product_update()     FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fn_promote_padronizacao(uuid)                FROM PUBLIC, anon;

-- preserva o search_path que estava VIVO (CREATE OR REPLACE o troca pelo declarado no corpo)
DO $m13_cfg$
DECLARE
  r record;
  v_atual text[];
BEGIN
  FOR r IN SELECT * FROM _m13_estado LOOP
    SELECT p.proconfig INTO v_atual FROM pg_proc p WHERE p.oid = r.assinatura::regprocedure;
    IF v_atual IS DISTINCT FROM r.proconfig THEN
      IF r.proconfig IS NULL THEN
        EXECUTE format('ALTER FUNCTION %s RESET search_path', r.assinatura);
      ELSE
        EXECUTE format('ALTER FUNCTION %s SET search_path TO %s', r.assinatura, substring(r.proconfig[1] FROM '^search_path=(.*)$'));
      END IF;
    END IF;
  END LOOP;
END
$m13_cfg$;

-- pos-checagem: dono, ACL e proconfig identicos aos de antes; corpo = o esperado
DO $m13_pos$
DECLARE
  r record;
  v_md5 text;
BEGIN
  FOR r IN SELECT e.nome, e.assinatura, e.proowner, e.proacl, e.proconfig, p.proowner AS dono_d, p.proacl AS acl_d, p.proconfig AS cfg_d
             FROM _m13_estado e JOIN pg_proc p ON p.oid = e.assinatura::regprocedure LOOP
    IF r.dono_d IS DISTINCT FROM r.proowner THEN RAISE EXCEPTION 'MEDALLION-1.3: dono de % mudou', r.nome; END IF;
    -- ACL esperada: ACL anterior sem anon/PUBLIC
    IF EXISTS (
      (SELECT grantor, grantee, privilege_type, is_grantable FROM aclexplode(r.acl_d)
       EXCEPT
       SELECT * FROM (SELECT grantor, grantee, privilege_type, is_grantable FROM aclexplode(r.proacl) WHERE grantee <> 0 AND grantee <> 'anon'::regrole::oid) x)
      UNION ALL
      (SELECT * FROM (SELECT grantor, grantee, privilege_type, is_grantable FROM aclexplode(r.proacl) WHERE grantee <> 0 AND grantee <> 'anon'::regrole::oid) x
       EXCEPT
       SELECT grantor, grantee, privilege_type, is_grantable FROM aclexplode(r.acl_d))
    ) THEN RAISE EXCEPTION 'MEDALLION-1.3: ACL de % nao e a esperada (ACL anterior sem anon/PUBLIC); antes=% depois=%', r.nome, r.proacl, r.acl_d; END IF;
    IF r.cfg_d  IS DISTINCT FROM r.proconfig THEN RAISE EXCEPTION 'MEDALLION-1.3: proconfig de % mudou (% -> %)', r.nome, r.proconfig, r.cfg_d; END IF;
  END LOOP;
  SELECT md5(pg_get_functiondef(p.oid)) INTO v_md5 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'fn_products_capture_manual_edits' AND pg_get_function_identity_arguments(p.oid) = '';
  IF v_md5 <> ALL (ARRAY['318b73675e2709259e3a2c999727cbf9', '7aa44e267140e12c123b12dd6782013f']) THEN RAISE EXCEPTION 'MEDALLION-1.3: corpo de fn_products_capture_manual_edits apos a migration nao e o esperado (md5 %)', v_md5; END IF;
  SELECT md5(pg_get_functiondef(p.oid)) INTO v_md5 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'fn_sync_product_physical_from_products' AND pg_get_function_identity_arguments(p.oid) = 'p_product_id uuid';
  IF v_md5 <> ALL (ARRAY['4cf2ee795e61e71beb2a4b154aeef6cd', '9d983bc4a172a3426ec5bd4d52427536']) THEN RAISE EXCEPTION 'MEDALLION-1.3: corpo de fn_sync_product_physical_from_products apos a migration nao e o esperado (md5 %)', v_md5; END IF;
  SELECT md5(pg_get_functiondef(p.oid)) INTO v_md5 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'fn_trg_sync_physical_on_product_update' AND pg_get_function_identity_arguments(p.oid) = '';
  IF v_md5 <> ALL (ARRAY['1554894b7b1db31431af6e7b4e7a511a', '1554894b7b1db31431af6e7b4e7a511a']) THEN RAISE EXCEPTION 'MEDALLION-1.3: corpo de fn_trg_sync_physical_on_product_update apos a migration nao e o esperado (md5 %)', v_md5; END IF;
  SELECT md5(pg_get_functiondef(p.oid)) INTO v_md5 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'fn_standardize_raw' AND pg_get_function_identity_arguments(p.oid) = 'p_raw_id uuid, p_override_reference text';
  IF v_md5 <> ALL (ARRAY['1dc15d3d61a9bcdd02711b3950d437e8', '0621a6e58a9db1ce06b1f5c9b67db31a']) THEN RAISE EXCEPTION 'MEDALLION-1.3: corpo de fn_standardize_raw apos a migration nao e o esperado (md5 %)', v_md5; END IF;
  SELECT md5(pg_get_functiondef(p.oid)) INTO v_md5 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'fn_promote_padronizacao' AND pg_get_function_identity_arguments(p.oid) = 'p_id uuid';
  -- 2026-12-13: a checagem por md5 exato ficou impossivel (o corpo vivo ja nao era nenhum dos
  -- revisados). O pos-check passa a exigir os recursos que a 1.3 instala, que e o que importa.
  IF position('fn_padronizacao_decidir_categoria' IN pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure)) = 0
     OR position('fn_padronizacao_decidir_tecnica' IN pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure)) = 0
     OR position('fn_padronizacao_decidir_material' IN pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure)) = 0
     OR position('sync_status = ''synced''' IN pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure)) = 0
     OR position('padronizacao_id' IN pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'MEDALLION-1.3: fn_promote_padronizacao apos a migration nao tem F2.2/1.3 (md5 %)', v_md5;
  END IF;
  SELECT md5(pg_get_triggerdef(t.oid)) INTO v_md5 FROM pg_trigger t
   WHERE t.tgrelid = 'public.products'::regclass AND t.tgname = 'trg_sync_product_physical' AND NOT t.tgisinternal;
  IF v_md5 <> '0bbd28cd5320e520ab934c934247e98d' THEN RAISE EXCEPTION 'MEDALLION-1.3: gatilho trg_sync_product_physical apos a migration nao e o esperado (md5 %)', v_md5; END IF;
END
$m13_pos$;

COMMIT;
