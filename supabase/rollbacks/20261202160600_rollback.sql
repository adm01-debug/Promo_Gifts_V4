-- Rollback de 20261202160600_add_realtime_publication_kits_prefs_analytics
-- Tira da publicação supabase_realtime as 4 tabelas acrescentadas pela
-- migration. Volta ao estado medido em 2026-12-02 (9 tabelas na publicação):
-- os canais postgres_changes dessas telas voltam a conectar sem receber
-- evento. Nenhum dado é alterado.
DO $$
DECLARE
  _tbl text;
BEGIN
  FOREACH _tbl IN ARRAY ARRAY[
    'custom_kits',
    'user_notification_preferences',
    'product_views',
    'search_analytics'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = _tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', _tbl);
    END IF;
  END LOOP;
END $$;
