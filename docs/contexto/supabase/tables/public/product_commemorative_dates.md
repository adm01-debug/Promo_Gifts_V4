# public.product_commemorative_dates

> Vincula produtos às datas comemorativas. Pode ser herdado da categoria ou manual.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 5 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |
| usada por views | public.v_commemorative_dates_calendar, public.v_super_filtro_options, public.vw_product_commemorative_dates, public.vw_products_by_date, public.vw_super_filtro_health |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `product_id` | `uuid` | não |  |  |  |
| 3 | `commemorative_date_id` | `uuid` | não |  |  |  |
| 4 | `source` | `character varying(20)` | sim | `'category'::character varying` |  | Origem do vínculo: category (herdado via trigger) ou manual (adicionado individualmente). |
| 5 | `category_id` | `uuid` | sim |  |  |  |
| 6 | `is_featured` | `boolean` | sim | `false` |  | Se TRUE, produto é destacado nas campanhas desta data. |
| 7 | `relevance_score` | `integer` | sim | `5` |  |  |
| 8 | `display_order` | `integer` | sim | `0` |  |  |
| 9 | `custom_message` | `text` | sim |  |  |  |
| 10 | `is_active` | `boolean` | não | `true` |  |  |
| 11 | `created_at` | `timestamp with time zone` | sim | `now()` |  |  |
| 12 | `updated_at` | `timestamp with time zone` | sim | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_commemorative_dates_category_id_fkey | FOREIGN KEY | `FOREIGN KEY (category_id) REFERENCES categories(id)` | NO ACTION | NO ACTION | sim |
| product_commemorative_dates_commemorative_date_id_fkey | FOREIGN KEY | `FOREIGN KEY (commemorative_date_id) REFERENCES commemorative_dates(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| product_commemorative_dates_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| product_commemorative_dates_product_id_fkey | FOREIGN KEY | `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| uq_product_commemorative_date | UNIQUE | `UNIQUE (product_id, commemorative_date_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_fk_product_commemorative_dates_category_id | btree | category_id | não | sim |  | `CREATE INDEX idx_fk_product_commemorative_dates_category_id ON public.product_commemorative_dates USING btree (category_id)` |
| idx_pcd_product_id_active | btree | product_id | não | sim | `(is_active = true)` | `CREATE INDEX idx_pcd_product_id_active ON public.product_commemorative_dates USING btree (product_id) WHERE (is_active = true)` |
| idx_product_commemorative_dates_commemorative_date_id | btree | commemorative_date_id | não | sim |  | `CREATE INDEX idx_product_commemorative_dates_commemorative_date_id ON public.product_commemorative_dates USING btree (commemorative_date_id)` |
| product_commemorative_dates_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX product_commemorative_dates_pkey ON public.product_commemorative_dates USING btree (id)` |
| uq_product_commemorative_date | btree | product_id, commemorative_date_id | sim | sim |  | `CREATE UNIQUE INDEX uq_product_commemorative_date ON public.product_commemorative_dates USING btree (product_id, commemorative_date_id)` |


## Policies (RLS)

### `pcd_oa_del`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM products p   WHERE ((p.id = product_commemorative_dates.product_id) AND (p.organization_id IN ( SELECT uo.organization_id            FROM user_organizations uo           WHERE ((uo.user_id = ( SELECT auth.uid() AS uid)) AND (uo.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))))))` |
| WITH CHECK |  |

### `pcd_oa_ins`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(EXISTS ( SELECT 1    FROM products p   WHERE ((p.id = product_commemorative_dates.product_id) AND (p.organization_id IN ( SELECT uo.organization_id            FROM user_organizations uo           WHERE ((uo.user_id = ( SELECT auth.uid() AS uid)) AND (uo.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))))))` |

### `pcd_oa_read_all`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((is_active = true) OR (EXISTS ( SELECT 1    FROM products p   WHERE ((p.id = product_commemorative_dates.product_id) AND (p.organization_id IN ( SELECT uo.organization_id            FROM user_organizations uo           WHERE ((uo.user_id = ( SELECT auth.uid() AS uid)) AND (uo.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))))))` |
| WITH CHECK |  |

### `pcd_oa_upd`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM products p   WHERE ((p.id = product_commemorative_dates.product_id) AND (p.organization_id IN ( SELECT uo.organization_id            FROM user_organizations uo           WHERE ((uo.user_id = ( SELECT auth.uid() AS uid)) AND (uo.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))))))` |
| WITH CHECK | `(EXISTS ( SELECT 1    FROM products p   WHERE ((p.id = product_commemorative_dates.product_id) AND (p.organization_id IN ( SELECT uo.organization_id            FROM user_organizations uo           WHERE ((uo.user_id = ( SELECT auth.uid() AS uid)) AND (uo.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))))))` |

### `pcd_read_public`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | anon |
| USING | `(is_active = true)` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_arquivo_product_commemorative_dates | AFTER | DELETE | ROW | enabled | public.fn_archive_deleted_product_row |
| trg_prod_comm_updated | BEFORE | UPDATE | ROW | enabled | public.fn_update_prod_comm_timestamp |


## Grants

| role | privilégios |
|---|---|
| anon | SELECT |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
