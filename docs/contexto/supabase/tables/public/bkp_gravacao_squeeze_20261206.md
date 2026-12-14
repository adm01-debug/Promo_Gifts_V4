# public._bkp_gravacao_squeeze_20261206

> Copia da gravacao das garrafas antes da 20261206233000 (rollback). Sem acesso pelo app.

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
| 1 | `id` | `uuid` | sim |  |  |  |
| 2 | `product_id` | `uuid` | sim |  |  |  |
| 3 | `is_active` | `boolean` | sim |  |  |  |
| 4 | `max_width` | `numeric(6,2)` | sim |  |  |  |
| 5 | `max_height` | `numeric(6,2)` | sim |  |  |  |
| 6 | `is_curved` | `boolean` | sim |  |  |  |
| 7 | `shape` | `text` | sim |  |  |  |
| 8 | `location_name` | `text` | sim |  |  |  |
| 9 | `location_order` | `integer` | sim |  |  |  |
| 10 | `technique_order` | `integer` | sim |  |  |  |
| 11 | `notes` | `text` | sim |  |  |  |
| 12 | `saved_at` | `timestamp with time zone` | sim |  |  |  |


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
