# public._bkp_asia_pp_20261208

> Descricao/embalagem dos produtos reais da Asia antes da 20261208180000 (rollback). Sem acesso pelo app.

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
| 1 | `product_id` | `uuid` | sim |  |  |  |
| 2 | `is_active` | `boolean` | sim |  |  |  |
| 3 | `description` | `text` | sim |  |  |  |
| 4 | `description_packaging_info` | `jsonb` | sim |  |  |  |
| 5 | `locked_fields` | `text[]` | sim |  |  |  |
| 6 | `saved_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

_nenhum_


## Índices

_nenhum_


## Policies (RLS)

### `Default system policy`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((auth.jwt() ->> 'role'::text) = ANY (ARRAY['admin'::text, 'dev'::text, 'supervisor'::text]))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
