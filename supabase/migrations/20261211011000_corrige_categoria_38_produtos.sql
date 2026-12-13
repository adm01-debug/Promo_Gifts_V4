-- Migration: 20261211011000_corrige_categoria_38_produtos
-- Rollback: supabase/rollbacks/20261211011000_rollback.sql
--
-- Corrige a categoria de 38 produtos ativos que as invariantes 8.2 a 8.5 da esteira apontaram na produção
-- (leitura somente leitura em 13/12/2026). Decisão de cadastro delegada pelo dono em 13/12.
--   8.2  26 da Só Marcas com a principal da PCA diferente de products.category_id:
--        - CE-9600x (12): canetas de alumínio reciclado -> Canetas | Alumínio Reciclado;
--        - LE-1037x e LE-1087x (8): cadernos 14,1 x 21 cm, que estavam com "Canetas" como principal -> Caderno A5;
--        - LE-3196x (6): cadernetas 9,5 x 15,5 cm, com "Canetas" como principal -> Caderneta A6.
--   8.3/8.5  8 sem principal e em "Outros": Kit vinho de 4 peças, 3 placas de metal, mini ventilador,
--            suporte de celular, fita métrica corporal e ampulheta, cada um na subcategoria final ativa.
--   8.4  4 da XBZ ligados à categoria desativada "Copos | Alumínio | Caldereta" (vínculo secundário):
--        o vínculo sai da PCA, mas o gatilho trg_arquivo_product_category_assignments copia a linha
--        inteira para product_data_archive antes (nada se perde; o rollback devolve dali).
-- Mesmo efeito de fn_definir_categoria_produto (tela /admin/categoria-a-revisar), sem o teste de admin,
-- porque migration roda como postgres. Nenhum produto é desativado e nenhum vínculo secundário ativo sai.
-- Falha inteira (RAISE) se algum SKU, categoria ou contagem não bater.

DO $mig$
DECLARE
  r record;
  v_prod uuid;
  v_cat uuid;
  v_n int := 0;
  v_del int;
  v_resto int;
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
    SELECT p.id INTO STRICT v_prod
      FROM public.products p JOIN public.suppliers s ON s.id = p.supplier_id
     WHERE s.code = r.forn AND p.sku = r.sku AND NOT p.is_deleted;
    SELECT c.id INTO STRICT v_cat
      FROM public.categories c
     WHERE c.name = r.cat AND c.is_active AND c.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.categories k WHERE k.parent_id = c.id AND k.is_active);

    UPDATE public.products SET category_id = v_cat, updated_at = now() WHERE id = v_prod;
    UPDATE public.product_category_assignments SET is_primary = false
     WHERE product_id = v_prod AND is_primary AND category_id <> v_cat;
    INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order, created_at)
    VALUES (v_prod, v_cat, true, 0, now())
    ON CONFLICT (product_id, category_id) DO UPDATE SET is_primary = true;
    v_n := v_n + 1;
  END LOOP;
  IF v_n <> 34 THEN RAISE EXCEPTION 'esperava 34 produtos recategorizados, foram %', v_n; END IF;

  DELETE FROM public.product_category_assignments x
   USING public.products p, public.suppliers s, public.categories c
   WHERE x.product_id = p.id AND s.id = p.supplier_id AND c.id = x.category_id
     AND s.code = 'XBZ' AND p.sku IN ('09073A', '14508B', '19365', 'E@19297')
     AND NOT x.is_primary AND (NOT c.is_active OR c.deleted_at IS NOT NULL);
  GET DIAGNOSTICS v_del = ROW_COUNT;
  IF v_del <> 4 THEN RAISE EXCEPTION 'esperava 4 vínculos com categoria desativada, foram %', v_del; END IF;

  -- Confere o resultado nos 38: principal única = category_id, categoria ativa, nenhum vínculo inativo.
  SELECT count(*) INTO v_resto
    FROM public.products p JOIN public.suppliers s ON s.id = p.supplier_id
   WHERE (s.code, p.sku) IN (SELECT forn, sku FROM (VALUES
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
      UNION ALL SELECT 'XBZ', unnest(ARRAY['09073A', '14508B', '19365', 'E@19297']))
     AND ( (SELECT count(*) FROM public.product_category_assignments x WHERE x.product_id = p.id AND x.is_primary) <> 1
        OR NOT EXISTS (SELECT 1 FROM public.product_category_assignments x WHERE x.product_id = p.id AND x.is_primary AND x.category_id = p.category_id)
        OR EXISTS (SELECT 1 FROM public.product_category_assignments x JOIN public.categories c ON c.id = x.category_id
                    WHERE x.product_id = p.id AND (NOT c.is_active OR c.deleted_at IS NOT NULL)));
  IF v_resto <> 0 THEN RAISE EXCEPTION '% produto(s) ainda com categoria inconsistente', v_resto; END IF;
  RAISE NOTICE 'categoria corrigida: % produtos recategorizados, % vínculos inativos arquivados', v_n, v_del;
END
$mig$;
