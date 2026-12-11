-- Cenário 8: invariantes globais do Ouro. Cada uma é uma consulta que deve devolver 0 linhas quando o banco está certo.
-- Somente leitura, sem fixture: mede o banco como ele está (linha de base). FAIL mostra quantas linhas violam
-- e a distribuição por fornecedor. Produto "ativo" = is_active e não apagado (is_deleted = false).
BEGIN;
\ir _lib.sql
CREATE FUNCTION pg_temp.por_forn(p_ids uuid[]) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(x.n || ': ' || x.q, ', ' ORDER BY x.q DESC), 'nenhum')
  FROM (SELECT COALESCE(s.name, 'sem fornecedor') AS n, count(*) AS q
          FROM public.products p LEFT JOIN public.suppliers s ON s.id = p.supplier_id
         WHERE p.id = ANY (p_ids) GROUP BY 1) x
$$;
DO $teste$
DECLARE
  v_ids uuid[]; v_n int; v_n2 int; v_outros constant uuid := 'c0000000-0000-0000-0000-000000000000';
BEGIN
  -- 8.1 produto ativo sem vínculo com a Prata
  BEGIN
    SELECT array_agg(p.id) INTO v_ids FROM public.products p
     WHERE p.is_active AND NOT p.is_deleted AND p.padronizacao_id IS NULL;
    v_n := COALESCE(cardinality(v_ids), 0);
    PERFORM pg_temp.rpt('global', '8.1 ativo sem padronizacao_id', v_n = 0,
      format('%s linhas; por fornecedor: %s', v_n, pg_temp.por_forn(v_ids)));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '8.1 ativo sem padronizacao_id', SQLERRM); END;

  -- 8.2 principal da PCA diverge de category_id (existe principal, mas nenhuma principal é a categoria do produto)
  BEGIN
    SELECT array_agg(p.id) INTO v_ids FROM public.products p
     WHERE p.is_active AND NOT p.is_deleted
       AND EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.product_id = p.id AND a.is_primary)
       AND NOT EXISTS (SELECT 1 FROM public.product_category_assignments a
                        WHERE a.product_id = p.id AND a.is_primary AND a.category_id = p.category_id);
    v_n := COALESCE(cardinality(v_ids), 0);
    PERFORM pg_temp.rpt('global', '8.2 principal da PCA diverge de category_id', v_n = 0,
      format('%s linhas; por fornecedor: %s', v_n, pg_temp.por_forn(v_ids)));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '8.2 principal da PCA diverge de category_id', SQLERRM); END;

  -- 8.3 produto ativo sem nenhuma principal na PCA
  BEGIN
    SELECT array_agg(p.id) INTO v_ids FROM public.products p
     WHERE p.is_active AND NOT p.is_deleted
       AND NOT EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.product_id = p.id AND a.is_primary);
    v_n := COALESCE(cardinality(v_ids), 0);
    PERFORM pg_temp.rpt('global', '8.3 ativo sem principal na PCA', v_n = 0,
      format('%s linhas; por fornecedor: %s', v_n, pg_temp.por_forn(v_ids)));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '8.3 ativo sem principal na PCA', SQLERRM); END;

  -- 8.4 categoria inexistente, inativa ou apagada (no produto ou em qualquer vínculo da PCA)
  BEGIN
    SELECT array_agg(DISTINCT p.id) INTO v_ids FROM public.products p
     WHERE p.is_active AND NOT p.is_deleted
       AND (p.category_id IS NULL
            OR NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = p.category_id AND c.is_active AND c.deleted_at IS NULL)
            OR EXISTS (SELECT 1 FROM public.product_category_assignments a
                        WHERE a.product_id = p.id
                          AND NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = a.category_id AND c.is_active AND c.deleted_at IS NULL)));
    v_n := COALESCE(cardinality(v_ids), 0);
    PERFORM pg_temp.rpt('global', '8.4 categoria inativa ou inexistente', v_n = 0,
      format('%s linhas; por fornecedor: %s', v_n, pg_temp.por_forn(v_ids)));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '8.4 categoria inativa ou inexistente', SQLERRM); END;

  -- 8.5 produto ativo na categoria "Outros"
  BEGIN
    SELECT array_agg(p.id) INTO v_ids FROM public.products p
     WHERE p.is_active AND NOT p.is_deleted AND p.category_id = v_outros;
    v_n := COALESCE(cardinality(v_ids), 0);
    PERFORM pg_temp.rpt('global', '8.5 produto em "Outros"', v_n = 0,
      format('%s linhas; por fornecedor: %s', v_n, pg_temp.por_forn(v_ids)));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '8.5 produto em "Outros"', SQLERRM); END;

  -- 8.6 locked_fields sem edição humana registrada. Prova de edição humana = linha 'humana' em public.product_edit_audit
  --     (migration 20261209170000). Travas que já existiam quando a trilha nasceu (linha 'baseline') não têm prova:
  --     entram como linha de base informativa (8.6b, sem FAIL). FAIL só para trava criada depois, sem linha 'humana'.
  IF to_regclass('public.product_edit_audit') IS NULL THEN
    PERFORM pg_temp.skip('global', '8.6 trava nova sem edição humana na trilha',
      'depende da migration 20261209170000 (F3.2): tabela product_edit_audit não existe');
  ELSE
    BEGIN
      SELECT array_agg(DISTINCT p.id) INTO v_ids
        FROM public.products p CROSS JOIN LATERAL unnest(p.locked_fields) f
       WHERE p.is_active AND NOT p.is_deleted
         AND NOT EXISTS (SELECT 1 FROM public.product_edit_audit a
                          WHERE a.product_id = p.id AND a.campo = f AND a.classe IN ('humana', 'baseline'));
      v_n := COALESCE(cardinality(v_ids), 0);
      PERFORM pg_temp.rpt('global', '8.6 trava nova sem edição humana na trilha', v_n = 0,
        format('%s produtos com trava criada depois da trilha e sem linha de edição; por fornecedor: %s', v_n, pg_temp.por_forn(v_ids)));
    EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '8.6 trava nova sem edição humana na trilha', SQLERRM); END;

    BEGIN
      SELECT count(*), count(DISTINCT p.id) INTO v_n, v_n2
        FROM public.products p CROSS JOIN LATERAL unnest(p.locked_fields) f
       WHERE p.is_active AND NOT p.is_deleted
         AND NOT EXISTS (SELECT 1 FROM public.product_edit_audit a WHERE a.product_id = p.id AND a.campo = f AND a.classe = 'humana');
      PERFORM pg_temp.rpt('global', '8.6b linha de base: travas antigas sem prova humana (informativo)', true,
        format('%s travas em %s produtos ativos (de %s travas, %s produtos); só contagem, sem FAIL', v_n, v_n2,
               (SELECT count(*) FROM public.products p, unnest(p.locked_fields) WHERE p.is_active AND NOT p.is_deleted),
               (SELECT count(*) FROM public.products WHERE is_active AND NOT is_deleted AND COALESCE(cardinality(locked_fields), 0) > 0)));
    EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '8.6b linha de base de travas', SQLERRM); END;
  END IF;
END
$teste$;
\ir _fim.sql
ROLLBACK;
