# public.product_code_aliases

> R1: códigos antigos que continuam achando o produto na busca. Nunca se apaga.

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


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `product_id` | `uuid` | não |  |  |  |
| 3 | `variant_id` | `uuid` | sim |  |  |  |
| 4 | `alias_code` | `text` | não |  |  |  |
| 5 | `alias_kind` | `text` | não |  |  |  |
| 6 | `supplier_id` | `uuid` | sim |  |  |  |
| 7 | `source` | `text` | sim |  |  |  |
| 8 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_code_aliases_code_nao_vazio | CHECK | `CHECK (btrim(alias_code) <> ''::text)` |  |  | sim |
| product_code_aliases_kind_valido | CHECK | `CHECK (alias_kind = ANY (ARRAY['promo_anterior'::text, 'promo_fundido'::text, 'legado_ct_p'::text, 'manual'::text]))` |  |  | sim |
| product_code_aliases_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| product_code_aliases_product_id_fkey | FOREIGN KEY | `FOREIGN KEY (product_id) REFERENCES products(id)` | NO ACTION | NO ACTION | sim |
| product_code_aliases_supplier_id_fkey | FOREIGN KEY | `FOREIGN KEY (supplier_id) REFERENCES suppliers(id)` | NO ACTION | NO ACTION | sim |
| product_code_aliases_unico | UNIQUE | `UNIQUE NULLS NOT DISTINCT (alias_code, alias_kind, product_id, variant_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_code_aliases_code_lower_idx | btree |  | não | sim |  | `CREATE INDEX product_code_aliases_code_lower_idx ON public.product_code_aliases USING btree (lower(alias_code))` |
| product_code_aliases_code_trgm_idx | gin |  | não | sim |  | `CREATE INDEX product_code_aliases_code_trgm_idx ON public.product_code_aliases USING gin (lower(alias_code) gin_trgm_ops)` |
| product_code_aliases_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX product_code_aliases_pkey ON public.product_code_aliases USING btree (id)` |
| product_code_aliases_product_id_idx | btree | product_id | não | sim |  | `CREATE INDEX product_code_aliases_product_id_idx ON public.product_code_aliases USING btree (product_id)` |
| product_code_aliases_unico | btree | alias_code, alias_kind, product_id, variant_id | sim | sim |  | `CREATE UNIQUE INDEX product_code_aliases_unico ON public.product_code_aliases USING btree (alias_code, alias_kind, product_id, variant_id) NULLS NOT DISTINCT` |


## Policies (RLS)

### `product_code_aliases_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `product_code_aliases_select_auth`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(( SELECT auth.uid() AS uid) IS NOT NULL)` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_product_code_aliases_sem_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.fn_promo_code_append_only |
| trg_product_code_aliases_so_inclusao | BEFORE | DELETE OR UPDATE | ROW | enabled | public.fn_promo_code_append_only |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
