-- Migration: 20261209120000_arquivo_dados_produto
-- Nada de dado de produto se perde num DELETE: toda linha apagada das tabelas filhas de
-- produto vai para public.product_data_archive. Pacote F0.8 (BSG), regra do dono 08/12/2026:
-- "nunca apagar os dados dos produtos".
--
-- Depende da 20261209020000_products_bloqueia_delete (PR #4668), que barra o DELETE em
-- public.products. Esta migration nasce da branch da #4668.
--
-- Rollback: supabase/rollbacks/20261209120000_rollback.sql (tira os gatilhos, devolve as duas funções
-- ao corpo anterior e RENOMEIA o arquivo para _bkp_product_data_archive_20261209120000; nada é apagado).
--
-- Por que arquivar em vez de bloquear: as rotinas de sincronização (spot/asia/notebook/
-- propriedades/materiais/estoque) apagam e regravam as filhas como parte do trabalho normal.
-- Bloquear o DELETE quebraria a esteira. O gatilho deixa apagar e guarda a cópia.
--
-- 1. public.product_data_archive: tabela de origem (schema.tabela), linha inteira em jsonb,
--    apagado_em, apagado_por (auth.uid()), papel_db (papel do banco), origem
--    (app.write_source) e product_id (extraído da linha, para achar tudo de um produto).
--    Sem FK (a linha arquivada sobrevive ao produto e à variante). RLS ligada, leitura só
--    para admin (is_admin_or_above). Ninguém do app escreve: só o gatilho (SECURITY DEFINER).
--    Imutável: UPDATE, DELETE e TRUNCATE são recusados para qualquer papel.
--    papel_db: dentro de SECURITY DEFINER current_user é sempre o dono da função (postgres);
--    por isso grava-se o papel efetivo da sessão (current_setting('role'), ex.: authenticated,
--    service_role; sem SET ROLE cai em session_user).
-- 2. gatilho genérico AFTER DELETE, por linha (fn_archive_deleted_product_row) ligado em 23
--    tabelas. Se o arquivamento falhar, o DELETE falha junto (nada some sem cópia).
--    Entram (dado de produto, cadastro/gravação/vínculo/histórico):
--      product_variants, product_category_assignments, product_customization_prices,
--      product_print_positions, product_materials, product_properties,
--      product_notebook_features, product_relationships, product_similarity_group_members,
--      product_novelties, product_ai_history, stock_snapshots, stock_daily_summary,
--      print_area_techniques, variant_supplier_sources, product_tags, product_kit_components,
--      kit_component_print_areas, component_media, product_target_audiences,
--      product_commemorative_dates, product_endomarketing, video_variant_links.
--    NÃO entram, com o motivo:
--      favorite_items, generated_mockups  dado do USUÁRIO (lista de favoritos e mockup
--                                          gerado por ele), não do cadastro do produto;
--      quote_items                        dado de ORÇAMENTO (cliente/comercial); update_quote_
--                                          transactional regrava os itens a cada edição;
--      product_deactivation_tokens        token de uso único: nasce e morre dentro da aprovação
--                                          (a decisão fica em product_deactivation_requests);
--      ai_enrichment_queue                fila operacional, recriada pelo pipeline;
--      b2b_collection_products            coleções dinâmicas (Novidades/Em estoque) recalculadas
--                                          toda noite por regra; entrada e saída são derivadas.
--    Limite conhecido: TRUNCATE não dispara gatilho de linha (nenhuma rotina conhecida usa).
-- 3. fn_asia_site_promote_to_gold: sai o passo "zumbis" (DELETE em product_variants e
--    products, que a #4668 passaria a recusar). Os zumbis já estão inativos; nada a fazer.
--    O retorno mantém a chave zombies_removidos (sempre 0). search_path ganha pg_temp.
-- 4. fn_request_product_deactivation: exige admin (is_admin_or_above) e ganha pg_temp no
--    search_path. Sem usuário logado só passa service_role/postgres/supabase_admin (cron e
--    scripts de operação). Não admin recebe ok=false, error=acesso_negado, e nada é gravado.

-- 1. tabela de arquivo
-- soft-delete-exempt: arquivo append-only de linhas apagadas, imutável (UPDATE, DELETE e TRUNCATE recusados por gatilho)
CREATE TABLE IF NOT EXISTS public.product_data_archive (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tabela      text        NOT NULL,
  linha       jsonb       NOT NULL,
  apagado_em  timestamptz NOT NULL DEFAULT now(),
  apagado_por uuid,
  papel_db    text,
  origem      text,
  product_id  uuid
);

COMMENT ON TABLE public.product_data_archive IS
  'Cópia das linhas apagadas das tabelas filhas de produto (gatilho trg_arquivo_*). Sem FK, imutável, leitura só para admin. Regra do dono 08/12/2026: nunca apagar os dados dos produtos.';
COMMENT ON COLUMN public.product_data_archive.tabela IS 'schema.tabela de origem';
COMMENT ON COLUMN public.product_data_archive.linha IS 'to_jsonb(OLD) da linha apagada';
COMMENT ON COLUMN public.product_data_archive.apagado_por IS 'auth.uid() de quem apagou (NULL em rotina sem usuário)';
COMMENT ON COLUMN public.product_data_archive.papel_db IS 'papel efetivo do banco (current_setting(role)); current_user dentro de SECURITY DEFINER seria sempre o dono';
COMMENT ON COLUMN public.product_data_archive.origem IS 'app.write_source da sessão (pipeline, migration, ...)';
COMMENT ON COLUMN public.product_data_archive.product_id IS 'linha->>product_id quando existir e for uuid';

CREATE INDEX IF NOT EXISTS product_data_archive_product_idx
  ON public.product_data_archive (product_id, apagado_em) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS product_data_archive_tabela_idx
  ON public.product_data_archive (tabela, apagado_em);

ALTER TABLE public.product_data_archive ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.product_data_archive FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.product_data_archive FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.product_data_archive FROM authenticated;
    GRANT SELECT ON TABLE public.product_data_archive TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public.product_data_archive FROM service_role;
    GRANT SELECT ON TABLE public.product_data_archive TO service_role;
  END IF;
END $$;

DROP POLICY IF EXISTS product_data_archive_select_admin ON public.product_data_archive;
CREATE POLICY product_data_archive_select_admin ON public.product_data_archive
  FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));

-- imutabilidade do arquivo
CREATE OR REPLACE FUNCTION public.fn_product_data_archive_imutavel()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION 'product_data_archive é imutável: nada se apaga nem se altera'
    USING ERRCODE = '42501';
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_product_data_archive_imutavel() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_product_data_archive_imutavel ON public.product_data_archive;
CREATE TRIGGER trg_product_data_archive_imutavel
  BEFORE UPDATE OR DELETE ON public.product_data_archive
  FOR EACH ROW EXECUTE FUNCTION public.fn_product_data_archive_imutavel();

DROP TRIGGER IF EXISTS trg_product_data_archive_imutavel_truncate ON public.product_data_archive;
CREATE TRIGGER trg_product_data_archive_imutavel_truncate
  BEFORE TRUNCATE ON public.product_data_archive
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_product_data_archive_imutavel();

-- 2. gatilho genérico de arquivamento
CREATE OR REPLACE FUNCTION public.fn_archive_deleted_product_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_linha jsonb;
  v_pid   text;
  v_papel text := current_setting('role', true);
BEGIN
  -- só roda como gatilho AFTER DELETE por linha (não é chamável como função: retorna trigger)
  IF TG_OP <> 'DELETE' OR TG_LEVEL <> 'ROW' OR TG_WHEN <> 'AFTER' THEN
    RAISE EXCEPTION 'fn_archive_deleted_product_row só serve para gatilho AFTER DELETE por linha'
      USING ERRCODE = '42501';
  END IF;

  v_linha := to_jsonb(OLD);
  v_pid   := v_linha ->> 'product_id';

  INSERT INTO public.product_data_archive
    (tabela, linha, apagado_por, papel_db, origem, product_id)
  VALUES (
    format('%I.%I', TG_TABLE_SCHEMA, TG_TABLE_NAME),
    v_linha,
    auth.uid(),
    CASE WHEN v_papel IS NULL OR v_papel IN ('', 'none') THEN session_user::text ELSE v_papel END,
    NULLIF(current_setting('app.write_source', true), ''),
    CASE WHEN v_pid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN v_pid::uuid END
  );
  RETURN NULL;
END;
$function$;

COMMENT ON FUNCTION public.fn_archive_deleted_product_row() IS
  'Gatilho AFTER DELETE por linha: copia OLD para product_data_archive (tabela, jsonb, quem, papel, origem). Se falhar, o DELETE falha. Regra do dono 08/12/2026.';

REVOKE ALL ON FUNCTION public.fn_archive_deleted_product_row() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_arquivo_product_variants ON public.product_variants;
CREATE TRIGGER trg_arquivo_product_variants
  AFTER DELETE ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_category_assignments ON public.product_category_assignments;
CREATE TRIGGER trg_arquivo_product_category_assignments
  AFTER DELETE ON public.product_category_assignments
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_customization_prices ON public.product_customization_prices;
CREATE TRIGGER trg_arquivo_product_customization_prices
  AFTER DELETE ON public.product_customization_prices
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_print_positions ON public.product_print_positions;
CREATE TRIGGER trg_arquivo_product_print_positions
  AFTER DELETE ON public.product_print_positions
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_materials ON public.product_materials;
CREATE TRIGGER trg_arquivo_product_materials
  AFTER DELETE ON public.product_materials
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_properties ON public.product_properties;
CREATE TRIGGER trg_arquivo_product_properties
  AFTER DELETE ON public.product_properties
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_notebook_features ON public.product_notebook_features;
CREATE TRIGGER trg_arquivo_product_notebook_features
  AFTER DELETE ON public.product_notebook_features
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_relationships ON public.product_relationships;
CREATE TRIGGER trg_arquivo_product_relationships
  AFTER DELETE ON public.product_relationships
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_similarity_group_members ON public.product_similarity_group_members;
CREATE TRIGGER trg_arquivo_product_similarity_group_members
  AFTER DELETE ON public.product_similarity_group_members
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_novelties ON public.product_novelties;
CREATE TRIGGER trg_arquivo_product_novelties
  AFTER DELETE ON public.product_novelties
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_ai_history ON public.product_ai_history;
CREATE TRIGGER trg_arquivo_product_ai_history
  AFTER DELETE ON public.product_ai_history
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_stock_snapshots ON public.stock_snapshots;
CREATE TRIGGER trg_arquivo_stock_snapshots
  AFTER DELETE ON public.stock_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_stock_daily_summary ON public.stock_daily_summary;
CREATE TRIGGER trg_arquivo_stock_daily_summary
  AFTER DELETE ON public.stock_daily_summary
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_print_area_techniques ON public.print_area_techniques;
CREATE TRIGGER trg_arquivo_print_area_techniques
  AFTER DELETE ON public.print_area_techniques
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_variant_supplier_sources ON public.variant_supplier_sources;
CREATE TRIGGER trg_arquivo_variant_supplier_sources
  AFTER DELETE ON public.variant_supplier_sources
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_tags ON public.product_tags;
CREATE TRIGGER trg_arquivo_product_tags
  AFTER DELETE ON public.product_tags
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_kit_components ON public.product_kit_components;
CREATE TRIGGER trg_arquivo_product_kit_components
  AFTER DELETE ON public.product_kit_components
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_kit_component_print_areas ON public.kit_component_print_areas;
CREATE TRIGGER trg_arquivo_kit_component_print_areas
  AFTER DELETE ON public.kit_component_print_areas
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_component_media ON public.component_media;
CREATE TRIGGER trg_arquivo_component_media
  AFTER DELETE ON public.component_media
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_target_audiences ON public.product_target_audiences;
CREATE TRIGGER trg_arquivo_product_target_audiences
  AFTER DELETE ON public.product_target_audiences
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_commemorative_dates ON public.product_commemorative_dates;
CREATE TRIGGER trg_arquivo_product_commemorative_dates
  AFTER DELETE ON public.product_commemorative_dates
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_product_endomarketing ON public.product_endomarketing;
CREATE TRIGGER trg_arquivo_product_endomarketing
  AFTER DELETE ON public.product_endomarketing
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

DROP TRIGGER IF EXISTS trg_arquivo_video_variant_links ON public.video_variant_links;
CREATE TRIGGER trg_arquivo_video_variant_links
  AFTER DELETE ON public.video_variant_links
  FOR EACH ROW EXECUTE FUNCTION public.fn_archive_deleted_product_row();

-- 3. fn_asia_site_promote_to_gold sem o passo "zumbis" (sem DELETE)
CREATE OR REPLACE FUNCTION public.fn_asia_site_promote_to_gold(p_limit integer DEFAULT NULL::integer, p_only_new boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ASIA     uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_linked   int  := 0;
  v_phys     int  := 0;
  v_scalars  int  := 0;
  v_promoted int  := 0;
  v_zombies  int  := 0;
BEGIN

  -- ── STEP -1 (removido em 20261209120000): apagava produtos-zombie (products e
  -- product_variants). Produto não se apaga (regra do dono, 08/12/2026) e os
  -- zumbis já estão inativos, então não há nada a fazer. v_zombies fica em 0 e a chave
  -- 'zombies_removidos' do retorno continua existindo (sempre 0).

  -- ── STEP 0: Vincular product_id via Silver principal
  WITH lnk AS (
    SELECT s.id, p.product_id
    FROM public.produtos_site_padronizacao s
    JOIN public.produtos_padronizacao p
      ON p.supplier_id = s.supplier_id
     AND p.supplier_reference = s.supplier_reference
    WHERE s.supplier_id = v_ASIA
      AND p.product_id IS NOT NULL
      AND s.product_id IS NULL
      AND s.status <> 'rejected'
  )
  UPDATE public.produtos_site_padronizacao t
     SET product_id = lnk.product_id, updated_at = now()
    FROM lnk WHERE t.id = lnk.id;
  GET DIAGNOSTICS v_linked = ROW_COUNT;

  CREATE TEMP TABLE _asia_site_scope ON COMMIT DROP AS
    SELECT s.* FROM public.produtos_site_padronizacao s
    WHERE s.supplier_id = v_ASIA
      AND s.product_id IS NOT NULL
      AND s.status = CASE WHEN p_only_new
                          THEN 'standardized'::public.produtos_padronizacao_status
                          ELSE s.status END
      AND s.status <> 'rejected'
    LIMIT COALESCE(p_limit, 1000000000);

  IF NOT EXISTS (SELECT 1 FROM _asia_site_scope) THEN
    RETURN jsonb_build_object(
      'linked', v_linked, 'note', 'nada_novo', 'zombies_removidos', v_zombies
    );
  END IF;

  -- (e) product_physical: peso + dimensoes (incluindo circumference_cm)
  INSERT INTO public.product_physical (
    product_id, weight_g, height_cm, width_cm, length_cm, circumference_cm
  )
  SELECT
    product_id,
    weight_g::numeric,
    height_cm,
    width_cm,
    depth_cm,
    circumference_cm
  FROM _asia_site_scope
  WHERE weight_g IS NOT NULL OR height_cm IS NOT NULL
     OR width_cm IS NOT NULL  OR depth_cm IS NOT NULL
     OR circumference_cm IS NOT NULL
  ON CONFLICT (product_id) DO UPDATE SET
    weight_g         = COALESCE(public.product_physical.weight_g,         EXCLUDED.weight_g),
    height_cm        = COALESCE(public.product_physical.height_cm,        EXCLUDED.height_cm),
    width_cm         = COALESCE(public.product_physical.width_cm,         EXCLUDED.width_cm),
    length_cm        = COALESCE(public.product_physical.length_cm,        EXCLUDED.length_cm),
    circumference_cm = COALESCE(public.product_physical.circumference_cm, EXCLUDED.circumference_cm),
    updated_at = now();
  GET DIAGNOSTICS v_phys = ROW_COUNT;

  -- (f) products: propagar circumference_cm diretamente na tabela Gold
  -- (fill-only — não sobrescreve valor já preenchido manualmente)
  UPDATE public.products p SET
    circumference_cm = COALESCE(p.circumference_cm, s.circumference_cm),
    updated_at       = now()
  FROM _asia_site_scope s
  WHERE p.id = s.product_id
    AND s.circumference_cm IS NOT NULL
    AND p.circumference_cm IS NULL;

  -- (h) products: fill-only escalares WP-exclusive
  UPDATE public.products p SET
    brand                  = COALESCE(p.brand,                  s.brand),
    min_order_quantity     = COALESCE(p.min_order_quantity,     s.moq),
    min_quantity           = COALESCE(p.min_quantity,           s.min_quantity),
    requires_minimum_order = COALESCE(p.requires_minimum_order,
                               CASE WHEN s.moq IS NOT NULL THEN (s.moq > 1) ELSE NULL END),
    sale_price             = COALESCE(p.sale_price,             s.sale_price),
    is_on_sale             = COALESCE(p.is_on_sale,             s.is_on_sale),
    suggested_price        = COALESCE(p.suggested_price,        s.regular_price),
    updated_at             = now()
  FROM _asia_site_scope s
  WHERE p.id = s.product_id
    AND (s.brand IS NOT NULL OR s.moq IS NOT NULL
      OR s.sale_price IS NOT NULL OR s.regular_price IS NOT NULL
      OR s.is_on_sale IS NOT NULL);
  GET DIAGNOSTICS v_scalars = ROW_COUNT;

  -- Marcar promovidas
  UPDATE public.produtos_site_padronizacao t
     SET status      = 'promoted'::public.produtos_padronizacao_status,
         promoted_at = now(),
         updated_at  = now()
   WHERE t.id IN (SELECT id FROM _asia_site_scope);
  GET DIAGNOSTICS v_promoted = ROW_COUNT;

  RETURN jsonb_build_object(
    'linked',            v_linked,
    'physical',          v_phys,
    'scalars',           v_scalars,
    'promoted',          v_promoted,
    'zombies_removidos', v_zombies
  );
END;
$function$;

-- 4. fn_request_product_deactivation: exige admin e fixa pg_temp
CREATE OR REPLACE FUNCTION public.fn_request_product_deactivation(p_product_id uuid, p_reason text, p_reason_code text DEFAULT 'manual'::text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_p    products%ROWTYPE;
  v_uid  uuid := auth.uid();
  v_req  uuid;
  v_name text;
BEGIN
  -- Autorização: usuário logado precisa ser admin ou acima. Sem usuário logado, só
  -- service_role / postgres / supabase_admin (rotina de operação).
  IF v_uid IS NOT NULL THEN
    IF NOT public.is_admin_or_above(v_uid) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'acesso_negado',
        'hint', 'Somente administrador pode pedir a desativação de um produto.');
    END IF;
  ELSIF NOT (auth.role() = 'service_role' OR session_user IN ('postgres', 'supabase_admin')) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'acesso_negado',
      'hint', 'Somente administrador pode pedir a desativação de um produto.');
  END IF;

  -- Validar produto
  SELECT * INTO v_p FROM products WHERE id = p_product_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'produto_nao_encontrado');
  END IF;

  IF NOT v_p.is_active THEN
    RETURN jsonb_build_object('ok', false, 'error', 'produto_ja_inativo');
  END IF;

  -- Verificar se já existe solicitação pending para este produto
  IF EXISTS (
    SELECT 1 FROM product_deactivation_requests
    WHERE product_id = p_product_id AND status = 'pending'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ja_existe_solicitacao_pendente',
      'hint', 'Use fn_list_deactivation_requests() para ver pendentes');
  END IF;

  -- Nome do usuário solicitante
  SELECT COALESCE(raw_user_meta_data->>'full_name', email)
  INTO v_name FROM auth.users WHERE id = v_uid;

  INSERT INTO product_deactivation_requests (
    product_id, supplier_id, supplier_reference, product_name,
    reason, reason_code, notes,
    requested_by, requested_by_name, status
  )
  VALUES (
    p_product_id, v_p.supplier_id, v_p.supplier_reference, v_p.name,
    p_reason, p_reason_code, p_notes,
    v_uid, COALESCE(v_name,'sistema'), 'pending'
  )
  RETURNING id INTO v_req;

  RETURN jsonb_build_object(
    'ok', true,
    'request_id', v_req,
    'product_id', p_product_id,
    'product_name', v_p.name,
    'supplier_reference', v_p.supplier_reference,
    'status', 'pending',
    'message', 'Solicitação criada. Aguarda aprovação de administrador.'
  );
END;
$function$;
