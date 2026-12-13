-- Cenário 5: nunca apagar.
--   5.1 DELETE em products falha (para qualquer papel). Só vale com a PR #4668 (gatilho que recusa DELETE);
--       sem o gatilho no catálogo o teste marca SKIP.
--   5.2 o expurgo diário do histórico do Bronze (cron purge-spr-history-daily -> fn_purge_spr_history)
--       não faz o histórico diminuir: o que sai das partições vencidas tem de estar no arquivo (PR #4665).
--   5.3 nenhuma função do schema public tem DELETE de produto, Prata ou Bronze/histórico (varredura do catálogo).
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  v_pai text; v_pid uuid; v_antes bigint; v_depois bigint; v_apagou boolean := false; v_msg text;
  v_hist0 bigint; v_hist1 bigint; v_n int; v_lista text; v_arq0 bigint := 0; v_arq1 bigint := 0; v_tem_arquivo boolean; v_mov integer; v_cron text;
BEGIN
  -- 5.1
  BEGIN
    IF NOT pg_temp.tem_bloqueio_delete_products() THEN
      PERFORM pg_temp.skip('todos', '5.1 DELETE em products falha',
        'PR #4668 não aplicada: não há gatilho BEFORE DELETE em products');
    ELSE
      v_pai := pg_temp.clonar('XBZ', 'f');
      PERFORM pg_temp.esteira('XBZ');
      v_pid := pg_temp.prod('XBZ', v_pai);
      SELECT count(*) INTO v_antes FROM public.products;
      BEGIN
        DELETE FROM public.products WHERE id = v_pid;
        v_apagou := true;
      EXCEPTION WHEN OTHERS THEN
        v_msg := SQLERRM;
      END;
      SELECT count(*) INTO v_depois FROM public.products;
      PERFORM pg_temp.rpt('todos', '5.1 DELETE em products falha',
        NOT v_apagou AND v_antes = v_depois AND EXISTS (SELECT 1 FROM public.products WHERE id = v_pid),
        CASE WHEN v_apagou THEN format('o DELETE passou: produtos %s -> %s', v_antes, v_depois)
             ELSE 'recusado: ' || left(v_msg, 120) END);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.erro('todos', '5.1 DELETE em products falha', SQLERRM);
  END;

  -- 5.2
  BEGIN
    SELECT command INTO v_cron FROM cron.job WHERE jobname = 'purge-spr-history-daily';
    v_tem_arquivo := to_regclass('public.supplier_products_raw_history_archive') IS NOT NULL;
    SELECT count(*) INTO v_hist0 FROM public.supplier_products_raw_history;
    IF v_tem_arquivo THEN EXECUTE 'SELECT count(*) FROM public.supplier_products_raw_history_archive' INTO v_arq0; END IF;
    -- o mesmo expurgo do cron, com a janela mínima que a função aceita (30 dias): em 08/12 vencem setembro e outubro
    EXECUTE 'SELECT public.fn_purge_spr_history(30)' INTO v_mov;
    SELECT count(*) INTO v_hist1 FROM public.supplier_products_raw_history;
    v_tem_arquivo := to_regclass('public.supplier_products_raw_history_archive') IS NOT NULL;
    IF v_tem_arquivo THEN EXECUTE 'SELECT count(*) FROM public.supplier_products_raw_history_archive' INTO v_arq1; END IF;
    PERFORM pg_temp.rpt('Bronze', '5.2 expurgo do histórico não perde linhas', v_hist1 + v_arq1 >= v_hist0 + v_arq0,
      format('antes: histórico %s + arquivo %s; depois: histórico %s + arquivo %s; cron: %s',
             v_hist0, v_arq0, v_hist1, v_arq1, left(COALESCE(v_cron, 'sem cron'), 60)));
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.erro('Bronze', '5.2 expurgo do histórico não perde linhas', SQLERRM);
  END;

  -- 5.3 não existe DELETE de produto, variante, fonte de custo, imagem, Prata ou histórico/Bronze dentro de função do schema public.
  --     (varredura do código no catálogo; "agendada" = algum cron chama a função pelo nome)
  --     Aceita o padrão "copia para a tabela de arquivo e só então apaga" (função que também faz INSERT INTO ...archive/arquivo...).
  BEGIN
    SELECT count(*), string_agg(f.nome || CASE WHEN f.agendada THEN ' (agendada)' ELSE ' (sem cron)' END, ', ' ORDER BY f.nome)
      INTO v_n, v_lista
      FROM (SELECT p.proname AS nome,
                   EXISTS (SELECT 1 FROM cron.job j WHERE j.command ~ ('\m' || p.proname || '\M')) AS agendada
              FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.prokind = 'f'
               AND p.prosrc ~* 'delete\s+from\s+(public\.)?(products|product_variants|variant_supplier_sources|product_images|product_category_assignments|supplier_products_raw|supplier_products_raw_history|produtos_padronizacao|produtos_padronizacao_variantes)\M'
               AND p.prosrc !~* 'insert\s+into\s+(public\.)?\w*(archive|arquivo)\w*') f;
               AND p.prosrc ~* 'delete\s+from\s+(public\.)?(products|product_variants|variant_supplier_sources|product_images|product_category_assignments|supplier_products_raw|supplier_products_raw_history|produtos_padronizacao|produtos_padronizacao_variantes)\M') f;
    PERFORM pg_temp.rpt('global', '5.3 nenhuma função apaga produto, Prata ou histórico', v_n = 0,
      format('%s função(ões) com DELETE: %s', v_n, COALESCE(v_lista, 'nenhuma')));
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.erro('global', '5.3 nenhuma função apaga produto, Prata ou histórico', SQLERRM);
  END;
END
$teste$;
\ir _fim.sql
ROLLBACK;
