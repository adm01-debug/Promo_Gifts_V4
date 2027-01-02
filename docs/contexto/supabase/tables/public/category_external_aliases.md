# public.category_external_aliases

> Mapeia chave de categoria de sistema externo (ex.: nome vindo do n8n) para categories.id. Substitui o lookup por categories.bitrix_id no product-webhook.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `source` | `text` | não |  |  | Origem da chave externa, ex.: bitrix_category, n8n, erp_interno. |
| 3 | `external_key` | `text` | não |  |  | Chave como chega no payload (nome da categoria, código ou id numérico em texto). |
| 4 | `category_id` | `uuid` | não |  |  |  |
| 5 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 7 | `deleted_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| category_external_aliases_category_id_fkey | FOREIGN KEY | `FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| category_external_aliases_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| category_external_aliases_unique | UNIQUE | `UNIQUE (source, external_key)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| category_external_aliases_category_id_idx | btree | category_id | não | sim |  | `CREATE INDEX category_external_aliases_category_id_idx ON public.category_external_aliases USING btree (category_id)` |
| category_external_aliases_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX category_external_aliases_pkey ON public.category_external_aliases USING btree (id)` |
| category_external_aliases_unique | btree | source, external_key | sim | sim |  | `CREATE UNIQUE INDEX category_external_aliases_unique ON public.category_external_aliases USING btree (source, external_key)` |


## Policies (RLS)

### `category_external_aliases_admin_write`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` |
| WITH CHECK | `has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` |

### `category_external_aliases_select_authenticated`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `true` |
| WITH CHECK |  |

### `category_external_aliases_write_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| category_external_aliases_set_updated_at | BEFORE | UPDATE | ROW | enabled | public.set_category_external_aliases_updated_at |


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
