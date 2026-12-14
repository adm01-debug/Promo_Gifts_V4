# public.view_gate_backup

> Corpo original das views antes do gate por role. Usado por supabase/rollbacks/20261214130000_rollback.sql.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | sim |
| policies | 0 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `view_name` | `text` | não |  |  |  |
| 2 | `def_original` | `text` | não |  |  |  |
| 3 | `gate_applied_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| view_gate_backup_pkey | PRIMARY KEY | `PRIMARY KEY (view_name)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| view_gate_backup_pkey | btree | view_name | sim | sim |  | `CREATE UNIQUE INDEX view_gate_backup_pkey ON public.view_gate_backup USING btree (view_name)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
