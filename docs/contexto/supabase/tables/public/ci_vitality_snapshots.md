# public.ci_vitality_snapshots

> Uma linha por verificacao do monitor de vitalidade da CI (ci-vitality-monitor). Service_role-only; leitura para a tela por fn_dev_ci_vitality.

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
| 2 | `repo` | `text` | não |  |  |  |
| 3 | `checked_at` | `timestamp with time zone` | não | `now()` |  |  |
| 4 | `verdict` | `text` | não |  |  |  |
| 5 | `reason` | `text` | não |  |  |  |
| 6 | `runs_total` | `integer` | não | `0` |  |  |
| 7 | `runs_em_fila` | `integer` | não | `0` |  |  |
| 8 | `runs_fila_antiga` | `integer` | não | `0` |  |  |
| 9 | `runs_startup_failure` | `integer` | não | `0` |  |  |
| 10 | `horas_sem_sucesso` | `numeric` | sim |  |  |  |
| 11 | `workflows_sem_sucesso` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 12 | `detalhe` | `jsonb` | não | `'{}'::jsonb` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ci_vitality_snapshots_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| ci_vitality_snapshots_verdict_check | CHECK | `CHECK (verdict = ANY (ARRAY['ok'::text, 'fila_travada'::text, 'startup_failure'::text, 'sem_sucesso'::text, 'api_indisponivel'::text]))` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.ci_vitality_alerts | ci_vitality_alerts_snapshot_id_fkey | snapshot_id | SET NULL |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ci_vitality_snapshots_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX ci_vitality_snapshots_pkey ON public.ci_vitality_snapshots USING btree (id)` |
| ci_vitality_snapshots_repo_checked_idx | btree | repo, checked_at | não | sim |  | `CREATE INDEX ci_vitality_snapshots_repo_checked_idx ON public.ci_vitality_snapshots USING btree (repo, checked_at DESC)` |


## Policies (RLS)

### `ci_vitality_snapshots_service_only`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
