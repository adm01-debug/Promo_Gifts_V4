# public.mfa_exemptions

> Usuários supervisor+ que ainda não cadastraram MFA e por isso continuam operando sem AAL2. Sair daqui = cadastrar o fator em auth.mfa_factors.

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
| usada por views | public.v_mfa_pendencias |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `user_id` | `uuid` | não |  |  |  |
| 2 | `reason` | `text` | não |  |  |  |
| 3 | `granted_at` | `timestamp with time zone` | não | `now()` |  |  |
| 4 | `granted_by` | `uuid` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| mfa_exemptions_pkey | PRIMARY KEY | `PRIMARY KEY (user_id)` |  |  | sim |
| mfa_exemptions_user_id_fkey | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| mfa_exemptions_pkey | btree | user_id | sim | sim |  | `CREATE UNIQUE INDEX mfa_exemptions_pkey ON public.mfa_exemptions USING btree (user_id)` |


## Policies (RLS)

### `mfa_exemptions_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_role(auth.uid(), 'admin'::app_role)` |
| WITH CHECK |  |

### `mfa_exemptions_select_self`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(user_id = auth.uid())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, TRIGGER |
| authenticated | REFERENCES, SELECT, TRIGGER |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
