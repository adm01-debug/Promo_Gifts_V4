# public.ai_workflows

> Definições dos workflows multiagente de /admin/workflows. steps = array ordenado de {id,name,type,description,agentModel,prompt,config}. Execução em ai_workflow_runs via edge run-workflow.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 4 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `name` | `text` | não | `'Novo workflow'::text` |  |  |
| 3 | `description` | `text` | não | `''::text` |  |  |
| 4 | `status` | `text` | não | `'draft'::text` |  |  |
| 5 | `steps` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 6 | `created_by` | `uuid` | sim |  |  |  |
| 7 | `deleted_at` | `timestamp with time zone` | sim |  |  |  |
| 8 | `updated_by` | `uuid` | sim |  |  |  |
| 9 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 10 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ai_workflows_created_by_fkey | FOREIGN KEY | `FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| ai_workflows_description_check | CHECK | `CHECK (char_length(description) <= 500)` |  |  | sim |
| ai_workflows_name_check | CHECK | `CHECK (char_length(btrim(name)) >= 1 AND char_length(btrim(name)) <= 120)` |  |  | sim |
| ai_workflows_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| ai_workflows_status_check | CHECK | `CHECK (status = ANY (ARRAY['draft'::text, 'active'::text, 'paused'::text]))` |  |  | sim |
| ai_workflows_steps_check | CHECK | `CHECK (jsonb_typeof(steps) = 'array'::text)` |  |  | sim |
| ai_workflows_updated_by_fkey | FOREIGN KEY | `FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.ai_workflow_runs | ai_workflow_runs_workflow_id_fkey | workflow_id | CASCADE |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ai_workflows_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX ai_workflows_pkey ON public.ai_workflows USING btree (id)` |
| idx_ai_workflows_status_updated | btree | status, updated_at | não | sim | `(deleted_at IS NULL)` | `CREATE INDEX idx_ai_workflows_status_updated ON public.ai_workflows USING btree (status, updated_at DESC) WHERE (deleted_at IS NULL)` |


## Policies (RLS)

### `ai_workflows_delete_admin`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin()` |
| WITH CHECK |  |

### `ai_workflows_insert_admin`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(is_admin() AND (created_by = ( SELECT auth.uid() AS uid)))` |

### `ai_workflows_select_authenticated`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(deleted_at IS NULL)` |
| WITH CHECK |  |

### `ai_workflows_update_admin`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin()` |
| WITH CHECK | `is_admin()` |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| set_ai_workflows_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
