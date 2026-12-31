-- Prova da 20270102151000 nos dois lados, no banco de ensaio (estrutura real, sem dado):
--   1) prova da ida: psql "$URL_ADMIN" -v ida=1 -f <este arquivo>   (logo depois de aplicar a migration)
--   2) prova da volta:
--        psql "$URL_ADMIN" -f supabase/migrations/20270102151000_sem_link_publico_e_leitura_do_catalogo.sql
--        psql "$URL_ADMIN" -f supabase/rollbacks/20270102151000_rollback.sql
--        psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -f <este arquivo>
-- Ida: a visitante sem login deixa de executar as rotinas de token publico; quem entrou e o servidor continuam.
-- Volta: o desfazer devolve o acesso de quem tem login, NUNCA o de visitante (ordem do dono: o Gifts nao tem link
-- publico, nem antes). Por isso, depois do desfazer, a visitante continua fora das mesmas rotinas e da leitura
-- do catalogo, e quem entrou continua lendo.
--
-- Tudo aqui e conferencia de permissao (has_*privilege), que roda sem depender de dado nenhum e sem
-- subprocesso: o servidor e quem responde, com o papel de cada um.
-- Nao cria schema nem tabela: o ensaio aplica com conta que nao pode criar estrutura, e a prova so
-- consulta (permissao), sem escrever nada no banco.
\set ON_ERROR_STOP on

\if :{?ida}
-- ===== prova da ida =====
DO $ida$
DECLARE
  v_rotina text;
  v_ruim text := '';
BEGIN
  FOREACH v_rotina IN ARRAY ARRAY[
    'public.get_quote_public_by_token(text)', 'public.get_quote_public_portal(text)',
    'public.mark_quote_token_viewed(text)', 'public.mark_quote_viewed(text)',
    'public.sign_quote_public(text,text,text,text,text)',
    'public.magazine_recipient_open(text,text,text,text,text,text,text,text,text,text,text,text)',
    'public.magazine_recipient_progress(text,uuid,integer)',
    'public.magazine_recipient_link_create(uuid,text,text,text,text,text,text)',
    'public.magazine_recipient_link_revoke(uuid)', 'public.get_colecao_publica(text)']
  LOOP
    IF to_regprocedure(v_rotina) IS NULL THEN CONTINUE; END IF;
    IF has_function_privilege('anon', to_regprocedure(v_rotina), 'EXECUTE') THEN
      v_ruim := v_ruim || ' visitante executa ' || v_rotina || ';';
    END IF;
    IF NOT has_function_privilege('authenticated', to_regprocedure(v_rotina), 'EXECUTE')
       OR NOT has_function_privilege('service_role', to_regprocedure(v_rotina), 'EXECUTE') THEN
      v_ruim := v_ruim || ' perdeu quem entrou ou servidor em ' || v_rotina || ';';
    END IF;
  END LOOP;
  IF v_ruim <> '' THEN
    RAISE EXCEPTION 'PROVA DA IDA FALHOU:%', v_ruim;
  END IF;
  RAISE NOTICE 'PROVA DA IDA PASSOU: visitante fechada, quem entrou e servidor executando';
END
$ida$;
\else
-- ===== prova da volta =====
CREATE TEMP TABLE prova (n int, item text, resultado text);

INSERT INTO prova
SELECT 1, 'visitante le product_variants',
       CASE WHEN has_table_privilege('anon', 'public.product_variants', 'SELECT') THEN 'ABRIU' ELSE 'fechado' END
UNION ALL
SELECT 2, 'visitante le v_compras_catalogo',
       CASE WHEN has_table_privilege('anon', 'public.v_compras_catalogo', 'SELECT') THEN 'ABRIU' ELSE 'fechado' END
UNION ALL
SELECT 3, 'visitante executa preco de variantes',
       CASE WHEN has_function_privilege('anon', 'public.get_product_variants_with_prices(uuid, integer)', 'EXECUTE') THEN 'ABRIU' ELSE 'fechado' END
UNION ALL
SELECT 4, 'visitante executa get_colecao_publica',
       CASE WHEN has_function_privilege('anon', 'public.get_colecao_publica(text)', 'EXECUTE') THEN 'ABRIU' ELSE 'fechado' END
UNION ALL
SELECT 5, 'quem entra le product_variants',
       CASE WHEN has_table_privilege('authenticated', 'public.product_variants', 'SELECT') THEN 'lendo' ELSE 'FECHADO' END
UNION ALL
SELECT 6, 'quem entra executa preco de variantes',
       CASE WHEN has_function_privilege('authenticated', 'public.get_product_variants_with_prices(uuid, integer)', 'EXECUTE') THEN 'lendo' ELSE 'FECHADO' END
UNION ALL
SELECT 7, 'visitante le coluna interna',
       CASE WHEN count(*) = 0 THEN 'fechado' ELSE 'ABRIU com ' || string_agg(attname, ',') END
  FROM pg_attribute
 WHERE attrelid = 'public.product_variants'::regclass AND attnum > 0
   AND attname IN ('supplier_sku', 'CodigoXbz', 'attributes', 'sku_promo', 'supplier_cost')
   AND has_column_privilege('anon', attrelid, attname, 'SELECT')
UNION ALL
SELECT 8, 'quem entra le coluna de vitrine',
       CASE WHEN has_column_privilege('authenticated', 'public.product_variants', 'sku', 'SELECT') THEN 'lendo' ELSE 'FECHADO' END
UNION ALL
SELECT 9, 'visitante executa ' || r,
       CASE WHEN has_function_privilege('anon', r, 'EXECUTE') THEN 'ABRIU' ELSE 'fechado' END
  FROM unnest(ARRAY['public.get_quote_public_by_token(text)', 'public.get_quote_public_portal(text)',
                    'public.mark_quote_token_viewed(text)', 'public.mark_quote_viewed(text)',
                    'public.magazine_recipient_open(text,text,text,text,text,text,text,text,text,text,text,text)',
                    'public.magazine_recipient_progress(text,uuid,integer)']) AS r
UNION ALL
SELECT 10, 'quem entra executa ' || r,
       CASE WHEN has_function_privilege('authenticated', r, 'EXECUTE') THEN 'lendo' ELSE 'FECHADO' END
  FROM unnest(ARRAY['public.get_quote_public_by_token(text)', 'public.get_quote_public_portal(text)',
                    'public.mark_quote_token_viewed(text)', 'public.mark_quote_viewed(text)',
                    'public.magazine_recipient_open(text,text,text,text,text,text,text,text,text,text,text,text)',
                    'public.magazine_recipient_progress(text,uuid,integer)']) AS r;

SELECT item, resultado FROM prova ORDER BY n;
DO $fim$
BEGIN
  IF EXISTS (SELECT 1 FROM prova WHERE resultado <> 'fechado' AND resultado <> 'lendo') THEN
    RAISE EXCEPTION 'PROVA FALHOU: ha item aberto para a visitante ou fechado para quem entrou';
  END IF;
  RAISE NOTICE 'PROVA PASSOU: visitante fechada, quem entrou lendo';
END
$fim$;
\endif
