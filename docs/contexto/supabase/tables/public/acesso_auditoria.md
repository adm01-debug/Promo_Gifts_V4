# public.acesso_auditoria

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
| 1 | `id` | `bigint` | não | `nextval('acesso_auditoria_id_seq'::regclass)` |  |  |
| 2 | `tenant_id` | `uuid` | sim |  |  |  |
| 3 | `entidade` | `text` | não |  |  |  |
| 4 | `entidade_id` | `text` | sim |  |  |  |
| 5 | `acao` | `text` | não |  |  |  |
| 6 | `colaborador_id` | `uuid` | sim |  |  |  |
| 7 | `ator_user_id` | `uuid` | sim |  |  |  |
| 8 | `antes` | `jsonb` | sim |  |  |  |
| 9 | `depois` | `jsonb` | sim |  |  |  |
| 10 | `origem` | `text` | sim |  |  |  |
| 11 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| acesso_auditoria_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| acesso_auditoria_colaborador_idx | btree | colaborador_id, criado_em | não | sim |  | `CREATE INDEX acesso_auditoria_colaborador_idx ON public.acesso_auditoria USING btree (colaborador_id, criado_em DESC)` |
| acesso_auditoria_entidade_idx | btree | entidade, entidade_id, criado_em | não | sim |  | `CREATE INDEX acesso_auditoria_entidade_idx ON public.acesso_auditoria USING btree (entidade, entidade_id, criado_em DESC)` |
| acesso_auditoria_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX acesso_auditoria_pkey ON public.acesso_auditoria USING btree (id)` |


## Policies (RLS)

### `acesso_auditoria_sem_app`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `false` |
| WITH CHECK |  |

### `acesso_auditoria_service_role`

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
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
