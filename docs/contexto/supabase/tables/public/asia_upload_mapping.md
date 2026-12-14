# public.asia_upload_mapping

> MANTIDO (catalogado 2026-12-09): Rastreia cada requisição pg_net enviada ao Cloudflare Images para a fila de imagens da Asia (request_id, queue_id, status pending, done ou stale). Liga a resposta HTTP assíncrona ao item da | Uso: Interna e ativa, chamada pelo cron asia-image-uploader via fn_asia_run_image_cycle. fn_asia_dispatch_queue_batch faz INSERT (baseline:14140),… || Anterior: Rastreia requisições pg_net para upload de imagens Asia Import ao Cloudflare Images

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
| 1 | `id` | `bigint` | não | `nextval('asia_upload_mapping_id_seq'::regclass)` |  |  |
| 2 | `request_id` | `bigint` | não |  |  |  |
| 3 | `queue_id` | `uuid` | sim |  |  |  |
| 4 | `cf_custom_id` | `text` | não |  |  |  |
| 5 | `source_url` | `text` | não |  |  |  |
| 6 | `status` | `text` | não | `'pending'::text` |  |  |
| 7 | `harvested_at` | `timestamp with time zone` | sim |  |  |  |
| 8 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| asia_upload_mapping_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| asia_upload_mapping_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX asia_upload_mapping_pkey ON public.asia_upload_mapping USING btree (id)` |
| idx_asia_upload_mapping_request_id | btree | request_id | não | sim |  | `CREATE INDEX idx_asia_upload_mapping_request_id ON public.asia_upload_mapping USING btree (request_id)` |
| idx_asia_upload_mapping_status | btree | status | não | sim |  | `CREATE INDEX idx_asia_upload_mapping_status ON public.asia_upload_mapping USING btree (status)` |


## Policies (RLS)

### `rls_infra_deny_public`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | anon, authenticated |
| USING | `false` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
