# public.webhook_deliveries

> Tentativas de entrega de webhooks de saída, com evento, resposta HTTP, estado de sucesso, erro e número da tentativa. payload pode conter dados comerciais e deve ser tratado conforme as permissões de acesso.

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
| 2 | `webhook_id` | `uuid` | não |  |  |  |
| 3 | `event` | `text` | não |  |  |  |
| 4 | `payload` | `jsonb` | sim |  |  |  |
| 5 | `payload_hash` | `text` | sim |  |  |  |
| 6 | `status_code` | `integer` | sim |  |  |  |
| 7 | `response_body_truncated` | `text` | sim |  |  |  |
| 8 | `attempt` | `integer` | não | `1` |  |  |
| 9 | `success` | `boolean` | não | `false` |  |  |
| 10 | `error_message` | `text` | sim |  |  |  |
| 11 | `delivered_at` | `timestamp with time zone` | não | `now()` |  |  |
| 12 | `idempotency_key` | `text` | sim | `(((webhook_id)::text \|\| ':'::text) \|\| payload_hash)` | s |  |
| 13 | `attempted_at` | `timestamp with time zone` | sim | `now()` |  |  |
| 14 | `replay_of` | `uuid` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| webhook_deliveries_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| webhook_deliveries_replay_of_fkey | FOREIGN KEY | `FOREIGN KEY (replay_of) REFERENCES webhook_deliveries(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| webhook_deliveries_webhook_id_fkey | FOREIGN KEY | `FOREIGN KEY (webhook_id) REFERENCES outbound_webhooks(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.webhook_deliveries | webhook_deliveries_replay_of_fkey | replay_of | SET NULL |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_webhook_deliveries_hash_success | btree | payload_hash | não | sim | `((success = true) AND (payload_hash IS NOT NULL))` | `CREATE INDEX idx_webhook_deliveries_hash_success ON public.webhook_deliveries USING btree (payload_hash) WHERE ((success = true) AND (payload_hash IS NOT NULL))` |
| idx_webhook_deliveries_idempotency | btree | idempotency_key | não | sim | `((status_code >= 200) AND (status_code <= 299))` | `CREATE INDEX idx_webhook_deliveries_idempotency ON public.webhook_deliveries USING btree (idempotency_key) WHERE ((status_code >= 200) AND (status_code <= 299))` |
| idx_webhook_deliveries_replay_of | btree | replay_of | não | sim | `(replay_of IS NOT NULL)` | `CREATE INDEX idx_webhook_deliveries_replay_of ON public.webhook_deliveries USING btree (replay_of) WHERE (replay_of IS NOT NULL)` |
| idx_webhook_deliveries_webhook_id | btree | webhook_id | não | sim |  | `CREATE INDEX idx_webhook_deliveries_webhook_id ON public.webhook_deliveries USING btree (webhook_id)` |
| webhook_deliveries_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX webhook_deliveries_pkey ON public.webhook_deliveries USING btree (id)` |


## Policies (RLS)

### `Admins delete webhook_deliveries`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | public |
| USING | `is_admin(( SELECT ( SELECT auth.uid() AS uid) AS uid))` |
| WITH CHECK |  |

### `Admins read webhook_deliveries`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `is_admin(( SELECT ( SELECT auth.uid() AS uid) AS uid))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
