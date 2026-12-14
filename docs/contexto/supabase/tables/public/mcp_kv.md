# public.mcp_kv

> MANTIDO (catalogado 2026-12-09): Armazém chave-valor interno do gateway MCP (guarda credencial de terceiro, hoje a chave ’higgsfield_creds’) com trava temporária | Uso: Só pelas RPCs mcp_kv_get, mcp_kv_set e mcp_kv_try_lock (baseline:67726-67780), que exigem segredo conferido por mcp_kv_check_secret contra o Vault… || Anterior: Armazenamento key/value interno do MCP em JSONB, com timestamp de atualização e lock_until para coordenação temporária.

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
| 1 | `k` | `text` | não |  |  |  |
| 2 | `v` | `jsonb` | não |  |  |  |
| 3 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 4 | `lock_until` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| mcp_kv_pkey | PRIMARY KEY | `PRIMARY KEY (k)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| mcp_kv_pkey | btree | k | sim | sim |  | `CREATE UNIQUE INDEX mcp_kv_pkey ON public.mcp_kv USING btree (k)` |


## Policies (RLS)

### `admin_only`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))` |
| WITH CHECK | `is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
