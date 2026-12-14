# public.spot_catalog_absent_log

> Historico append-only de produto SPOT desativado (ou reativado) por ausencia/presenca no feed OptionalsComplete.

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
| 1 | `id` | `bigint` | não | `nextval('spot_catalog_absent_log_id_seq'::regclass)` |  |  |
| 2 | `run_id` | `uuid` | não |  |  |  |
| 3 | `supplier_reference` | `text` | não |  |  |  |
| 4 | `action` | `text` | não |  |  |  |
| 5 | `detected_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| spot_catalog_absent_log_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_spot_catalog_absent_log_ref | btree | supplier_reference, detected_at | não | sim |  | `CREATE INDEX idx_spot_catalog_absent_log_ref ON public.spot_catalog_absent_log USING btree (supplier_reference, detected_at DESC)` |
| spot_catalog_absent_log_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX spot_catalog_absent_log_pkey ON public.spot_catalog_absent_log USING btree (id)` |


## Policies (RLS)

### `spot_catalog_absent_log_auth_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `true` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
