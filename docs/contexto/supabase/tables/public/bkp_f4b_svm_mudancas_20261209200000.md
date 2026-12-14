# public._bkp_f4b_svm_mudancas_20261209200000

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 1 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não |  |  |  |
| 2 | `acao` | `text` | não |  |  |  |
| 3 | `supplier_id` | `uuid` | não |  |  |  |
| 4 | `source_value` | `text` | não |  |  |  |
| 5 | `target_value` | `text` | não |  |  |  |
| 6 | `n_produtos` | `integer` | não |  |  |  |
| 7 | `parte` | `numeric(5,4)` | não |  |  |  |
| 8 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| _bkp_f4b_svm_mudancas_20261209200000_acao_check | CHECK | `CHECK (acao = ANY (ARRAY['criada'::text, 'corrigida'::text]))` |  |  | sim |
| _bkp_f4b_svm_mudancas_20261209200000_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _bkp_f4b_svm_mudancas_20261209200000_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX _bkp_f4b_svm_mudancas_20261209200000_pkey ON public._bkp_f4b_svm_mudancas_20261209200000 USING btree (id)` |


## Policies (RLS)

### `Default system policy`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((auth.jwt() ->> 'role'::text) = ANY (ARRAY['admin'::text, 'dev'::text, 'supervisor'::text]))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
