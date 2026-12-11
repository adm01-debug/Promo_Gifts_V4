-- Rollback: 20261209010000_historico_bronze_arquiva_em_vez_de_apagar
--
-- ATENÇÃO: este rollback devolve a função antiga, que faz DROP TABLE nas
-- partições com mais de 90 dias (o cron purge-spr-history-daily volta a
-- APAGAR o histórico às 03:30). Isso contraria a regra do dono "nada se
-- apaga" (08/12/2026): só aplicar com ordem expressa dele.
--
-- 1. Devolve ao histórico todas as linhas do arquivo (nenhuma se perde).
-- 2. Só derruba a tabela de arquivo se ela ficou vazia; senão aborta.
-- 3. Restaura o corpo anterior de public.fn_purge_spr_history (igual a
--    produção em 08/12/2026, md5 de pg_get_functiondef 797208d61a0e57fd426b89eec558fde0).

DO $$
DECLARE
  v_faltam bigint;
BEGIN
  IF to_regclass('public.supplier_products_raw_history_archive') IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.supplier_products_raw_history
         (id, raw_id, supplier_id, supplier_reference, content_hash, raw_data, captured_at)
  SELECT id, raw_id, supplier_id, supplier_reference, content_hash, raw_data, captured_at
    FROM public.supplier_products_raw_history_archive
  ON CONFLICT (id, captured_at) DO NOTHING;

  SELECT count(*) INTO v_faltam
    FROM public.supplier_products_raw_history_archive a
   WHERE NOT EXISTS (SELECT 1 FROM public.supplier_products_raw_history h
                      WHERE h.id = a.id AND h.captured_at = a.captured_at
                        AND (h.raw_id, h.supplier_id, h.supplier_reference, h.content_hash, h.raw_data)
                            IS NOT DISTINCT FROM
                            (a.raw_id, a.supplier_id, a.supplier_reference, a.content_hash, a.raw_data));
  IF v_faltam > 0 THEN
    RAISE EXCEPTION 'rollback 20261209010000: % linha(s) do arquivo não voltaram ao histórico; nada foi alterado', v_faltam;
  END IF;

  DELETE FROM public.supplier_products_raw_history_archive;
  DROP TABLE public.supplier_products_raw_history_archive;
END $$;

CREATE OR REPLACE FUNCTION public.fn_purge_spr_history(p_keep_days integer DEFAULT 90)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_cutoff   timestamptz := now() - make_interval(days => GREATEST(p_keep_days, 30));
  v_deleted  integer := 0;
  v_n        integer;
  r          RECORD;
  v_m        date;
  v_nome     text;
BEGIN
  FOR r IN
    SELECT c.oid::regclass::text AS part,
           (regexp_match(pg_get_expr(c.relpartbound, c.oid),
                         'TO \(''([^'']+)''\)'))[1]::timestamptz AS ub
    FROM pg_inherits i
    JOIN pg_class c ON c.oid = i.inhrelid
    WHERE i.inhparent = 'public.supplier_products_raw_history'::regclass
  LOOP
    IF r.ub IS NOT NULL AND r.ub <= v_cutoff THEN
      EXECUTE format('DROP TABLE %s', r.part);
    END IF;
  END LOOP;

  IF to_regclass('archive.supplier_products_raw_history_legacy') IS NOT NULL THEN
    IF (SELECT max(captured_at)
        FROM archive.supplier_products_raw_history_legacy) < v_cutoff THEN
      EXECUTE 'DROP TABLE archive.supplier_products_raw_history_legacy';
      v_deleted := -1;
    END IF;
  END IF;

  FOR i IN 0..3 LOOP
    v_m := (date_trunc('month', now()) + (i || ' months')::interval)::date;
    v_nome := 'supplier_products_raw_history_p' || to_char(v_m, 'YYYY_MM');
    IF to_regclass('public.' || v_nome) IS NULL THEN
      EXECUTE format(
        'CREATE TABLE public.%I PARTITION OF public.supplier_products_raw_history'
        ' FOR VALUES FROM (%L) TO (%L)',
        v_nome, v_m, (v_m + interval '1 month')::date);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_nome);
      EXECUTE format('CREATE POLICY hist_all_service ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', v_nome);
      EXECUTE format('CREATE POLICY hist_select_admin ON public.%I FOR SELECT TO authenticated USING (public.is_admin_or_above((SELECT auth.uid())))', v_nome);
    END IF;
  END LOOP;

  RETURN v_deleted;
END
$function$

;

COMMENT ON FUNCTION public.fn_purge_spr_history(integer) IS 'Housekeeping do histórico Bronze.
Job1: DROP de partições de supplier_products_raw_history com data_fim < cutoff.
Job2: DROP de archive.supplier_products_raw_history_legacy quando max(captured_at) < cutoff
      (snapshot fixo — não recebe novos dados desde 2026-06-15). Retorna -1 se executou DROP.
Job3: CREATE de partições futuras (próximos 4 meses).
Guard: p_keep_days é flooreado em 30 para prevenir DROP acidental.
Cron: purge-spr-history-daily 03:30 daily com p_keep_days=90.';
