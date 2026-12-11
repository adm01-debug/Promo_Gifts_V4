-- Migration: 20261210143000_f4a_categoria_dados_pendencias_e_funcoes_que_apagavam
-- Rollback: supabase/rollbacks/20261210143000_rollback.sql
-- Depende de (nesta ordem): 20261209140000 (#4681: Prata guarda a categoria decidida), 20261209010000 (#4665: tabela
-- de arquivo do historico do Bronze) e, para os numeros do teste, 20261208160000 (categorias etapa 4) e 20261209150000.
--
-- Pacote F4a (doc 17). Bateria tests/sql/esteira/ com a fila inteira aplicada: sobravam 1.2 (Só Marcas), 5.3, 8.2 e 8.4.
--
-- (A) Causa do 1.2: fn_promote_category_fallback (categoria pelo nome do produto, usada quando o de-para nao acha) devolvia
--     categoria INATIVA (ex.: "Squeeze | Garrafas | Plástico", desativada em 06/12). Agora so devolve categoria ativa:
--     inativa vira o ancestral ativo mais proximo que seja final (a mae que ficou como categoria final); sem ele, NULL.
-- (B) Causa do 5.3: duas funcoes sem cron, sem chamador no repositorio, apagavam dado direto:
--     fn_spr_history_purge (DELETE no historico do Bronze) passa a so chamar fn_purge_spr_history (copia para o arquivo,
--     depois remove da origem; #4665); fn_remove_orphan_color_links (DELETE de vinculo da PCA por cor) passa a copiar o
--     vinculo para product_category_assignments_arquivo antes de remover.
-- (C) Dados (8.2 e 8.4): a principal da PCA passa a seguir o category_id atual; vinculo da PCA em categoria inativa vai
--     para a categoria que a substitui (a linha e movida; se o produto ja tem a substituta, a linha e COPIADA para
--     product_category_assignments_arquivo e so entao sai). Produto cuja categoria foi escolhida por pessoa (locked_fields
--     com category_id/main_category_id, ou Prata com origem 'humano') NUNCA muda de categoria. O que exigir escolha humana
--     (Outros sem destino no de-para, categoria inativa sem substituta final, trava de pessoa) NAO e decidido: vai para
--     produtos_categoria_pendencias (so admin le).
--     Decisao do dono (09/12, caso SKU 53569): vinculo SECUNDARIO (is_primary = false) em categoria inativa e sem
--     substituta e arquivado (copiado para product_category_assignments_arquivo e so entao removido da PCA), MESMO
--     quando a categoria principal do produto esta travada por pessoa. A principal, o category_id e o locked_fields
--     nunca mudam. A pendencia desse caso fica registrada como resolvida (resolvido_em preenchido), nao apagada.
-- Nada de produto e apagado: o que sai de um lugar vai para tabela de copia/arquivo; o rollback devolve tudo.

-- ════════ (A) fallback de categoria por nome so devolve categoria ativa ════════
CREATE OR REPLACE FUNCTION public.fn_promote_category_fallback(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; v_sub uuid;
BEGIN
  BEGIN
    SELECT c.category_id INTO v_id
    FROM public.classify_xbz_category(p_name) c
    ORDER BY CASE c.confidence WHEN 'alta' THEN 1 WHEN 'média' THEN 2 ELSE 3 END
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN v_id := NULL;
  END;
  IF v_id IS NULL THEN
    v_id := public.fn_classify_category_residual(p_name);
  END IF;
  -- GUARD (F4a): categoria desativada nao pode receber produto novo. Troca pelo ancestral ativo mais proximo que
  -- seja final (sem filha ativa); sem ele, sem categoria (o produto fica para revisao). ANTI-REGRESSAO: NAO REMOVER.
  IF v_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = v_id AND c.is_active AND c.deleted_at IS NULL) THEN
    WITH RECURSIVE up AS (
      SELECT k.id, k.parent_id, 1 AS n FROM public.categories k WHERE k.id = v_id
      UNION ALL
      SELECT k.id, k.parent_id, u.n + 1 FROM up u JOIN public.categories k ON k.id = u.parent_id WHERE u.n < 10
    )
    SELECT u.id INTO v_sub
      FROM up u JOIN public.categories c ON c.id = u.id AND c.is_active AND c.deleted_at IS NULL
     WHERE u.n > 1
       AND NOT EXISTS (SELECT 1 FROM public.categories f WHERE f.parent_id = u.id AND f.is_active AND f.deleted_at IS NULL)
     ORDER BY u.n LIMIT 1;
    v_id := v_sub;
  END IF;
  RETURN v_id;
END;
$function$;

-- ════════ (B) funcoes que apagavam dado: agora copiam para o arquivo antes ════════
-- soft-delete-exempt: arquivo de vinculos da PCA removidos (append-only), nada e apagado do arquivo
CREATE TABLE IF NOT EXISTS public.product_category_assignments_arquivo (
  id            uuid        NOT NULL,
  product_id    uuid        NOT NULL,
  category_id   uuid        NOT NULL,
  is_primary    boolean,
  display_order integer,
  created_at    timestamptz,
  arquivado_em  timestamptz NOT NULL DEFAULT now(),
  motivo        text        NOT NULL,
  PRIMARY KEY (id, arquivado_em)
);
COMMENT ON TABLE public.product_category_assignments_arquivo IS
  'Vinculos de product_category_assignments que sairam da PCA (pacote F4a). Nada se apaga: a linha vem para ca antes de sair. Leitura so para admin.';
ALTER TABLE public.product_category_assignments_arquivo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_category_assignments_arquivo FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.product_category_assignments_arquivo FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.product_category_assignments_arquivo FROM authenticated;
    GRANT SELECT ON TABLE public.product_category_assignments_arquivo TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public.product_category_assignments_arquivo FROM service_role;
    GRANT SELECT ON TABLE public.product_category_assignments_arquivo TO service_role;
  END IF;
END
$grants$;
DROP POLICY IF EXISTS pca_arquivo_select_admin ON public.product_category_assignments_arquivo;
CREATE POLICY pca_arquivo_select_admin ON public.product_category_assignments_arquivo
  FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));

-- Mesma assinatura e retorno de antes. Nao apaga o historico: so chama a purga que arquiva (cron purge-spr-history-daily).
CREATE OR REPLACE FUNCTION public.fn_spr_history_purge(p_keep_months integer DEFAULT 24)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF p_keep_months IS NULL OR p_keep_months < 1 THEN
    RAISE EXCEPTION 'p_keep_months deve ser >= 1 (recebido: %)', p_keep_months;
  END IF;
  IF to_regclass('public.supplier_products_raw_history_archive') IS NULL THEN
    RAISE EXCEPTION 'fn_spr_history_purge: arquivo do historico (20261209010000) nao existe; nada foi movido';
  END IF;
  -- move (copia para o arquivo e so entao remove da origem) as versoes com mais de p_keep_months meses
  RETURN public.fn_purge_spr_history(p_keep_months * 30);
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_remove_orphan_color_links(p_product_id uuid, p_old_color_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_count_removed INTEGER := 0;
    v_n INTEGER;
    v_has_other_variants BOOLEAN;
    v_category_id UUID;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT COALESCE(public.is_admin_or_above((SELECT auth.uid())), false) THEN
        RAISE EXCEPTION 'Acesso negado: requer perfil admin ou superior' USING ERRCODE = '42501';
    END IF;
    IF p_product_id IS NULL OR p_old_color_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'message', 'Parâmetros inválidos', 'removed', 0);
    END IF;

    FOR v_category_id IN
        SELECT cc.category_id FROM category_colors cc
        WHERE cc.color_group_id = p_old_color_id AND cc.is_active = true
    LOOP
        SELECT EXISTS(SELECT 1 FROM product_variants pv
                      WHERE pv.product_id = p_product_id AND pv.color_id = p_old_color_id)
          INTO v_has_other_variants;

        IF NOT v_has_other_variants THEN
            -- nada se apaga: o vinculo vai para o arquivo e so entao sai da PCA (a principal nunca sai)
            INSERT INTO product_category_assignments_arquivo (id, product_id, category_id, is_primary, display_order, created_at, motivo)
            SELECT a.id, a.product_id, a.category_id, a.is_primary, a.display_order, a.created_at, 'fn_remove_orphan_color_links'
              FROM product_category_assignments a
             WHERE a.product_id = p_product_id AND a.category_id = v_category_id AND a.is_primary = false;

            DELETE FROM product_category_assignments
            WHERE product_id = p_product_id
              AND category_id = v_category_id
              AND is_primary = false
              AND EXISTS (SELECT 1 FROM product_category_assignments_arquivo x WHERE x.id = product_category_assignments.id);
            GET DIAGNOSTICS v_n = ROW_COUNT;
            IF v_n > 0 THEN v_count_removed := v_count_removed + 1; END IF;
        END IF;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'product_id', p_product_id, 'old_color_id', p_old_color_id, 'removed', v_count_removed);
END;
$function$;
REVOKE ALL ON FUNCTION public.fn_remove_orphan_color_links(uuid, uuid) FROM PUBLIC, anon;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_remove_orphan_color_links(uuid, uuid) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_remove_orphan_color_links(uuid, uuid) TO service_role;
  END IF;
END
$grants$;


-- ════════════════════════════════════════════════════════════════════════════
-- (C) categoria: dados inequívocos corrigidos, o resto vira pendência para o admin
-- ════════════════════════════════════════════════════════════════════════════

-- (C1) tabela de pendências (lida pelo admin)
-- soft-delete-exempt: fila de trabalho do admin, a linha nunca é apagada, só ganha resolvido_em
CREATE TABLE IF NOT EXISTS public.produtos_categoria_pendencias (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id            uuid        NOT NULL REFERENCES public.products(id),
  motivo                text        NOT NULL CHECK (motivo IN (
                          'outros_sem_destino',
                          'inativa_sem_substituta',
                          'vinculo_em_categoria_inativa_travado',
                          'trava_humana_principal_diverge',
                          'sem_principal_na_pca')),
  categoria_atual_id    uuid        REFERENCES public.categories(id),
  categoria_sugerida_id uuid        REFERENCES public.categories(id),
  detalhe               text,
  criado_em             timestamptz NOT NULL DEFAULT now(),
  resolvido_em          timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pcp_produto_motivo_aberta
  ON public.produtos_categoria_pendencias (product_id, motivo) WHERE resolvido_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_pcp_motivo ON public.produtos_categoria_pendencias (motivo) WHERE resolvido_em IS NULL;

COMMENT ON TABLE public.produtos_categoria_pendencias IS
  'Produtos ativos cuja categoria exige escolha humana (pacote F4a). Só admin lê. A rotina nunca decide por pessoa: categoria travada (locked_fields) ou Prata humana não muda.';

ALTER TABLE public.produtos_categoria_pendencias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.produtos_categoria_pendencias FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.produtos_categoria_pendencias FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.produtos_categoria_pendencias FROM authenticated;
    GRANT SELECT ON TABLE public.produtos_categoria_pendencias TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public.produtos_categoria_pendencias FROM service_role;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.produtos_categoria_pendencias TO service_role;
  END IF;
END
$grants$;

DROP POLICY IF EXISTS pcp_select_admin ON public.produtos_categoria_pendencias;
CREATE POLICY pcp_select_admin ON public.produtos_categoria_pendencias
  FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));

-- (C2) cópias de segurança (nada é apagado; o rollback devolve daqui)
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_f4a_products_cat_20261209190000 AS
  SELECT p.id AS product_id, p.category_id, p.main_category_id, p.category_name, p.locked_fields, now() AS copiado_em
    FROM public.products p
   WHERE p.is_active AND NOT p.is_deleted;
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_f4a_pca_20261209190000 AS
  SELECT a.*, now() AS copiado_em
    FROM public.product_category_assignments a
    JOIN public.products p ON p.id = a.product_id AND p.is_active AND NOT p.is_deleted;
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_f4a_pad_cat_20261209190000 AS
  SELECT s.id AS padronizacao_id, s.categoria_id, s.categoria_origem, s.categoria_decidida_em, now() AS copiado_em
    FROM public.produtos_padronizacao s
   WHERE EXISTS (SELECT 1 FROM public.products p WHERE p.supplier_id = s.supplier_id
                    AND p.supplier_reference = s.supplier_reference AND p.is_active AND NOT p.is_deleted);
ALTER TABLE public._bkp_f4a_products_cat_20261209190000 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._bkp_f4a_pca_20261209190000 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._bkp_f4a_pad_cat_20261209190000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_f4a_products_cat_20261209190000 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public._bkp_f4a_pca_20261209190000 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public._bkp_f4a_pad_cat_20261209190000 FROM PUBLIC, anon, authenticated;
-- soft-delete-exempt: lista dos vinculos criados por esta migration, so para o rollback (append-only)
CREATE TABLE IF NOT EXISTS public._bkp_f4a_pca_criadas_20261209190000 (
  id uuid PRIMARY KEY, product_id uuid NOT NULL, criado_em timestamptz NOT NULL DEFAULT now());
ALTER TABLE public._bkp_f4a_pca_criadas_20261209190000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_f4a_pca_criadas_20261209190000 FROM PUBLIC, anon, authenticated;

-- (C3) correção dos dados
DO $f4a$
DECLARE
  c_outros constant uuid := 'c0000000-0000-0000-0000-000000000000';
  r        record;
  v_pad    uuid;
  v_ant    record;
  v_dest   uuid;
  v_novo   uuid;
  v_dup    boolean;
  n_cat int := 0; n_cat_dep int := 0; n_cat_sub int := 0; n_pca_mov int := 0; n_pca_arq int := 0; n_sec_sem_subst int := 0; n_prim int := 0; n_prim_novo int := 0;
  n_pend int;
BEGIN
  -- escrita automática: não cria trava de edição humana em locked_fields
  PERFORM set_config('app.write_source', 'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  -- categoria ativa = is_active e não apagada; "final" = sem filha ativa
  CREATE TEMP TABLE _f4a_ok ON COMMIT DROP AS
    SELECT c.id,
           NOT EXISTS (SELECT 1 FROM public.categories k WHERE k.parent_id = c.id AND k.is_active AND k.deleted_at IS NULL) AS final
      FROM public.categories c WHERE c.is_active AND c.deleted_at IS NULL;
  -- substituta de categoria inativa = ancestral ativo mais próximo, desde que seja final (o histórico da árvore:
  -- as filhas foram desativadas e a mãe ficou sendo a categoria final)
  CREATE TEMP TABLE _f4a_subst ON COMMIT DROP AS
    WITH RECURSIVE up AS (
      SELECT c.id AS origem, c.parent_id AS cur, 1 AS n
        FROM public.categories c WHERE NOT (c.is_active AND c.deleted_at IS NULL)
      UNION ALL
      SELECT u.origem, k.parent_id, u.n + 1
        FROM up u JOIN public.categories k ON k.id = u.cur
       WHERE u.n < 10 AND NOT (k.is_active AND k.deleted_at IS NULL)
    )
    SELECT DISTINCT ON (u.origem) u.origem, u.cur AS destino
      FROM up u JOIN _f4a_ok o ON o.id = u.cur AND o.final
     ORDER BY u.origem, u.n;

  -- ── B: category_id em "Outros", sem categoria ou em categoria inativa ─────────────────────────────
  -- Pessoa decidiu = trava de category_id/main_category_id no produto ou Prata com origem 'humano': não muda.
  FOR r IN
    SELECT p.id, p.supplier_id, p.supplier_reference, p.category_id, p.main_category_id, p.locked_fields,
           (SELECT s.id FROM public.produtos_padronizacao s
             WHERE s.supplier_id = p.supplier_id AND s.supplier_reference = p.supplier_reference LIMIT 1) AS pad_id
      FROM public.products p
     WHERE p.is_active AND NOT p.is_deleted
       AND (p.category_id IS NULL OR p.category_id = c_outros OR NOT EXISTS (SELECT 1 FROM _f4a_ok o WHERE o.id = p.category_id))
       AND NOT ('category_id' = ANY (COALESCE(p.locked_fields, '{}')) OR 'main_category_id' = ANY (COALESCE(p.locked_fields, '{}')))
  LOOP
    v_dest := NULL;
    v_pad  := r.pad_id;
    IF v_pad IS NOT NULL THEN
      SELECT categoria_id, categoria_origem, categoria_decidida_em INTO v_ant FROM public.produtos_padronizacao WHERE id = v_pad;
      IF v_ant.categoria_origem IS DISTINCT FROM 'humano' THEN
        -- mesma regra da promoção: de-para do fornecedor (Outros e categoria inativa contam como sem categoria)
        BEGIN
          v_dest := public.fn_padronizacao_decidir_categoria(v_pad);
        EXCEPTION WHEN OTHERS THEN
          RAISE WARNING 'F4a: decisora falhou para a Prata %: %', v_pad, SQLERRM;
          v_dest := NULL;
        END;
        IF v_dest IS NOT NULL AND (v_dest = c_outros OR NOT EXISTS (SELECT 1 FROM _f4a_ok o WHERE o.id = v_dest)) THEN
          v_dest := NULL;
        END IF;
        IF v_dest IS NULL THEN
          -- não resolveu: devolve a Prata ao que estava (a decisora gravaria "Outros"/inativa como regra)
          PERFORM set_config('app.categoria_decisor', 'on', true);
          UPDATE public.produtos_padronizacao
             SET categoria_id = v_ant.categoria_id, categoria_origem = v_ant.categoria_origem,
                 categoria_decidida_em = v_ant.categoria_decidida_em
           WHERE id = v_pad;
          PERFORM set_config('app.categoria_decisor', 'off', true);
        ELSE
          n_cat_dep := n_cat_dep + 1;
        END IF;
      END IF;
    END IF;
    IF v_dest IS NULL AND r.category_id IS NOT NULL AND r.category_id <> c_outros THEN
      SELECT destino INTO v_dest FROM _f4a_subst WHERE origem = r.category_id;
      IF v_dest IS NOT NULL THEN
        n_cat_sub := n_cat_sub + 1;
        IF v_pad IS NOT NULL AND v_ant.categoria_origem IS DISTINCT FROM 'humano' THEN
          -- a Prata acompanha: a categoria substituta, com origem 'regra'
          PERFORM set_config('app.categoria_decisor', 'on', true);
          UPDATE public.produtos_padronizacao
             SET categoria_id = v_dest, categoria_origem = 'regra', categoria_decidida_em = now()
           WHERE id = v_pad;
          PERFORM set_config('app.categoria_decisor', 'off', true);
        END IF;
      END IF;
    END IF;
    IF v_dest IS NOT NULL THEN
      UPDATE public.products
         SET category_id = v_dest,
             main_category_id = CASE WHEN main_category_id IS NULL OR main_category_id IS NOT DISTINCT FROM r.category_id
                                     THEN v_dest ELSE main_category_id END
       WHERE id = r.id;
      n_cat := n_cat + 1;
    END IF;
  END LOOP;

  -- ── D: a principal da PCA segue o category_id atual ─────────────────────────────────────────────
  -- Fica de fora: produto com main_category_id travado por pessoa e diferente de category_id (a troca da principal
  -- reescreveria main_category_id pelo gatilho); categoria "Outros"/inativa (sem destino: pendência).
  FOR r IN
    SELECT p.id, p.category_id
      FROM public.products p
      JOIN _f4a_ok o ON o.id = p.category_id
     WHERE p.is_active AND NOT p.is_deleted AND p.category_id <> c_outros
       AND NOT EXISTS (SELECT 1 FROM public.product_category_assignments a
                        WHERE a.product_id = p.id AND a.is_primary AND a.category_id = p.category_id)
       AND NOT ('main_category_id' = ANY (COALESCE(p.locked_fields, '{}')) AND p.main_category_id IS DISTINCT FROM p.category_id)
  LOOP
    UPDATE public.product_category_assignments SET is_primary = false
     WHERE product_id = r.id AND is_primary AND category_id <> r.category_id;
    SELECT a.id INTO v_novo FROM public.product_category_assignments a WHERE a.product_id = r.id AND a.category_id = r.category_id;
    IF v_novo IS NULL THEN
      INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order, created_at)
      VALUES (r.id, r.category_id, true, 0, now()) RETURNING id INTO v_novo;
      INSERT INTO public._bkp_f4a_pca_criadas_20261209190000 (id, product_id) VALUES (v_novo, r.id);
      n_prim_novo := n_prim_novo + 1;
    ELSE
      UPDATE public.product_category_assignments SET is_primary = true WHERE id = v_novo;
    END IF;
    n_prim := n_prim + 1;
  END LOOP;

  -- ── C: vínculos da PCA em categoria inativa passam para a substituta ────────────────────────────
  -- A linha e MOVIDA para a substituta. Se o produto ja tem a substituta, o vinculo antigo e redundante: a linha e
  -- copiada para product_category_assignments_arquivo e so entao sai (nada se perde). Fica de fora: a principal de
  -- produto com main_category_id travado por pessoa (pendencia).
  FOR r IN
    SELECT a.id, a.product_id, a.category_id AS origem, a.is_primary, a.display_order, a.created_at, s.destino
      FROM public.product_category_assignments a
      JOIN public.products p ON p.id = a.product_id AND p.is_active AND NOT p.is_deleted
      JOIN _f4a_subst s ON s.origem = a.category_id
     WHERE NOT (a.is_primary AND 'main_category_id' = ANY (COALESCE(p.locked_fields, '{}')))
  LOOP
    -- reavalia a cada linha: duas categorias inativas do mesmo produto podem ter a mesma substituta
    SELECT EXISTS (SELECT 1 FROM public.product_category_assignments x
                    WHERE x.product_id = r.product_id AND x.category_id = r.destino) INTO v_dup;
    IF v_dup AND NOT r.is_primary THEN
      INSERT INTO public.product_category_assignments_arquivo (id, product_id, category_id, is_primary, display_order, created_at, motivo)
      VALUES (r.id, r.product_id, r.origem, r.is_primary, r.display_order, r.created_at, 'F4a: categoria inativa; o produto ja tem a substituta');
      DELETE FROM public.product_category_assignments a
       WHERE a.id = r.id AND EXISTS (SELECT 1 FROM public.product_category_assignments_arquivo x WHERE x.id = r.id);
      n_pca_arq := n_pca_arq + 1;
    ELSIF NOT v_dup THEN
      UPDATE public.product_category_assignments SET category_id = r.destino WHERE id = r.id;
      n_pca_mov := n_pca_mov + 1;
    END IF;
  END LOOP;

  -- ── C2: vínculo SECUNDÁRIO em categoria inativa e sem substituta final ─────────────────────────────
  -- Decisão do dono (09/12): vai para o arquivo (copia e só então sai da PCA), mesmo com a principal travada por pessoa.
  -- Só is_primary = false: a principal, o category_id, o main_category_id e o locked_fields do produto não são tocados.
  -- O caso fica registrado em produtos_categoria_pendencias já resolvido (resolvido_em), para ter o histórico.
  FOR r IN
    SELECT a.id, a.product_id, a.category_id, a.is_primary, a.display_order, a.created_at
      FROM public.product_category_assignments a
      JOIN public.products p ON p.id = a.product_id AND p.is_active AND NOT p.is_deleted
     WHERE NOT a.is_primary
       AND NOT EXISTS (SELECT 1 FROM _f4a_ok o WHERE o.id = a.category_id)
       AND NOT EXISTS (SELECT 1 FROM _f4a_subst s WHERE s.origem = a.category_id)
  LOOP
    INSERT INTO public.product_category_assignments_arquivo (id, product_id, category_id, is_primary, display_order, created_at, motivo)
    VALUES (r.id, r.product_id, r.category_id, r.is_primary, r.display_order, r.created_at,
            'F4a: vinculo secundario em categoria inativa sem substituta (decisao do dono)');
    DELETE FROM public.product_category_assignments a
     WHERE a.id = r.id AND NOT a.is_primary
       AND EXISTS (SELECT 1 FROM public.product_category_assignments_arquivo x WHERE x.id = r.id);
    INSERT INTO public.produtos_categoria_pendencias (product_id, motivo, categoria_atual_id, categoria_sugerida_id, detalhe, resolvido_em)
    VALUES (r.product_id, 'vinculo_em_categoria_inativa_travado', r.category_id, NULL,
            'resolvida pela F4a: vinculo secundario em categoria inativa sem substituta arquivado em product_category_assignments_arquivo (decisao do dono, 09/12); a categoria principal nao mudou',
            now());
    n_sec_sem_subst := n_sec_sem_subst + 1;
  END LOOP;

  -- ── E: o que sobrou exige pessoa: pendência (idempotente) ─────────────────────────────────────────
  INSERT INTO public.produtos_categoria_pendencias (product_id, motivo, categoria_atual_id, categoria_sugerida_id, detalhe)
  SELECT p.id,
         CASE WHEN p.category_id IS NULL OR p.category_id = c_outros THEN 'outros_sem_destino' ELSE 'inativa_sem_substituta' END,
         p.category_id,
         NULL,
         CASE WHEN 'category_id' = ANY (COALESCE(p.locked_fields, '{}')) OR 'main_category_id' = ANY (COALESCE(p.locked_fields, '{}'))
              THEN 'categoria travada por pessoa: nao muda sozinha'
              WHEN p.category_id IS NULL OR p.category_id = c_outros THEN 'de-para do fornecedor nao achou destino'
              ELSE 'categoria inativa sem substituta final no historico da arvore' END
    FROM public.products p
   WHERE p.is_active AND NOT p.is_deleted
     AND (p.category_id IS NULL OR p.category_id = c_outros OR NOT EXISTS (SELECT 1 FROM _f4a_ok o WHERE o.id = p.category_id))
  ON CONFLICT (product_id, motivo) WHERE resolvido_em IS NULL DO NOTHING;

  INSERT INTO public.produtos_categoria_pendencias (product_id, motivo, categoria_atual_id, categoria_sugerida_id, detalhe)
  SELECT DISTINCT ON (a.product_id) a.product_id, 'vinculo_em_categoria_inativa_travado', a.category_id, s.destino,
         'vinculo da PCA em categoria inativa que a rotina nao moveu (main_category_id travado por pessoa, ou sem substituta final)'
    FROM public.product_category_assignments a
    JOIN public.products p ON p.id = a.product_id AND p.is_active AND NOT p.is_deleted
    LEFT JOIN _f4a_subst s ON s.origem = a.category_id
   WHERE NOT EXISTS (SELECT 1 FROM _f4a_ok o WHERE o.id = a.category_id)
   ORDER BY a.product_id, a.is_primary DESC
  ON CONFLICT (product_id, motivo) WHERE resolvido_em IS NULL DO NOTHING;

  INSERT INTO public.produtos_categoria_pendencias (product_id, motivo, categoria_atual_id, categoria_sugerida_id, detalhe)
  SELECT p.id, 'trava_humana_principal_diverge', p.category_id, p.category_id,
         'main_category_id travado por pessoa e diferente de category_id: a principal da PCA nao foi alinhada'
    FROM public.products p
   WHERE p.is_active AND NOT p.is_deleted AND p.category_id <> c_outros
     AND EXISTS (SELECT 1 FROM _f4a_ok o WHERE o.id = p.category_id)
     AND EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.product_id = p.id AND a.is_primary)
     AND NOT EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.product_id = p.id AND a.is_primary AND a.category_id = p.category_id)
  ON CONFLICT (product_id, motivo) WHERE resolvido_em IS NULL DO NOTHING;

  INSERT INTO public.produtos_categoria_pendencias (product_id, motivo, categoria_atual_id, categoria_sugerida_id, detalhe)
  SELECT p.id, 'sem_principal_na_pca', p.category_id, p.category_id,
         'produto ativo sem categoria principal na PCA e a rotina nao pode criar (trava de pessoa)'
    FROM public.products p
   WHERE p.is_active AND NOT p.is_deleted AND p.category_id <> c_outros
     AND EXISTS (SELECT 1 FROM _f4a_ok o WHERE o.id = p.category_id)
     AND NOT EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.product_id = p.id AND a.is_primary)
  ON CONFLICT (product_id, motivo) WHERE resolvido_em IS NULL DO NOTHING;

  SELECT count(*) INTO n_pend FROM public.produtos_categoria_pendencias WHERE resolvido_em IS NULL;
  RAISE NOTICE 'F4a categoria: % produtos com category_id corrigido (de-para %, substituta %); % vinculos movidos, % arquivados (+ % secundarios sem substituta); % principais alinhadas (% criadas); % pendencias abertas',
    n_cat, n_cat_dep, n_cat_sub, n_pca_mov, n_pca_arq, n_sec_sem_subst, n_prim, n_prim_novo, n_pend;
END
$f4a$;
