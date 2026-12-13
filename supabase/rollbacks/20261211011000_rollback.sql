-- Rollback: 20261211011000_corrige_categoria_38_produtos
-- Devolve o estado lido na produção em 13/12/2026, sem apagar nada:
--   - Só Marcas (26): category_id volta a "Papelaria | Escritório" e "Canetas" volta a ser a principal;
--   - os 8 de "Outros": category_id volta a "Outros" e ficam sem principal;
--   - XBZ (4): o vínculo com "Copos | Alumínio | Caldereta" volta de product_data_archive.
-- Os vínculos criados pela migration ficam como secundários (não são apagados).

DO $rb$
DECLARE
  r record; v_prod uuid; v_cat uuid;
  v_pap uuid := (SELECT id FROM public.categories WHERE name = 'Papelaria | Escritório' AND deleted_at IS NULL LIMIT 1);
  v_can uuid := (SELECT id FROM public.categories WHERE name = 'Canetas' AND deleted_at IS NULL LIMIT 1);
  v_out uuid := (SELECT id FROM public.categories WHERE name = 'Outros' AND deleted_at IS NULL LIMIT 1);
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
            ('SOMARCAS', 'CE-96000', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96000-900', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96001', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96001-900', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96003', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96003-900', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96004', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96004-900', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96005', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96005-900', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96006', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'CE-96006-900', 'Canetas | Alumínio Reciclado'),
      ('SOMARCAS', 'LE-10372', 'Caderno A5 (14,8 x 21,0 cm)'),
      ('SOMARCAS', 'LE-10373', 'Caderno A5 (14,8 x 21,0 cm)'),
      ('SOMARCAS', 'LE-10374', 'Caderno A5 (14,8 x 21,0 cm)'),
      ('SOMARCAS', 'LE-10375', 'Caderno A5 (14,8 x 21,0 cm)'),
      ('SOMARCAS', 'LE-10872', 'Caderno A5 (14,8 x 21,0 cm)'),
      ('SOMARCAS', 'LE-10873', 'Caderno A5 (14,8 x 21,0 cm)'),
      ('SOMARCAS', 'LE-10874', 'Caderno A5 (14,8 x 21,0 cm)'),
      ('SOMARCAS', 'LE-10875', 'Caderno A5 (14,8 x 21,0 cm)'),
      ('SOMARCAS', 'LE-31960', 'Caderneta A6 (10,5 x 14,8 cm)'),
      ('SOMARCAS', 'LE-31961', 'Caderneta A6 (10,5 x 14,8 cm)'),
      ('SOMARCAS', 'LE-31963', 'Caderneta A6 (10,5 x 14,8 cm)'),
      ('SOMARCAS', 'LE-31964', 'Caderneta A6 (10,5 x 14,8 cm)'),
      ('SOMARCAS', 'LE-31965', 'Caderneta A6 (10,5 x 14,8 cm)'),
      ('SOMARCAS', 'LE-31966', 'Caderneta A6 (10,5 x 14,8 cm)'),
      ('ASIA', 'KV0200P', 'Kit Vinho | 04 Peças'),
      ('ASIA', 'PL05P', 'Placas | Personalização'),
      ('ASIA', 'PL08', 'Placas | Personalização'),
      ('ASIA', 'PL09P', 'Placas | Personalização'),
      ('XBZ', '09504', 'Ventiladores | Climatizadores'),
      ('XBZ', '19291', 'Suporte | Celular'),
      ('XBZ', '19398', 'Utilidades | Domésticas'),
      ('XBZ', 'P@09373', 'Ampulhetas')
    ) AS v(forn, sku, cat)
  LOOP
    SELECT p.id INTO STRICT v_prod FROM public.products p JOIN public.suppliers s ON s.id = p.supplier_id
     WHERE s.code = r.forn AND p.sku = r.sku AND NOT p.is_deleted;
    SELECT c.id INTO STRICT v_cat FROM public.categories c WHERE c.name = r.cat AND c.deleted_at IS NULL;
    UPDATE public.product_category_assignments SET is_primary = false WHERE product_id = v_prod AND category_id = v_cat;
    IF r.forn = 'SOMARCAS' THEN
      INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order, created_at)
      VALUES (v_prod, v_can, true, 0, now())
      ON CONFLICT (product_id, category_id) DO UPDATE SET is_primary = true;
      UPDATE public.products SET category_id = v_pap, updated_at = now() WHERE id = v_prod;
    ELSE
      UPDATE public.products SET category_id = v_out, updated_at = now() WHERE id = v_prod;
      UPDATE public.product_category_assignments SET is_primary = false WHERE product_id = v_prod;
    END IF;
  END LOOP;

  INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order, created_at)
  SELECT DISTINCT ON (a.product_id) (a.linha->>'product_id')::uuid, (a.linha->>'category_id')::uuid, false,
         COALESCE((a.linha->>'display_order')::int, 0), COALESCE((a.linha->>'created_at')::timestamptz, now())
    FROM public.product_data_archive a
    JOIN public.categories c ON c.id = (a.linha->>'category_id')::uuid
    JOIN public.products p ON p.id = a.product_id
    JOIN public.suppliers s ON s.id = p.supplier_id
   WHERE a.tabela = 'public.product_category_assignments' AND c.name = 'Copos | Alumínio | Caldereta'
     AND s.code = 'XBZ' AND p.sku IN ('09073A', '14508B', '19365', 'E@19297')
   ORDER BY a.product_id, a.id DESC
  ON CONFLICT (product_id, category_id) DO NOTHING;
END
$rb$;
