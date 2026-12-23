-- HARDENING EM MASSA - versao PARCIAL aplicada em 2026-12-12
--
-- O corpo original deste arquivo (intacto no historico git) tinha 5 itens. Dois deles sao
-- seguros e foram preservados; tres foram DESCARTADOS por risco real de regressao:
--
--   DESCARTADO item 2 (ALTER FUNCTION ... SET search_path em TODAS as funcoes de public):
--     duplicava trabalho que a migration 20261212180000 ja fez corretamente em 64 funcoes
--     (search_path = public, extensions) e reintroduziria 'search_path = public' puro,
--     quebrando unaccent/trgm. Ainda, abortava em public.pg_relpages (owner supabase_admin).
--   DESCARTADO item 3 (REVOKE EXECUTE ON ALL FUNCTIONS / GRANT TO authenticated):
--     abriria execucao de TODAS as RPC SECURITY DEFINER para qualquer usuario logado -
--     inclui funcoes administrativas que hoje sao service_role-only por desenho.
--   DESCARTADO item 5 (GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon):
--     VAZAMENTO. Daria SELECT em public.suppliers (coluna api_credentials) para anon,
--     anulando a correcao 20261207175000_grant_select_views_dimensoes, que trocou o grant
--     de tabela por grant de 41 colunas explicitas justamente para nao expor api_credentials.
--
-- POR QUE NAO E PERDA DE TRABALHO: a intencao de cada item descartado foi cumprida por
-- outra migration mais precisa (search_path -> 20261212180000; grants por coluna ->
-- 20261207175000) ou e deliberadamente contraria ao desenho de seguranca atual.

-- 1. Policy permissiva de INSERT em products (o item seguro do original).
DROP POLICY IF EXISTS "Allow initial sync insert" ON public.products;

-- 4. Telemetria do frontend: saida de "qualquer um" para usuario autenticado.
DROP POLICY IF EXISTS "Anyone can insert telemetry" ON public.frontend_telemetry;
DROP POLICY IF EXISTS "Authenticated users can insert telemetry" ON public.frontend_telemetry;
CREATE POLICY "Authenticated users can insert telemetry"
  ON public.frontend_telemetry
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DO $v$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='products' AND policyname='Allow initial sync insert') THEN
    RAISE EXCEPTION 'post-check falhou: policy permissiva de products ainda existe';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='frontend_telemetry' AND policyname='Authenticated users can insert telemetry') THEN
    RAISE EXCEPTION 'post-check falhou: policy de telemetria autenticada ausente';
  END IF;
  RAISE NOTICE 'OK: item 1 e item 4 aplicados; itens 2,3,5 descartados por risco';
END
$v$;
