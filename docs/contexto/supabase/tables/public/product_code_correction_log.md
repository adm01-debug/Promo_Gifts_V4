# public.product_code_correction_log

> R1: trilha de fn_correct_promo_code (única exceção à imutabilidade do código Promo).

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
| 3 | `code_old` | `text` | não |  |  |  |
| 4 | `code_new` | `text` | não |  |  |  |
| 5 | `reason` | `text` | não |  |  |  |
| 6 | `done_by` | `uuid` | sim |  |  |  |
| 7 | `done_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_code_correction_log_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| product_code_correction_log_product_id_fkey | FOREIGN KEY | `FOREIGN KEY (product_id) REFERENCES products(id)` | NO ACTION | NO ACTION | sim |
| product_code_correction_log_reason_nao_vazio | CHECK | `CHECK (btrim(reason) <> ''::text)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_code_correction_log_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX product_code_correction_log_pkey ON public.product_code_correction_log USING btree (id)` |
| product_code_correction_log_product_id_idx | btree | product_id | não | sim |  | `CREATE INDEX product_code_correction_log_product_id_idx ON public.product_code_correction_log USING btree (product_id)` |


## Policies (RLS)

### `product_code_correction_log_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `product_code_correction_log_select_auth`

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
| trg_product_code_correction_log_sem_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.fn_promo_code_append_only |
| trg_product_code_correction_log_so_inclusao | BEFORE | DELETE OR UPDATE | ROW | enabled | public.fn_promo_code_append_only |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
