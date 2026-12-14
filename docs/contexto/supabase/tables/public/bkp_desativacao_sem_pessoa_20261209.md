# public._bkp_desativacao_sem_pessoa_20261209

> Notas e status dos pedidos de desativacao aprovados sem pessoa e produtos reativados pela 20261209030000 (rollback). Sem acesso pelo app.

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
| 1 | `request_id` | `uuid` | sim |  |  |  |
| 2 | `product_id` | `uuid` | sim |  |  |  |
| 3 | `status` | `text` | sim |  |  |  |
| 4 | `notes_antes` | `text` | sim |  |  |  |
| 5 | `pedido_updated_at_antes` | `timestamp with time zone` | sim |  |  |  |
| 6 | `produto_ativo_antes` | `boolean` | sim |  |  |  |
| 7 | `produto_updated_at_antes` | `timestamp with time zone` | sim |  |  |  |
| 8 | `produto_excluido` | `boolean` | sim |  |  |  |
| 9 | `fornecedor_vende` | `boolean` | sim |  |  |  |
| 10 | `reativar` | `boolean` | sim |  |  |  |
| 11 | `variantes_ativas_antes` | `uuid[]` | sim |  |  |  |
| 12 | `produto_antes` | `jsonb` | sim |  |  |  |
| 13 | `saved_at` | `timestamp with time zone` | sim |  |  |  |
| 14 | `alertas_qa_criados` | `uuid[]` | sim |  |  |  |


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
