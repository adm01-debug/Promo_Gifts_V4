-- Rollback de supabase/migrations/20270103121000_category_external_aliases.sql
-- Só remove a tabela se ela estiver vazia: de-para já cadastrado não é apagado.
DO $$
BEGIN
  IF to_regclass('public.category_external_aliases') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.category_external_aliases) THEN
    RAISE EXCEPTION 'category_external_aliases tem de-para cadastrado: rollback abortado para não perder dado';
  END IF;
  DROP TABLE public.category_external_aliases;
  DROP FUNCTION IF EXISTS public.set_category_external_aliases_updated_at();
END;
$$;
