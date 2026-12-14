# public.secd_execute_revoked

> Funcoes SECURITY DEFINER cujo EXECUTE foi revogado de anon/authenticated (anexo A linha 72). Rollback re-concede e apaga as linhas.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 0 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `nome` | `text` | não |  |  |  |
| 2 | `revogado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 3 | `motivo` | `text` | não | `'rotina interna sem chamador: EXECUTE herdado de PUBLIC para authenticated'::text` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| secd_execute_revoked_pkey | PRIMARY KEY | `PRIMARY KEY (nome)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| secd_execute_revoked_pkey | btree | nome | sim | sim |  | `CREATE UNIQUE INDEX secd_execute_revoked_pkey ON public.secd_execute_revoked USING btree (nome)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
