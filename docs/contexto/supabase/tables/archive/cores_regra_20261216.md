# archive.cores_regra_20261216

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
| 1 | `tabela` | `text` | sim |  |  |  |
| 2 | `id` | `uuid` | sim |  |  |  |
| 3 | `color_id_antes` | `uuid` | sim |  |  |  |
| 4 | `color_id_depois` | `uuid` | sim |  |  |  |
| 5 | `ativo_antes` | `boolean` | sim |  |  |  |
| 6 | `principal_antes` | `boolean` | sim |  |  |  |
| 7 | `confianca_antes` | `integer` | sim |  |  |  |
| 8 | `guardado_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

_nenhum_


## Índices

_nenhum_


## Policies (RLS)

> ⚠️ RLS **desabilitado** nesta tabela.



## Triggers

_nenhum_


## Grants

_nenhum_
