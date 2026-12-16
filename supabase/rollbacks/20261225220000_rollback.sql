-- Rollback de 20261225220000_asia_site_referencia_exata.sql
-- Devolve a funcao ao texto anterior e reativa os videos desativados pela migration.
DO $rb$
DECLARE
  v_def text;
BEGIN
  v_def := pg_get_functiondef('public.fn_ingest_asia_hg_batch(jsonb)'::regprocedure);
  v_def := replace(v_def, E'AND v_sku = (raw_data->>''referencia'') || ''P'')\n            OR supplier_sku || ''P'' = v_sku', E'AND v_sku LIKE (raw_data->>''referencia'') || ''%'')');
  v_def := replace(v_def, E'  v_amostra         jsonb := ''[]''::jsonb;\n', '');
  v_def := replace(v_def, E'      IF jsonb_array_length(v_amostra) < 5 THEN\n        v_amostra := v_amostra || jsonb_build_object(''sku'', v_sku, ''erro'', left(SQLERRM, 200));\n      END IF;\n', '');
  v_def := replace(v_def, E'    ''amostra_erros'',   v_amostra,\n', '');
  EXECUTE v_def;
END
$rb$;

UPDATE public.product_videos v
   SET is_active = true
  FROM public.products p
  JOIN (VALUES
    ('CA0150', 'NKzIaeq8MKg'), ('CAD004', 'eumMJVzvBx8'), ('CAD150', 'RdHIuq-_u5g'),
    ('CM1027G', 'orC5T-QpRBQ'), ('CM1027G', 'MiFrL1_zYuk'), ('CM1027S', 'VDE5gdiOSS8'),
    ('CM3850', 'gfxECk8FnmM'), ('CM3890', 'e_8N2wayKic'), ('CM3900', 'mFHpe2d_XA4'),
    ('CP0401', 'PlEgvhkSpeM'), ('CP2000', 'rr1glaMTcx8'), ('CP3000', 'cmO_Lb4DgU4')
  ) AS t(ref, video) ON t.ref = p.supplier_reference
 WHERE p.supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118'
   AND v.product_id = p.id
   AND v.source_youtube_id = t.video
   AND NOT v.is_active;

-- Refaz a copia products.videos da ASIA a partir de product_videos.
SELECT public.fn_sync_products_videos_cache('d2734e23-d633-4819-bb15-e51aa44e2118'::uuid, false);
