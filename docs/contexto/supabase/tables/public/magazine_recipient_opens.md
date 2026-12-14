# public.magazine_recipient_opens

> Cada abertura de um link por destinatário (recarga do mesmo aparelho em até 30 min conta como a mesma abertura). Escrita só via RPC.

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
| 2 | `link_id` | `uuid` | não |  |  |  |
| 3 | `magazine_id` | `uuid` | não |  |  |  |
| 4 | `opened_at` | `timestamp with time zone` | não | `now()` |  |  |
| 5 | `last_seen_at` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `device_fp` | `text` | sim |  |  |  |
| 7 | `is_new_device` | `boolean` | não | `false` |  |  |
| 8 | `device_type` | `text` | não | `'desconhecido'::text` |  |  |
| 9 | `browser` | `text` | sim |  |  |  |
| 10 | `os` | `text` | sim |  |  |  |
| 11 | `city` | `text` | sim |  |  |  |
| 12 | `region` | `text` | sim |  |  |  |
| 13 | `country` | `text` | sim |  |  |  |
| 14 | `referer_host` | `text` | sim |  |  |  |
| 15 | `max_page_index` | `integer` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| magazine_recipient_opens_device_type | CHECK | `CHECK (device_type = ANY (ARRAY['celular'::text, 'tablet'::text, 'computador'::text, 'desconhecido'::text]))` |  |  | sim |
| magazine_recipient_opens_link_id_fkey | FOREIGN KEY | `FOREIGN KEY (link_id) REFERENCES magazine_recipient_links(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| magazine_recipient_opens_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.magazine_recipient_open_network | magazine_recipient_open_network_open_id_fkey | open_id | RESTRICT |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| magazine_recipient_opens_link_idx | btree | link_id, opened_at | não | sim |  | `CREATE INDEX magazine_recipient_opens_link_idx ON public.magazine_recipient_opens USING btree (link_id, opened_at DESC)` |
| magazine_recipient_opens_magazine_idx | btree | magazine_id, opened_at | não | sim |  | `CREATE INDEX magazine_recipient_opens_magazine_idx ON public.magazine_recipient_opens USING btree (magazine_id, opened_at DESC)` |
| magazine_recipient_opens_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX magazine_recipient_opens_pkey ON public.magazine_recipient_opens USING btree (id)` |


## Policies (RLS)

### `magazine_recipient_opens_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (EXISTS ( SELECT 1    FROM (magazine_recipient_links l      LEFT JOIN magazines m ON ((m.id = l.magazine_id)))   WHERE ((l.id = magazine_recipient_opens.link_id) AND ((l.owner_id = ( SELECT auth.uid() AS uid)) OR (m.owner_id = ( SELECT auth.uid() AS uid)))))))` |
| WITH CHECK |  |

### `magazine_recipient_opens_service_all`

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
