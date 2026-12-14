# public.spot_catalog_collect_log

> Trilha de auditoria do ciclo diario de catalogo SPOT (OptionalsComplete) via pg_net. Uma linha por fase.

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
| 1 | `id` | `bigint` | não | `nextval('spot_catalog_collect_log_id_seq'::regclass)` |  |  |
| 2 | `run_id` | `uuid` | sim |  |  |  |
| 3 | `started_at` | `timestamp with time zone` | não | `now()` |  |  |
| 4 | `finished_at` | `timestamp with time zone` | sim |  |  |  |
| 5 | `phase` | `text` | não |  |  |  |
| 6 | `status` | `text` | não |  |  |  |
| 7 | `http_status` | `integer` | sim |  |  |  |
| 8 | `net_request_id` | `bigint` | sim |  |  |  |
| 9 | `items_count` | `integer` | sim |  |  |  |
| 10 | `bytes_received` | `integer` | sim |  |  |  |
| 11 | `result` | `jsonb` | sim |  |  |  |
| 12 | `error_message` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| spot_catalog_collect_log_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_spot_catalog_collect_log_phase | btree | phase, status, started_at | não | sim |  | `CREATE INDEX idx_spot_catalog_collect_log_phase ON public.spot_catalog_collect_log USING btree (phase, status, started_at DESC)` |
| idx_spot_catalog_collect_log_started | btree | started_at | não | sim |  | `CREATE INDEX idx_spot_catalog_collect_log_started ON public.spot_catalog_collect_log USING btree (started_at DESC)` |
| spot_catalog_collect_log_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX spot_catalog_collect_log_pkey ON public.spot_catalog_collect_log USING btree (id)` |


## Policies (RLS)

### `spot_catalog_collect_log_auth_read`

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
