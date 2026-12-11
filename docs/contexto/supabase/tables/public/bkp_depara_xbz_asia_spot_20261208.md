# public._bkp_depara_xbz_asia_spot_20261208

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
| 1 | `supplier_id` | `uuid` | sim |  |  |  |
| 2 | `supplier_category_id` | `uuid` | sim |  |  |  |
| 3 | `supplier_code` | `text` | sim |  |  |  |
| 4 | `ignorar_na_categorizacao` | `boolean` | sim |  |  |  |
| 5 | `mapping_id` | `uuid` | sim |  |  |  |
| 6 | `category_id` | `uuid` | sim |  |  |  |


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
