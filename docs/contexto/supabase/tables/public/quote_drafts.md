# public.quote_drafts

> LEGADO (catalogado 2026-12-09, mantido, nao apagar): So a funcao fn_save_quote_draft (baseline:43583) escreve; ela nao e chamada por src/, edges nem cron (grep fn_save_quote_draft em src e supabase/functions = 0). O rascunho do construtor funciona por outros caminhos: autosave local… || Anterior: Rascunhos de cotação por usuário, armazenados como JSONB antes de serem persistidos como registro definitivo em public.quotes.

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
| 2 | `user_id` | `uuid` | não |  |  |  |
| 3 | `data` | `jsonb` | não |  |  |  |
| 4 | `last_saved_at` | `timestamp with time zone` | sim | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| quote_drafts_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| quote_drafts_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX quote_drafts_pkey ON public.quote_drafts USING btree (id)` |


## Policies (RLS)

### `Users can manage own drafts`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, SELECT, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
