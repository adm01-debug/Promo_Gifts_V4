# public._bkp_spr_cor_requeue_20261220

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
| 1 | `id` | `uuid` | não |  |  |  |
| 2 | `supplier_id` | `uuid` | não |  |  |  |
| 3 | `supplier_reference` | `text` | não |  |  |  |
| 4 | `status` | `supplier_raw_status` | não |  |  |  |
| 5 | `attempts` | `integer` | não |  |  |  |
| 6 | `process_errors` | `jsonb` | sim |  |  |  |
| 7 | `last_error` | `jsonb` | sim |  |  |  |
| 8 | `processed_at` | `timestamp with time zone` | sim |  |  |  |
| 9 | `product_id` | `uuid` | sim |  |  |  |
| 10 | `saved_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| _bkp_spr_cor_requeue_20261220_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _bkp_spr_cor_requeue_20261220_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX _bkp_spr_cor_requeue_20261220_pkey ON public._bkp_spr_cor_requeue_20261220 USING btree (id)` |


## Policies (RLS)

### `_bkp_spr_cor_requeue_20261220_service_select`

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
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
