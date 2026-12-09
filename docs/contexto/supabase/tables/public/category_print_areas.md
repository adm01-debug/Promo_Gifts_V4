# public.category_print_areas

> Modelo de gravação da categoria (R9.1): locais e medida máxima padrão. Categoria-filha sem modelo usa o da mãe (R9.2).

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 4 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `category_id` | `uuid` | não |  |  |  |
| 3 | `location_code` | `text` | não |  |  |  |
| 4 | `location_name` | `text` | não |  |  |  |
| 5 | `location_order` | `integer` | não | `1` |  |  |
| 6 | `max_width` | `numeric(6,2)` | não |  |  |  |
| 7 | `max_height` | `numeric(6,2)` | não |  |  |  |
| 8 | `is_curved` | `boolean` | não | `false` |  |  |
| 9 | `shape` | `text` | não | `'rectangle'::text` |  |  |
| 10 | `ativo` | `boolean` | não | `true` |  |  |
| 11 | `notes` | `text` | sim |  |  |  |
| 12 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 13 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 14 | `deleted_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| category_print_areas_category_id_fkey | FOREIGN KEY | `FOREIGN KEY (category_id) REFERENCES categories(id)` | NO ACTION | NO ACTION | sim |
| category_print_areas_max_height_check | CHECK | `CHECK (max_height > 0::numeric)` |  |  | sim |
| category_print_areas_max_width_check | CHECK | `CHECK (max_width > 0::numeric)` |  |  | sim |
| category_print_areas_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| uq_category_print_areas | UNIQUE | `UNIQUE (category_id, location_code)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.category_area_techniques | category_area_techniques_category_print_area_id_fkey | category_print_area_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| category_print_areas_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX category_print_areas_pkey ON public.category_print_areas USING btree (id)` |
| uq_category_print_areas | btree | category_id, location_code | sim | sim |  | `CREATE UNIQUE INDEX uq_category_print_areas ON public.category_print_areas USING btree (category_id, location_code)` |


## Policies (RLS)

### `cpa_admin_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `is_admin_or_above(( SELECT auth.uid() AS uid))` |

### `cpa_admin_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK | `is_admin_or_above(( SELECT auth.uid() AS uid))` |

### `cpa_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `cpa_select_auth`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(deleted_at IS NULL)` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_category_print_areas_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
