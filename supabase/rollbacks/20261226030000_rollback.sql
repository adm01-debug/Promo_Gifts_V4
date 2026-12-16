-- Rollback: 20261226030000_cores_mesmo_nome_mesmo_tom
-- Devolve o tom anterior a cada linha guardada em archive.cores_unificadas_20261216.
SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);
UPDATE public.supplier_colors c SET color_variation_id = a.color_id_antes, updated_at = now()
  FROM archive.cores_unificadas_20261216 a WHERE a.tabela = 'supplier_colors' AND a.id = c.id;
UPDATE public.product_variants pv SET color_id = a.color_id_antes
  FROM archive.cores_unificadas_20261216 a WHERE a.tabela = 'product_variants' AND a.id = pv.id;
UPDATE public.produtos_padronizacao_variantes n SET color_id = a.color_id_antes
  FROM archive.cores_unificadas_20261216 a WHERE a.tabela = 'produtos_padronizacao_variantes' AND a.id = n.id;
UPDATE public.product_images i SET color_id = a.color_id_antes, updated_at = now()
  FROM archive.cores_unificadas_20261216 a WHERE a.tabela = 'product_images' AND a.id = i.id;
UPDATE public.products p SET color_swatches = public.fn_rebuild_color_swatches(p.id)
 WHERE p.id IN (SELECT pv.product_id FROM public.product_variants pv
                  JOIN archive.cores_unificadas_20261216 a ON a.tabela = 'product_variants' AND a.id = pv.id);
