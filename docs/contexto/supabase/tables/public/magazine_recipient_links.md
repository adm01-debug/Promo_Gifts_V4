# public.magazine_recipient_links

> Link da revista por destinatário (contato do CRM Singu). Escrita só via RPC magazine_recipient_link_create/_revoke.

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
| 2 | `magazine_id` | `uuid` | não |  |  |  |
| 3 | `owner_id` | `uuid` | não |  |  |  |
| 4 | `organization_id` | `uuid` | sim |  |  |  |
| 5 | `crm_company_id` | `text` | sim |  |  |  |
| 6 | `company_name` | `text` | sim |  |  |  |
| 7 | `company_slug` | `text` | não |  |  |  |
| 8 | `crm_contact_id` | `text` | sim |  |  |  |
| 9 | `contact_name` | `text` | não |  |  |  |
| 10 | `contact_phone` | `text` | sim |  |  |  |
| 11 | `contact_email` | `text` | sim |  |  |  |
| 12 | `code` | `text` | não |  |  |  |
| 13 | `first_device_fp` | `text` | sim |  |  |  |
| 14 | `open_count` | `integer` | não | `0` |  |  |
| 15 | `first_opened_at` | `timestamp with time zone` | sim |  |  |  |
| 16 | `last_opened_at` | `timestamp with time zone` | sim |  |  |  |
| 17 | `max_page_index` | `integer` | sim |  |  |  |
| 18 | `revoked_at` | `timestamp with time zone` | sim |  |  |  |
| 19 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 20 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| magazine_recipient_links_code_format | CHECK | `CHECK (code ~ '^[a-z0-9]{10}$'::text)` |  |  | sim |
| magazine_recipient_links_code_key | UNIQUE | `UNIQUE (code)` |  |  | sim |
| magazine_recipient_links_contact_name_len | CHECK | `CHECK (char_length(contact_name) >= 1 AND char_length(contact_name) <= 200)` |  |  | sim |
| magazine_recipient_links_magazine_id_fkey | FOREIGN KEY | `FOREIGN KEY (magazine_id) REFERENCES magazines(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| magazine_recipient_links_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| magazine_recipient_links_slug_format | CHECK | `CHECK (company_slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'::text)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.magazine_recipient_opens | magazine_recipient_opens_link_id_fkey | link_id | RESTRICT |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| magazine_recipient_links_code_key | btree | code | sim | sim |  | `CREATE UNIQUE INDEX magazine_recipient_links_code_key ON public.magazine_recipient_links USING btree (code)` |
| magazine_recipient_links_magazine_idx | btree | magazine_id, created_at | não | sim |  | `CREATE INDEX magazine_recipient_links_magazine_idx ON public.magazine_recipient_links USING btree (magazine_id, created_at DESC)` |
| magazine_recipient_links_one_active_per_contact | btree | magazine_id, crm_contact_id | sim | sim | `((crm_contact_id IS NOT NULL) AND (revoked_at IS NULL))` | `CREATE UNIQUE INDEX magazine_recipient_links_one_active_per_contact ON public.magazine_recipient_links USING btree (magazine_id, crm_contact_id) WHERE ((crm_contact_id IS NOT NULL) AND (revoked_at IS NULL))` |
| magazine_recipient_links_owner_idx | btree | owner_id, created_at | não | sim |  | `CREATE INDEX magazine_recipient_links_owner_idx ON public.magazine_recipient_links USING btree (owner_id, created_at DESC)` |
| magazine_recipient_links_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX magazine_recipient_links_pkey ON public.magazine_recipient_links USING btree (id)` |


## Policies (RLS)

### `magazine_recipient_links_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (owner_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1    FROM magazines m   WHERE ((m.id = magazine_recipient_links.magazine_id) AND (m.owner_id = ( SELECT auth.uid() AS uid))))))` |
| WITH CHECK |  |

### `magazine_recipient_links_service_all`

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
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
