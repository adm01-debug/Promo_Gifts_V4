-- Rollback da 20261226090000_indice_hash_das_fotos_volta
DROP INDEX IF EXISTS public.idx_pi_content_hash;
