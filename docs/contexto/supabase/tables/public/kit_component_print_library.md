# public.kit_component_print_library

> Biblioteca de pecas de kit (R9.7b): tecnica por tipo de peca + material (slug do tipo ou do grupo). forma: plana, cilindrica (area curva) ou qualquer.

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
| 2 | `component_type_code` | `text` | não |  |  |  |
| 3 | `materiais` | `text[]` | não |  |  |  |
| 4 | `forma` | `text` | não | `'qualquer'::text` |  |  |
| 5 | `tabela_preco_id` | `uuid` | não |  |  |  |
| 6 | `technique_order` | `integer` | não | `1` |  |  |
| 7 | `is_active` | `boolean` | não | `true` |  |  |
| 8 | `notes` | `text` | sim |  |  |  |
| 9 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 10 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 11 | `updated_by` | `uuid` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| kit_component_print_library_forma_check | CHECK | `CHECK (forma = ANY (ARRAY['plana'::text, 'cilindrica'::text, 'qualquer'::text]))` |  |  | sim |
| kit_component_print_library_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| kit_component_print_library_tabela_preco_id_fkey | FOREIGN KEY | `FOREIGN KEY (tabela_preco_id) REFERENCES tabela_preco_gravacao_oficial(id)` | NO ACTION | NO ACTION | sim |
| uq_kit_print_library | UNIQUE | `UNIQUE (component_type_code, materiais, forma, tabela_preco_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| kit_component_print_library_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX kit_component_print_library_pkey ON public.kit_component_print_library USING btree (id)` |
| uq_kit_print_library | btree | component_type_code, materiais, forma, tabela_preco_id | sim | sim |  | `CREATE UNIQUE INDEX uq_kit_print_library ON public.kit_component_print_library USING btree (component_type_code, materiais, forma, tabela_preco_id)` |


## Policies (RLS)

### `kcpl_admin_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `is_admin_or_above(( SELECT auth.uid() AS uid))` |

### `kcpl_admin_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK | `is_admin_or_above(( SELECT auth.uid() AS uid))` |

### `kcpl_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `kcpl_select_auth`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `true` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_kit_print_library_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
