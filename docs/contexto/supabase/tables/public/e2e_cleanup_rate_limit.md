# public.e2e_cleanup_rate_limit

> MANTIDO (catalogado 2026-12-09): Contador de rate limit por IP para a edge de limpeza de dados de teste E2E. 3 | Uso: RPC e2e_cleanup_check_rate_limit (baseline:10314-10323, INSERT ... ON CONFLICT na tabela) chamada por supabase/functions/e2e-cleanup/index.ts:211 (e mockada em… || Anterior: Controle transitório de rate limit para operações de limpeza E2E, indexado por chave e janela de execução.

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
| 1 | `key` | `text` | não |  |  |  |
| 2 | `count` | `integer` | não | `0` |  |  |
| 3 | `window_start` | `timestamp with time zone` | não | `now()` |  |  |
| 4 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| e2e_cleanup_rate_limit_pkey | PRIMARY KEY | `PRIMARY KEY (key)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| e2e_cleanup_rate_limit_pkey | btree | key | sim | sim |  | `CREATE UNIQUE INDEX e2e_cleanup_rate_limit_pkey ON public.e2e_cleanup_rate_limit USING btree (key)` |


## Policies (RLS)

### `Service role only`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `false` |
| WITH CHECK | `false` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
