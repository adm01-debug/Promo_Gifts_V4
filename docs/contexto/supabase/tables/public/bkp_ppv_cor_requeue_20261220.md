# public._bkp_ppv_cor_requeue_20261220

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
| 1 | `ppv_id` | `uuid` | não |  |  |  |
| 2 | `raw_id` | `uuid` | não |  |  |  |
| 3 | `supplier_id` | `uuid` | não |  |  |  |
| 4 | `variant_reference` | `text` | não |  |  |  |
| 5 | `snapshot` | `jsonb` | não |  |  |  |
| 6 | `saved_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| _bkp_ppv_cor_requeue_20261220_pkey | PRIMARY KEY | `PRIMARY KEY (ppv_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _bkp_ppv_cor_requeue_20261220_pkey | btree | ppv_id | sim | sim |  | `CREATE UNIQUE INDEX _bkp_ppv_cor_requeue_20261220_pkey ON public._bkp_ppv_cor_requeue_20261220 USING btree (ppv_id)` |


## Policies (RLS)

### `_bkp_ppv_cor_requeue_20261220_service_select`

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
