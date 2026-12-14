# public.supplier_subtype_category_map

> LEGADO (catalogado 2026-12-09, mantido, nao apagar): Única leitura de negócio: fn_spot_gold_enrich (baseline:47936), chamada por fn_spot_process_ref (baseline:48307), sem cron. Leitura de teste em fn_smoke_tests_categorization (baseline:47076, também sem chamador). A PR aberta #4661 (arquivo… || Anterior: HISTORICO (desde a migration 20261208235000). Nao e mais a fonte do de-para de categoria da Spot | Stricker: os 98 subtipos foram levados, com a revisao de 08/12/2026, para supplier_categories/supplier_category_mappings (supplier_code = texto do SubType do raw, campo SubType em supplier_field_mappings), que fn_promote_padronizacao le via fn_depara_categoria. Mudar destino de subtipo: la, nao aqui. Esta tabela so e lida pelo 2o UPDATE de fn_spot_gold_enrich, que so age em produto sem categoria (nao acontece depois da promocao) e pelo smoke test T24.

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
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `supplier_id` | `uuid` | não |  |  |  |
| 3 | `subtype_desc` | `text` | não |  |  |  |
| 4 | `subtype_code` | `text` | sim |  |  |  |
| 5 | `category_id` | `uuid` | sim |  |  |  |
| 6 | `match_method` | `text` | sim |  |  |  |
| 7 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| supplier_subtype_category_map_category_id_fkey | FOREIGN KEY | `FOREIGN KEY (category_id) REFERENCES categories(id)` | NO ACTION | NO ACTION | sim |
| supplier_subtype_category_map_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| supplier_subtype_category_map_supplier_id_subtype_desc_key | UNIQUE | `UNIQUE (supplier_id, subtype_desc)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_fk_supplier_subtype_category_map_category_id | btree | category_id | não | sim |  | `CREATE INDEX idx_fk_supplier_subtype_category_map_category_id ON public.supplier_subtype_category_map USING btree (category_id)` |
| supplier_subtype_category_map_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX supplier_subtype_category_map_pkey ON public.supplier_subtype_category_map USING btree (id)` |
| supplier_subtype_category_map_supplier_id_subtype_desc_key | btree | supplier_id, subtype_desc | sim | sim |  | `CREATE UNIQUE INDEX supplier_subtype_category_map_supplier_id_subtype_desc_key ON public.supplier_subtype_category_map USING btree (supplier_id, subtype_desc)` |


## Policies (RLS)

### `auth_read_supplier_subtype_category_map`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `true` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
