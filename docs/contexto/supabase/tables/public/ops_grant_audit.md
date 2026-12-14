# public.ops_grant_audit

> MANTIDO (catalogado 2026-12-09): Trilha de auditoria (595 linhas) das correções automáticas de EXECUTE para service_role em funções | Uso: fn_audit_and_fix_grants (baseline:15700-15730, INSERT em :15717), chamada pelo cron ops-grants-self-heal (0 6 * * 1, jobid ativo em cron_jobs.json). Policy… || Anterior: Auditoria resumida de alterações de grants operacionais, registrando assinatura da função, roles corrigidas, origem e instante da execução.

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
| 1 | `id` | `bigint` | não | `nextval('ops_grant_audit_id_seq'::regclass)` |  |  |
| 2 | `at` | `timestamp with time zone` | sim | `now()` |  |  |
| 3 | `fn_signature` | `text` | sim |  |  |  |
| 4 | `roles_fixed` | `text` | sim |  |  |  |
| 5 | `run_source` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ops_grant_audit_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ops_grant_audit_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX ops_grant_audit_pkey ON public.ops_grant_audit USING btree (id)` |


## Policies (RLS)

### `audit_internal_only`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | RESTRICTIVE |
| roles | public |
| USING | `false` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
