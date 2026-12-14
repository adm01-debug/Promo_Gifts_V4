# public.step_up_challenges

> Desafios temporários de autenticação reforçada para ações privilegiadas. Guarda somente hash do OTP e estado/limites de verificação, não o código em texto claro.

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
| 2 | `user_id` | `uuid` | não |  |  |  |
| 3 | `action` | `step_up_action` | não |  |  |  |
| 4 | `target_ref` | `text` | sim |  |  |  |
| 5 | `otp_hash` | `text` | não |  |  |  |
| 6 | `attempts` | `smallint` | não | `0` |  |  |
| 7 | `max_attempts` | `smallint` | não | `5` |  |  |
| 8 | `password_verified` | `boolean` | não | `false` |  |  |
| 9 | `otp_verified` | `boolean` | não | `false` |  |  |
| 10 | `consumed` | `boolean` | não | `false` |  |  |
| 11 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 12 | `expires_at` | `timestamp with time zone` | não | `(now() + '00:05:00'::interval)` |  |  |
| 13 | `ip_address` | `inet` | sim |  |  |  |
| 14 | `user_agent` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| step_up_challenges_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.step_up_tokens | step_up_tokens_challenge_id_fkey | challenge_id | CASCADE |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_step_up_challenges_expires | btree | expires_at | não | sim | `(consumed = false)` | `CREATE INDEX idx_step_up_challenges_expires ON public.step_up_challenges USING btree (expires_at) WHERE (consumed = false)` |
| step_up_challenges_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX step_up_challenges_pkey ON public.step_up_challenges USING btree (id)` |


## Policies (RLS)

### `Users can view own challenges`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id)` |
| WITH CHECK |  |

### `step_up_challenges_delete_own_or_admin`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id) OR is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_step_up_challenges_guard_flags | BEFORE | INSERT OR UPDATE | ROW | enabled | public.step_up_challenges_guard_flags |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, REFERENCES, SELECT, TRIGGER |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
