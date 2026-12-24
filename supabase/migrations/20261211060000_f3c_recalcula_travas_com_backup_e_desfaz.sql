-- Migration: 20261211060000_f3c_recalcula_travas_com_backup_e_desfaz
-- Pacote F3c do plano BSG (doc 19, F3 "recálculo das travas"; doc 17 seção E, achados E1 e E2).
--
-- Problema: products.locked_fields lista os campos que a sincronização do fornecedor não pode sobrescrever (edição
-- humana). Quase todas as travas foram postas em massa, sem prova de edição humana (na cópia de 13/12: 7.983 produtos
-- com trava; category_id 4.983, engraving_type 4.898, main_category_id 4.892). A trilha product_edit_audit (F3.2,
-- 20261209170000) registra 'baseline' (a trava existente no corte) e 'humana' (edição de pessoa) só desde 10/12/2026.
-- Recalcular agora destravaria campo que uma pessoa pode ter editado ANTES de 10/12, e o fornecedor sobrescreveria.
--
-- Esta migration só cria FERRAMENTA. NÃO executa o recálculo, NÃO cria cron, NÃO destrava nada. Quem decide rodar é
-- o dono, depois de >= 30 dias de trilha (a partir de ~09/01/2027), sempre com dry-run antes.
--
-- Regra (um campo travado só é candidato a destravar se as TRÊS condições valem):
--  (a) a trava veio do corte em massa: há linha 'baseline' para (produto, campo) e NENHUMA linha 'humana' para o
--      mesmo (produto, campo) em product_edit_audit;
--  (b) a trilha existe há pelo menos p_janela_dias (contado da primeira linha 'baseline'); antes disso a função
--      devolve {"status":"janela_nao_cumprida"} e não faz nada, mesmo com p_dry_run = false;
--  (c) o valor atual do Ouro é igual ao que a Prata (produtos_padronizacao) daria na próxima promoção. Se for
--      diferente, é provável edição humana antiga: NÃO destrava ('divergente'). Campo sem coluna equivalente na
--      Prata (sale_price, is_active, stock_quantity, min_quantity...) ou produto sem linha na Prata: mantém a trava
--      ('sem_par'). Prata vazia onde o Ouro tem valor: mantém ('sem_valor_prata'); os dois vazios: candidato.
--  A comparação espelha fn_promote_padronizacao (mesmas colunas, mesmo NULLIF de zero, mesmo cast para o tipo da
--  coluna do Ouro). Casos especiais: name = fn_display_product_name(Prata.name).
--  ATENÇÃO, valor circular: com a trava, fn_padronizacao_decidir_categoria e fn_padronizacao_decidir_tecnica copiam o
--  valor do Ouro para a Prata e marcam origem 'humano'. Comparar com categoria_id/tecnica_codigo da Prata daria
--  "igual" para 100% das travas (na cópia: 4.983 de 4.983 em category_id, 3.446 de 3.446 em engraving_type). Por
--  isso a comparação usa o valor INDEPENDENTE do fornecedor: category_id e main_category_id = fn_depara_categoria
--  (de-para do fornecedor; main_category_id é sempre igual a category_id e fn_sync_main_category_from_pca já o
--  regrava) e engraving_type = de-para de técnica do fornecedor, ou o texto do fornecedor se já for código Promo, ou
--  o texto cru (a mesma ordem de fn_padronizacao_decidir_tecnica, sem a escolha 'humano' copiada do Ouro).
--
-- Objetos novos (nenhuma função da Medallion é redefinida):
--  * public._bkp_f3c_locked_fields: backup só de inserção (antes, depois, quando). Cada execução real e cada
--    desfazer gravam linhas; nada é atualizado nem apagado. O rollback NÃO apaga a tabela.
--  * public.fn_f3c_depara_categoria_segura(produtos_padronizacao) e public.fn_f3c_avaliar_travas(uuid[]): só leitura; classifica cada (produto, campo) candidato pela condição (c).
--  * public.fn_f3c_recalcula_travas(dry_run, janela_dias, limite): dry-run devolve contagens por campo e amostra de
--    20 ids; execução real grava o backup e remove de locked_fields só os campos candidatos, com
--    app.write_source = 'migration', até p_limite produtos. Execução real exige p_janela_dias >= 30.
--  * public.fn_f3c_desfaz_recalculo(timestamptz): devolve ao produto os campos que o backup daquela execução tirou,
--    sem perder trava que uma pessoa tenha criado depois.
--
-- Autorização: SECURITY INVOKER com EXECUTE revogado de PUBLIC/anon/authenticated e concedido só a service_role
-- (e ao dono postgres/supabase_admin, que sempre pode). Escolhido em vez de SECURITY DEFINER + has_role porque não
-- cria escalada de privilégio: a função só consegue o que o chamador já pode (service_role/owner), nenhum usuário do
-- app a chama pelo PostgREST, e não depende de auth.uid() (que é NULL justamente quando roda por service_role ou
-- por SQL do dono). Como defesa extra, a função recusa se current_user for anon ou authenticated.
-- Sem DELETE/DROP de dado de produto. Rollback: supabase/rollbacks/20261211060000_rollback.sql

-- ── (1) backup só de inserção ───────────────────────────────────────────────
-- soft-delete-exempt: backup/trilha append-only (UPDATE/DELETE/TRUNCATE recusados por gatilho); nada é apagado nem arquivado
CREATE TABLE IF NOT EXISTS public._bkp_f3c_locked_fields (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id           uuid        NOT NULL,               -- sem FK de propósito (o backup sobrevive ao produto)
  locked_fields_antes  text[]      NOT NULL,
  locked_fields_depois text[]      NOT NULL,
  executado_em         timestamptz NOT NULL,                -- carimbo da execução (igual para todos os produtos dela)
  acao                 text        NOT NULL DEFAULT 'recalculo' CHECK (acao IN ('recalculo', 'desfaz')),
  desfaz_de            timestamptz                          -- no 'desfaz': o executado_em da execução desfeita
);
CREATE INDEX IF NOT EXISTS idx_bkp_f3c_executado_em ON public._bkp_f3c_locked_fields (executado_em, acao);
CREATE INDEX IF NOT EXISTS idx_bkp_f3c_product ON public._bkp_f3c_locked_fields (product_id);

COMMENT ON TABLE public._bkp_f3c_locked_fields IS
  'F3c (20261211060000): backup de products.locked_fields antes/depois de cada execução de fn_f3c_recalcula_travas (acao=recalculo) e de fn_f3c_desfaz_recalculo (acao=desfaz). Só inserção. Não apagar: é o caminho de volta das travas.';

CREATE OR REPLACE FUNCTION public.fn_f3c_bkp_somente_insercao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION '_bkp_f3c_locked_fields é só de inserção: % recusado', TG_OP USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS trg_bkp_f3c_so_insercao ON public._bkp_f3c_locked_fields;
CREATE TRIGGER trg_bkp_f3c_so_insercao BEFORE UPDATE OR DELETE ON public._bkp_f3c_locked_fields
  FOR EACH ROW EXECUTE FUNCTION public.fn_f3c_bkp_somente_insercao();
DROP TRIGGER IF EXISTS trg_bkp_f3c_sem_truncate ON public._bkp_f3c_locked_fields;
CREATE TRIGGER trg_bkp_f3c_sem_truncate BEFORE TRUNCATE ON public._bkp_f3c_locked_fields
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_f3c_bkp_somente_insercao();

ALTER TABLE public._bkp_f3c_locked_fields ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_f3c_locked_fields FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_f3c_locked_fields FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_f3c_locked_fields FROM authenticated;
    GRANT SELECT ON TABLE public._bkp_f3c_locked_fields TO authenticated;   -- a policy abaixo limita a admin/dev
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public._bkp_f3c_locked_fields FROM service_role;
    GRANT SELECT, INSERT ON TABLE public._bkp_f3c_locked_fields TO service_role;
    GRANT USAGE ON SEQUENCE public._bkp_f3c_locked_fields_id_seq TO service_role;
  END IF;
END
$grants$;

DROP POLICY IF EXISTS bkp_f3c_select_admin ON public._bkp_f3c_locked_fields;
CREATE POLICY bkp_f3c_select_admin ON public._bkp_f3c_locked_fields
  FOR SELECT TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR public.has_role((SELECT auth.uid()), 'dev'::public.app_role));
DO $pol$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    DROP POLICY IF EXISTS bkp_f3c_service_select ON public._bkp_f3c_locked_fields;
    CREATE POLICY bkp_f3c_service_select ON public._bkp_f3c_locked_fields FOR SELECT TO service_role USING (true);
    DROP POLICY IF EXISTS bkp_f3c_service_insert ON public._bkp_f3c_locked_fields;
    CREATE POLICY bkp_f3c_service_insert ON public._bkp_f3c_locked_fields FOR INSERT TO service_role WITH CHECK (true);
  END IF;
END
$pol$;

-- ── (2a) de-para de categoria do fornecedor, sem erro (erro = NULL = "sem valor": a trava fica) ──
CREATE OR REPLACE FUNCTION public.fn_f3c_depara_categoria_segura(p_pad public.produtos_padronizacao)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_raw jsonb;
BEGIN
  IF p_pad.raw_id IS NOT NULL THEN
    SELECT spr.raw_data INTO v_raw FROM public.supplier_products_raw spr WHERE spr.id = p_pad.raw_id;
  END IF;
  RETURN public.fn_depara_categoria(p_pad.supplier_id, v_raw, to_jsonb(p_pad));
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$function$;

-- ── (2) avaliação (só leitura): cada (produto, campo) travado vira candidato/divergente/sem_par/sem_valor_prata ──
CREATE OR REPLACE FUNCTION public.fn_f3c_avaliar_travas(p_ids uuid[] DEFAULT NULL)
 RETURNS TABLE(product_id uuid, campo text, resultado text)
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_campo text;
  v_expr  text;
  v_tipo  text;
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'fn_f3c_avaliar_travas: sem permissão (%).', current_user USING ERRCODE = '42501';
  END IF;

  FOR v_campo IN
    SELECT DISTINCT u.f FROM public.products p, LATERAL unnest(p.locked_fields) AS u(f)
     WHERE p_ids IS NULL OR p.id = ANY (p_ids)
     ORDER BY 1
  LOOP
    -- Valor que a Prata entregaria ao Ouro na promoção (espelha fn_promote_padronizacao). NULL = sem coluna equivalente.
    v_expr := CASE v_campo
      WHEN 'name'               THEN 'public.fn_display_product_name(s.name)'
      WHEN 'engraving_type'     THEN 'COALESCE((SELECT t.codigo FROM public.supplier_value_mappings m JOIN public.tecnicas_gravacao t ON t.codigo = m.target_value WHERE m.supplier_id = s.supplier_id AND m.field_type = ''technique'' AND m.is_active AND lower(btrim(m.source_value)) = lower(btrim(s.engraving_type)) ORDER BY m.sort_order NULLS LAST, m.id LIMIT 1), (SELECT t2.codigo FROM public.tecnicas_gravacao t2 WHERE t2.codigo = s.engraving_type), s.engraving_type)'
      WHEN 'category_id'        THEN 'public.fn_f3c_depara_categoria_segura(s)'
      WHEN 'main_category_id'   THEN 'public.fn_f3c_depara_categoria_segura(s)'
      WHEN 'cost_price'         THEN 'NULLIF(s.cost_price, 0)'
      WHEN 'suggested_price'    THEN 'NULLIF(s.suggested_price, 0)'
      WHEN 'ncm_code'           THEN 'NULLIF(s.ncm_code, ''00000000'')'
      WHEN 'weight_g'           THEN 'NULLIF(s.weight_g, 0)'
      WHEN 'height_cm'          THEN 'NULLIF(s.height_cm, 0)'
      WHEN 'width_cm'           THEN 'NULLIF(s.width_cm, 0)'
      WHEN 'length_cm'          THEN 'NULLIF(s.length_cm, 0)'
      WHEN 'circumference_cm'   THEN 'NULLIF(s.circumference_cm, 0)'
      WHEN 'diameter_cm'        THEN 'NULLIF(s.diameter_cm, 0)'
      WHEN 'capacity_ml'        THEN 'NULLIF(s.capacity_ml, 0)'
      WHEN 'description'        THEN 's.description'
      WHEN 'short_description'  THEN 's.short_description'
      WHEN 'primary_image_url'  THEN 's.primary_image_url'
      WHEN 'images'             THEN 's.images'
      WHEN 'dimensions_display' THEN 's.dimensions_display'
      WHEN 'box_length_cm'      THEN 's.box_length_cm'
      WHEN 'box_width_cm'       THEN 's.box_width_cm'
      WHEN 'box_height_cm'      THEN 's.box_height_cm'
      WHEN 'box_weight_kg'      THEN 's.box_weight_kg'
      WHEN 'box_volume_cm3'     THEN 's.box_volume_cm3'
      WHEN 'box_quantity'       THEN 's.box_quantity'
      WHEN 'box_inner_quantity' THEN 's.box_inner_quantity'
      WHEN 'brand'              THEN 's.brand'
      WHEN 'packing_type'       THEN 's.packing_type'
      WHEN 'repacking_type'     THEN 's.repacking_type'
      WHEN 'capacities'         THEN 's.capacities'
      WHEN 'ipi_rate'           THEN 's.ipi_rate'
      WHEN 'colors'             THEN 's.colors'
      WHEN 'combined_sizes'     THEN 's.combined_sizes'
      WHEN 'box_image'          THEN 's.box_image'
      WHEN 'is_textil'          THEN 's.is_textil'
      ELSE NULL
    END;
    SELECT format_type(a.atttypid, a.atttypmod) INTO v_tipo
      FROM pg_attribute a
     WHERE a.attrelid = 'public.products'::regclass AND a.attname = v_campo AND a.attnum > 0 AND NOT a.attisdropped;

    IF v_expr IS NULL OR v_tipo IS NULL THEN
      -- sem par na Prata (sale_price, is_active, stock_quantity, min_quantity, 'active'...): a trava fica
      RETURN QUERY
        SELECT p.id, v_campo, 'sem_par'::text
          FROM public.products p
         WHERE v_campo = ANY (p.locked_fields)
           AND (p_ids IS NULL OR p.id = ANY (p_ids))
           AND EXISTS (SELECT 1 FROM public.product_edit_audit b WHERE b.product_id = p.id AND b.campo = v_campo AND b.classe = 'baseline')
           AND NOT EXISTS (SELECT 1 FROM public.product_edit_audit h WHERE h.product_id = p.id AND h.campo = v_campo AND h.classe = 'humana');
    ELSE
      RETURN QUERY EXECUTE format($q$
        SELECT p.id, %1$L::text,
               CASE WHEN s.id IS NULL THEN 'sem_par'
                    WHEN pv.val IS NULL AND p.%2$I IS NULL THEN 'candidato'
                    WHEN pv.val IS NULL THEN 'sem_valor_prata'
                    WHEN to_jsonb(p.%2$I) IS NOT DISTINCT FROM to_jsonb(pv.val) THEN 'candidato'
                    ELSE 'divergente' END
          FROM public.products p
          LEFT JOIN public.produtos_padronizacao s ON s.id = p.padronizacao_id
          CROSS JOIN LATERAL (SELECT (%3$s)::%4$s AS val) pv
         WHERE %1$L = ANY (p.locked_fields)
           AND ($1 IS NULL OR p.id = ANY ($1))
           AND EXISTS (SELECT 1 FROM public.product_edit_audit b WHERE b.product_id = p.id AND b.campo = %1$L AND b.classe = 'baseline')
           AND NOT EXISTS (SELECT 1 FROM public.product_edit_audit h WHERE h.product_id = p.id AND h.campo = %1$L AND h.classe = 'humana')
      $q$, v_campo, v_campo, v_expr, v_tipo) USING p_ids;
    END IF;
  END LOOP;
END;
$function$;

COMMENT ON FUNCTION public.fn_f3c_avaliar_travas(uuid[]) IS
  'F3c: só leitura. Para cada trava vinda do corte em massa (baseline sem humana) devolve candidato | divergente | sem_par | sem_valor_prata, comparando o Ouro com o que fn_promote_padronizacao copiaria da Prata. Usada por fn_f3c_recalcula_travas.';

-- ── (3) recálculo: dry-run por padrão; execução real com backup ─────────────
CREATE OR REPLACE FUNCTION public.fn_f3c_recalcula_travas(
  p_dry_run     boolean DEFAULT true,
  p_janela_dias integer DEFAULT 30,
  p_limite      integer DEFAULT 1000
) RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_primeira   timestamptz;
  v_dias       numeric;
  v_exec       timestamptz;
  v_prev_src   text;
  v_ids        uuid[];
  v_travados   uuid[];
  v_por_campo  jsonb;
  v_totais     jsonb;
  v_amostra    jsonb;
  v_humanas    bigint;
  v_n_bkp      integer;
  v_n_upd      integer;
  v_n_campos   integer;
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'fn_f3c_recalcula_travas: sem permissão (%).', current_user USING ERRCODE = '42501';
  END IF;
  IF p_dry_run IS NULL OR p_janela_dias IS NULL OR p_janela_dias < 0 OR p_limite IS NULL OR p_limite < 1 THEN
    RAISE EXCEPTION 'fn_f3c_recalcula_travas: parâmetros inválidos (dry_run %, janela_dias %, limite %).', p_dry_run, p_janela_dias, p_limite
      USING ERRCODE = '22023';
  END IF;
  -- GUARD (fix_version=2026-12-13_f3c_janela_minima): execução real nunca com janela menor que 30 dias (decisão do
  -- dono: observar a trilha antes de destravar). O dry-run aceita 0 para dimensionar o recálculo futuro.
  -- ANTI-REGRESSÃO: NÃO REMOVER.
  IF NOT p_dry_run AND p_janela_dias < 30 THEN
    RAISE EXCEPTION 'fn_f3c_recalcula_travas: execução real exige p_janela_dias >= 30 (recebido %).', p_janela_dias
      USING ERRCODE = '22023';
  END IF;

  SELECT min(created_at) INTO v_primeira FROM public.product_edit_audit WHERE classe = 'baseline';
  IF v_primeira IS NULL THEN
    RETURN jsonb_build_object('status', 'sem_baseline', 'dry_run', p_dry_run, 'alterou', false);
  END IF;
  v_dias := EXTRACT(EPOCH FROM (now() - v_primeira)) / 86400.0;
  -- (b) janela de observação da trilha
  IF now() < v_primeira + make_interval(days => p_janela_dias) THEN
    RETURN jsonb_build_object(
      'status', 'janela_nao_cumprida', 'dry_run', p_dry_run, 'alterou', false,
      'janela_dias', p_janela_dias, 'primeira_baseline', v_primeira,
      'dias_decorridos', round(v_dias, 2),
      'libera_em', v_primeira + make_interval(days => p_janela_dias));
  END IF;

  SELECT count(*) INTO v_humanas FROM public.product_edit_audit WHERE classe = 'humana' AND created_at >= v_primeira;

  IF p_dry_run THEN
    WITH r AS MATERIALIZED (SELECT * FROM public.fn_f3c_avaliar_travas(NULL)),
    por_campo AS (
      SELECT campo,
             count(*) FILTER (WHERE resultado = 'candidato')       AS candidatos,
             count(*) FILTER (WHERE resultado = 'divergente')      AS divergentes,
             count(*) FILTER (WHERE resultado = 'sem_par')         AS sem_par,
             count(*) FILTER (WHERE resultado = 'sem_valor_prata') AS sem_valor_prata
        FROM r GROUP BY campo),
    prods AS (SELECT DISTINCT product_id FROM r WHERE resultado = 'candidato')
    SELECT
      COALESCE((SELECT jsonb_object_agg(campo, jsonb_build_object(
                  'candidatos', candidatos, 'divergentes', divergentes, 'sem_par', sem_par, 'sem_valor_prata', sem_valor_prata))
                  FROM por_campo), '{}'::jsonb),
      jsonb_build_object(
        'campos_candidatos',   (SELECT count(*) FROM r WHERE resultado = 'candidato'),
        'campos_divergentes',  (SELECT count(*) FROM r WHERE resultado = 'divergente'),
        'campos_sem_par',      (SELECT count(*) FROM r WHERE resultado = 'sem_par'),
        'campos_sem_valor_prata', (SELECT count(*) FROM r WHERE resultado = 'sem_valor_prata'),
        'produtos_candidatos', (SELECT count(*) FROM prods),
        'pares_avaliados',     (SELECT count(*) FROM r)),
      COALESCE((SELECT jsonb_agg(product_id) FROM (SELECT product_id FROM prods ORDER BY product_id LIMIT 20) a), '[]'::jsonb)
    INTO v_por_campo, v_totais, v_amostra;

    RETURN jsonb_build_object(
      'status', 'ok', 'dry_run', true, 'alterou', false,
      'janela_dias', p_janela_dias, 'primeira_baseline', v_primeira, 'dias_decorridos', round(v_dias, 2),
      'edicoes_humanas_na_trilha', v_humanas,
      'por_campo', v_por_campo, 'totais', v_totais, 'amostra_ids', v_amostra);
  END IF;

  -- ── execução real ──
  v_exec := clock_timestamp();
  -- 1) escolhe até p_limite produtos com candidato (ordem estável por id)
  SELECT COALESCE(array_agg(product_id), '{}') INTO v_ids FROM (
    SELECT DISTINCT product_id FROM public.fn_f3c_avaliar_travas(NULL) WHERE resultado = 'candidato'
    ORDER BY product_id LIMIT p_limite) x;
  -- 2) trava a linha de cada produto (pula quem está sendo editado agora) e reavalia já com a linha travada:
  --    uma edição humana confirmada entre a escolha e o lock entra na avaliação e tira o campo da lista.
  SELECT COALESCE(array_agg(id), '{}') INTO v_travados FROM (
    SELECT id FROM public.products WHERE id = ANY (v_ids) ORDER BY id FOR UPDATE SKIP LOCKED) l;

  CREATE TEMP TABLE _f3c_alvo ON COMMIT DROP AS
    SELECT product_id, array_agg(campo ORDER BY campo) AS campos
      FROM public.fn_f3c_avaliar_travas(v_travados)
     WHERE resultado = 'candidato'
     GROUP BY product_id;

  -- 3) backup ANTES de mexer
  INSERT INTO public._bkp_f3c_locked_fields (product_id, locked_fields_antes, locked_fields_depois, executado_em, acao)
  SELECT p.id, p.locked_fields,
         ARRAY(SELECT x FROM unnest(p.locked_fields) WITH ORDINALITY u(x, n) WHERE x <> ALL (a.campos) ORDER BY n),
         v_exec, 'recalculo'
    FROM public.products p JOIN _f3c_alvo a ON a.product_id = p.id;
  GET DIAGNOSTICS v_n_bkp = ROW_COUNT;

  -- 4) remove só os campos candidatos; origem 'migration' = automática (não grava trilha nem cria trava)
  v_prev_src := current_setting('app.write_source', true);
  PERFORM set_config('app.write_source', 'migration', true);
  UPDATE public.products p
     SET locked_fields = ARRAY(SELECT x FROM unnest(p.locked_fields) WITH ORDINALITY u(x, n) WHERE x <> ALL (a.campos) ORDER BY n)
    FROM _f3c_alvo a
   WHERE p.id = a.product_id;
  GET DIAGNOSTICS v_n_upd = ROW_COUNT;
  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);

  IF v_n_upd <> v_n_bkp THEN
    RAISE EXCEPTION 'fn_f3c_recalcula_travas: backup (%) e atualização (%) divergem; nada foi gravado.', v_n_bkp, v_n_upd;
  END IF;

  SELECT COALESCE(sum(cardinality(campos)), 0) INTO v_n_campos FROM _f3c_alvo;
  SELECT COALESCE(jsonb_object_agg(campo, n), '{}'::jsonb) INTO v_por_campo FROM (
    SELECT c AS campo, count(*) AS n FROM _f3c_alvo a, unnest(a.campos) c GROUP BY c ORDER BY c) z;
  DROP TABLE _f3c_alvo;

  RETURN jsonb_build_object(
    'status', 'ok', 'dry_run', false, 'alterou', v_n_upd > 0,
    'executado_em', v_exec, 'janela_dias', p_janela_dias, 'primeira_baseline', v_primeira,
    'produtos_escolhidos', cardinality(v_ids), 'produtos_alterados', v_n_upd,
    'produtos_pulados_em_edicao', cardinality(v_ids) - cardinality(v_travados),
    'campos_destravados', v_n_campos, 'por_campo', v_por_campo);
END;
$function$;

COMMENT ON FUNCTION public.fn_f3c_recalcula_travas(boolean, integer, integer) IS
  'F3c: recálculo das travas de products.locked_fields. Candidato = baseline sem humana + janela da trilha cumprida + Ouro igual à Prata. p_dry_run=true (padrão) só conta; false grava _bkp_f3c_locked_fields e destrava (exige janela >= 30). Desfazer: fn_f3c_desfaz_recalculo(executado_em). Sem cron: roda só por decisão do dono.';

-- ── (4) desfazer ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_f3c_desfaz_recalculo(p_executado_em timestamptz)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_exec     timestamptz := clock_timestamp();
  v_prev_src text;
  v_n_bkp    integer;
  v_n_upd    integer;
  v_origem   integer;
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'fn_f3c_desfaz_recalculo: sem permissão (%).', current_user USING ERRCODE = '42501';
  END IF;
  IF p_executado_em IS NULL THEN
    RAISE EXCEPTION 'fn_f3c_desfaz_recalculo: p_executado_em é obrigatório.' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_origem FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em = p_executado_em;
  IF v_origem = 0 THEN
    RETURN jsonb_build_object('status', 'nada_a_desfazer', 'alterou', false, 'executado_em', p_executado_em);
  END IF;

  PERFORM 1 FROM public.products p
   WHERE p.id IN (SELECT product_id FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em = p_executado_em)
   ORDER BY p.id FOR UPDATE;

  -- restaurado = travas de antes (na ordem original) + travas que existem agora e não estavam em "antes"
  -- (trava criada por pessoa depois do recálculo nunca se perde)
  CREATE TEMP TABLE _f3c_volta ON COMMIT DROP AS
    SELECT p.id AS product_id, p.locked_fields AS atual,
           b.locked_fields_antes
             || ARRAY(SELECT x FROM unnest(p.locked_fields) WITH ORDINALITY u(x, n) WHERE x <> ALL (b.locked_fields_antes) ORDER BY n) AS novo
      FROM public.products p
      JOIN public._bkp_f3c_locked_fields b ON b.product_id = p.id AND b.acao = 'recalculo' AND b.executado_em = p_executado_em;
  DELETE FROM _f3c_volta WHERE atual IS NOT DISTINCT FROM novo;

  INSERT INTO public._bkp_f3c_locked_fields (product_id, locked_fields_antes, locked_fields_depois, executado_em, acao, desfaz_de)
  SELECT product_id, atual, novo, v_exec, 'desfaz', p_executado_em FROM _f3c_volta;
  GET DIAGNOSTICS v_n_bkp = ROW_COUNT;

  v_prev_src := current_setting('app.write_source', true);
  PERFORM set_config('app.write_source', 'migration', true);
  UPDATE public.products p SET locked_fields = v.novo FROM _f3c_volta v WHERE p.id = v.product_id;
  GET DIAGNOSTICS v_n_upd = ROW_COUNT;
  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);
  DROP TABLE _f3c_volta;

  IF v_n_upd <> v_n_bkp THEN
    RAISE EXCEPTION 'fn_f3c_desfaz_recalculo: backup (%) e atualização (%) divergem; nada foi gravado.', v_n_bkp, v_n_upd;
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok', 'alterou', v_n_upd > 0, 'executado_em', p_executado_em, 'desfeito_em', v_exec,
    'produtos_no_backup', v_origem, 'produtos_restaurados', v_n_upd);
END;
$function$;

COMMENT ON FUNCTION public.fn_f3c_desfaz_recalculo(timestamptz) IS
  'F3c: devolve a products.locked_fields os campos que a execução p_executado_em de fn_f3c_recalcula_travas tirou (lido de _bkp_f3c_locked_fields), preservando trava criada depois. Idempotente.';

-- ── (5) ACL: só service_role (e o dono do banco) ────────────────────────────
REVOKE ALL ON FUNCTION public.fn_f3c_bkp_somente_insercao() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_f3c_depara_categoria_segura(public.produtos_padronizacao) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_f3c_avaliar_travas(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_f3c_recalcula_travas(boolean, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_f3c_desfaz_recalculo(timestamptz) FROM PUBLIC;
DO $acl$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_f3c_bkp_somente_insercao() FROM anon;
    REVOKE ALL ON FUNCTION public.fn_f3c_depara_categoria_segura(public.produtos_padronizacao) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_f3c_avaliar_travas(uuid[]) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_f3c_recalcula_travas(boolean, integer, integer) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_f3c_desfaz_recalculo(timestamptz) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_f3c_bkp_somente_insercao() FROM authenticated;
    REVOKE ALL ON FUNCTION public.fn_f3c_depara_categoria_segura(public.produtos_padronizacao) FROM authenticated;
    REVOKE ALL ON FUNCTION public.fn_f3c_avaliar_travas(uuid[]) FROM authenticated;
    REVOKE ALL ON FUNCTION public.fn_f3c_recalcula_travas(boolean, integer, integer) FROM authenticated;
    REVOKE ALL ON FUNCTION public.fn_f3c_desfaz_recalculo(timestamptz) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_f3c_depara_categoria_segura(public.produtos_padronizacao) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_f3c_avaliar_travas(uuid[]) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_f3c_recalcula_travas(boolean, integer, integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_f3c_desfaz_recalculo(timestamptz) TO service_role;
  END IF;
END
$acl$;
