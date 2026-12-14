# public._bkp_vss_stock_synced_at_20261213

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
| 1 | `vss_id` | `uuid` | não |  |  |  |
| 2 | `stock_synced_at_antes` | `timestamp with time zone` | sim |  |  |  |
| 3 | `stock_synced_at_novo` | `timestamp with time zone` | não |  |  |  |
| 4 | `saved_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| _bkp_vss_stock_synced_at_20261213_pkey | PRIMARY KEY | `PRIMARY KEY (vss_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _bkp_vss_stock_synced_at_20261213_pkey | btree | vss_id | sim | sim |  | `CREATE UNIQUE INDEX _bkp_vss_stock_synced_at_20261213_pkey ON public._bkp_vss_stock_synced_at_20261213 USING btree (vss_id)` |


## Policies (RLS)

### `_bkp_vss_stock_synced_at_20261213_service_select`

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
