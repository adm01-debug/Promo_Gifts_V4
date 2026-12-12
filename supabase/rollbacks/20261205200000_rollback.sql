-- Rollback: 20261205200000_kit_comments_realtime
-- Remove `public.kit_comments` da publicação de Realtime. Nenhum dado é tocado.
DO $rollback$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime'
       AND schemaname = 'public'
       AND tablename = 'kit_comments'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.kit_comments;
  END IF;
END
$rollback$;
