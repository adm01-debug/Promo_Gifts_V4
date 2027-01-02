# public.quote_client_sends

> Um registro por envio do orcamento ao cliente (WhatsApp ou e-mail). Gravado so por registrar_envio_orcamento.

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
| 2 | `quote_id` | `uuid` | sim |  |  |  |
| 3 | `quote_number` | `text` | não |  |  |  |
| 4 | `organization_id` | `uuid` | não |  |  |  |
| 5 | `canal` | `text` | não |  |  |  |
| 6 | `sent_by` | `uuid` | não |  |  |  |
| 7 | `sent_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `evento_id` | `uuid` | sim |  |  |  |
| 9 | `cadencia_id` | `text` | sim |  |  | Cadencia de follow-up do Champions escolhida no envio; nulo = Champions aplica a padrao. |
| 10 | `cadencia_nome` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| quote_client_sends_canal_check | CHECK | `CHECK (canal = ANY (ARRAY['whatsapp'::text, 'email'::text]))` |  |  | sim |
| quote_client_sends_organization_id_fkey | FOREIGN KEY | `FOREIGN KEY (organization_id) REFERENCES organizations(id)` | NO ACTION | NO ACTION | sim |
| quote_client_sends_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| quote_client_sends_quote_id_fkey | FOREIGN KEY | `FOREIGN KEY (quote_id) REFERENCES quotes(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| quote_client_sends_org_idx | btree | organization_id, sent_at | não | sim |  | `CREATE INDEX quote_client_sends_org_idx ON public.quote_client_sends USING btree (organization_id, sent_at DESC)` |
| quote_client_sends_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX quote_client_sends_pkey ON public.quote_client_sends USING btree (id)` |
| quote_client_sends_quote_idx | btree | quote_id, sent_at | não | sim |  | `CREATE INDEX quote_client_sends_quote_idx ON public.quote_client_sends USING btree (quote_id, sent_at DESC)` |


## Policies (RLS)

### `quote_client_sends_select_scope`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(user_is_org_member(organization_id) AND (is_coord_or_above(( SELECT auth.uid() AS uid)) OR (sent_by = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1    FROM quotes q   WHERE ((q.id = quote_client_sends.quote_id) AND (((( SELECT auth.uid() AS uid) = q.seller_id) OR (( SELECT auth.uid() AS uid) = q.created_by)) OR (( SELECT auth.uid() AS uid) = q.assigned_to)))))))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
