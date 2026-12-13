-- 20261211050000_f4e_purge_stock_snapshots_arquiva_em_vez_de_apagar
--
-- Regra do dono (08/12/2026): histórico nunca é apagado nem resumido, só reorganizado.
--
-- Causa: o cron 272 (`11 3 * * *`, ativo em produção) roda
-- `fn_cron_safe_run(5, 'SELECT public.fn_purge_old_stock_snapshots();', 55000, ...)`. A função
-- (md5 do pg_get_functiondef em produção, lido em 13/12/2026:
-- 7c39c89cf10295cb1156b3b51acb51a0) faz `DELETE FROM public.stock_snapshots` de tudo com mais de
-- GREATEST(60, 31) dias, até 500.000 linhas por execução: apaga o histórico de estoque e custo todo dia.
--
-- Nota de contexto: a migration 20261209120000 (aplicada em 10/12) ligou o gatilho
-- `trg_arquivo_stock_snapshots` (AFTER DELETE por linha -> public.product_data_archive, em jsonb), então
-- desde 10/12 cada linha apagada pelo purge já deixa uma cópia jsonb genérica. Esta migration cria o
-- arquivo DEDICADO e tipado (consultável, com índice por variante e data) e passa a MOVER as linhas para
-- lá. O gatilho genérico continua ligado e continua gravando a cópia jsonb (segunda cópia de segurança);
-- ele não foi tocado aqui.
--
-- O que muda:
-- 1. Cria `public.stock_snapshots_archive`: mesmas colunas de `stock_snapshots` (as colunas geradas viram
--    colunas comuns com o valor gravado) + `archived_at`. Chave = id (o id da origem é único). Índice em
--    (variant_id, captured_at). Sem FK (a linha arquivada sobrevive à variante e ao produto). RLS ligada;
--    leitura só para admin (is_admin_or_above) e service_role; anon nunca. Ninguém do app escreve: só a
--    função (dona postgres, SECURITY DEFINER).
--    Tabela simples, sem particionamento: o volume é de até 500.000 linhas por dia vindo de um histórico
--    que já tinha 60 dias de retenção; índice + PK bastam e evitam DDL de partição dentro do cron.
-- 2. Troca o corpo de `public.fn_purge_old_stock_snapshots(integer, integer)` (mesmo nome, assinatura e
--    cron): em lotes de 10.000, copia para o arquivo e remove da origem NO MESMO COMANDO (uma transação).
--    Conferência por lote: linhas lidas = linhas removidas e copiadas + já idênticas no arquivo = removidas;
--    se não bater, RAISE EXCEPTION e a transação inteira volta (nada sai). Linha cujo id já exista no
--    arquivo com conteúdo diferente NÃO é removida e derruba a execução (RAISE). Orçamento de tempo de
--    40 s por execução (o cron mata em 55 s e uma transação morta não move nada): passando disso, para e
--    devolve `parcial=true`; o resto vai na execução seguinte. Mantém o advisory lock, o piso de 31 dias e
--    o marcador fix_version (agora purge_stock_snapshots_arquiva_v1).
-- 3. Retorno jsonb: mantém todas as chaves antigas; `deletados` segue com o mesmo valor de `arquivados`
--    (quem lê a chave antiga não quebra). Chaves novas: `arquivados`, `parcial`.
-- 4. A agenda do cron NÃO muda. Rollback: supabase/rollbacks/20261211050000_rollback.sql (devolve o corpo
--    antigo; NÃO apaga a tabela de arquivo nem linha dela).
--
-- Trava de deriva: só substitui a função se o corpo vivo for o esperado (md5 abaixo) ou já for o novo.

-- soft-delete-exempt: arquivo append-only do histórico de estoque (tem archived_at; nada é apagado dele)
CREATE TABLE IF NOT EXISTS public.stock_snapshots_archive (
  id                         bigint                   NOT NULL,
  variant_supplier_source_id uuid                     NOT NULL,
  supplier_id                uuid                     NOT NULL,
  supplier_branch_id         uuid,
  variant_id                 uuid                     NOT NULL,
  product_id                 uuid                     NOT NULL,
  stock_main_old             integer,
  stock_main_new             integer,
  stock_main_delta           integer,
  stock_other_old            integer,
  stock_other_new            integer,
  stock_other_delta          integer,
  stock_total_old            integer,
  stock_total_new            integer,
  cost_price_old             numeric(12,4),
  cost_price_new             numeric(12,4),
  cost_price_delta           numeric(12,4),
  change_type                character varying(20)    NOT NULL,
  captured_at                timestamp with time zone NOT NULL,
  sync_source                character varying(50),
  archived_at                timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT stock_snapshots_archive_pkey PRIMARY KEY (id)
);

COMMENT ON TABLE public.stock_snapshots_archive IS
  'Arquivo do histórico de estoque e custo (stock_snapshots). Recebe as linhas com mais de 60 dias '
  'movidas por fn_purge_old_stock_snapshots (cron 272). Nada se apaga (regra do dono, 08/12/2026). '
  'Leitura só para admin e service_role.';

CREATE INDEX IF NOT EXISTS idx_stock_snapshots_archive_variant_captured
  ON public.stock_snapshots_archive (variant_id, captured_at);

ALTER TABLE public.stock_snapshots_archive ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.stock_snapshots_archive FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.stock_snapshots_archive FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.stock_snapshots_archive FROM authenticated;
    GRANT SELECT ON TABLE public.stock_snapshots_archive TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public.stock_snapshots_archive FROM service_role;
    GRANT SELECT ON TABLE public.stock_snapshots_archive TO service_role;
  END IF;
END $$;

DROP POLICY IF EXISTS stock_snapshots_archive_select_admin ON public.stock_snapshots_archive;
CREATE POLICY stock_snapshots_archive_select_admin ON public.stock_snapshots_archive
  FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS stock_snapshots_archive_select_service ON public.stock_snapshots_archive;
CREATE POLICY stock_snapshots_archive_select_service ON public.stock_snapshots_archive
  FOR SELECT TO service_role
  USING (true);

-- trava de deriva: o corpo vivo precisa ser o de 13/12/2026 (md5 lido em produção) ou já o novo
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.fn_purge_old_stock_snapshots(integer,integer)'::regprocedure);
BEGIN
  IF md5(v_def) <> '7c39c89cf10295cb1156b3b51acb51a0'
     AND position('purge_stock_snapshots_arquiva_v1' IN v_def) = 0 THEN
    RAISE EXCEPTION 'f4e: fn_purge_old_stock_snapshots mudou desde a leitura de 13/12/2026 (md5 % ; esperado 7c39c89cf10295cb1156b3b51acb51a0). Releia o corpo vivo antes de aplicar.',
      md5(v_def);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.fn_purge_old_stock_snapshots(p_retention_days integer DEFAULT 60, p_batch integer DEFAULT 500000)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- ARQUIVA, NUNCA APAGA (regra do dono, 08/12/2026): as linhas com mais de p_retention_days dias
-- (piso de 31) são MOVIDAS para public.stock_snapshots_archive, no mesmo comando que as remove da origem.
DECLARE
  v_cutoff     timestamptz := now() - make_interval(days => GREATEST(p_retention_days, 31));
  v_max        integer := GREATEST(p_batch, 1);
  v_lote       constant integer := 10000;                          -- linhas por comando
  v_prazo      timestamptz := clock_timestamp() + interval '40 seconds';  -- o cron mata em 55 s
  v_arquivados integer := 0;
  v_parcial    boolean := false;
  v_lidas      integer;
  v_copiadas   integer;
  v_removidas  integer;
BEGIN
  -- fix_version: purge_stock_snapshots_arquiva_v1
  -- lock transacional: se outra execucao roda, sai sem erro
  IF NOT pg_try_advisory_xact_lock(91010060) THEN
    RETURN jsonb_build_object('status','skipped_locked','ts',now());
  END IF;

  -- piso de seguranca: nunca move abaixo de 31 dias (protege o lookback de 30d do forecast)
  LOOP
    EXIT WHEN v_arquivados >= v_max;
    IF clock_timestamp() >= v_prazo THEN
      v_parcial := true;
      EXIT;
    END IF;

    WITH lote AS (
      SELECT s.id, s.variant_supplier_source_id, s.supplier_id, s.supplier_branch_id,
             s.variant_id, s.product_id,
             s.stock_main_old, s.stock_main_new, s.stock_main_delta,
             s.stock_other_old, s.stock_other_new, s.stock_other_delta,
             s.stock_total_old, s.stock_total_new,
             s.cost_price_old, s.cost_price_new, s.cost_price_delta,
             s.change_type, s.captured_at, s.sync_source
        FROM public.stock_snapshots s
       WHERE s.captured_at < v_cutoff
       ORDER BY s.captured_at, s.id
       LIMIT LEAST(v_lote, v_max - v_arquivados)
         FOR UPDATE SKIP LOCKED
    ), copiadas AS (
      INSERT INTO public.stock_snapshots_archive
             (id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
              stock_main_old, stock_main_new, stock_main_delta,
              stock_other_old, stock_other_new, stock_other_delta,
              stock_total_old, stock_total_new,
              cost_price_old, cost_price_new, cost_price_delta,
              change_type, captured_at, sync_source, archived_at)
      SELECT id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
             stock_main_old, stock_main_new, stock_main_delta,
             stock_other_old, stock_other_new, stock_other_delta,
             stock_total_old, stock_total_new,
             cost_price_old, cost_price_new, cost_price_delta,
             change_type, captured_at, sync_source, now()
        FROM lote
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    ), removidas AS (
      DELETE FROM public.stock_snapshots s
       USING lote l
       WHERE s.id = l.id
         AND (EXISTS (SELECT 1 FROM copiadas c WHERE c.id = l.id)
              OR EXISTS (SELECT 1 FROM public.stock_snapshots_archive a
                          WHERE a.id = l.id
                            AND (a.variant_supplier_source_id, a.supplier_id, a.supplier_branch_id,
                                 a.variant_id, a.product_id, a.stock_main_old, a.stock_main_new,
                                 a.stock_other_old, a.stock_other_new, a.cost_price_old,
                                 a.cost_price_new, a.change_type, a.captured_at, a.sync_source)
                                IS NOT DISTINCT FROM
                                (l.variant_supplier_source_id, l.supplier_id, l.supplier_branch_id,
                                 l.variant_id, l.product_id, l.stock_main_old, l.stock_main_new,
                                 l.stock_other_old, l.stock_other_new, l.cost_price_old,
                                 l.cost_price_new, l.change_type, l.captured_at, l.sync_source)))
      RETURNING s.id
    )
    SELECT (SELECT count(*) FROM lote),
           (SELECT count(*) FROM copiadas),
           (SELECT count(*) FROM removidas)
      INTO v_lidas, v_copiadas, v_removidas;

    EXIT WHEN v_lidas = 0;

    -- conferência: tudo que foi lido saiu da origem, e só saiu se está no arquivo
    IF v_removidas <> v_lidas OR v_copiadas > v_removidas THEN
      RAISE EXCEPTION 'fn_purge_old_stock_snapshots: conferencia falhou (lidas=%, copiadas=%, removidas=%); nada foi movido',
        v_lidas, v_copiadas, v_removidas
        USING ERRCODE = 'XX001';
    END IF;

    v_arquivados := v_arquivados + v_removidas;
  END LOOP;

  RETURN jsonb_build_object(
    'status','ok',
    'cutoff', v_cutoff,
    'retention_days_efetivo', GREATEST(p_retention_days, 31),
    'batch', v_max,
    'arquivados', v_arquivados,
    'deletados', v_arquivados,   -- chave antiga, mesmo valor (compatibilidade)
    'parcial', v_parcial,
    'ts', now()
  );
END
$function$;

COMMENT ON FUNCTION public.fn_purge_old_stock_snapshots(integer, integer) IS
  'Arquiva, nunca apaga (regra do dono, 08/12/2026): move as linhas de stock_snapshots com mais de '
  'p_retention_days dias (piso 31) para stock_snapshots_archive, em lotes de 10.000 na mesma transacao, '
  'com conferencia de contagem (RAISE se divergir). Retorna jsonb (arquivados; deletados = mesmo valor). '
  'Cron: stock-snapshots-purge (jobid 272).';

REVOKE ALL ON FUNCTION public.fn_purge_old_stock_snapshots(integer, integer) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_purge_old_stock_snapshots(integer, integer) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_purge_old_stock_snapshots(integer, integer) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_purge_old_stock_snapshots(integer, integer) TO service_role;
  END IF;
END $$;
