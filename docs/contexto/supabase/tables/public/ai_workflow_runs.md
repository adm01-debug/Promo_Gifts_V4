# public.ai_workflow_runs

> Histórico de execuções de ai_workflows. status=running é escrito no início; succeeded/failed no fim. step_results registra cada etapa (entrada, saída, modelo e duração).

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
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `workflow_id` | `uuid` | não |  |  |  |
| 3 | `status` | `text` | não | `'running'::text` |  |  |
| 4 | `input_text` | `text` | não | `''::text` |  |  |
| 5 | `output_text` | `text` | sim |  |  |  |
| 6 | `error_message` | `text` | sim |  |  |  |
| 7 | `step_results` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 8 | `duration_ms` | `integer` | sim |  |  |  |
| 9 | `triggered_by` | `uuid` | sim |  |  |  |
| 10 | `deleted_at` | `timestamp with time zone` | sim |  |  |  |
| 11 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 12 | `finished_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ai_workflow_runs_duration_ms_check | CHECK | `CHECK (duration_ms IS NULL OR duration_ms >= 0)` |  |  | sim |
| ai_workflow_runs_input_text_check | CHECK | `CHECK (char_length(input_text) <= 4000)` |  |  | sim |
| ai_workflow_runs_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| ai_workflow_runs_status_check | CHECK | `CHECK (status = ANY (ARRAY['running'::text, 'succeeded'::text, 'failed'::text]))` |  |  | sim |
| ai_workflow_runs_step_results_check | CHECK | `CHECK (jsonb_typeof(step_results) = 'array'::text)` |  |  | sim |
| ai_workflow_runs_triggered_by_fkey | FOREIGN KEY | `FOREIGN KEY (triggered_by) REFERENCES auth.users(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| ai_workflow_runs_workflow_id_fkey | FOREIGN KEY | `FOREIGN KEY (workflow_id) REFERENCES ai_workflows(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ai_workflow_runs_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX ai_workflow_runs_pkey ON public.ai_workflow_runs USING btree (id)` |
| idx_ai_workflow_runs_workflow_created | btree | workflow_id, created_at | não | sim | `(deleted_at IS NULL)` | `CREATE INDEX idx_ai_workflow_runs_workflow_created ON public.ai_workflow_runs USING btree (workflow_id, created_at DESC) WHERE (deleted_at IS NULL)` |


## Policies (RLS)

### `ai_workflow_runs_select_authenticated`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(deleted_at IS NULL)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
