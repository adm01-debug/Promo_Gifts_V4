# public._bkp_pvp_vss_20261213

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 1 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `organization_id` | `uuid` | não |  |  |  |
| 3 | `variant_id` | `uuid` | não |  |  |  |
| 4 | `supplier_id` | `uuid` | não |  |  |  |
| 5 | `quantity` | `integer` | sim | `0` |  |  |
| 6 | `source` | `character varying(50)` | sim | `'manual'::character varying` |  |  |
| 7 | `last_synced_at` | `timestamp with time zone` | sim |  |  |  |
| 8 | `sync_status` | `character varying(50)` | sim | `'synced'::character varying` |  |  |
| 9 | `sync_error` | `text` | sim |  |  |  |
| 10 | `updated_at` | `timestamp with time zone` | sim | `now()` |  |  |
| 11 | `next_quantity_1` | `integer` | sim |  |  |  |
| 12 | `next_date_1` | `date` | sim |  |  |  |
| 13 | `next_quantity_2` | `integer` | sim |  |  |  |
| 14 | `next_date_2` | `date` | sim |  |  |  |
| 15 | `next_quantity_3` | `integer` | sim |  |  |  |
| 16 | `next_date_3` | `date` | sim |  |  |  |
| 17 | `supplier_sku` | `character varying(100)` | sim |  |  |  |
| 18 | `supplier_color_code` | `character varying(50)` | sim |  |  |  |
| 19 | `supplier_color_name` | `character varying(100)` | sim |  |  |  |
| 20 | `cost_price` | `numeric(10,4)` | sim |  |  |  |
| 21 | `list_price` | `numeric(10,4)` | sim |  |  |  |
| 22 | `cost_price_1` | `numeric(10,4)` | sim |  |  |  |
| 23 | `min_qty_1` | `integer` | sim |  |  |  |
| 24 | `cost_price_2` | `numeric(10,4)` | sim |  |  |  |
| 25 | `min_qty_2` | `integer` | sim |  |  |  |
| 26 | `cost_price_3` | `numeric(10,4)` | sim |  |  |  |
| 27 | `min_qty_3` | `integer` | sim |  |  |  |
| 28 | `cost_price_4` | `numeric(10,4)` | sim |  |  |  |
| 29 | `min_qty_4` | `integer` | sim |  |  |  |
| 30 | `cost_price_5` | `numeric(10,4)` | sim |  |  |  |
| 31 | `min_qty_5` | `integer` | sim |  |  |  |
| 32 | `lead_time_days` | `integer` | sim |  |  |  |
| 33 | `min_order_qty` | `integer` | sim | `1` |  |  |
| 34 | `pack_quantity` | `integer` | sim | `1` |  |  |
| 35 | `sale_multiplier` | `integer` | sim | `1` |  |  |
| 36 | `is_preferred` | `boolean` | sim | `false` |  |  |
| 37 | `priority` | `integer` | sim | `99` |  |  |
| 38 | `is_active` | `boolean` | sim | `true` |  |  |
| 39 | `supplier_images` | `jsonb` | sim | `'[]'::jsonb` |  |  |
| 40 | `supplier_videos` | `jsonb` | sim | `'[]'::jsonb` |  |  |
| 41 | `supplier_thumbnail` | `character varying(500)` | sim |  |  |  |
| 42 | `removed_from_api` | `boolean` | sim | `false` |  |  |
| 43 | `removed_at` | `timestamp with time zone` | sim |  |  |  |
| 44 | `raw_data` | `jsonb` | sim |  |  |  |
| 45 | `stock_main_warehouse` | `integer` | não | `0` |  |  |
| 46 | `stock_other_warehouses` | `integer` | não | `0` |  |  |
| 47 | `supplier_availability_status` | `character varying(20)` | sim |  |  |  |
| 48 | `supplier_ipi_rate` | `numeric(5,2)` | sim |  |  |  |
| 49 | `supplier_branch_id` | `uuid` | sim |  |  |  |
| 50 | `icms_rate` | `numeric(5,2)` | sim |  |  |  |
| 51 | `pis_rate` | `numeric(5,4)` | sim |  |  |  |
| 52 | `cofins_rate` | `numeric(5,4)` | sim |  |  |  |
| 53 | `cfop` | `character varying(4)` | sim |  |  |  |
| 54 | `csosn` | `character varying(4)` | sim |  |  |  |
| 55 | `cest` | `character varying(7)` | sim |  |  |  |
| 56 | `cst` | `character varying(3)` | sim |  |  |  |
| 57 | `operation_nature` | `character varying(100)` | sim |  |  |  |
| 58 | `price_updated_at` | `timestamp with time zone` | sim |  |  |  |
| 59 | `next_quantity_4` | `integer` | sim |  |  |  |
| 60 | `next_quantity_5` | `integer` | sim |  |  |  |
| 61 | `next_quantity_6` | `integer` | sim |  |  |  |
| 62 | `next_date_4` | `date` | sim |  |  |  |
| 63 | `next_date_5` | `date` | sim |  |  |  |
| 64 | `next_date_6` | `date` | sim |  |  |  |
| 65 | `your_price` | `numeric` | sim |  |  |  |
| 66 | `stock_synced_at` | `timestamp with time zone` | sim |  |  |  |
| 67 | `stock_reliability` | `text` | sim |  |  |  |
| 68 | `supplier_product_id` | `text` | sim |  |  |  |
| 69 | `bkp_op` | `text` | não |  |  |  |
| 70 | `bkp_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

_nenhum_


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _bkp_pvp_vss_20261213_id_uq | btree | id | sim | sim |  | `CREATE UNIQUE INDEX _bkp_pvp_vss_20261213_id_uq ON public._bkp_pvp_vss_20261213 USING btree (id)` |


## Policies (RLS)

### `_bkp_pvp_vss_20261213_service_select`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
