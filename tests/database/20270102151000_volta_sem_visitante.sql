-- Prova da volta da 20270102151000, no banco de ensaio (estrutura real, sem dado):
--   psql "$URL_ADMIN" -f supabase/migrations/20270102151000_sem_link_publico_e_leitura_do_catalogo.sql
--   psql "$URL_ADMIN" -f supabase/rollbacks/20270102151000_rollback.sql
--   psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -f <este arquivo>
-- Desfazendo: a visitante sem login nao le o catalogo interno nem executa rotina de dado, e quem
-- entra no sistema continua lendo.
--
-- Tudo aqui e conferencia de permissao (has_*privilege), que roda sem depender de dado nenhum e sem
-- subprocesso: o servidor e quem responde, com o papel de cada um. O schema de trabalho tambem fica
-- separado do public, e por isso o schema leva permissao de uso explicita.
\set ON_ERROR_STOP on

BEGIN;
CREATE SCHEMA IF NOT EXISTS supabase_migrations;
GRANT USAGE, CREATE ON SCHEMA supabase_migrations TO PUBLIC;
DROP TABLE IF EXISTS supabase_migrations.ensaio_6131;
CREATE TABLE supabase_migrations.ensaio_6131 (n int, item text, resultado text, detalhe text);
COMMIT;
GRANT ALL ON supabase_migrations.ensaio_6131 TO public;

INSERT INTO supabase_migrations.ensaio_6131
SELECT 1, 'visitante le product_variants',
       CASE WHEN has_table_privilege('anon', 'public.product_variants', 'SELECT') THEN 'ABRIU' ELSE 'fechado' END, NULL
UNION ALL
SELECT 2, 'visitante le v_compras_catalogo',
       CASE WHEN has_table_privilege('anon', 'public.v_compras_catalogo', 'SELECT') THEN 'ABRIU' ELSE 'fechado' END, NULL
UNION ALL
SELECT 3, 'visitante executa preco de variantes',
       CASE WHEN has_function_privilege('anon', 'public.get_product_variants_with_prices(uuid, integer)', 'EXECUTE') THEN 'ABRIU' ELSE 'fechado' END, NULL
UNION ALL
SELECT 4, 'visitante executa get_colecao_publica',
       CASE WHEN has_function_privilege('anon', 'public.get_colecao_publica(text)', 'EXECUTE') THEN 'ABRIU' ELSE 'fechado' END, NULL
UNION ALL
SELECT 5, 'quem entra le product_variants',
       CASE WHEN has_table_privilege('authenticated', 'public.product_variants', 'SELECT') THEN 'lendo' ELSE 'FECHADO' END, NULL
UNION ALL
SELECT 6, 'quem entra executa preco de variantes',
       CASE WHEN has_function_privilege('authenticated', 'public.get_product_variants_with_prices(uuid, integer)', 'EXECUTE') THEN 'lendo' ELSE 'FECHADO' END, NULL
UNION ALL
SELECT 7, 'visitante le coluna interna',
       CASE WHEN count(*) = 0 THEN 'fechado' ELSE 'ABRIU com ' || string_agg(attname, ',') END, NULL
  FROM pg_attribute
 WHERE attrelid = 'public.product_variants'::regclass AND attnum > 0
   AND attname IN ('supplier_sku', 'CodigoXbz', 'attributes', 'sku_promo', 'supplier_cost')
   AND has_column_privilege('anon', attrelid, attname, 'SELECT')
UNION ALL
SELECT 8, 'quem entra le coluna de vitrine',
       CASE WHEN has_column_privilege('authenticated', 'public.product_variants', 'sku', 'SELECT') THEN 'lendo' ELSE 'FECHADO' END, NULL;

SELECT item, resultado FROM supabase_migrations.ensaio_6131 ORDER BY n;
DO $fim$
BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.ensaio_6131
              WHERE resultado <> 'fechado' AND resultado <> 'lendo') THEN
    RAISE EXCEPTION 'PROVA FALHOU: ha item aberto para a visitante ou fechado para quem entrou';
  END IF;
  RAISE NOTICE 'PROVA PASSOU: visitante fechada, quem entrou lendo';
END
$fim$;
