# public._bkp_categoria_20261206

> Copia da categoria dos abridores antes da 20261206220000 (rollback). Sem acesso pelo app.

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
| 1 | `product_id` | `uuid` | sim |  |  |  |
| 2 | `category_id` | `uuid` | sim |  |  |  |
| 3 | `main_category_id` | `uuid` | sim |  |  |  |
| 4 | `category_name` | `text` | sim |  |  |  |
| 5 | `locked_fields` | `text[]` | sim |  |  |  |
| 6 | `pca` | `jsonb` | sim |  |  |  |
| 7 | `saved_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

_nenhum_


## Índices

_nenhum_


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
