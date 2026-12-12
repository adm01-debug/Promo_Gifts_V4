-- Rollback: 20261209150500_extract_product_material_stable
-- Volta a marcacao original (IMMUTABLE). Nao toca dados.

ALTER FUNCTION public.extract_product_material(text, text) IMMUTABLE;
