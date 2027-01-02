-- E193 - semente ficticia do laboratorio local (Copilot_MockLab + banco descartavel).
-- Nao roda em producao: os dados sao inventados (org/fornecedor/categoria fixos do
-- seed do banco descartavel) e servem de insumo para as suites e2e de navegador.
-- Uso: psql "$MOCK_DB_URL" -v ON_ERROR_STOP=1 -f scripts/e2e-lab-seed.sql
begin;

insert into public.categories (id, name, slug, organization_id, is_active, created_at, updated_at)
values ('44444444-4444-4444-4444-444444444444', 'Embalagens Ficticias', 'embalagens-ficticias-e193',
        '22222222-2222-2222-2222-222222222222', true, now(), now())
on conflict (id) do nothing;

insert into public.products
  (name, sku, sku_promo, sale_price, product_type, is_active, supplier_id, organization_id, category_id,
   width_cm, height_cm, length_cm, weight_g, materials, stock_quantity, primary_image_url, images,
   packing_classification, packaging_finish, internal_length_cm, internal_width_cm, internal_height_cm,
   created_at, updated_at)
values
  ('Caneca Ficticia E193', 'SKU-E193-001', 'SKU-E193-001', 7.50, 'product', true,
   '33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 8, 10, 15, 250, '["ceramica"]', 100,
   'http://127.0.0.1:8199/e2e-fixture-SKU-E193-001.svg', '["http://127.0.0.1:8199/e2e-fixture-SKU-E193-001.svg"]',
   null, null, null, null, null, now(), now()),
  ('Caneca Ficticia E193 Azul', 'E193-ITM-002', 'E193-ITM-002', 9.90, 'product', true,
   '33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 10, 12, 18, 250, '["ceramica"]', 100,
   'http://127.0.0.1:8199/e2e-fixture-E193-ITM-002.svg', '["http://127.0.0.1:8199/e2e-fixture-E193-ITM-002.svg"]',
   null, null, null, null, null, now(), now()),
  ('Caixa Ficticia E193 Media', 'E193-BOX-M', 'E193-BOX-M', 12.50, 'packaging', true,
   '33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222',
   '44444444-4444-4444-4444-444444444444', 16, 20, 28, 320, '["papelao"]', 100,
   'http://127.0.0.1:8199/e2e-fixture-E193-BOX-M.svg', '["http://127.0.0.1:8199/e2e-fixture-E193-BOX-M.svg"]',
   'caixa', 'kraft', 20, 15, 30, now(), now()),
  ('Caixa Ficticia E193 Grande', 'E193-BOX-G', 'E193-BOX-G', 18.90, 'packaging', true,
   '33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222',
   '44444444-4444-4444-4444-444444444444', 20, 25, 35, 450, '["papelao"]', 100,
   'http://127.0.0.1:8199/e2e-fixture-E193-BOX-G.svg', '["http://127.0.0.1:8199/e2e-fixture-E193-BOX-G.svg"]',
   'caixa', 'kraft', 30, 20, 40, now(), now())
on conflict (sku) do update set
  name = excluded.name, sale_price = excluded.sale_price, product_type = excluded.product_type,
  is_active = true, category_id = excluded.category_id,
  width_cm = excluded.width_cm, height_cm = excluded.height_cm, length_cm = excluded.length_cm,
  weight_g = excluded.weight_g, materials = excluded.materials, stock_quantity = excluded.stock_quantity,
  primary_image_url = excluded.primary_image_url, images = excluded.images,
  packing_classification = excluded.packing_classification, packaging_finish = excluded.packaging_finish,
  internal_length_cm = excluded.internal_length_cm, internal_width_cm = excluded.internal_width_cm,
  internal_height_cm = excluded.internal_height_cm, updated_at = now();
commit;
select sku, product_type, is_active, width_cm, height_cm, length_cm, sale_price from public.products
where sku in ('SKU-E193-001','E193-ITM-002','E193-BOX-M','E193-BOX-G') order by sku;
