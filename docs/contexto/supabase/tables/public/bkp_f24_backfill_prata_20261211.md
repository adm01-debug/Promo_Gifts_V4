# public._bkp_f24_backfill_prata_20261211

> F2.4 (20261211020000): valor de antes e de depois de cada célula da Prata preenchida a partir do Ouro (rollback exato). desfeito_em marca o que o fn_f24_desfaz_backfill já devolveu. Nada é apagado. Sem acesso pelo app.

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
| 1 | `id` | `bigint` | não |  | a |  |
| 2 | `lote` | `uuid` | não |  |  |  |
| 3 | `tabela` | `text` | não |  |  |  |
| 4 | `linha_id` | `uuid` | não |  |  |  |
| 5 | `campo` | `text` | não |  |  |  |
| 6 | `supplier_id` | `uuid` | sim |  |  |  |
| 7 | `origem_id` | `uuid` | sim |  |  |  |
| 8 | `valor_antes` | `jsonb` | sim |  |  |  |
| 9 | `valor_depois` | `jsonb` | não |  |  |  |
| 10 | `saved_at` | `timestamp with time zone` | não | `now()` |  |  |
| 11 | `desfeito_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| _bkp_f24_backfill_prata_20261211_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| _bkp_f24_backfill_prata_20261211_tabela_check | CHECK | `CHECK (tabela = ANY (ARRAY['produtos_padronizacao'::text, 'produtos_padronizacao_variantes'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| _bkp_f24_backfill_prata_20261211_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX _bkp_f24_backfill_prata_20261211_pkey ON public._bkp_f24_backfill_prata_20261211 USING btree (id)` |
| idx_bkp_f24_backfill_ativos | btree | tabela, campo, linha_id | não | sim | `(desfeito_em IS NULL)` | `CREATE INDEX idx_bkp_f24_backfill_ativos ON public._bkp_f24_backfill_prata_20261211 USING btree (tabela, campo, linha_id) WHERE (desfeito_em IS NULL)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
