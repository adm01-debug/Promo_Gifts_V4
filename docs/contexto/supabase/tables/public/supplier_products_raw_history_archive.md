# public.supplier_products_raw_history_archive

> Arquivo do histórico do Bronze (supplier_products_raw_history). Recebe as versões com mais de 90 dias movidas por fn_purge_spr_history. Nada se apaga (regra do dono, 08/12/2026). Leitura só para admin.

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
| 2 | `raw_id` | `uuid` | sim |  |  |  |
| 3 | `supplier_id` | `uuid` | sim |  |  |  |
| 4 | `supplier_reference` | `character varying` | sim |  |  |  |
| 5 | `content_hash` | `text` | sim |  |  |  |
| 6 | `raw_data` | `jsonb` | sim |  |  |  |
| 7 | `captured_at` | `timestamp with time zone` | não |  |  |  |
| 8 | `archived_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| supplier_products_raw_history_archive_pkey | PRIMARY KEY | `PRIMARY KEY (id, captured_at)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| supplier_products_raw_history_archive_pkey | btree | id, captured_at | sim | sim |  | `CREATE UNIQUE INDEX supplier_products_raw_history_archive_pkey ON public.supplier_products_raw_history_archive USING btree (id, captured_at)` |


## Policies (RLS)

### `hist_archive_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
