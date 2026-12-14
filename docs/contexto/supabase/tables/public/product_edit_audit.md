# public.product_edit_audit

> Trilha de edição de produto (só inserção). classe: humana = pessoa logada (auth.uid()); origem_desconhecida = escrita sem pessoa e sem origem automática conhecida (não trava); baseline = trava que já existia na migration 20261209170000 (sem prova). Gravada só pelo gatilho fn_products_capture_manual_edits.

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
| 1 | `id` | `bigint` | não |  | a |  |
| 2 | `product_id` | `uuid` | não |  |  |  |
| 3 | `campo` | `text` | não |  |  |  |
| 4 | `valor_antigo` | `jsonb` | sim |  |  |  |
| 5 | `valor_novo` | `jsonb` | sim |  |  |  |
| 6 | `user_id` | `uuid` | sim |  |  |  |
| 7 | `write_source` | `text` | sim |  |  |  |
| 8 | `classe` | `text` | não |  |  |  |
| 9 | `criou_trava` | `boolean` | não | `false` |  |  |
| 10 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_edit_audit_classe_check | CHECK | `CHECK (classe = ANY (ARRAY['humana'::text, 'origem_desconhecida'::text, 'baseline'::text]))` |  |  | sim |
| product_edit_audit_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_product_edit_audit_created_at | btree | created_at | não | sim |  | `CREATE INDEX idx_product_edit_audit_created_at ON public.product_edit_audit USING btree (created_at)` |
| idx_product_edit_audit_prod_campo | btree | product_id, campo | não | sim |  | `CREATE INDEX idx_product_edit_audit_prod_campo ON public.product_edit_audit USING btree (product_id, campo)` |
| product_edit_audit_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX product_edit_audit_pkey ON public.product_edit_audit USING btree (id)` |


## Policies (RLS)

### `product_edit_audit_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'dev'::app_role))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_pea_sem_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.fn_product_edit_audit_somente_insercao |
| trg_pea_so_insercao | BEFORE | DELETE OR UPDATE | ROW | enabled | public.fn_product_edit_audit_somente_insercao |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
