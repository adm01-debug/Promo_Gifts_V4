# public.product_print_attributes

> Marcas do produto que liberam técnicas do modelo da categoria: corpo cilíndrico (gira na máquina), preparado para sublimação e tipo de parede.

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
| 1 | `product_id` | `uuid` | não |  |  |  |
| 2 | `corpo_cilindrico` | `boolean` | não | `false` |  |  |
| 3 | `preparado_sublimacao` | `boolean` | não | `false` |  |  |
| 4 | `parede` | `text` | não | `'a_confirmar'::text` |  |  |
| 5 | `origem` | `text` | sim |  |  |  |
| 6 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 7 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `updated_by` | `uuid` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_print_attributes_parede_check | CHECK | `CHECK (parede = ANY (ARRAY['simples'::text, 'dupla'::text, 'a_confirmar'::text]))` |  |  | sim |
| product_print_attributes_pkey | PRIMARY KEY | `PRIMARY KEY (product_id)` |  |  | sim |
| product_print_attributes_product_id_fkey | FOREIGN KEY | `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_print_attributes_pkey | btree | product_id | sim | sim |  | `CREATE UNIQUE INDEX product_print_attributes_pkey ON public.product_print_attributes USING btree (product_id)` |


## Policies (RLS)

### `ppa_admin_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `is_admin_or_above(( SELECT auth.uid() AS uid))` |

### `ppa_admin_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK | `is_admin_or_above(( SELECT auth.uid() AS uid))` |

### `ppa_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `ppa_select_auth`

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
| trg_ppa_sync_tecnicas | AFTER | INSERT OR UPDATE | ROW | enabled | public.trg_product_print_attributes_sync |
| trg_product_print_attributes_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
