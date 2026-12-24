-- Rollback: 20261226070000_foto_de_area_spot_na_cor_certa
-- Devolve a variacao e o tom guardados em archive.foto_area_cor_20261216.
SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);
UPDATE public.product_images i
   SET variant_id = a.var_antes, color_id = a.cor_antes, last_modified_source = 'migration', updated_at = now()
  FROM archive.foto_area_cor_20261216 a
 WHERE a.id = i.id;
