# archive.pesos_medidas_20261216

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
| 1 | `camada` | `text` | sim |  |  |  |
| 2 | `id` | `uuid` | sim |  |  |  |
| 3 | `supplier_id` | `uuid` | sim |  |  |  |
| 4 | `supplier_reference` | `character varying` | sim |  |  |  |
| 5 | `weight_g` | `integer` | sim |  |  |  |
| 6 | `height_cm` | `numeric` | sim |  |  |  |
| 7 | `width_cm` | `numeric` | sim |  |  |  |
| 8 | `length_cm` | `numeric` | sim |  |  |  |
| 9 | `locked_fields` | `text[]` | sim |  |  |  |
| 10 | `guardado_em` | `timestamp with time zone` | sim |  |  |  |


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
