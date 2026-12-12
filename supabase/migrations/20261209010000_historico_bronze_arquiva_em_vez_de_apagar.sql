-- 20261209010000_historico_bronze_arquiva_em_vez_de_apagar
--
-- Regra do dono (08/12/2026): nada se apaga, nem dado nem histórico.
--
-- Causa: o cron `purge-spr-history-daily` (jobid 51, `30 3 * * *`, ativo em
-- produção) roda `SELECT public.fn_purge_spr_history(90);`. A função fazia
-- `DROP TABLE` em cada partição de `public.supplier_products_raw_history` com
-- limite superior até now() - 90 dias (e `DROP TABLE` em
-- `archive.supplier_products_raw_history_legacy`). Em produção a partição mais
-- antiga já é `p2026_09`: junho a agosto foram apagados. A `p2026_09`
-- (495.766 versões na cópia de 02/12) cairia por volta de 30/12/2026.
--
-- O que muda:
-- 1. Cria `public.supplier_products_raw_history_archive`: mesmas colunas do
--    histórico + `archived_at`. Chave (id, captured_at), igual à origem.
--    RLS ligada; leitura só para admin (`is_admin_or_above`), como o próprio
--    histórico. Ninguém do app escreve: só a função (owner postgres).
-- 2. Troca o corpo de `public.fn_purge_spr_history(integer)` (mesmo nome e
--    assinatura, o cron segue igual): em vez de DROP, MOVE as linhas das
--    partições vencidas para o arquivo (INSERT + DELETE no mesmo comando, em
--    lotes de 10.000, até 250.000 linhas por execução). Só apaga da origem a
--    linha que foi copiada agora ou que já está idêntica no arquivo. Partição
--    nenhuma é derrubada (fica vazia) e a tabela legacy não é mais tocada.
--    A criação das partições futuras (0 a 3 meses à frente) continua igual.
-- 3. A agenda do cron NÃO muda.
--
-- Retorno: quantidade de linhas movidas na execução (antes: 0 ou -1).
-- Nenhum chamador usa o retorno (só o cron).

-- soft-delete-exempt: arquivo append-only do histórico do Bronze (tem archived_at; nada é apagado dele)
CREATE TABLE IF NOT EXISTS public.supplier_products_raw_history_archive (
  id                 uuid                     NOT NULL,
  raw_id             uuid,
  supplier_id        uuid,
  supplier_reference character varying,
  content_hash       text,
  raw_data           jsonb,
  captured_at        timestamp with time zone NOT NULL,
  archived_at        timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT supplier_products_raw_history_archive_pkey PRIMARY KEY (id, captured_at)
);

COMMENT ON TABLE public.supplier_products_raw_history_archive IS
  'Arquivo do histórico do Bronze (supplier_products_raw_history). '
  'Recebe as versões com mais de 90 dias movidas por fn_purge_spr_history. '
  'Nada se apaga (regra do dono, 08/12/2026). Leitura só para admin.';

ALTER TABLE public.supplier_products_raw_history_archive ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.supplier_products_raw_history_archive FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.supplier_products_raw_history_archive FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.supplier_products_raw_history_archive FROM authenticated;
    GRANT SELECT ON TABLE public.supplier_products_raw_history_archive TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public.supplier_products_raw_history_archive FROM service_role;
    GRANT SELECT ON TABLE public.supplier_products_raw_history_archive TO service_role;
  END IF;
END $$;

DROP POLICY IF EXISTS hist_archive_select_admin ON public.supplier_products_raw_history_archive;
CREATE POLICY hist_archive_select_admin ON public.supplier_products_raw_history_archive
  FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.fn_purge_spr_history(p_keep_days integer DEFAULT 90)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- ARQUIVA, NUNCA APAGA (regra do dono, 08/12/2026): as versões com mais de
-- p_keep_days dias são MOVIDAS para public.supplier_products_raw_history_archive.
-- Nenhuma partição é derrubada e nenhuma linha some: a linha só sai da origem
-- se foi copiada neste comando ou se já está idêntica no arquivo.
DECLARE
  v_cutoff  timestamptz := now() - make_interval(days => GREATEST(p_keep_days, 30));
  v_lote    constant integer := 10000;   -- linhas por comando
  v_max     constant integer := 250000;  -- teto por execução (o resto vai no dia seguinte)
  v_movidas integer := 0;
  v_n       integer;
  r         RECORD;
  v_m       date;
  v_nome    text;
BEGIN
  IF NOT (session_user IN ('postgres', 'supabase_admin')
          OR COALESCE((SELECT auth.role()), '') = 'service_role') THEN
    RAISE EXCEPTION 'fn_purge_spr_history: só o cron (postgres) ou service_role'
      USING ERRCODE = '42501';
  END IF;

  FOR r IN
    SELECT c.oid::regclass::text AS part,
           (regexp_match(pg_get_expr(c.relpartbound, c.oid),
                         'TO \(''([^'']+)''\)'))[1]::timestamptz AS ub
    FROM pg_inherits i
    JOIN pg_class c ON c.oid = i.inhrelid
    WHERE i.inhparent = 'public.supplier_products_raw_history'::regclass
    ORDER BY 2 NULLS LAST
  LOOP
    CONTINUE WHEN r.ub IS NULL OR r.ub > v_cutoff;

    LOOP
      EXIT WHEN v_movidas >= v_max;

      EXECUTE format($q$
        WITH lote AS (
          SELECT h.id, h.raw_id, h.supplier_id, h.supplier_reference,
                 h.content_hash, h.raw_data, h.captured_at
            FROM %1$s h
           LIMIT $1
        ), copiadas AS (
          INSERT INTO public.supplier_products_raw_history_archive
                 (id, raw_id, supplier_id, supplier_reference, content_hash,
                  raw_data, captured_at, archived_at)
          SELECT id, raw_id, supplier_id, supplier_reference, content_hash,
                 raw_data, captured_at, now()
            FROM lote
          ON CONFLICT (id, captured_at) DO NOTHING
          RETURNING id, captured_at
        )
        DELETE FROM %1$s h
         USING lote l
         WHERE h.id = l.id
           AND h.captured_at = l.captured_at
           AND (EXISTS (SELECT 1 FROM copiadas c
                         WHERE c.id = l.id AND c.captured_at = l.captured_at)
                OR EXISTS (SELECT 1 FROM public.supplier_products_raw_history_archive a
                            WHERE a.id = l.id AND a.captured_at = l.captured_at
                              AND (a.raw_id, a.supplier_id, a.supplier_reference,
                                   a.content_hash, a.raw_data)
                                  IS NOT DISTINCT FROM
                                  (l.raw_id, l.supplier_id, l.supplier_reference,
                                   l.content_hash, l.raw_data)))
      $q$, r.part) USING LEAST(v_lote, v_max - v_movidas);

      GET DIAGNOSTICS v_n = ROW_COUNT;
      v_movidas := v_movidas + v_n;
      EXIT WHEN v_n = 0;
    END LOOP;
  END LOOP;

  FOR i IN 0..3 LOOP
    v_m := (date_trunc('month', now()) + (i || ' months')::interval)::date;
    v_nome := 'supplier_products_raw_history_p' || to_char(v_m, 'YYYY_MM');
    IF to_regclass('public.' || v_nome) IS NULL THEN
      -- soft-delete-exempt: partição mensal do histórico (append-only), igual à função anterior
      EXECUTE format(
        'CREATE TABLE public.%I PARTITION OF public.supplier_products_raw_history'
        ' FOR VALUES FROM (%L) TO (%L)',
        v_nome, v_m, (v_m + interval '1 month')::date);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_nome);
      EXECUTE format('CREATE POLICY hist_all_service ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', v_nome);
      EXECUTE format('CREATE POLICY hist_select_admin ON public.%I FOR SELECT TO authenticated USING (public.is_admin_or_above((SELECT auth.uid())))', v_nome);
    END IF;
  END LOOP;

  RETURN v_movidas;
END
$function$;

COMMENT ON FUNCTION public.fn_purge_spr_history(integer) IS
  'Arquiva, nunca apaga (regra do dono, 08/12/2026): move as versões de '
  'supplier_products_raw_history com mais de p_keep_days dias para '
  'supplier_products_raw_history_archive (até 250.000 por execução) e cria as '
  'partições dos próximos meses. Retorna as linhas movidas. Cron: purge-spr-history-daily.';

REVOKE ALL ON FUNCTION public.fn_purge_spr_history(integer) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_purge_spr_history(integer) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_purge_spr_history(integer) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_purge_spr_history(integer) TO service_role;
  END IF;
END $$;
