# public.system_error_logs

> ORFA (catalogado 2026-12-18, mantida, nao apagar sem o dono): 0 linhas e nenhum escritor nem leitor em todo o sistema. Nenhuma funcao, view ou cron do banco a cita (varredura por corpo de funcao, definicao de view e cron.job em 18/12/2026) e nenhuma referencia em src/ nem em supabase/functions/ fora de integrations/supabase/types.ts. Colunas: user_id, function_name, error_message, stack_trace, metadata, severity. RLS ligada com 2 policies ("Users can insert their own error logs", INSERT, check auth.uid() = user_id OR user_id IS NULL; "Users can view their own error logs", SELECT, qual auth.uid() = user_id). authenticated tem GRANT de UPDATE e DELETE, mas NAO ha policy de UPDATE nem de DELETE, entao a RLS nega por omissao: nao e exploravel como esta. Redundante com os canais de erro vivos: frontend_telemetry (retencao pelo cron frontend-telemetry-retention), platform_failures (record_platform_failure), admin_audit_log e rls_denial_log. Apagar e DDL destrutivo (REGRA 7) e o ganho e nulo numa tabela vazia; se for religada como canal de erro do usuario, criar antes as policies de UPDATE/DELETE ou revogar esses GRANTs de authenticated (log de erro nao deve ser editavel por quem o gerou).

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
