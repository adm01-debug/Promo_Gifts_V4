-- Rollback: 20261226060000_cores_regra_e_variacoes_restantes
-- Devolve o estado guardado em archive.cores_regra_20261216. A equivalencia criada pela migration fica inativa.
SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);
UPDATE public.color_equivalences e SET is_active = false, is_primary = false, updated_at = now()
 WHERE e.source = 'migration' AND e.notes = 'mesmo nome, mesmo tom (20261226060000)';
UPDATE public.color_equivalences e SET is_active = a.ativo_antes, is_primary = a.principal_antes,
       confidence_score = a.confianca_antes, updated_at = now()
  FROM archive.cores_regra_20261216 a WHERE a.tabela = 'eq_on' AND a.id = e.id;
UPDATE public.color_equivalences e SET is_active = true, is_primary = a.principal_antes, updated_at = now()
  FROM archive.cores_regra_20261216 a WHERE a.tabela = 'eq_off' AND a.id = e.id;
UPDATE public.product_variants pv SET color_id = a.color_id_antes
  FROM archive.cores_regra_20261216 a WHERE a.tabela = 'product_variants' AND a.id = pv.id;
UPDATE public.produtos_padronizacao_variantes n SET color_id = a.color_id_antes
  FROM archive.cores_regra_20261216 a WHERE a.tabela = 'produtos_padronizacao_variantes' AND a.id = n.id;
UPDATE public.product_images i SET color_id = a.color_id_antes, updated_at = now()
  FROM archive.cores_regra_20261216 a WHERE a.tabela = 'product_images' AND a.id = i.id;
UPDATE public.products p SET color_swatches = public.fn_rebuild_color_swatches(p.id)
 WHERE p.id IN (SELECT pv.product_id FROM public.product_variants pv
                  JOIN archive.cores_regra_20261216 a ON a.tabela = 'product_variants' AND a.id = pv.id);
