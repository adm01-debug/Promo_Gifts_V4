-- Tabela de gravacao: a leitura passa a ser so de quem entra no sistema (RLS-01).
--
-- Rollback: supabase/rollbacks/20270104110000_rollback.sql
--
-- Contrato: AGENTS.md, "Informacao restrita". Nenhuma tela le estes dois objetos antes do login. Nao muda dado.
-- Aplicavel antes ou depois da 20270102151000. Reaplicavel.

SET LOCAL lock_timeout = '5s';

REVOKE ALL ON TABLE public.tabela_preco_gravacao_oficial_faixa FROM anon;
REVOKE ALL ON TABLE public.v_tabela_preco_gravacao_oficial_public FROM anon;

-- a verificacao periodica deixa de cobrar as duas leituras e passa a acusar se alguma voltar
DO $trava$
DECLARE
  v_def text := replace(pg_get_functiondef('public.fn_verify_anon_catalog_grants()'::regprocedure), E'\r', '');
  v_novo text;
BEGIN
  IF position('(''tabela_preco_gravacao_oficial_faixa'')' IN v_def) > 0 THEN
    RETURN;
  END IF;
  v_novo := replace(v_def, E'\n    (''public'',''tabela_preco_gravacao_oficial_faixa''),  -- faixa de preço de venda OK', '');
  v_novo := replace(v_novo, E',\n    (''public'',''v_tabela_preco_gravacao_oficial_public''),', ',');
  v_novo := replace(v_novo, '(''tabela_preco_gravacao_oficial''))',
                            '(''tabela_preco_gravacao_oficial''),(''tabela_preco_gravacao_oficial_faixa''),(''v_tabela_preco_gravacao_oficial_public''))');
  IF v_novo ~ '\(''public'',''(tabela_preco_gravacao_oficial_faixa|v_tabela_preco_gravacao_oficial_public)''\)'
     OR position('(''tabela_preco_gravacao_oficial_faixa''),(''v_tabela_preco_gravacao_oficial_public''))' IN v_novo) = 0 THEN
    RAISE EXCEPTION 'fn_verify_anon_catalog_grants mudou desde 31/12/2026: rever antes de aplicar';
  END IF;
  EXECUTE v_novo;
END;
$trava$;

RESET lock_timeout;

DO $depois$
BEGIN
  IF has_table_privilege('anon', 'public.tabela_preco_gravacao_oficial_faixa', 'SELECT')
     OR has_any_column_privilege('anon', 'public.tabela_preco_gravacao_oficial_faixa', 'SELECT')
     OR has_table_privilege('anon', 'public.v_tabela_preco_gravacao_oficial_public', 'SELECT') THEN
    RAISE EXCEPTION 'pos-check: a leitura sem login continua aberta';
  END IF;
  IF NOT has_table_privilege('authenticated', 'public.tabela_preco_gravacao_oficial_faixa', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.v_tabela_preco_gravacao_oficial_public', 'SELECT') THEN
    RAISE EXCEPTION 'pos-check: quem entra no sistema perdeu a leitura';
  END IF;
  IF EXISTS (SELECT 1 FROM public.fn_verify_anon_catalog_grants() f
              WHERE f.object_name ~ 'tabela_preco_gravacao_oficial(_faixa|_public)') THEN
    RAISE EXCEPTION 'pos-check: a verificacao periodica acusaria o estado novo';
  END IF;
END;
$depois$;
