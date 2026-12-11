# public._bkp_material_incertos_20261206

> Copia dos materiais dos 59 produtos corrigidos pela 20261206175950 (Auto de 28/02, casos pesquisados). Rollback. Sem acesso pelo app.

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
| 1 | `id` | `uuid` | sim |  |  |  |
| 2 | `product_id` | `uuid` | sim |  |  |  |
| 3 | `material_id` | `uuid` | sim |  |  |  |
| 4 | `part` | `character varying(100)` | sim |  |  |  |
| 5 | `percentage` | `numeric(5,2)` | sim |  |  |  |
| 6 | `sort_order` | `integer` | sim |  |  |  |
| 7 | `is_active` | `boolean` | sim |  |  |  |
| 8 | `notes` | `text` | sim |  |  |  |
| 9 | `saved_at` | `timestamp with time zone` | sim |  |  |  |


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
