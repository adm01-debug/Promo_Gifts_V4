# public.magazine_recipient_open_network

> IP e User-Agent completos de cada abertura. Leitura só para admin (decisão do dono, 2026-12-13).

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
| 1 | `open_id` | `uuid` | não |  |  |  |
| 2 | `ip` | `text` | sim |  |  |  |
| 3 | `user_agent` | `text` | sim |  |  |  |
| 4 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| magazine_recipient_open_network_open_id_fkey | FOREIGN KEY | `FOREIGN KEY (open_id) REFERENCES magazine_recipient_opens(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| magazine_recipient_open_network_pkey | PRIMARY KEY | `PRIMARY KEY (open_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| magazine_recipient_open_network_pkey | btree | open_id | sim | sim |  | `CREATE UNIQUE INDEX magazine_recipient_open_network_pkey ON public.magazine_recipient_open_network USING btree (open_id)` |


## Policies (RLS)

### `magazine_recipient_open_network_admin_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` |
| WITH CHECK |  |

### `magazine_recipient_open_network_service_all`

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
