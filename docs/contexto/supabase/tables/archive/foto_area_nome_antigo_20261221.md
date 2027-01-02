# archive.foto_area_nome_antigo_20261221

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
| 1 | `id` | `uuid` | sim |  |  |  |
| 2 | `width_px` | `integer` | sim |  |  |  |
| 3 | `height_px` | `integer` | sim |  |  |  |
| 4 | `file_size_bytes` | `bigint` | sim |  |  |  |
| 5 | `content_hash` | `text` | sim |  |  |  |
| 6 | `canonical_image_id` | `uuid` | sim |  |  |  |
| 7 | `is_shared` | `boolean` | sim |  |  |  |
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
