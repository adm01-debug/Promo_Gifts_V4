# archive._cleanup_manifest

> Audit log of the database faxina (cleanup). One row per object moved public->archive, with evidence, enabling precise one-command rollback.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | não |
| RLS forçado (owner) | não |
| policies | 0 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `bigint` | não |  | a |  |
| 2 | `moved_at` | `timestamp with time zone` | não | `now()` |  |  |
| 3 | `object_type` | `text` | não |  |  |  |
| 4 | `object_name` | `text` | não |  |  |  |
| 5 | `from_schema` | `text` | não | `'public'::text` |  |  |
| 6 | `to_schema` | `text` | não | `'archive'::text` |  |  |
| 7 | `rows_at_move` | `bigint` | sim |  |  |  |
| 8 | `reason` | `text` | sim |  |  |  |
| 9 | `evidence` | `jsonb` | sim |  |  |  |
| 10 | `session` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| _cleanup_manifest_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _cleanup_manifest_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX _cleanup_manifest_pkey ON archive._cleanup_manifest USING btree (id)` |


## Policies (RLS)

> ⚠️ RLS **desabilitado** nesta tabela.



## Triggers

_nenhum_


## Grants

_nenhum_
