# public.product_code_counters

> R1: último número emitido por sigla. Não anda para trás nem fica atrás do livro.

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
| 1 | `family_code` | `text` | não |  |  |  |
| 2 | `last_seq` | `integer` | não | `0` |  |  |
| 3 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_code_counters_family_code_fkey | FOREIGN KEY | `FOREIGN KEY (family_code) REFERENCES product_families(code)` | NO ACTION | NO ACTION | sim |
| product_code_counters_last_seq_faixa | CHECK | `CHECK (last_seq >= 0 AND last_seq <= 999999)` |  |  | sim |
| product_code_counters_pkey | PRIMARY KEY | `PRIMARY KEY (family_code)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_code_counters_pkey | btree | family_code | sim | sim |  | `CREATE UNIQUE INDEX product_code_counters_pkey ON public.product_code_counters USING btree (family_code)` |


## Policies (RLS)

### `product_code_counters_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `product_code_counters_select_auth`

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
| trg_product_code_counters_antes | BEFORE | DELETE OR UPDATE | ROW | enabled | public.fn_product_code_counter_guard |
| trg_product_code_counters_depois | AFTER | INSERT OR UPDATE | ROW | enabled | public.fn_product_code_counter_guard |
| trg_product_code_counters_sem_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.fn_product_code_counter_guard |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
