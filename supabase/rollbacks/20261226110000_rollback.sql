-- Rollback da 20261226110000: devolve os valores guardados (raizes primeiro, depois o agrupamento)
SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);
DO $do$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM archive.foto_area_nome_antigo_20261221 ORDER BY (canonical_image_id IS NOT NULL), id LOOP
    UPDATE public.product_images
       SET width_px = r.width_px, height_px = r.height_px, file_size_bytes = r.file_size_bytes,
           content_hash = r.content_hash, last_modified_source = 'migration', updated_at = now()
     WHERE id = r.id;
  END LOOP;
  FOR r IN SELECT * FROM archive.foto_area_nome_antigo_20261221 LOOP
    UPDATE public.product_images SET canonical_image_id = r.canonical_image_id, is_shared = r.is_shared WHERE id = r.id;
  END LOOP;
END
$do$;
