# public.user_notification_preferences

> Preferências individuais por usuário e categoria para notificações no aplicativo e por push.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 5 |
| realtime (publication) | sim |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  | Identificador UUID da preferência. |
| 2 | `user_id` | `uuid` | não | `auth.uid()` |  | Usuário ao qual a preferência se aplica. Por padrão, recebe o identificador de auth.uid(). |
| 3 | `category` | `text` | não |  |  | Categoria de notificação à qual esta preferência se aplica. |
| 4 | `in_app_enabled` | `boolean` | não | `true` |  | Indica se notificações da categoria podem aparecer no aplicativo. |
| 5 | `push_enabled` | `boolean` | não | `false` |  | Indica se notificações da categoria podem ser enviadas por push. |
| 6 | `created_at` | `timestamp with time zone` | não | `now()` |  | Data e hora de criação da preferência. |
| 7 | `updated_at` | `timestamp with time zone` | não | `now()` |  | Data e hora da última atualização da preferência. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| user_notification_preferences_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| user_notification_preferences_user_category_key | UNIQUE | `UNIQUE (user_id, category)` |  |  | sim |
| user_notification_preferences_user_id_fkey | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| user_notification_preferences_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX user_notification_preferences_pkey ON public.user_notification_preferences USING btree (id)` |
| user_notification_preferences_user_category_key | btree | user_id, category | sim | sim |  | `CREATE UNIQUE INDEX user_notification_preferences_user_category_key ON public.user_notification_preferences USING btree (user_id, category)` |


## Policies (RLS)

### `Users can manage their own notification preferences`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(auth.uid() = user_id)` |
| WITH CHECK | `(auth.uid() = user_id)` |

### `unp_delete_own_or_admin`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | public |
| USING | `((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id) OR is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)))` |
| WITH CHECK |  |

### `unp_insert_self`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | public |
| USING |  |
| WITH CHECK | `(( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id)` |

### `unp_select_own_or_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id) OR is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)))` |
| WITH CHECK |  |

### `unp_update_own_or_admin`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | public |
| USING | `((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id) OR is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)))` |
| WITH CHECK | `((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id) OR is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)))` |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_unp_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |
| update_user_notification_preferences_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
