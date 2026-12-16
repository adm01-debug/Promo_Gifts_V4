-- Migration: 20261226070000_foto_de_area_spot_na_cor_certa
-- Rollback: supabase/rollbacks/20261226070000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026):
--   As fotos de area de gravacao da SPOT (product_images, cloudflare_image_id 'spot-pa-{ref}_{cor}_{comp}_{local}_{opcao}')
--   trazem a cor no NOME do arquivo (codigo de cor do fornecedor = product_variants.color_code). Na carga de 01/03/2026
--   parte delas foi ligada a variacao de outra cor: das 11.947, 723 estao ligadas a cor errada tendo a certa no produto
--   (ex.: arquivo da cor 154 ligado a variacao 104, camisetas 305xx), 219 estao sem ligacao tendo a cor no produto e
--   460 estao ligadas a uma variacao de outra cor sendo que a cor do arquivo nao existe mais no produto.
--
-- O QUE MUDA
--   1. Foto cuja cor existe no produto: variant_id passa para a variacao daquela cor (a ativa de menor SKU; sem ativa,
--      a de menor SKU) e color_id para o tom dela.
--   2. Foto ligada a outra cor, cuja cor nao existe no produto: fica sem variacao e sem tom (estado verdadeiro).
--   Foto ja ligada a uma variacao da cor certa nao e tocada. Valores antigos em archive.foto_area_cor_20261216.
--   Em banco sem dados (replay do E40) nada acontece.

CREATE TEMP TABLE _foto ON COMMIT DROP AS
SELECT i.id, i.product_id, i.variant_id AS var_antes, i.color_id AS cor_antes,
       split_part(i.filename, '_', 2) AS cor_arquivo, v.color_code AS cor_ligada
  FROM public.product_images i
  LEFT JOIN public.product_variants v ON v.id = i.variant_id
 WHERE i.cloudflare_image_id LIKE 'spot-pa-%'
   AND i.filename ~ '^[^_]+_[^_]+_[0-9]+_[0-9]+_[0-9]+\.png$';

CREATE TEMP TABLE _alvo ON COMMIT DROP AS
SELECT f.id, f.var_antes, f.cor_antes, c.id AS var_depois, c.color_id AS cor_depois
  FROM _foto f
  LEFT JOIN LATERAL (
    SELECT x.id, x.color_id
      FROM public.product_variants x
     WHERE x.product_id = f.product_id AND x.color_code = f.cor_arquivo
     ORDER BY x.is_active DESC, x.sku
     LIMIT 1
  ) c ON true
 WHERE f.cor_ligada IS DISTINCT FROM f.cor_arquivo   -- ligada a outra cor, ou sem ligacao
   AND (c.id IS NOT NULL OR f.var_antes IS NOT NULL); -- tem conserto, ou esta ligada errado

-- soft-delete-exempt: copia unica dos valores antigos, so para o desfazer, nunca recebe nem perde linha depois
CREATE TABLE IF NOT EXISTS archive.foto_area_cor_20261216 AS
SELECT id, var_antes, cor_antes, var_depois, cor_depois, now() AS guardado_em FROM _alvo;
REVOKE ALL ON archive.foto_area_cor_20261216 FROM PUBLIC, anon, authenticated;

SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);

UPDATE public.product_images i
   SET variant_id = a.var_depois, color_id = a.cor_depois, last_modified_source = 'migration', updated_at = now()
  FROM _alvo a
 WHERE a.id = i.id;
