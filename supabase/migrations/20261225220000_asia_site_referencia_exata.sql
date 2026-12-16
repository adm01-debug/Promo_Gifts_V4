-- Migration: 20261225220000_asia_site_referencia_exata
-- Rollback: supabase/rollbacks/20261225220000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026, somente leitura):
--   fn_ingest_asia_hg_batch grava em supplier_products_raw.site_data a reposicao, as variacoes e os videos
--   do site da ASIA. O casamento "v_sku LIKE referencia || '%'" existe para ligar CH7040P (site) a CH7040
--   (API), mas tambem liga CM3900B a CM3900: o produto de referencia mais longa sobrescreve o de
--   referencia mais curta. Das 1.675 linhas casadas, 75 (11 referencias) recebiam dois produtos.
--   Efeito na Ouro: 10 produtos exibem desde junho o video de outro (11 linhas em product_videos).
--
-- O QUE MUDA
--   1. fn_ingest_asia_hg_batch: o prefixo livre vira igualdade com o sufixo P, nos dois lados. Simulado com
--      os 473 itens do site de 16/12: nenhuma linha perde o casamento e nenhuma recebe dois produtos.
--      O retorno ganha amostra_erros (ate 5 itens): hoje o erro por item so aparece como contagem.
--   2. Os videos trocados ficam inativos (nada e apagado) e saem de products.videos. O video certo entra pela propria rotina
--      asia-import-youtube-videos, depois da proxima leitura do site.

DO $mig$
DECLARE
  v_def text;
  c_troca constant text[][] := ARRAY[
    -- trecho, substituto, ocorrencias esperadas
    [E'AND v_sku LIKE (raw_data->>''referencia'') || ''%'')', E'AND v_sku = (raw_data->>''referencia'') || ''P'')\n            OR supplier_sku || ''P'' = v_sku', '2'],
    [E'  v_asp             boolean;\n', E'  v_asp             boolean;\n  v_amostra         jsonb := ''[]''::jsonb;\n', '1'],
    [E'      v_erros := v_erros + 1;\n', E'      v_erros := v_erros + 1;\n      IF jsonb_array_length(v_amostra) < 5 THEN\n        v_amostra := v_amostra || jsonb_build_object(''sku'', v_sku, ''erro'', left(SQLERRM, 200));\n      END IF;\n', '1'],
    [E'    ''erros'',           v_erros,\n', E'    ''erros'',           v_erros,\n    ''amostra_erros'',   v_amostra,\n', '1']
  ];
  i integer;
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.fn_ingest_asia_hg_batch(jsonb)'::regprocedure) <> '61806c12aa3ac0f6d518732b3e7d68e8' THEN
    RAISE EXCEPTION 'deriva: fn_ingest_asia_hg_batch(jsonb) vivo difere do esperado';
  END IF;

  v_def := pg_get_functiondef('public.fn_ingest_asia_hg_batch(jsonb)'::regprocedure);
  FOR i IN 1 .. array_length(c_troca, 1) LOOP
    IF length(v_def) - length(replace(v_def, c_troca[i][1], '')) <> length(c_troca[i][1]) * c_troca[i][3]::integer THEN
      RAISE EXCEPTION 'fn_ingest_asia_hg_batch: trecho % fora do numero esperado de ocorrencias', i;
    END IF;
    v_def := replace(v_def, c_troca[i][1], c_troca[i][2]);
  END LOOP;
  EXECUTE v_def;
END
$mig$;

-- So desativa quando o mesmo video esta no produto de referencia mais longa, que e o dono dele, e tira o
-- video da copia que a tela le (products.videos).
WITH trocados AS (
UPDATE public.product_videos v
   SET is_active = false
  FROM public.products p
  JOIN (VALUES
    ('CA0150',  'NKzIaeq8MKg', 'CA0150T'),
    ('CAD004',  'eumMJVzvBx8', 'CAD004C'),
    ('CAD150',  'RdHIuq-_u5g', 'CAD150S'),
    ('CM1027G', 'orC5T-QpRBQ', 'CM1027GR'),
    ('CM1027G', 'MiFrL1_zYuk', 'CM1027GR'),
    ('CM1027S', 'VDE5gdiOSS8', 'CM1027SR'),
    ('CM3850',  'gfxECk8FnmM', 'CM3850B'),
    ('CM3890',  'e_8N2wayKic', 'CM3890B'),
    ('CM3900',  'mFHpe2d_XA4', 'CM3900B'),
    ('CP0401',  'PlEgvhkSpeM', 'CP0401T'),
    ('CP2000',  'rr1glaMTcx8', 'CP2000B'),
    ('CP3000',  'cmO_Lb4DgU4', 'CP3000B')
  ) AS t(ref, video, dono) ON t.ref = p.supplier_reference
 WHERE p.supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118'
   AND v.product_id = p.id
   AND v.source_youtube_id = t.video
   AND v.is_active
   AND EXISTS (SELECT 1
                 FROM public.products d
                 JOIN public.product_videos vd ON vd.product_id = d.id
                WHERE d.supplier_id = p.supplier_id
                  AND d.supplier_reference = t.dono
                  AND vd.source_youtube_id = t.video)
RETURNING v.product_id, v.source_youtube_id
), por_produto AS (
  SELECT product_id, array_agg(source_youtube_id::text) AS ids FROM trocados GROUP BY product_id
)
UPDATE public.products p
   SET videos = COALESCE((SELECT jsonb_agg(x.e ORDER BY x.o)
                            FROM jsonb_array_elements(p.videos) WITH ORDINALITY AS x(e, o)
                           WHERE COALESCE(x.e ->> 'youtube_id', '') <> ALL (t.ids)), '[]'::jsonb)
  FROM por_produto t
 WHERE p.id = t.product_id
   AND jsonb_typeof(p.videos) = 'array';
