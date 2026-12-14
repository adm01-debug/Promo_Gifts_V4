# public.system_error_logs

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
| 2 | `user_id` | `uuid` | sim |  |  |  |
| 3 | `function_name` | `text` | não |  |  |  |
| 4 | `error_message` | `text` | não |  |  |  |
| 5 | `stack_trace` | `text` | sim |  |  |  |
| 6 | `metadata` | `jsonb` | sim | `'{}'::jsonb` |  |  |
| 7 | `severity` | `text` | sim | `'error'::text` |  |  |
| 8 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| system_error_logs_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_system_error_logs_created_at | btree | created_at | não | sim |  | `CREATE INDEX idx_system_error_logs_created_at ON public.system_error_logs USING btree (created_at)` |
| idx_system_error_logs_function_name | btree | function_name | não | sim |  | `CREATE INDEX idx_system_error_logs_function_name ON public.system_error_logs USING btree (function_name)` |
| idx_system_error_logs_user_id | btree | user_id | não | sim |  | `CREATE INDEX idx_system_error_logs_user_id ON public.system_error_logs USING btree (user_id)` |
| system_error_logs_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX system_error_logs_pkey ON public.system_error_logs USING btree (id)` |


## Policies (RLS)

### `Users can insert their own error logs`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | public |
| USING |  |
| WITH CHECK | `((auth.uid() = user_id) OR (user_id IS NULL))` |

### `Users can view their own error logs`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(auth.uid() = user_id)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
