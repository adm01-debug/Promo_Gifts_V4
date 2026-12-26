# public.order_items

> Linhas de produtos de um pedido. product_id é opcional e os campos de nome/SKU/descrição/imagem preservam um snapshot da linha; quote_item_id pode apontar logicamente para a linha de orçamento de origem. Valores de linha não substituem frete/impostos do cabeçalho.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 8 |
| realtime (publication) | sim |
| replica identity | full |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `order_id` | `uuid` | sim |  |  |  |
| 3 | `product_id` | `uuid` | sim |  |  | Vínculo opcional com public.products.id (FK existente). Pode ser NULL; os campos product_name, product_sku, product_description e product_image_url preservam o snapshot do item no pedido. |
| 4 | `quantity` | `integer` | não | `1` |  |  |
| 5 | `unit_price` | `numeric(10,2)` | não |  |  | Preço unitário comercial do produto no pedido, em BRL (reais com centavos), sem frete e sem impostos. |
| 6 | `subtotal` | `numeric(10,2)` | não |  |  | Valor da linha do pedido em BRL (reais com centavos), conforme cálculo da aplicação. Frete e impostos do cabeçalho permanecem separados. |
| 7 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `quote_item_id` | `uuid` | sim |  |  | Referência opcional ao item de orçamento que originou esta linha. A coluna não possui FK declarada no schema; tratá-la como referência lógica, não como integridade referencial garantida. |
| 9 | `product_sku` | `text` | sim |  |  |  |
| 10 | `product_name` | `text` | sim |  |  |  |
| 11 | `product_description` | `text` | sim |  |  |  |
| 12 | `product_image_url` | `text` | sim |  |  |  |
| 13 | `personalization_config` | `jsonb` | sim |  |  |  |
| 14 | `personalization_cost` | `numeric(10,2)` | sim | `0` |  | Valor monetário da personalização associada à linha do pedido, em BRL (reais com centavos). Não confundir com frete ou impostos. |
| 15 | `discount_amount` | `numeric(10,2)` | sim | `0` |  | Valor do desconto aplicado especificamente a esta linha do pedido, em BRL (reais com centavos); distinto de orders.discount_amount. |
| 16 | `production_status` | `text` | sim | `'pending'::text` |  |  |
| 17 | `production_notes` | `text` | sim |  |  |  |
| 18 | `updated_at` | `timestamp with time zone` | sim | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| order_items_order_id_fkey | FOREIGN KEY | `FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| order_items_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| order_items_product_id_fkey | FOREIGN KEY | `FOREIGN KEY (product_id) REFERENCES products(id)` | NO ACTION | NO ACTION | sim |
| order_items_qty_pos | CHECK | `CHECK (quantity > 0)` |  |  | sim |
| order_items_subtotal_match | CHECK | `CHECK (subtotal = round(quantity::numeric * unit_price + COALESCE(personalization_cost, 0::numeric) - COALESCE(discount_amount, 0::numeric), 2))` |  |  | sim |
| order_items_unit_price_nonneg | CHECK | `CHECK (unit_price >= 0::numeric)` |  |  | sim |
| order_items_valid_production_status | CHECK | `CHECK (production_status = ANY (ARRAY['pending'::text, 'in_production'::text, 'completed'::text, 'quality_check'::text, 'approved'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_order_items_order_id | btree | order_id | não | sim |  | `CREATE INDEX idx_order_items_order_id ON public.order_items USING btree (order_id)` |
| idx_order_items_product | btree | product_id | não | sim |  | `CREATE INDEX idx_order_items_product ON public.order_items USING btree (product_id)` |
| order_items_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX order_items_pkey ON public.order_items USING btree (id)` |


## Policies (RLS)

### `order_items_delete`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND is_org_owner_or_admin(o.organization_id))))` |
| WITH CHECK |  |

### `order_items_delete_v7`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (o.organization_id IN ( SELECT get_user_org_ids.organization_id            FROM get_user_org_ids(( SELECT auth.uid() AS uid)) get_user_org_ids(organization_id))) OR is_admin_strict(( SELECT auth.uid() AS uid))))))` |
| WITH CHECK |  |

### `order_items_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(( SELECT can_view_all_sales() AS can_view_all_sales) OR (EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))))))))` |

### `order_items_insert_v7`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (o.created_by = ( SELECT auth.uid() AS uid)) OR (o.organization_id IN ( SELECT get_user_org_ids.organization_id            FROM get_user_org_ids(( SELECT auth.uid() AS uid)) get_user_org_ids(organization_id)))))))` |

### `order_items_select`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(( SELECT can_view_all_sales() AS can_view_all_sales) OR (EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))))))))` |
| WITH CHECK |  |

### `order_items_select_v7`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (o.client_id = ( SELECT auth.uid() AS uid)) OR (o.created_by = ( SELECT auth.uid() AS uid)) OR (o.organization_id IN ( SELECT get_user_org_ids.organization_id            FROM get_user_org_ids(( SELECT auth.uid() AS uid)) get_user_org_ids(organization_id))) OR can_view_all_sales()))))` |
| WITH CHECK |  |

### `order_items_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(( SELECT can_view_all_sales() AS can_view_all_sales) OR (EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))))))))` |
| WITH CHECK | `(( SELECT can_view_all_sales() AS can_view_all_sales) OR (EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))))))))` |

### `order_items_update_v7`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (o.organization_id IN ( SELECT get_user_org_ids.organization_id            FROM get_user_org_ids(( SELECT auth.uid() AS uid)) get_user_org_ids(organization_id))) OR is_admin_strict(( SELECT auth.uid() AS uid))))))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| order_items_recalc_total | AFTER | INSERT OR DELETE OR UPDATE | ROW | enabled | public.recalc_order_total |
| set_updated_at_trigger | BEFORE | UPDATE | ROW | enabled | public.set_updated_at |
| trg_order_items_calc_subtotal | BEFORE | INSERT OR UPDATE | ROW | enabled | public.fn_order_items_calc_subtotal |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
