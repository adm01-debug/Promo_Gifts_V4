# public.product_family_rules

> R1: (categoria final + grupo de material) -> sigla. PR 2: carga da PROPOSTA do doc 21 (Anexo B), NAO APROVADA pelo dono; so vale quando a sigla estiver aprovada.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 2 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |
| usada por views | public.v_r1_produto_familia |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `family_code` | `text` | não |  |  |  |
| 3 | `category_id` | `uuid` | não |  |  |  |
| 4 | `material_group_id` | `uuid` | sim |  |  |  |
| 5 | `priority` | `integer` | não | `100` |  |  |
| 6 | `active` | `boolean` | não | `true` |  |  |
| 7 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_family_rules_categoria_material_key | UNIQUE | `UNIQUE NULLS NOT DISTINCT (category_id, material_group_id)` |  |  | sim |
| product_family_rules_category_id_fkey | FOREIGN KEY | `FOREIGN KEY (category_id) REFERENCES categories(id)` | NO ACTION | NO ACTION | sim |
| product_family_rules_family_code_fkey | FOREIGN KEY | `FOREIGN KEY (family_code) REFERENCES product_families(code)` | NO ACTION | NO ACTION | sim |
| product_family_rules_material_group_id_fkey | FOREIGN KEY | `FOREIGN KEY (material_group_id) REFERENCES material_groups(id)` | NO ACTION | NO ACTION | sim |
| product_family_rules_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_family_rules_categoria_material_key | btree | category_id, material_group_id | sim | sim |  | `CREATE UNIQUE INDEX product_family_rules_categoria_material_key ON public.product_family_rules USING btree (category_id, material_group_id) NULLS NOT DISTINCT` |
| product_family_rules_family_code_idx | btree | family_code | não | sim |  | `CREATE INDEX product_family_rules_family_code_idx ON public.product_family_rules USING btree (family_code)` |
| product_family_rules_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX product_family_rules_pkey ON public.product_family_rules USING btree (id)` |


## Policies (RLS)

### `product_family_rules_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `product_family_rules_select_auth`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(( SELECT auth.uid() AS uid) IS NOT NULL)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
