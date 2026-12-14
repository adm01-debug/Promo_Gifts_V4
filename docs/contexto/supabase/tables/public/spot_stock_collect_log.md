# public.spot_stock_collect_log

> Trilha de auditoria da coleta horaria de estoque SPOT via pg_net. Uma linha por fase (auth, stocks, harvest).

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
| 1 | `id` | `bigint` | não | `nextval('spot_stock_collect_log_id_seq'::regclass)` |  |  |
| 2 | `started_at` | `timestamp with time zone` | não | `now()` |  |  |
| 3 | `finished_at` | `timestamp with time zone` | sim |  |  |  |
| 4 | `phase` | `text` | não |  |  |  |
| 5 | `status` | `text` | não |  |  |  |
| 6 | `http_status` | `integer` | sim |  |  |  |
| 7 | `net_request_id` | `bigint` | sim |  |  |  |
| 8 | `items_count` | `integer` | sim |  |  |  |
| 9 | `bytes_received` | `integer` | sim |  |  |  |
| 10 | `import_result` | `jsonb` | sim |  |  |  |
| 11 | `error_message` | `text` | sim |  |  |  |
| 12 | `bronze_written` | `integer` | sim |  |  | Linhas de supplier_products_raw gravadas via upsert_supplier_stock_raw nesta resposta (mesmo que o import falhe depois). |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| spot_stock_collect_log_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_spot_stock_collect_log_started | btree | started_at | não | sim |  | `CREATE INDEX idx_spot_stock_collect_log_started ON public.spot_stock_collect_log USING btree (started_at DESC)` |
| spot_stock_collect_log_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX spot_stock_collect_log_pkey ON public.spot_stock_collect_log USING btree (id)` |


## Policies (RLS)

### `spot_stock_collect_log_auth_read`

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
