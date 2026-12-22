# public.crm_deal_items

> Itens do negócio do CRM interno, espelhados de public.quote_items a cada envio.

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
| 2 | `deal_id` | `uuid` | não |  |  |  |
| 3 | `quote_item_id` | `uuid` | sim |  |  |  |
| 4 | `product_id` | `uuid` | sim |  |  |  |
| 5 | `product_sku` | `text` | sim |  |  |  |
| 6 | `product_name` | `text` | não |  |  |  |
| 7 | `color_name` | `text` | sim |  |  |  |
| 8 | `quantity` | `integer` | não | `1` |  |  |
| 9 | `unit_price` | `numeric(14,2)` | não | `0` |  |  |
| 10 | `subtotal` | `numeric(14,2)` | não | `0` |  |  |
| 11 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| crm_deal_items_deal_id_fkey | FOREIGN KEY | `FOREIGN KEY (deal_id) REFERENCES crm_deals(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| crm_deal_items_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| crm_deal_items_quantity_check | CHECK | `CHECK (quantity > 0)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| crm_deal_items_deal_id_idx | btree | deal_id | não | sim |  | `CREATE INDEX crm_deal_items_deal_id_idx ON public.crm_deal_items USING btree (deal_id)` |
| crm_deal_items_deal_quote_item_key | btree | deal_id, quote_item_id | sim | sim |  | `CREATE UNIQUE INDEX crm_deal_items_deal_quote_item_key ON public.crm_deal_items USING btree (deal_id, quote_item_id)` |
| crm_deal_items_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX crm_deal_items_pkey ON public.crm_deal_items USING btree (id)` |


## Policies (RLS)

### `crm_deal_items_select_from_deal`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM crm_deals d   WHERE (d.id = crm_deal_items.deal_id)))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
