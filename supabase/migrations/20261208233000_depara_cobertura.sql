-- Migration: 20261208233000_depara_cobertura
-- Rollback: supabase/rollbacks/20261208233000_rollback.sql
-- Depende de: 20261208230000 (fn_depara_categoria e campos de categoria de XBZ, Asia Import e Spot),
-- que depende da 20261208210000 (supplier_categories.ignorar_na_categorizacao).
--
-- Etapa 5d da padronizacao de categorias (aprovada pelo dono em 08/12/2026): painel de cobertura do
-- de-para de categoria na tela /admin/categoria-a-revisar.
-- Causa: depois das etapas 5 e 5c nao havia como saber, sem SQL, se os produtos novos de cada fornecedor
-- chegam numa subcategoria final, nem quais codigos de categoria do fornecedor ainda nao tem destino.
-- Codigo novo do fornecedor sem de-para so aparecia quando alguem achava o produto parado na categoria-mae.
--
-- O que muda:
-- 1. fn_depara_codigos(fornecedor, raw, padronizacao): a leitura dos codigos de categoria no formato de
--    cada fornecedor sai de dentro da fn_depara_categoria (20261208230000) para uma funcao propria, sem
--    mudar a regra: split '|' (So Marcas), chaves de objeto (Asia), concat (Spot TypeCode_SubTypeCode),
--    direct (Spot TypeCode) e lista da padronizacao (XBZ supplier_categories[*].path).
--    fn_depara_categoria passa a ler os codigos dela, com a mesma ordem de escolha. Conferido na copia do
--    banco de 02/12 (com 160000, 210000, 220000 e 230000): mesmo destino nas 8.422 linhas da padronizacao.
--    Assim o painel e a importacao leem os codigos do mesmo jeito.
-- 2. fn_depara_cobertura(p_dias): por fornecedor, produtos criados no periodo e quantos estao em
--    subcategoria final, em categoria-mae e sem categoria; produtos ativos em categoria-mae; e quantos
--    codigos vistos nas cargas do periodo estao sem mapeamento.
-- 3. fn_depara_codigos_sem_mapeamento(p_dias, p_fornecedor): a lista desses codigos, com o numero de
--    produtos da carga que traz cada um. Sem mapeamento = codigo que nao existe em supplier_categories ou
--    que existe sem destino ativo em supplier_category_mappings e nao esta marcado para ignorar.
--
-- Definicoes (as mesmas da fila da 20261208220000):
-- - categoria-mae: categoria com pelo menos uma filha ativa;
-- - subcategoria final: categoria ativa sem filha ativa, exceto "Outros" (c0000000-...), que e o
--   marcador que a importacao grava quando nao acha categoria;
-- - sem categoria: category_id nulo, "Outros", ou categoria inativa/inexistente.
-- - carga do periodo: linha de produtos_padronizacao (ou o raw dela) atualizada nos ultimos p_dias dias.
--
-- Seguranca: as duas funcoes do painel sao SECURITY INVOKER, so leem o que o admin ja le e exigem
-- is_admin_or_above(auth.uid()) (ERRCODE 42501). EXECUTE so para authenticated (e service_role).
-- fn_depara_codigos e leitura pura de supplier_field_mappings (leitura liberada a authenticated).
-- Nao altera dados.

CREATE OR REPLACE FUNCTION public.fn_depara_codigos(p_supplier_id uuid, p_raw jsonb, p_pad jsonb)
RETURNS TABLE (codigo text, prioridade integer, ordem bigint)
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH m AS (
    SELECT sfm.source_field, sfm.transform_type, sfm.transform_config, COALESCE(sfm.priority, 100) AS prio
      FROM public.supplier_field_mappings sfm
     WHERE sfm.supplier_id = p_supplier_id
       AND sfm.target_field = 'categories'
  )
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
         m.prio, 1::bigint
    FROM m
   WHERE m.transform_type = 'concat'
  UNION ALL
  -- um campo do raw como esta (Spot: TypeCode)
  SELECT p_raw ->> m.source_field, m.prio, 1::bigint
    FROM m
   WHERE m.transform_type = 'direct'
  UNION ALL
  -- uma chave de cada elemento de uma lista jsonb da padronizacao (XBZ: supplier_categories[*].path)
  SELECT a.el ->> (m.transform_config ->> 'chave'), m.prio, a.ord
    FROM m, jsonb_array_elements(CASE WHEN jsonb_typeof(p_pad -> m.source_field) = 'array'
                                      THEN p_pad -> m.source_field ELSE '[]'::jsonb END) WITH ORDINALITY AS a(el, ord)
   WHERE m.transform_type = 'padronizacao_json_array';
$$;
COMMENT ON FUNCTION public.fn_depara_codigos(uuid, jsonb, jsonb) IS
  'Codigos de categoria do fornecedor num produto, no formato de cada um (supplier_field_mappings, target_field=categories). Usada por fn_depara_categoria (importacao) e pelo painel de cobertura.';
REVOKE ALL ON FUNCTION public.fn_depara_codigos(uuid, jsonb, jsonb) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_depara_codigos(uuid, jsonb, jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_depara_codigos(uuid, jsonb, jsonb) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_depara_codigos(uuid, jsonb, jsonb) TO service_role;
  END IF;
END
$$;

-- Mesma regra da 20261208230000; so a leitura dos codigos passa a ser a de fn_depara_codigos.
CREATE OR REPLACE FUNCTION public.fn_depara_categoria(p_supplier_id uuid, p_raw jsonb, p_pad jsonb)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT scm.category_id
    FROM public.fn_depara_codigos(p_supplier_id, p_raw, p_pad) e
    JOIN public.supplier_categories sc
      ON sc.supplier_id = p_supplier_id AND TRIM(sc.supplier_code) = TRIM(e.codigo)
     AND NOT sc.ignorar_na_categorizacao
    JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
    JOIN public.categories c ON c.id = scm.category_id AND c.is_active
   WHERE TRIM(COALESCE(e.codigo, '')) <> ''
   ORDER BY c.level DESC NULLS LAST, e.prioridade, e.ordem
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.fn_depara_cobertura(p_dias integer DEFAULT 30)
RETURNS TABLE (
  fornecedor_id uuid,
  fornecedor text,
  novos bigint,
  novos_subcategoria_final bigint,
  novos_categoria_mae bigint,
  novos_sem_categoria bigint,
  ativos_categoria_mae bigint,
  codigos_sem_mapeamento bigint,
  produtos_com_codigo_sem_mapeamento bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_desde timestamptz := now() - make_interval(days => LEAST(GREATEST(COALESCE(p_dias, 30), 1), 365));
BEGIN
  IF NOT COALESCE(public.is_admin_or_above(auth.uid()), false) THEN
    RAISE EXCEPTION 'Acesso negado: só administradores veem a cobertura do de-para de categoria.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH filhas AS (
    SELECT c.parent_id, count(*) AS qtd
      FROM categories c
     WHERE c.is_active AND c.parent_id IS NOT NULL
     GROUP BY c.parent_id
  ),
  prod AS (
    SELECT p.supplier_id,
           p.is_active,
           p.created_at >= v_desde AS novo,
           CASE
             WHEN f.qtd IS NOT NULL THEN 'mae'
             WHEN cat.id IS NOT NULL AND cat.is_active
                  AND cat.id <> 'c0000000-0000-0000-0000-000000000000'::uuid THEN 'final'
             ELSE 'sem'
           END AS situacao
      FROM products p
      LEFT JOIN categories cat ON cat.id = p.category_id
      LEFT JOIN filhas f       ON f.parent_id = p.category_id
     WHERE p.deleted_at IS NULL
       AND p.supplier_id IS NOT NULL
  ),
  resumo AS (
    SELECT prod.supplier_id,
           count(*) FILTER (WHERE novo)                                  AS novos,
           count(*) FILTER (WHERE novo AND situacao = 'final')           AS novos_final,
           count(*) FILTER (WHERE novo AND situacao = 'mae')             AS novos_mae,
           count(*) FILTER (WHERE novo AND situacao = 'sem')             AS novos_sem,
           count(*) FILTER (WHERE prod.is_active AND situacao = 'mae')   AS ativos_mae
      FROM prod
     GROUP BY prod.supplier_id
  ),
  codigos AS (
    SELECT x.fornecedor_id AS supplier_id, count(*) AS qtd, sum(x.produtos) AS produtos
      FROM public.fn_depara_codigos_sem_mapeamento(p_dias, NULL) x
     GROUP BY x.fornecedor_id
  )
  SELECT s.id,
         s.name::text,
         COALESCE(r.novos, 0),
         COALESCE(r.novos_final, 0),
         COALESCE(r.novos_mae, 0),
         COALESCE(r.novos_sem, 0),
         COALESCE(r.ativos_mae, 0),
         COALESCE(k.qtd, 0),
         COALESCE(k.produtos, 0)::bigint
    FROM suppliers s
    LEFT JOIN resumo r  ON r.supplier_id = s.id
    LEFT JOIN codigos k ON k.supplier_id = s.id
   WHERE COALESCE(r.novos, 0) > 0 OR COALESCE(r.ativos_mae, 0) > 0 OR COALESCE(k.qtd, 0) > 0
   ORDER BY s.name, s.id;
END;
$$;
COMMENT ON FUNCTION public.fn_depara_cobertura(integer) IS
  'Painel "Cobertura do de-para" (/admin/categoria-a-revisar): por fornecedor, produtos criados nos ultimos '
  'p_dias dias em subcategoria final, categoria-mae e sem categoria; ativos em categoria-mae; codigos das '
  'cargas do periodo sem mapeamento. So admin (is_admin_or_above); SECURITY INVOKER.';

CREATE OR REPLACE FUNCTION public.fn_depara_codigos_sem_mapeamento(
  p_dias integer DEFAULT 30,
  p_fornecedor uuid DEFAULT NULL
)
RETURNS TABLE (
  fornecedor_id uuid,
  fornecedor text,
  codigo text,
  nome_codigo text,
  motivo text,
  produtos bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_desde timestamptz := now() - make_interval(days => LEAST(GREATEST(COALESCE(p_dias, 30), 1), 365));
BEGIN
  IF NOT COALESCE(public.is_admin_or_above(auth.uid()), false) THEN
    RAISE EXCEPTION 'Acesso negado: só administradores veem a cobertura do de-para de categoria.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH carga AS (
    SELECT pp.id, pp.supplier_id, spr.raw_data, to_jsonb(pp) AS pad
      FROM produtos_padronizacao pp
      LEFT JOIN supplier_products_raw spr ON spr.id = pp.raw_id
     WHERE (pp.updated_at >= v_desde OR spr.updated_at >= v_desde)
       AND (p_fornecedor IS NULL OR pp.supplier_id = p_fornecedor)
       AND EXISTS (SELECT 1 FROM supplier_field_mappings sfm
                    WHERE sfm.supplier_id = pp.supplier_id AND sfm.target_field = 'categories')
  ), vistos AS (
    SELECT DISTINCT carga.supplier_id, TRIM(e.codigo) AS codigo, carga.id
      FROM carga, public.fn_depara_codigos(carga.supplier_id, carga.raw_data, carga.pad) e
     WHERE TRIM(COALESCE(e.codigo, '')) <> ''
  ), sem AS (
    SELECT v.supplier_id,
           v.codigo,
           max(sc.supplier_name) AS nome_codigo,
           CASE WHEN max(sc.id::text) IS NULL THEN 'sem_cadastro' ELSE 'sem_destino' END AS motivo,
           count(DISTINCT v.id) AS produtos
      FROM vistos v
      LEFT JOIN supplier_categories sc
        ON sc.supplier_id = v.supplier_id AND TRIM(sc.supplier_code) = v.codigo
     WHERE sc.id IS NULL
        OR (NOT sc.ignorar_na_categorizacao
            AND NOT EXISTS (SELECT 1
                              FROM supplier_category_mappings scm
                              JOIN categories c ON c.id = scm.category_id AND c.is_active
                             WHERE scm.supplier_category_id = sc.id))
     GROUP BY v.supplier_id, v.codigo
  )
  SELECT sem.supplier_id,
         s.name::text,
         sem.codigo,
         sem.nome_codigo::text,
         sem.motivo,
         sem.produtos
    FROM sem
    LEFT JOIN suppliers s ON s.id = sem.supplier_id
   ORDER BY sem.produtos DESC, s.name, sem.codigo;
END;
$$;
COMMENT ON FUNCTION public.fn_depara_codigos_sem_mapeamento(integer, uuid) IS
  'Codigos de categoria do fornecedor vistos nas cargas dos ultimos p_dias dias sem destino no de-para '
  '(sem_cadastro: nao existe em supplier_categories; sem_destino: existe sem mapeamento ativo e nao esta '
  'marcado para ignorar), com o numero de produtos de cada um. So admin; SECURITY INVOKER.';

REVOKE ALL ON FUNCTION public.fn_depara_cobertura(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_depara_codigos_sem_mapeamento(integer, uuid) FROM PUBLIC;
DO $$
BEGIN
  -- Roles do Supabase podem nao existir num banco efemero (teste local, CI).
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_depara_cobertura(integer) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_depara_codigos_sem_mapeamento(integer, uuid) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_depara_cobertura(integer) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_depara_codigos_sem_mapeamento(integer, uuid) TO authenticated;
  END IF;
END
$$;
