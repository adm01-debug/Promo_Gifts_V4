# public._bkp_f3c_locked_fields

> F3c (20261211060000): backup de products.locked_fields antes/depois de cada execução de fn_f3c_recalcula_travas (acao=recalculo) e de fn_f3c_desfaz_recalculo (acao=desfaz). Só inserção. Não apagar: é o caminho de volta das travas.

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
| 1 | `id` | `bigint` | não |  | a |  |
| 2 | `product_id` | `uuid` | não |  |  |  |
| 3 | `locked_fields_antes` | `text[]` | não |  |  |  |
| 4 | `locked_fields_depois` | `text[]` | não |  |  |  |
| 5 | `executado_em` | `timestamp with time zone` | não |  |  |  |
| 6 | `acao` | `text` | não | `'recalculo'::text` |  |  |
| 7 | `desfaz_de` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| _bkp_f3c_locked_fields_acao_check | CHECK | `CHECK (acao = ANY (ARRAY['recalculo'::text, 'desfaz'::text]))` |  |  | sim |
| _bkp_f3c_locked_fields_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _bkp_f3c_locked_fields_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX _bkp_f3c_locked_fields_pkey ON public._bkp_f3c_locked_fields USING btree (id)` |
| idx_bkp_f3c_executado_em | btree | executado_em, acao | não | sim |  | `CREATE INDEX idx_bkp_f3c_executado_em ON public._bkp_f3c_locked_fields USING btree (executado_em, acao)` |
| idx_bkp_f3c_product | btree | product_id | não | sim |  | `CREATE INDEX idx_bkp_f3c_product ON public._bkp_f3c_locked_fields USING btree (product_id)` |


## Policies (RLS)

### `bkp_f3c_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'dev'::app_role))` |
| WITH CHECK |  |

### `bkp_f3c_service_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | service_role |
| USING |  |
| WITH CHECK | `true` |

### `bkp_f3c_service_select`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_bkp_f3c_sem_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.fn_f3c_bkp_somente_insercao |
| trg_bkp_f3c_so_insercao | BEFORE | DELETE OR UPDATE | ROW | enabled | public.fn_f3c_bkp_somente_insercao |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | INSERT, SELECT |
