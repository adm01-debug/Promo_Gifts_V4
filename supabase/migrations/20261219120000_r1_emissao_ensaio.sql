-- Migration: 20261219120000_r1_emissao_ensaio
-- [DDL] R1 - Codigo Promo, PR 3 (emissao em MODO ENSAIO): funcoes e visoes de leitura; NAO emite nenhum codigo.
--
-- Rollback: supabase/rollbacks/20261219120000_rollback.sql
-- (DROP das 4 visoes e 5 funcoes novas; nada gravado, nada a perder.)
--
-- Plano: _docs/Promo_Gifts_V4/analise-padronizacao-2026-12-03/22-R1-PLANO-IMPLANTACAO.md, §9 e §11 (PR 3).
-- A tabela de siglas do doc 21 AINDA NAO foi aprovada pelo dono; por isso esta PR so LE: nenhuma funcao escreve em
-- products, product_variants, livro, apelidos ou regras. A unica escrita possivel (fn_r1_proximo_numero com
-- p_dry_run = false, que reserva o numero no contador) exige sigla 'aprovada', e hoje nenhuma e.
--
-- O que cria (tudo novo, prefixo fn_r1_* / v_r1_*; nenhuma funcao existente e redefinida):
--   v_r1_produto_familia      familia resolvida de cada produto nao apagado, pela categoria FINAL atual (+ material
--                             principal do corpo, nas 2 categorias separadas por material); categoria-mae, "Outros"
--                             (provisoria, D2) e sigla reservada = sem familia (NULL), com o motivo
--   v_r1_variante_sufixo      sufixo de cor da variante (R1b, color_variations.promo_abbr) e colisao de sufixo (D3)
--   v_r1_produtos_sem_codigo  fila: produtos ATIVOS sem familia resolvivel (D6: nao entram em orcamento; aparecem aqui)
--   v_r1_variantes_sem_codigo fila: variantes ativas sem sufixo de cor
--   fn_r1_resolve_family(product_id), fn_r1_resolve_family_motivo(product_id)
--   fn_r1_proximo_numero(sigla, p_dry_run default true)   proximo numero da sigla (4 digitos; 5 e 6 se passar de 9.999: D7)
--   fn_r1_relatorio_ensaio(p_amostras default 10)          relatorio jsonb, so leitura (por familia, sem familia, colisoes)
--   fn_r1_formata_codigo(sigla, seq)  e  fn_r1_exige_acesso(escrita)   auxiliares
--
-- Decisoes do plano seguidas: D2 (codigo so nasce com categoria final: categoria-mae e "Outros" = sem familia);
-- D3 (colisao de sufixo e REPORTADA, nao resolvida); D6 (produto sem familia nunca cai para o codigo do fornecedor:
-- fica na fila); D7 (4 a 6 digitos); D8 (kit recebe codigo como qualquer produto, pela categoria "Kit ..."; as pecas de
-- kit vivem em product_kit_components, nao em products, e ficam fora por construcao).
-- Escolha desta PR (nao esta no doc): nas 2 categorias separadas por material (Squeeze, Talheres), o "material do
-- corpo" e o grupo do material de maior percentual em product_materials (part = 'corpo'); empate: sort_order, created_at.
-- Reproduz o doc 21 (vidro 11 = 11); sem material cadastrado cai na sigla "outro ou sem material" (SQX/TLX).
--
-- Seguranca: SECURITY DEFINER com SET search_path e checagem (fn_r1_exige_acesso: postgres/supabase_admin/service_role,
-- ou usuario admin autenticado so para leitura). Nada para anon/PUBLIC. Visoes security_invoker, sem anon.

SET LOCAL lock_timeout = '10s';

-- ───────────────────────────────────────────────────────────────────────────
-- 1. Visoes de leitura
-- ───────────────────────────────────────────────────────────────────────────

CREATE VIEW public.v_r1_produto_familia WITH (security_invoker = true) AS
SELECT p.id           AS product_id,
       p.sku,
       p.name,
       p.is_active,
       p.is_kit,
       p.category_id,
       p.created_at,
       p.promo_code,
       rg.family_code AS regra_family_code,
       CASE WHEN f.status = 'desativada' THEN NULL ELSE rg.family_code END AS family_code,
       f.status       AS family_status,
       CASE
         WHEN p.category_id IS NULL THEN 'sem_categoria'
         WHEN p.category_id = 'c0000000-0000-0000-0000-000000000000'::uuid THEN 'categoria_provisoria_outros'
         WHEN rg.family_code IS NULL THEN 'categoria_sem_regra'
         WHEN f.status = 'desativada' THEN 'sigla_reservada'
         ELSE 'ok'
       END            AS motivo
  FROM public.products p
  LEFT JOIN LATERAL (
    SELECT mt.group_id
      FROM public.product_materials pm
      JOIN public.material_types mt ON mt.id = pm.material_id
     WHERE pm.product_id = p.id AND pm.part = 'corpo' AND pm.is_active IS NOT FALSE
     ORDER BY pm.percentage DESC NULLS LAST, pm.sort_order, pm.created_at, pm.id
     LIMIT 1
  ) mp ON true
  LEFT JOIN LATERAL (
    SELECT fr.family_code
      FROM public.product_family_rules fr
     WHERE fr.active AND fr.category_id = p.category_id
       AND (fr.material_group_id IS NULL OR fr.material_group_id = mp.group_id)
     ORDER BY (fr.material_group_id IS NULL), fr.priority, fr.family_code
     LIMIT 1
  ) rg ON true
  LEFT JOIN public.product_families f ON f.code = rg.family_code
 WHERE NOT p.is_deleted;

CREATE VIEW public.v_r1_variante_sufixo WITH (security_invoker = true) AS
SELECT v.id          AS variant_id,
       v.product_id,
       v.sku,
       v.supplier_sku,
       v.is_active,
       v.color_id,
       cv.promo_abbr::text AS sufixo_cor,
       COALESCE(v.size_code::text, v.size_id::text, v.capacity_ml::text, '') AS chave_tamanho,
       CASE WHEN v.color_id IS NULL THEN 'sem_cor_promo'
            WHEN cv.promo_abbr IS NULL THEN 'cor_sem_abreviacao'
            ELSE 'ok' END AS motivo,
       -- D3: variantes do mesmo produto que cairiam no mesmo sufixo de cor (reportado, nao resolvido)
       CASE WHEN cv.promo_abbr IS NOT NULL THEN count(*) OVER (PARTITION BY v.product_id, cv.promo_abbr) END AS grupo_total,
       CASE WHEN cv.promo_abbr IS NOT NULL AND v.is_active
            THEN count(*) FILTER (WHERE v.is_active) OVER (PARTITION BY v.product_id, cv.promo_abbr) END AS grupo_ativas
  FROM public.product_variants v
  JOIN public.products p ON p.id = v.product_id AND NOT p.is_deleted
  LEFT JOIN public.color_variations cv ON cv.id = v.color_id;

CREATE VIEW public.v_r1_produtos_sem_codigo WITH (security_invoker = true) AS
SELECT pf.product_id,
       pf.sku,
       pf.name,
       pf.is_kit,
       pf.category_id,
       c.name  AS categoria,
       pf.motivo,
       pf.regra_family_code AS sigla_da_regra
  FROM public.v_r1_produto_familia pf
  LEFT JOIN public.categories c ON c.id = pf.category_id
 WHERE pf.is_active AND pf.promo_code IS NULL AND pf.family_code IS NULL;

CREATE VIEW public.v_r1_variantes_sem_codigo WITH (security_invoker = true) AS
SELECT vs.variant_id,
       vs.product_id,
       vs.sku,
       vs.supplier_sku,
       vs.color_id,
       vs.motivo
  FROM public.v_r1_variante_sufixo vs
 WHERE vs.is_active AND vs.motivo <> 'ok';

-- ───────────────────────────────────────────────────────────────────────────
-- 2. Funcoes
-- ───────────────────────────────────────────────────────────────────────────

-- Auxiliar de autorizacao. Ensaio (leitura): postgres/supabase_admin/service_role OU usuario admin autenticado.
-- Escrita (p_escrita = true): so postgres/supabase_admin/service_role. O papel efetivo respeita SET ROLE
-- (PostgREST faz SET ROLE; sem SET ROLE cai em session_user).
CREATE FUNCTION public.fn_r1_exige_acesso(p_escrita boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_papel text := COALESCE(NULLIF(NULLIF(current_setting('role', true), ''), 'none'), session_user::text);
BEGIN
  IF v_papel IN ('postgres', 'supabase_admin', 'service_role') OR COALESCE((SELECT auth.role()), '') = 'service_role' THEN
    RETURN;
  END IF;
  IF NOT COALESCE(p_escrita, false) AND (SELECT auth.uid()) IS NOT NULL AND public.is_admin() THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'forbidden: codigo Promo (R1) so para administrador (leitura) ou service_role' USING ERRCODE = '42501';
END;
$$;

-- SIGLA-0001 (4 digitos; 5 e 6 se passar de 9.999 — D7). Pura.
CREATE FUNCTION public.fn_r1_formata_codigo(p_family text, p_seq integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT p_family || '-' || repeat('0', greatest(4 - length(p_seq::text), 0)) || p_seq::text;
$$;

CREATE FUNCTION public.fn_r1_resolve_family(p_product_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  PERFORM public.fn_r1_exige_acesso(false);
  RETURN (SELECT pf.family_code FROM public.v_r1_produto_familia pf WHERE pf.product_id = p_product_id);
END;
$$;

CREATE FUNCTION public.fn_r1_resolve_family_motivo(p_product_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  PERFORM public.fn_r1_exige_acesso(false);
  RETURN (SELECT pf.motivo FROM public.v_r1_produto_familia pf WHERE pf.product_id = p_product_id);
END;
$$;

-- Proximo numero da sigla. p_dry_run = true (padrao): NAO grava nada, devolve o proximo numero que sairia
-- (maior entre o contador e o livro, mais 1). p_dry_run = false: reserva o numero no contador (INSERT ... ON CONFLICT
-- como fn_correct_promo_code), exige sigla 'aprovada' e acesso de escrita; nao toca produto nem livro.
CREATE FUNCTION public.fn_r1_proximo_numero(p_family text, p_dry_run boolean DEFAULT true)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_status text;
  v_last   integer;
  v_max    integer;
  v_seq    integer;
BEGIN
  PERFORM public.fn_r1_exige_acesso(p_dry_run IS NOT TRUE);

  SELECT status INTO v_status FROM public.product_families WHERE code = p_family;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sigla % nao existe', p_family USING ERRCODE = '22023';
  END IF;

  IF p_dry_run IS TRUE THEN
    SELECT last_seq INTO v_last FROM public.product_code_counters WHERE family_code = p_family;
    SELECT max(seq) INTO v_max FROM public.product_code_registry WHERE family_code = p_family AND kind = 'produto';
    v_seq := greatest(COALESCE(v_last, 0), COALESCE(v_max, 0)) + 1;
  ELSE
    IF v_status IS DISTINCT FROM 'aprovada' THEN
      RAISE EXCEPTION 'sigla % nao esta aprovada (status %): nao reserva numero', p_family, v_status USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO public.product_code_counters AS c (family_code, last_seq)
    VALUES (p_family, 1)
    ON CONFLICT (family_code) DO UPDATE SET last_seq = c.last_seq + 1, updated_at = now()
    RETURNING last_seq INTO v_seq;
    IF v_seq <= COALESCE((SELECT max(seq) FROM public.product_code_registry
                           WHERE family_code = p_family AND kind = 'produto'), 0) THEN
      RAISE EXCEPTION 'contador atras do livro (%): recusado', p_family USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF v_seq > 999999 THEN
    RAISE EXCEPTION 'sigla % esgotada (999999)', p_family USING ERRCODE = 'P0001';
  END IF;
  RETURN public.fn_r1_formata_codigo(p_family, v_seq);
END;
$$;

-- Relatorio de ensaio: quantos produtos e variantes receberiam codigo por familia, quantos ficam sem familia,
-- colisoes de sufixo de cor (D3) e amostras. So leitura (STABLE).
CREATE FUNCTION public.fn_r1_relatorio_ensaio(p_amostras integer DEFAULT 10)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_n       integer := greatest(COALESCE(p_amostras, 10), 0);
  v_result  jsonb;
BEGIN
  PERFORM public.fn_r1_exige_acesso(false);

  WITH pf AS (SELECT * FROM public.v_r1_produto_familia),
  vs AS (SELECT * FROM public.v_r1_variante_sufixo),
  -- grupos de colisao: mesmo produto + mesmo sufixo de cor, 2 ou mais variantes
  col AS (
    SELECT product_id, sufixo_cor, count(*) AS n, count(*) FILTER (WHERE is_active) AS n_ativas,
           count(DISTINCT chave_tamanho) AS tamanhos, array_agg(sku ORDER BY sku) AS skus
      FROM vs WHERE sufixo_cor IS NOT NULL GROUP BY product_id, sufixo_cor HAVING count(*) > 1
  ),
  vprod AS (
    SELECT product_id, count(*) AS v_tot, count(*) FILTER (WHERE is_active) AS v_ativas,
           count(*) FILTER (WHERE motivo = 'ok') AS v_ok, count(*) FILTER (WHERE motivo <> 'ok') AS v_sem_cor,
           count(*) FILTER (WHERE grupo_total > 1) AS v_colisao
      FROM vs GROUP BY product_id
  ),
  base AS (  -- contador (ou livro) por sigla: os primeiros numeros que sairiam
    SELECT f.code, greatest(COALESCE(c.last_seq, 0), COALESCE(r.mx, 0)) AS ult
      FROM public.product_families f
      LEFT JOIN public.product_code_counters c ON c.family_code = f.code
      LEFT JOIN (SELECT family_code, max(seq) AS mx FROM public.product_code_registry WHERE kind = 'produto' GROUP BY 1) r ON r.family_code = f.code
  ),
  fam AS (
    SELECT f.code, f.name, f.status, b.ult,
           count(pf.product_id)                                   AS produtos,
           count(pf.product_id) FILTER (WHERE pf.is_active)       AS produtos_ativos,
           COALESCE(sum(vp.v_tot), 0)::bigint                     AS variantes,
           COALESCE(sum(vp.v_ok), 0)::bigint                      AS variantes_com_cor,
           COALESCE(sum(vp.v_sem_cor), 0)::bigint                 AS variantes_sem_cor,
           COALESCE(sum(vp.v_colisao), 0)::bigint                 AS variantes_em_colisao
      FROM public.product_families f
      JOIN base b ON b.code = f.code
      LEFT JOIN pf ON pf.family_code = f.code
      LEFT JOIN vprod vp ON vp.product_id = pf.product_id
     GROUP BY f.code, f.name, f.status, b.ult
  ),
  sem AS (
    SELECT pf.motivo, count(*) AS produtos, count(*) FILTER (WHERE pf.is_active) AS ativos
      FROM pf WHERE pf.family_code IS NULL GROUP BY pf.motivo
  ),
  sem_cat AS (
    SELECT COALESCE(c.name, '(sem categoria)') AS categoria, pf.motivo, count(*) AS ativos
      FROM pf LEFT JOIN public.categories c ON c.id = pf.category_id
     WHERE pf.family_code IS NULL AND pf.is_active
     GROUP BY 1, 2 ORDER BY count(*) DESC, 1 LIMIT 20
  ),
  amostras AS (
    SELECT s.product_id, s.sku, s.name, s.categoria, s.motivo
      FROM public.v_r1_produtos_sem_codigo s ORDER BY s.motivo, s.categoria, s.sku LIMIT v_n
  ),
  col_am AS (
    SELECT c.product_id, p.sku AS sku_produto, c.sufixo_cor, c.n, c.n_ativas, (c.tamanhos = c.n) AS resolvivel_por_tamanho,
           c.skus[1:6] AS skus
      FROM col c JOIN public.products p ON p.id = c.product_id ORDER BY c.n DESC, p.sku LIMIT v_n
  )
  SELECT jsonb_build_object(
    'gerado_em', now(),
    'modo', 'ensaio: so leitura, nenhum codigo emitido',
    'escopo', 'produtos nao apagados (is_deleted = false); ativo = is_active',
    'totais', jsonb_build_object(
      'produtos',                      (SELECT count(*) FROM pf),
      'produtos_ativos',               (SELECT count(*) FROM pf WHERE is_active),
      'com_familia',                   (SELECT count(*) FROM pf WHERE family_code IS NOT NULL),
      'com_familia_ativos',            (SELECT count(*) FROM pf WHERE family_code IS NOT NULL AND is_active),
      'sem_familia',                   (SELECT count(*) FROM pf WHERE family_code IS NULL),
      'sem_familia_ativos',            (SELECT count(*) FROM pf WHERE family_code IS NULL AND is_active),
      'ja_com_codigo',                 (SELECT count(*) FROM pf WHERE promo_code IS NOT NULL),
      'emitiriam_hoje_familia_aprovada', (SELECT count(*) FROM pf WHERE family_status = 'aprovada' AND promo_code IS NULL),
      'familias_aprovadas',            (SELECT count(*) FROM public.product_families WHERE status = 'aprovada'),
      'familias_proposta',             (SELECT count(*) FROM public.product_families WHERE status = 'proposta'),
      'familias_reservadas',           (SELECT count(*) FROM public.product_families WHERE status = 'desativada'),
      'variantes',                     (SELECT count(*) FROM vs),
      'variantes_ativas',              (SELECT count(*) FROM vs WHERE is_active),
      'variantes_com_sufixo_de_cor',   (SELECT count(*) FROM vs WHERE motivo = 'ok'),
      'variantes_sem_cor_promo',       (SELECT count(*) FROM vs WHERE motivo = 'sem_cor_promo'),
      'variantes_cor_sem_abreviacao',  (SELECT count(*) FROM vs WHERE motivo = 'cor_sem_abreviacao'),
      'variantes_receberiam_codigo',   (SELECT count(*) FROM vs JOIN pf ON pf.product_id = vs.product_id WHERE vs.motivo = 'ok' AND pf.family_code IS NOT NULL),
      'variantes_de_produto_sem_familia', (SELECT count(*) FROM vs JOIN pf ON pf.product_id = vs.product_id WHERE pf.family_code IS NULL)
    ),
    'colisoes_de_sufixo_de_cor', jsonb_build_object(
      'grupos',                        (SELECT count(*) FROM col),
      'grupos_so_com_ativas',          (SELECT count(*) FROM col WHERE n_ativas > 1),
      'variantes_envolvidas',          (SELECT COALESCE(sum(n), 0) FROM col),
      'produtos_afetados',             (SELECT count(DISTINCT product_id) FROM col),
      'grupos_que_o_tamanho_resolveria', (SELECT count(*) FROM col WHERE tamanhos = n),
      'grupos_sem_tamanho_que_resolva', (SELECT count(*) FROM col WHERE tamanhos < n),
      'amostras',                      COALESCE((SELECT jsonb_agg(to_jsonb(a)) FROM col_am a), '[]'::jsonb)
    ),
    'por_familia', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'sigla', fam.code, 'nome', fam.name, 'status', fam.status,
        'produtos', fam.produtos, 'produtos_ativos', fam.produtos_ativos,
        'variantes', fam.variantes, 'variantes_com_sufixo', fam.variantes_com_cor,
        'variantes_sem_cor', fam.variantes_sem_cor, 'variantes_em_colisao', fam.variantes_em_colisao,
        'primeiro_codigo', CASE WHEN fam.produtos > 0 THEN public.fn_r1_formata_codigo(fam.code, fam.ult + 1) END,
        'ultimo_codigo',   CASE WHEN fam.produtos > 0 THEN public.fn_r1_formata_codigo(fam.code, fam.ult + fam.produtos::integer) END)
        ORDER BY fam.produtos DESC, fam.code) FROM fam), '[]'::jsonb),
    'sem_familia_por_motivo', COALESCE((SELECT jsonb_agg(jsonb_build_object('motivo', motivo, 'produtos', produtos, 'ativos', ativos)
        ORDER BY produtos DESC, motivo) FROM sem), '[]'::jsonb),
    'sem_familia_ativos_por_categoria', COALESCE((SELECT jsonb_agg(jsonb_build_object('categoria', categoria, 'motivo', motivo, 'ativos', ativos)) FROM sem_cat), '[]'::jsonb),
    'amostras_sem_familia', COALESCE((SELECT jsonb_agg(to_jsonb(a)) FROM amostras a), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 3. Grants: nada para anon/PUBLIC. Funcoes: authenticated (admin, checado dentro) e service_role.
--    Visoes: leitura para authenticated (security_invoker: RLS de quem le) e service_role.
-- ───────────────────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.fn_r1_exige_acesso(boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_r1_formata_codigo(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_r1_resolve_family(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_r1_resolve_family_motivo(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_r1_proximo_numero(text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_r1_relatorio_ensaio(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_r1_formata_codigo(text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fn_r1_resolve_family(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fn_r1_resolve_family_motivo(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fn_r1_proximo_numero(text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fn_r1_relatorio_ensaio(integer) TO authenticated, service_role;

REVOKE ALL ON public.v_r1_produto_familia, public.v_r1_variante_sufixo, public.v_r1_produtos_sem_codigo,
  public.v_r1_variantes_sem_codigo FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_r1_produto_familia, public.v_r1_variante_sufixo, public.v_r1_produtos_sem_codigo,
  public.v_r1_variantes_sem_codigo TO authenticated, service_role;

COMMENT ON VIEW public.v_r1_produto_familia IS 'R1 (ensaio): familia resolvida por produto (categoria final + material principal do corpo). family_code NULL = sem familia; motivo explica. So leitura.';
COMMENT ON VIEW public.v_r1_variante_sufixo IS 'R1 (ensaio): sufixo de cor da variante (color_variations.promo_abbr) e grupo de colisao (D3, so reportado).';
COMMENT ON VIEW public.v_r1_produtos_sem_codigo IS 'R1: fila "produto sem codigo Promo" = produtos ativos sem familia resolvivel (D6). Nunca cai para o codigo do fornecedor.';
COMMENT ON VIEW public.v_r1_variantes_sem_codigo IS 'R1: fila "variante sem cor Promo/abreviacao" (variantes ativas sem sufixo de cor).';
COMMENT ON FUNCTION public.fn_r1_resolve_family(uuid) IS 'R1 (ensaio): sigla de familia do produto pela categoria final atual; NULL se categoria-mae, Outros, sem regra ou sigla reservada.';
COMMENT ON FUNCTION public.fn_r1_resolve_family_motivo(uuid) IS 'R1 (ensaio): motivo da resolucao (ok, sem_categoria, categoria_provisoria_outros, categoria_sem_regra, sigla_reservada).';
COMMENT ON FUNCTION public.fn_r1_proximo_numero(text, boolean) IS 'R1: proximo numero da sigla (4 a 6 digitos). p_dry_run=true (padrao) nao grava; false reserva no contador e exige sigla aprovada. Nao emite codigo em produto.';
COMMENT ON FUNCTION public.fn_r1_relatorio_ensaio(integer) IS 'R1 (ensaio): relatorio jsonb so leitura: por familia, sem familia, variantes, colisoes de sufixo de cor e amostras.';
COMMENT ON FUNCTION public.fn_r1_exige_acesso(boolean) IS 'R1: guarda de acesso das funcoes fn_r1_* (service_role/postgres; admin autenticado so leitura).';
COMMENT ON FUNCTION public.fn_r1_formata_codigo(text, integer) IS 'R1: SIGLA-0001 (4 digitos; 5 e 6 se passar de 9999).';
