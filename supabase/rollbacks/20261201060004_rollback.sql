-- Rollback de 20261201060004_generated_mockups_approval_guard
-- Restaura o estado de produção de 2026-12-01: public.generated_mockups sem
-- trigger de aprovação, sem a função fn_generated_mockups_guard_approval, sem
-- o índice idx_generated_mockups_client_created e sem a coluna deleted_at.
-- NAO usar em condições normais: volta a permitir que o dono aprove o próprio
-- mockup. DROP COLUMN apaga o que tiver sido gravado em deleted_at.

DROP TRIGGER IF EXISTS trg_gm_guard_approval ON public.generated_mockups;
DROP FUNCTION IF EXISTS public.fn_generated_mockups_guard_approval();
DROP INDEX IF EXISTS public.idx_generated_mockups_client_created;
ALTER TABLE public.generated_mockups DROP COLUMN IF EXISTS deleted_at;
