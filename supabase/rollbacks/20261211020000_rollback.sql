-- Rollback de 20261211020000_f24_backfill_ouro_para_prata
-- Devolve à Prata (produtos_padronizacao e produtos_padronizacao_variantes) o valor de ANTES de cada célula que o
-- backfill preencheu, só onde a célula ainda vale o valor de depois (o que uma pessoa ou rotina mudou depois fica como
-- está), e remove as 2 funções criadas. A tabela public._bkp_f24_backfill_prata_20261211 FICA (nada se apaga; as linhas
-- devolvidas ficam marcadas em desfeito_em). O Ouro nunca foi escrito, então não há o que devolver nele.
-- O retorno traz {restauradas, nao_restauradas}; nao_restauradas > 0 = célula que mudou depois do backfill (conferir antes
-- de seguir; as funções só são removidas se nao_restauradas = 0, senão o script aborta e nada é removido).

DO $rollback$
DECLARE v jsonb;
BEGIN
  IF to_regprocedure('public.fn_f24_desfaz_backfill(uuid)') IS NOT NULL THEN
    v := public.fn_f24_desfaz_backfill();
    RAISE NOTICE 'F2.4 rollback: %', v;
    IF (v ->> 'nao_restauradas')::bigint > 0 THEN
      RAISE EXCEPTION 'F2.4 rollback: % células não foram devolvidas (mudaram depois do backfill); conferir _bkp_f24_backfill_prata_20261211 (desfeito_em IS NULL) antes de remover as funções', v ->> 'nao_restauradas';
    END IF;
  END IF;
END
$rollback$;

DROP FUNCTION IF EXISTS public.fn_f24_backfill_ouro_para_prata(uuid[]);
DROP FUNCTION IF EXISTS public.fn_f24_desfaz_backfill(uuid);
