# public.product_code_registry

> R1: livro dos códigos Promo emitidos. Só inclui; anular = voided_at/void_reason. Número queimado nunca volta.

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
| 1 | `code` | `text` | não |  |  |  |
| 2 | `kind` | `text` | não |  |  |  |
| 3 | `product_id` | `uuid` | não |  |  |  |
| 4 | `variant_id` | `uuid` | sim |  |  |  |
| 5 | `family_code` | `text` | não |  |  |  |
| 6 | `seq` | `integer` | não |  |  |  |
| 7 | `issued_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `issued_by` | `uuid` | sim |  |  |  |
| 9 | `batch_id` | `uuid` | sim |  |  |  |
| 10 | `voided_at` | `timestamp with time zone` | sim |  |  |  |
| 11 | `void_reason` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_code_registry_code_product_key | UNIQUE | `UNIQUE (code, product_id)` |  |  | sim |
| product_code_registry_code_variant_key | UNIQUE | `UNIQUE (code, variant_id)` |  |  | sim |
| product_code_registry_family_code_fkey | FOREIGN KEY | `FOREIGN KEY (family_code) REFERENCES product_families(code)` | NO ACTION | NO ACTION | sim |
| product_code_registry_formato | CHECK | `CHECK (kind = 'produto'::text AND code ~ '^[A-Z]{2,4}-[0-9]{4,6}$'::text OR kind = 'variante'::text AND code ~ '^[A-Z]{2,4}-[0-9]{4,6}-[A-Z]{3}(-[A-Z0-9]{1,5})?$'::text)` |  |  | sim |
| product_code_registry_kind_valido | CHECK | `CHECK (kind = ANY (ARRAY['produto'::text, 'variante'::text]))` |  |  | sim |
| product_code_registry_kind_variante | CHECK | `CHECK (kind = 'produto'::text AND variant_id IS NULL OR kind = 'variante'::text AND variant_id IS NOT NULL)` |  |  | sim |
| product_code_registry_pkey | PRIMARY KEY | `PRIMARY KEY (code)` |  |  | sim |
| product_code_registry_prefixo_da_familia | CHECK | `CHECK ("left"(code, length(family_code) + 1) = (family_code \|\| '-'::text))` |  |  | sim |
| product_code_registry_seq_bate_com_codigo | CHECK | `CHECK ( CASE     WHEN split_part(code, '-'::text, 2) ~ '^[0-9]{1,6}$'::text THEN split_part(code, '-'::text, 2)::integer = seq     ELSE false END)` |  |  | sim |
| product_code_registry_seq_positivo | CHECK | `CHECK (seq >= 1 AND seq <= 999999)` |  |  | sim |
| product_code_registry_void_junto | CHECK | `CHECK ((voided_at IS NULL) = (void_reason IS NULL))` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.product_variants | product_variants_promo_code_livro_fkey | id, promo_code | NO ACTION |
| public.products | products_promo_code_livro_fkey | id, promo_code | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_code_registry_code_product_key | btree | code, product_id | sim | sim |  | `CREATE UNIQUE INDEX product_code_registry_code_product_key ON public.product_code_registry USING btree (code, product_id)` |
| product_code_registry_code_variant_key | btree | code, variant_id | sim | sim |  | `CREATE UNIQUE INDEX product_code_registry_code_variant_key ON public.product_code_registry USING btree (code, variant_id)` |
| product_code_registry_familia_seq_produto_key | btree | family_code, seq | sim | sim | `(kind = 'produto'::text)` | `CREATE UNIQUE INDEX product_code_registry_familia_seq_produto_key ON public.product_code_registry USING btree (family_code, seq) WHERE (kind = 'produto'::text)` |
| product_code_registry_pkey | btree | code | sim | sim |  | `CREATE UNIQUE INDEX product_code_registry_pkey ON public.product_code_registry USING btree (code)` |
| product_code_registry_product_id_idx | btree | product_id | não | sim |  | `CREATE INDEX product_code_registry_product_id_idx ON public.product_code_registry USING btree (product_id)` |


## Policies (RLS)

### `product_code_registry_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `product_code_registry_select_auth`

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
| trg_product_code_registry_guard | BEFORE | INSERT OR DELETE OR UPDATE | ROW | enabled | public.fn_product_code_registry_guard |
| trg_product_code_registry_sem_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.fn_product_code_registry_guard |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
