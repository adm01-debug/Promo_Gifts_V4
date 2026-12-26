# public.consent_logs

> Aceite de Termos de Uso / Politica de Privacidade (LGPD). Log imutavel: sem policy de UPDATE/DELETE.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 4 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `user_id` | `uuid` | não |  |  |  |
| 3 | `kind` | `text` | não |  |  |  |
| 4 | `version` | `text` | não |  |  | Versao do documento aceito/revogado (ex.: TERMS_VERSION do app). |
| 5 | `granted` | `boolean` | não |  |  | true = consentimento dado; false = revogado (linha nova, nunca UPDATE). |
| 6 | `source` | `text` | não | `'web'::text` |  |  |
| 7 | `ip` | `inet` | sim |  |  |  |
| 8 | `user_agent` | `text` | sim |  |  |  |
| 9 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 10 | `accepted_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| consent_logs_kind_check | CHECK | `CHECK (kind = ANY (ARRAY['terms'::text, 'privacy'::text, 'marketing'::text, 'cookies'::text]))` |  |  | sim |
| consent_logs_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| consent_logs_source_check | CHECK | `CHECK (length(btrim(source)) > 0)` |  |  | sim |
| consent_logs_user_id_fkey | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| consent_logs_version_check | CHECK | `CHECK (length(btrim(version)) > 0)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| consent_logs_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX consent_logs_pkey ON public.consent_logs USING btree (id)` |
| consent_logs_user_kind_accepted_idx | btree | user_id, kind, accepted_at | não | sim |  | `CREATE INDEX consent_logs_user_kind_accepted_idx ON public.consent_logs USING btree (user_id, kind, accepted_at DESC)` |
| consent_logs_user_kind_version_uidx | btree | user_id, kind, version | sim | sim |  | `CREATE UNIQUE INDEX consent_logs_user_kind_version_uidx ON public.consent_logs USING btree (user_id, kind, version)` |
| idx_consent_logs_created_at | btree | created_at | não | sim |  | `CREATE INDEX idx_consent_logs_created_at ON public.consent_logs USING btree (created_at DESC)` |
| idx_consent_logs_user_kind_created | btree | user_id, kind, created_at | não | sim |  | `CREATE INDEX idx_consent_logs_user_kind_created ON public.consent_logs USING btree (user_id, kind, created_at DESC)` |


## Policies (RLS)

### `consent_logs_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(user_id = ( SELECT auth.uid() AS uid))` |

### `consent_logs_select`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((user_id = ( SELECT auth.uid() AS uid)) OR is_supervisor_or_above(( SELECT auth.uid() AS uid)))` |
| WITH CHECK |  |

### `consent_logs_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin()` |
| WITH CHECK |  |

### `consent_logs_select_own`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(user_id = ( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_consent_logs_append_only | BEFORE | DELETE OR UPDATE | ROW | enabled | public.fn_consent_logs_append_only |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
