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
$function$
