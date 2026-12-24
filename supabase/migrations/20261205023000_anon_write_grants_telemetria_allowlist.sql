-- Migration: 20261205023000_anon_write_grants_telemetria_allowlist
-- Rollback: supabase/rollbacks/20261205023000_rollback.sql
--
-- Fecha o E22 (`scripts/check-anon-write-grants.mjs`) DEPOIS da
-- 20261204233000_revoke_anon_write_grants_public.sql.
--
-- Contexto medido ao vivo em producao (doufsxqlfjyuvxuezpln), 2026-12-05:
--
--   public: 56 tabelas com escrita para `anon` -> 7, todas INSERT-only (`anon=am`),
--   RLS ativa, sem SELECT/UPDATE/DELETE. As 7 sao exatamente aquelas em que a
--   20261204233000 reconcedeu INSERT nominal, porque o fluxo de captura e
--   publico (visitante sem sessao):
--
--     frontend_telemetry     frontend_telemetry_insert_anon        (125.644 das 135.236 linhas sem user_id)
--     catalog_analytics      anon_insert_catalog_analytics         (user_id IS NULL)
--     product_views          anon_can_insert_product_views         (seller_id IS NULL)
--     search_analytics       anon_can_insert_search_analytics      (user_id IS NULL)
--     analytics_events       ae_insert_anon                        (user_id IS NULL)
--     kill_switch_hits       kill_switch_hits_insert_validated     (switch_name/source NOT NULL, janela de 1h, limites)
--     favorite_item_reactions "Public can insert reactions on shared lists" (shared_token NOT NULL e nao expirado)
--
-- Cada uma tinha o INSERT justificado em migration anterior desde 2026-06-23
-- (20260623171900: "anon mantem INSERT em frontend_telemetry, necessario para
-- log de eventos publicos"). O gate, porem, lia essas 7 como violacao porque a
-- allowlist estava vazia — e ela continuara vazia para grants AMPLOS: o que se
-- documenta aqui e o INSERT nominal, tabela a tabela, com a policy que o
-- restringe.
--
-- Esta migration NAO concede nada novo: apenas reafirma o INSERT das 7 (idempotente)
-- e prova, no proprio apply, que nenhum UPDATE/DELETE voltou. Se voltar, o
-- RAISE EXCEPTION aborta a migration em vez de deixar o P1 aberto em silencio.
--
-- Nota: o padrao do Supabase re-emite GRANTs quando o schema recebe DDL pelo
-- assistente. Se o numero de tabelas subir, o gate acusa de novo — e o certo e
-- revogar por migration, nunca ampliar esta allowlist.

GRANT INSERT ON TABLE
    public.analytics_events,
    public.catalog_analytics,
    public.favorite_item_reactions,
    public.frontend_telemetry,
    public.kill_switch_hits,
    public.product_views,
    public.search_analytics
  TO anon;

DO $e22$
DECLARE
  v_telemetria constant text[] := ARRAY[
    'analytics_events',
    'catalog_analytics',
    'favorite_item_reactions',
    'frontend_telemetry',
    'kill_switch_hits',
    'product_views',
    'search_analytics'
  ];
  v_bad text[];
BEGIN
  -- Nada de UPDATE/DELETE para anon nas tabelas de telemetria.
  SELECT array_agg(c.relname || '.' || p.priv) INTO v_bad
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN (VALUES ('UPDATE'), ('DELETE')) AS p(priv)
  WHERE n.nspname = 'public'
    AND c.relname = ANY (v_telemetria)
    AND has_table_privilege('anon', c.oid, p.priv);

  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'E22: anon ainda tem UPDATE/DELETE em telemetria: %', array_to_string(v_bad, ', ');
  END IF;

  -- E nada de INSERT para anon fora das 7 (a allowlist so cobre estas).
  SELECT array_agg(c.relname) INTO v_bad
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p', 'f')
    AND NOT (c.relname = ANY (v_telemetria))
    AND has_table_privilege('anon', c.oid, 'INSERT');

  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'E22: INSERT de anon fora da allowlist: %', array_to_string(v_bad, ', ');
  END IF;
END
$e22$;

NOTIFY pgrst, 'reload schema';