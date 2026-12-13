-- Rollback: 20261220192000_medallion_1_4_fn_variant_stock_freshness_ouro
-- 1) Devolve fn_variant_stock_freshness(uuid[]) ao corpo reconstruido antes do Bloco 1.4
--    (baseline 20261210160000 + migrations da main; md5 4e475c89eced85f0a734c58d004b5966, le o Bronze).
--    CREATE OR REPLACE preserva dono/ACL/proconfig; a ACL (authenticated + service_role, sem anon) e conferida no fim.
-- 2) Desfaz o backfill: volta variant_supplier_sources.stock_synced_at para NULL SO nas fontes que a migration
--    preencheu (public._bkp_vss_stock_synced_at_20261213) e cujo valor ainda e o gravado por ela; fonte que a esteira
--    (Blocos 0.1/0.2) carimbou depois nao e tocada. Mesmo cuidado da migration: gatilhos de updated_at/janelas de
--    reposicao desligados so durante o UPDATE e conferencia por hash de que nenhuma outra coluna mudou.
-- 3) Mantem a tabela de backup (nunca apagar dado) e idx_spr_variant_stock_synced (a migration nao o tocou).

DO $acl_antes$
BEGIN
  PERFORM set_config('app.mdl14_acl_antes',
    (SELECT pg_get_userbyid(p.proowner) || '|' || COALESCE(p.proacl::text, '-')
            || '|' || p.prosecdef::text || '|' || p.provolatile::text
       FROM pg_proc p WHERE p.oid = 'public.fn_variant_stock_freshness(uuid[])'::regprocedure), true);
END
$acl_antes$;

CREATE OR REPLACE FUNCTION public.fn_variant_stock_freshness(p_variant_ids uuid[])
 RETURNS TABLE(variant_id uuid, stock_synced_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- Lê só do bronze. `stock_synced_at` nulo nunca foi sincronizado: a variante
  -- simplesmente não aparece no resultado e o front cai em "sem informação".
  SELECT s.variant_id, max(s.stock_synced_at) AS stock_synced_at
    FROM public.supplier_products_raw s
   WHERE s.variant_id = ANY (p_variant_ids)
     AND s.stock_synced_at IS NOT NULL
   GROUP BY s.variant_id;
$function$;

COMMENT ON FUNCTION public.fn_variant_stock_freshness(uuid[]) IS
  'Frescor de estoque por variante (P0 #44). SECURITY DEFINER; EXECUTE restrito a authenticated e service_role (anon revogado em 20261205013000).';

DO $desfaz$
DECLARE
  v_antes  text := current_setting('app.mdl14_acl_antes', true);
  v_depois text;
  v_trg_ok int;
  v_alvo   int;
  v_n      int;
  v_hash_a text;
  v_hash_d text;
  v_snap_a text;
  v_snap_d text;
BEGIN
  SELECT pg_get_userbyid(p.proowner) || '|' || COALESCE(p.proacl::text, '-')
         || '|' || p.prosecdef::text || '|' || p.provolatile::text
    INTO v_depois FROM pg_proc p WHERE p.oid = 'public.fn_variant_stock_freshness(uuid[])'::regprocedure;
  IF v_antes IS DISTINCT FROM v_depois THEN
    RAISE EXCEPTION 'rollback 1.4: dono/ACL/security/volatilidade mudaram (antes % | depois %)', v_antes, v_depois;
  END IF;
  IF (SELECT COALESCE(p.proconfig::text, '-') FROM pg_proc p WHERE p.oid = 'public.fn_variant_stock_freshness(uuid[])'::regprocedure)
       <> '{"search_path=public, pg_temp"}' THEN
    RAISE EXCEPTION 'rollback 1.4: proconfig inesperado';
  END IF;

  IF to_regclass('public._bkp_vss_stock_synced_at_20261213') IS NULL THEN
    RAISE NOTICE 'rollback 1.4: sem tabela de backup; nada a desfazer no backfill';
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(9260041);
  PERFORM set_config('lock_timeout', '15s', true);
  PERFORM set_config('statement_timeout', '300s', true);

  SELECT count(*) INTO v_trg_ok
    FROM pg_trigger t
   WHERE t.tgrelid = 'public.variant_supplier_sources'::regclass
     AND t.tgname IN ('trg_vss_updated_at', 'trg_zz_sanitize_restock_dates')
     AND t.tgenabled = 'O';
  IF v_trg_ok <> 2 THEN
    RAISE EXCEPTION 'rollback 1.4: trg_vss_updated_at / trg_zz_sanitize_restock_dates ausentes ou desligados (% de 2 habilitados)', v_trg_ok;
  END IF;

  SELECT count(*) INTO v_alvo
    FROM public.variant_supplier_sources v
    JOIN public._bkp_vss_stock_synced_at_20261213 b ON b.vss_id = v.id
   WHERE v.stock_synced_at IS NOT DISTINCT FROM b.stock_synced_at_novo;

  IF v_alvo > 0 THEN
    SELECT md5(COALESCE(string_agg(md5((to_jsonb(v) - 'stock_synced_at')::text), '' ORDER BY v.id), ''))
      INTO v_hash_a FROM public.variant_supplier_sources v;
    SELECT count(*)::text || '|' || COALESCE(max(captured_at)::text, '-') INTO v_snap_a FROM public.stock_snapshots;

    ALTER TABLE public.variant_supplier_sources
      DISABLE TRIGGER trg_vss_updated_at, DISABLE TRIGGER trg_zz_sanitize_restock_dates;

    UPDATE public.variant_supplier_sources v
       SET stock_synced_at = b.stock_synced_at_antes
      FROM public._bkp_vss_stock_synced_at_20261213 b
     WHERE b.vss_id = v.id
       AND v.stock_synced_at IS NOT DISTINCT FROM b.stock_synced_at_novo;
    GET DIAGNOSTICS v_n = ROW_COUNT;

    ALTER TABLE public.variant_supplier_sources
      ENABLE TRIGGER trg_vss_updated_at, ENABLE TRIGGER trg_zz_sanitize_restock_dates;

    SELECT md5(COALESCE(string_agg(md5((to_jsonb(v) - 'stock_synced_at')::text), '' ORDER BY v.id), ''))
      INTO v_hash_d FROM public.variant_supplier_sources v;
    SELECT count(*)::text || '|' || COALESCE(max(captured_at)::text, '-') INTO v_snap_d FROM public.stock_snapshots;

    IF v_hash_a IS DISTINCT FROM v_hash_d OR v_snap_a IS DISTINCT FROM v_snap_d OR v_n <> v_alvo THEN
      RAISE EXCEPTION 'rollback 1.4: conferencia falhou (hash % -> %, snapshots % -> %, linhas % de %)',
        v_hash_a, v_hash_d, v_snap_a, v_snap_d, v_n, v_alvo;
    END IF;
  END IF;

  RAISE NOTICE 'rollback 1.4: % fonte(s) voltaram a stock_synced_at original', v_alvo;
END
$desfaz$;
