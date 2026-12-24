-- Rollback de 20261219100000_r1_codigo_promo_fundacao
-- Tudo o que a migration cria nasce vazio (nenhum código emitido na PR 1): não há dado a perder.
-- GUARD: se algum código Promo já foi emitido, NÃO reverta (número queimado não volta); o bloco abaixo recusa.
SET LOCAL lock_timeout = '10s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.product_code_registry)
     OR EXISTS (SELECT 1 FROM public.products WHERE promo_code IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.product_variants WHERE promo_code IS NOT NULL) THEN
    RAISE EXCEPTION 'rollback recusado: já existe código Promo emitido (livro/produtos/variantes). Desative a sigla em vez de reverter.';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.fn_correct_promo_code(uuid, text, text);

DROP TRIGGER IF EXISTS trg_products_promo_code_imutavel ON public.products;
DROP TRIGGER IF EXISTS trg_product_variants_promo_code_imutavel ON public.product_variants;

DROP INDEX IF EXISTS public.product_variants_promo_code_key;
DROP INDEX IF EXISTS public.color_variations_promo_abbr_key;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_promo_code_livro_fkey,
  DROP CONSTRAINT IF EXISTS products_promo_code_formato,
  DROP COLUMN IF EXISTS promo_code;
ALTER TABLE public.product_variants
  DROP CONSTRAINT IF EXISTS product_variants_promo_code_livro_fkey,
  DROP CONSTRAINT IF EXISTS product_variants_promo_code_formato,
  DROP COLUMN IF EXISTS promo_code;
ALTER TABLE public.color_variations
  DROP CONSTRAINT IF EXISTS color_variations_promo_abbr_formato,
  DROP COLUMN IF EXISTS promo_abbr;

DROP TABLE IF EXISTS public.product_code_correction_log;
DROP TABLE IF EXISTS public.product_code_aliases;
DROP TABLE IF EXISTS public.product_code_registry;
DROP TABLE IF EXISTS public.product_code_counters;
DROP TABLE IF EXISTS public.product_family_rules;
DROP TABLE IF EXISTS public.product_families;

DROP FUNCTION IF EXISTS public.fn_block_promo_code_change();
DROP FUNCTION IF EXISTS public.fn_promo_code_append_only();
DROP FUNCTION IF EXISTS public.fn_product_code_registry_guard();
DROP FUNCTION IF EXISTS public.fn_product_code_counter_guard();
DROP FUNCTION IF EXISTS public.fn_product_families_guard();
