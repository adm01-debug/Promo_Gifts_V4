# public._bkp_locked_fields_20261209

> locked_fields dos produtos ativos antes da 20261209160000 (rollback). liberados = travas que saíram; mantidos_duvidosos = travas que ficaram sem prova de edição humana. Sem acesso pelo app.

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
| 1 | `product_id` | `uuid` | não |  |  |  |
| 2 | `locked_fields_antigo` | `text[]` | não |  |  |  |
| 3 | `locked_fields_novo` | `text[]` | não |  |  |  |
| 4 | `liberados` | `text[]` | não |  |  |  |
| 5 | `mantidos_duvidosos` | `text[]` | não |  |  |  |
| 6 | `saved_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| _bkp_locked_fields_20261209_pkey | PRIMARY KEY | `PRIMARY KEY (product_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _bkp_locked_fields_20261209_pkey | btree | product_id | sim | sim |  | `CREATE UNIQUE INDEX _bkp_locked_fields_20261209_pkey ON public._bkp_locked_fields_20261209 USING btree (product_id)` |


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
