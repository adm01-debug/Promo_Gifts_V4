-- Rollback: 20261226080000_foto_de_area_spot_tamanho_500_e_faltantes
-- Devolve os valores guardados em archive.foto_area_tamanho_20261216 e desativa (nao apaga) as fotos inseridas.
-- Atencao: o arquivo no Cloudflare continua sendo o de 500 px, este desfazer so volta o registro do banco.
SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);
-- Duas passadas, uma foto por comando: primeiro as raizes (sem canonica), depois as dependentes.
DO $$
DECLARE a record;
BEGIN
  FOR a IN SELECT * FROM archive.foto_area_tamanho_20261216 ORDER BY (canonical_image_id IS NOT NULL), id LOOP
    UPDATE public.product_images
       SET width_px = a.width_px, height_px = a.height_px, file_size_bytes = a.file_size_bytes,
           content_hash = a.content_hash, last_modified_source = 'migration', updated_at = now()
     WHERE id = a.id;
  END LOOP;
  FOR a IN SELECT * FROM archive.foto_area_tamanho_20261216 LOOP
    UPDATE public.product_images
       SET canonical_image_id = a.canonical_image_id, is_shared = a.is_shared
     WHERE id = a.id AND (canonical_image_id IS DISTINCT FROM a.canonical_image_id OR is_shared IS DISTINCT FROM a.is_shared);
  END LOOP;
END $$;
UPDATE public.product_images
   SET is_active = false, last_modified_source = 'migration', updated_at = now()
 WHERE cloudflare_image_id LIKE 'spot-pa-%' AND last_modified_source = 'migration' AND width_px = 500
   AND created_at >= '2026-12-16';
