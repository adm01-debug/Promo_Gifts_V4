# public.user_roles

> Source of truth para autorização. Multi-role suportado (1 user pode ter dev+supervisor). PK composto (user_id, role).

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 13 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `user_id` | `uuid` | não |  |  | Identificador da conta de usuário à qual o papel foi concedido. |
| 2 | `role` | `app_role` | não |  |  | Papel de aplicação concedido ao usuário. Um usuário pode ter mais de um papel. |
| 3 | `created_at` | `timestamp with time zone` | não | `now()` |  | Data e hora em que o papel foi concedido. |
| 4 | `granted_by` | `uuid` | sim |  |  | Usuário que concedeu o papel, quando registrado. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| user_roles_granted_by_fkey | FOREIGN KEY | `FOREIGN KEY (granted_by) REFERENCES auth.users(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| user_roles_pkey | PRIMARY KEY | `PRIMARY KEY (user_id, role)` |  |  | sim |
| user_roles_user_id_fkey | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| user_roles_user_id_profiles_fkey | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES profiles(user_id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_user_roles_granted_by | btree | granted_by | não | sim |  | `CREATE INDEX idx_user_roles_granted_by ON public.user_roles USING btree (granted_by)` |
| idx_user_roles_user_id | btree | user_id | não | sim |  | `CREATE INDEX idx_user_roles_user_id ON public.user_roles USING btree (user_id)` |
| idx_user_roles_user_id_role | btree | user_id, role | não | sim | `(role = ANY (ARRAY['dev'::app_role, 'supervisor'::app_role, 'admin'::app_role, 'manager'::app_role]))` | `CREATE INDEX idx_user_roles_user_id_role ON public.user_roles USING btree (user_id, role) WHERE (role = ANY (ARRAY['dev'::app_role, 'supervisor'::app_role, 'admin'::app_role, 'manager'::app_role]))` |
| user_roles_pkey | btree | user_id, role | sim | sim |  | `CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (user_id, role)` |
| user_roles_role_idx | btree | role | não | sim |  | `CREATE INDEX user_roles_role_idx ON public.user_roles USING btree (role)` |


## Policies (RLS)

### `user_roles_admin_manage_v4`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_dev(auth.uid()) OR (is_admin_strict(auth.uid()) AND (EXISTS ( SELECT 1    FROM (organization_members om_me      JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))   WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id))))))` |
| WITH CHECK | `(is_dev(auth.uid()) OR (is_admin_strict(auth.uid()) AND (EXISTS ( SELECT 1    FROM (organization_members om_me      JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))   WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id))))))` |

### `user_roles_delete_admin_v2`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_admin_strict(auth.uid()) OR is_dev(auth.uid()))` |
| WITH CHECK |  |

### `user_roles_delete_guarded`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | ` CASE     WHEN (role = 'dev'::app_role) THEN is_dev(( SELECT ( SELECT auth.uid() AS uid) AS uid))     ELSE is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)) END` |
| WITH CHECK |  |

### `user_roles_insert_admin_v2`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(is_admin_strict(auth.uid()) OR is_dev(auth.uid()))` |

### `user_roles_insert_guarded`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | ` CASE     WHEN (role = 'dev'::app_role) THEN is_dev(( SELECT ( SELECT auth.uid() AS uid) AS uid))     ELSE (EXISTS ( SELECT 1        FROM user_roles ur       WHERE ((ur.user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) AND (ur.role = ANY (ARRAY['dev'::app_role, 'supervisor'::app_role, 'admin'::app_role]))))) END` |

### `user_roles_org_admin_manage_v2`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_dev(auth.uid()) OR (is_admin_strict(auth.uid()) AND (EXISTS ( SELECT 1    FROM (organization_members om_me      JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))   WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id))))))` |
| WITH CHECK |  |

### `user_roles_select_v2`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `true` |
| WITH CHECK |  |

### `user_roles_self_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(auth.uid() = user_id)` |
| WITH CHECK |  |

### `user_roles_self_read_v4`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(auth.uid() = user_id)` |
| WITH CHECK |  |

### `user_roles_supervisor_read_v2`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_supervisor_or_above(auth.uid()) AND (is_dev(auth.uid()) OR (EXISTS ( SELECT 1    FROM (organization_members om_me      JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))   WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id))))))` |
| WITH CHECK |  |

### `user_roles_supervisor_read_v4`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_supervisor_or_above(auth.uid()) AND (is_dev(auth.uid()) OR (EXISTS ( SELECT 1    FROM (organization_members om_me      JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))   WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id))))))` |
| WITH CHECK |  |

### `user_roles_update_admin_v2`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_admin_strict(auth.uid()) OR is_dev(auth.uid()))` |
| WITH CHECK |  |

### `user_roles_update_guarded`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))` |
| WITH CHECK | ` CASE     WHEN (role = 'dev'::app_role) THEN is_dev(( SELECT ( SELECT auth.uid() AS uid) AS uid))     ELSE (EXISTS ( SELECT 1        FROM user_roles ur       WHERE ((ur.user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) AND (ur.role = ANY (ARRAY['dev'::app_role, 'supervisor'::app_role, 'admin'::app_role]))))) END` |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_ensure_seller_discount_limit | AFTER | INSERT OR UPDATE | ROW | enabled | public.fn_ensure_seller_discount_limit |
| trg_user_roles_audit | AFTER | INSERT OR DELETE OR UPDATE | ROW | enabled | public.audit_user_role_changes |
| trg_user_roles_auto_revoke_mcp | AFTER | DELETE OR UPDATE | ROW | enabled | public.trg_auto_revoke_mcp_on_role_loss |
| user_roles_sync_profile_role | AFTER | INSERT OR DELETE OR UPDATE | ROW | enabled | public.trg_user_roles_sync_profile_role |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
