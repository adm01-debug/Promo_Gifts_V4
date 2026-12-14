-- Migration: 20261220192000_medallion_1_4_fn_variant_stock_freshness_ouro
-- Rollback: supabase/rollbacks/20261220192000_rollback.sql
--
-- Bloco 1.4 do plano Medallion v3.3 ("ultimo furo Bronze -> front"): a RPC que alimenta o selo de frescor de
-- estoque da pagina de produto (useStockFreshness -> StockFreshnessBadge) deixa de ler o Bronze.
--
-- CAUSA (corpo reconstruido: baseline 20261210160000 + migrations da main, md5 abaixo; producao NAO consultada):
--   fn_variant_stock_freshness(uuid[]) devolve max(supplier_products_raw.stock_synced_at) por variante, ou seja,
--   o front mostrava a idade do dado na camada Bronze. Duas consequencias:
--     * o selo depende de uma tabela que a vitrine nao deveria tocar (gold-relations.ts: "NUNCA ler no frontend");
--     * XBZ e Só Marcas nao gravam esse carimbo na ingestao de estoque (ver cabecalho da 20261222170000), entao a
--       idade mostrada era a de um carimbo antigo, nao a do estoque real.
--   Os Blocos 0.2 (XBZ) e 0.1 (SPOT) criaram variant_supplier_sources.stock_synced_at (Ouro) e passaram a carimba-lo
--   quando o estoque chega pela esteira Bronze -> Prata -> Ouro. E a fonte honesta.
--
-- O QUE FAZ (nenhuma coluna, indice, cron ou GRANT novo em objeto existente):
--   1. Trava de deriva: aborta se (a) fn_variant_stock_freshness vivo difere do corpo reconstruido (aceita tambem o
--      resultado desta migration: reaplicar nao muda nada); (b) variant_supplier_sources.stock_synced_at nao existe
--      ou fn_xbz_stock_fast_sync_v3 / fn_spot_stock_fast_sync nao o carimbam (Blocos 0.2 e 0.1 ainda nao aplicados:
--      sem eles o selo mediria um carimbo que ninguem escreve).
--   2. Backfill idempotente de variant_supplier_sources.stock_synced_at (so onde esta NULL) a partir do carimbo do
--      Bronze da MESMA variante e do MESMO fornecedor, para o selo nao regredir nos fornecedores que ainda nao
--      carimbam o Ouro. EXCLUI XBZ e SOMARCAS: o carimbo do Bronze deles esta parado/falso (ver acima), entao ficam
--      NULL = "desconhecido" ate a esteira dos Blocos 0.2 gravar o carimbo de verdade. Nunca cria data futura.
--      Backup em public._bkp_vss_stock_synced_at_20261213 (RLS + policy so service_role). Os gatilhos
--      trg_vss_updated_at e trg_zz_sanitize_restock_dates ficam desligados so durante esse UPDATE (transacao unica):
--      sem isso ele moveria updated_at e anularia janelas de reposicao vencidas, o que dispararia
--      trg_capture_stock_snapshot e gravaria stock_snapshots novos (entrada do alerta de estoque parado da sessao BSG).
--      A propria migration compara, antes e depois, o hash de TODAS as colunas de variant_supplier_sources exceto
--      stock_synced_at e a contagem/ultimo captured_at de stock_snapshots; qualquer diferenca = RAISE (rollback).
--   3. fn_variant_stock_freshness(uuid[]) reescrita: max(variant_supplier_sources.stock_synced_at) por variante, so
--      carimbo nao nulo e nao futuro. Variante sem carimbo (XBZ ainda nao carimbada, fornecedor manual) NAO aparece
--      no resultado => o front cai em "Estoque sem data de sincronizacao" (status 'unknown'), nunca em "fresco".
--      Mesma assinatura, mesmo dono, mesma ACL (authenticated + service_role); conferidos no fim, e o search_path
--      fica `public, pg_temp` (se estava achatado para `public` pelo loop de 12/12, volta ao valor documentado).
--   4. MANTIDO idx_spr_variant_stock_synced (o 3.3 antigo o dropava; conflito apontado no doc 24). A RPC nova usa
--      idx_vss_variant_stock_synced (criado na 20261220100000).
--
-- NAO MUDA (alertas da sessao BSG): stock_snapshots.captured_at e variant_supplier_sources.last_synced_at, lidos por
-- fn_alerta_estoque_fornecedor_parado (20261222170000) e fn_alerta_estoque_spot_parado (20261210160000), nao sao
-- escritos por esta migration; a prova (mesma saida dos alertas antes/depois) esta na PR.
--
-- Concorrencia: advisory lock 9260041 (so serializa duas aplicacoes desta migration); lock_timeout 15 s no
-- ALTER TABLE ... DISABLE TRIGGER (falha em vez de travar a esteira de estoque).
--
-- Consulta de conferencia em producao (somente leitura; numeros do plano sao NAO VERIFICADO):
--   SELECT s.code, count(*) FILTER (WHERE v.stock_synced_at IS NULL) AS sem_carimbo,
--          count(*) FILTER (WHERE v.stock_synced_at IS NOT NULL) AS com_carimbo, max(v.stock_synced_at) AS ultimo
--     FROM public.variant_supplier_sources v JOIN public.suppliers s ON s.id = v.supplier_id GROUP BY s.code;

-- ── 1) trava de deriva ─────────────────────────────────────────────────────
DO $deriva$
DECLARE
  v_md5 text;
BEGIN
  SELECT md5(pg_get_functiondef('public.fn_variant_stock_freshness(uuid[])'::regprocedure)) INTO v_md5;
  -- 4e475c89...: corpo reconstruido (search_path public, pg_temp)
  -- f0dfff43...: o mesmo corpo com search_path achatado para `public` (loop Lovable aplicado em 12/12; a
  --              20261223130000 o restaura, mas pode ainda nao ter rodado em producao: NAO VERIFICADO)
  -- be1a2357...: resultado desta migration (reaplicar nao muda nada)
  IF v_md5 NOT IN ('4e475c89eced85f0a734c58d004b5966', 'f0dfff43c666a29f28343f614c425fcb', 'be1a2357d2b353dd1f98e836bf01618a') THEN
    RAISE EXCEPTION 'deriva: fn_variant_stock_freshness(uuid[]) vivo tem md5 % (esperado 4e475c89eced85f0a734c58d004b5966, f0dfff43c666a29f28343f614c425fcb ou be1a2357d2b353dd1f98e836bf01618a)', v_md5;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'variant_supplier_sources'
                    AND column_name = 'stock_synced_at') THEN
    RAISE EXCEPTION 'pre-requisito: variant_supplier_sources.stock_synced_at nao existe; aplique antes 20261220100000 (Bloco 0.2) e 20261220130000 (Bloco 0.1)';
  END IF;

  IF position('stock_synced_at' IN pg_get_functiondef('public.fn_xbz_stock_fast_sync_v3(uuid)'::regprocedure)) = 0
     OR position('stock_synced_at' IN pg_get_functiondef('public.fn_spot_stock_fast_sync()'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'pre-requisito: fn_xbz_stock_fast_sync_v3 / fn_spot_stock_fast_sync nao carimbam stock_synced_at; aplique antes 20261220100000 (Bloco 0.2) e 20261220130000 (Bloco 0.1)';
  END IF;
END
$deriva$;

-- ── 2) backup + backfill idempotente ───────────────────────────────────────
-- soft-delete-exempt: copia de seguranca do carimbo de estoque antes do backfill, so para o rollback (sem uso do app)
CREATE TABLE IF NOT EXISTS public._bkp_vss_stock_synced_at_20261213 (
  vss_id                uuid PRIMARY KEY,
  stock_synced_at_antes timestamptz,
  stock_synced_at_novo  timestamptz NOT NULL,
  saved_at              timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_vss_stock_synced_at_20261213 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_vss_stock_synced_at_20261213 FROM PUBLIC;
DO $acl$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_vss_stock_synced_at_20261213 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_vss_stock_synced_at_20261213 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_vss_stock_synced_at_20261213 TO service_role;
    DROP POLICY IF EXISTS _bkp_vss_stock_synced_at_20261213_service_select ON public._bkp_vss_stock_synced_at_20261213;
    CREATE POLICY _bkp_vss_stock_synced_at_20261213_service_select ON public._bkp_vss_stock_synced_at_20261213
      FOR SELECT TO service_role USING (true);
  END IF;
END
$acl$;

DO $backfill$
DECLARE
  v_trg_ok   int;
  v_hash_a   text;
  v_hash_d   text;
  v_snap_a   text;
  v_snap_d   text;
  v_alvo     int;
  v_gravadas int;
BEGIN
  PERFORM pg_advisory_xact_lock(9260041);
  PERFORM set_config('lock_timeout', '15s', true);
  PERFORM set_config('statement_timeout', '300s', true);

  SELECT count(*) INTO v_trg_ok
    FROM pg_trigger t
   WHERE t.tgrelid = 'public.variant_supplier_sources'::regclass
     AND t.tgname IN ('trg_vss_updated_at', 'trg_zz_sanitize_restock_dates')
     AND t.tgenabled = 'O';
  IF v_trg_ok <> 2 THEN
    RAISE EXCEPTION 'backfill 1.4: trg_vss_updated_at / trg_zz_sanitize_restock_dates ausentes ou ja desligados em variant_supplier_sources (achei % de 2 habilitados)', v_trg_ok;
  END IF;

  -- alvo: fontes sem carimbo no Ouro cujo fornecedor TEM carimbo de estoque no Bronze (mesma variante e mesmo fornecedor).
  DROP TABLE IF EXISTS pg_temp._vss_stock_backfill_1_4;
  CREATE TEMP TABLE _vss_stock_backfill_1_4 AS
  SELECT v.id AS vss_id, LEAST(max(s.stock_synced_at), now()) AS ts
    FROM public.variant_supplier_sources v
    JOIN public.suppliers sup ON sup.id = v.supplier_id
    JOIN public.supplier_products_raw s
      ON s.variant_id = v.variant_id AND s.supplier_id = v.supplier_id AND s.stock_synced_at IS NOT NULL
   WHERE v.stock_synced_at IS NULL
     AND COALESCE(sup.code, '') NOT IN ('XBZ', 'SOMARCAS')
   GROUP BY v.id;
  SELECT count(*) INTO v_alvo FROM pg_temp._vss_stock_backfill_1_4;

  IF v_alvo > 0 THEN
    SELECT md5(COALESCE(string_agg(md5((to_jsonb(v) - 'stock_synced_at')::text), '' ORDER BY v.id), ''))
      INTO v_hash_a FROM public.variant_supplier_sources v;
    SELECT count(*)::text || '|' || COALESCE(max(captured_at)::text, '-') INTO v_snap_a FROM public.stock_snapshots;

    INSERT INTO public._bkp_vss_stock_synced_at_20261213 (vss_id, stock_synced_at_antes, stock_synced_at_novo)
    SELECT t.vss_id, NULL, t.ts FROM pg_temp._vss_stock_backfill_1_4 t
    ON CONFLICT (vss_id) DO UPDATE SET stock_synced_at_novo = EXCLUDED.stock_synced_at_novo, saved_at = now();

    ALTER TABLE public.variant_supplier_sources
      DISABLE TRIGGER trg_vss_updated_at, DISABLE TRIGGER trg_zz_sanitize_restock_dates;

    UPDATE public.variant_supplier_sources v
       SET stock_synced_at = t.ts
      FROM pg_temp._vss_stock_backfill_1_4 t
     WHERE v.id = t.vss_id AND v.stock_synced_at IS NULL;
    GET DIAGNOSTICS v_gravadas = ROW_COUNT;

    ALTER TABLE public.variant_supplier_sources
      ENABLE TRIGGER trg_vss_updated_at, ENABLE TRIGGER trg_zz_sanitize_restock_dates;

    SELECT md5(COALESCE(string_agg(md5((to_jsonb(v) - 'stock_synced_at')::text), '' ORDER BY v.id), ''))
      INTO v_hash_d FROM public.variant_supplier_sources v;
    SELECT count(*)::text || '|' || COALESCE(max(captured_at)::text, '-') INTO v_snap_d FROM public.stock_snapshots;

    IF v_hash_a IS DISTINCT FROM v_hash_d THEN
      RAISE EXCEPTION 'backfill 1.4: o UPDATE mexeu em coluna diferente de stock_synced_at de variant_supplier_sources (hash % -> %)', v_hash_a, v_hash_d;
    END IF;
    IF v_snap_a IS DISTINCT FROM v_snap_d THEN
      RAISE EXCEPTION 'backfill 1.4: o UPDATE gerou stock_snapshots (% -> %)', v_snap_a, v_snap_d;
    END IF;
    IF v_gravadas <> v_alvo THEN
      RAISE EXCEPTION 'backfill 1.4: esperava gravar % linhas e gravou %', v_alvo, v_gravadas;
    END IF;
  END IF;

  DROP TABLE IF EXISTS pg_temp._vss_stock_backfill_1_4;
  RAISE NOTICE 'backfill 1.4: % fonte(s) de estoque ganharam stock_synced_at a partir do Bronze (XBZ e SOMARCAS excluidos)', v_alvo;
END
$backfill$;

-- ── 3) fn_variant_stock_freshness: le o Ouro, nao o Bronze ─────────────────
-- ACL alvo (a mesma de producao desde 20261205013000): sem PUBLIC e sem anon; authenticated + service_role executam.
-- Reafirmada aqui (no-op em producao) para o gate de SECURITY DEFINER e para bancos efemeros; so depois disso o
-- DO abaixo guarda a ACL "antes" e confere que o CREATE OR REPLACE nao a mexe.
REVOKE ALL ON FUNCTION public.fn_variant_stock_freshness(uuid[]) FROM PUBLIC;
DO $acl_alvo$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[]) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[]) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[]) TO service_role;
  END IF;
END
$acl_alvo$;

DO $acl_antes$
BEGIN
  PERFORM set_config('app.mdl14_acl_antes',
    (SELECT pg_get_userbyid(p.proowner) || '|' || COALESCE(p.proacl::text, '-')
            || '|' || p.prosecdef::text || '|' || p.provolatile::text
       FROM pg_proc p WHERE p.oid = 'public.fn_variant_stock_freshness(uuid[])'::regprocedure), true);
END
$acl_antes$;

CREATE OR REPLACE FUNCTION public.fn_variant_stock_freshness(p_variant_ids uuid[])
RETURNS TABLE (variant_id uuid, stock_synced_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Le so do Ouro (variant_supplier_sources). Sem carimbo (NULL) a variante nao aparece no resultado e o front mostra
  -- "sem data de sincronizacao": XBZ ainda nao carimbada e fornecedor manual ficam "desconhecido", nunca "fresco".
  SELECT v.variant_id, max(v.stock_synced_at) AS stock_synced_at
    FROM public.variant_supplier_sources v
   WHERE v.variant_id = ANY (p_variant_ids)
     AND v.stock_synced_at IS NOT NULL
     AND v.stock_synced_at <= now()
   GROUP BY v.variant_id;
$$;

COMMENT ON FUNCTION public.fn_variant_stock_freshness(uuid[]) IS
  'Frescor de estoque por variante (P0 #44, Medallion 1.4): max(variant_supplier_sources.stock_synced_at), o carimbo do Ouro gravado pela esteira Bronze->Prata->Ouro. Variante sem carimbo nao aparece (front: "desconhecido"). SECURITY DEFINER; EXECUTE restrito a authenticated e service_role (anon revogado em 20261205013000).';

DO $acl_depois$
DECLARE
  v_antes  text := current_setting('app.mdl14_acl_antes', true);
  v_depois text;
  v_cfg    text;
BEGIN
  SELECT pg_get_userbyid(p.proowner) || '|' || COALESCE(p.proacl::text, '-')
         || '|' || p.prosecdef::text || '|' || p.provolatile::text, COALESCE(p.proconfig::text, '-')
    INTO v_depois, v_cfg FROM pg_proc p WHERE p.oid = 'public.fn_variant_stock_freshness(uuid[])'::regprocedure;
  IF v_antes IS DISTINCT FROM v_depois THEN
    RAISE EXCEPTION 'fn_variant_stock_freshness: dono/ACL/security/volatilidade mudaram (antes % | depois %)', v_antes, v_depois;
  END IF;
  -- proconfig: sempre o valor documentado (identico ao de antes, exceto se estava achatado para `public`)
  IF v_cfg <> '{"search_path=public, pg_temp"}' THEN
    RAISE EXCEPTION 'fn_variant_stock_freshness: proconfig inesperado (%)', v_cfg;
  END IF;
  IF to_regclass('public.idx_spr_variant_stock_synced') IS NULL THEN
    RAISE EXCEPTION 'idx_spr_variant_stock_synced precisa continuar existindo (Bloco 1.4)';
  END IF;
END
$acl_depois$;
