# public.stock_snapshots_archive

> Arquivo do histórico de estoque e custo (stock_snapshots). Recebe as linhas com mais de 60 dias movidas por fn_purge_old_stock_snapshots (cron 272). Nada se apaga (regra do dono, 08/12/2026). Leitura só para admin e service_role.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 2 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `bigint` | não |  |  |  |
| 2 | `variant_supplier_source_id` | `uuid` | não |  |  |  |
| 3 | `supplier_id` | `uuid` | não |  |  |  |
| 4 | `supplier_branch_id` | `uuid` | sim |  |  |  |
| 5 | `variant_id` | `uuid` | não |  |  |  |
| 6 | `product_id` | `uuid` | não |  |  |  |
| 7 | `stock_main_old` | `integer` | sim |  |  |  |
| 8 | `stock_main_new` | `integer` | sim |  |  |  |
| 9 | `stock_main_delta` | `integer` | sim |  |  |  |
| 10 | `stock_other_old` | `integer` | sim |  |  |  |
| 11 | `stock_other_new` | `integer` | sim |  |  |  |
| 12 | `stock_other_delta` | `integer` | sim |  |  |  |
| 13 | `stock_total_old` | `integer` | sim |  |  |  |
| 14 | `stock_total_new` | `integer` | sim |  |  |  |
| 15 | `cost_price_old` | `numeric(12,4)` | sim |  |  |  |
| 16 | `cost_price_new` | `numeric(12,4)` | sim |  |  |  |
| 17 | `cost_price_delta` | `numeric(12,4)` | sim |  |  |  |
| 18 | `change_type` | `character varying(20)` | não |  |  |  |
| 19 | `captured_at` | `timestamp with time zone` | não |  |  |  |
| 20 | `sync_source` | `character varying(50)` | sim |  |  |  |
| 21 | `archived_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| stock_snapshots_archive_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_stock_snapshots_archive_variant_captured | btree | variant_id, captured_at | não | sim |  | `CREATE INDEX idx_stock_snapshots_archive_variant_captured ON public.stock_snapshots_archive USING btree (variant_id, captured_at)` |
| stock_snapshots_archive_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX stock_snapshots_archive_pkey ON public.stock_snapshots_archive USING btree (id)` |


## Policies (RLS)

### `stock_snapshots_archive_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |

### `stock_snapshots_archive_select_service`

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
| authenticated | SELECT |
| service_role | SELECT |
