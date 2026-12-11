# public.category_area_techniques

> Técnicas permitidas em cada local do modelo da categoria. max_width/max_height só quando a técnica tem limite próprio.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 4 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `category_print_area_id` | `uuid` | não |  |  |  |
| 3 | `tabela_preco_id` | `uuid` | não |  |  |  |
| 4 | `technique_order` | `integer` | não | `1` |  |  |
| 5 | `max_width` | `numeric(6,2)` | sim |  |  |  |
| 6 | `max_height` | `numeric(6,2)` | sim |  |  |  |
| 7 | `ativo` | `boolean` | não | `true` |  |  |
| 8 | `notes` | `text` | sim |  |  |  |
| 9 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 10 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 11 | `deleted_at` | `timestamp with time zone` | sim |  |  |  |
| 12 | `materiais` | `text[]` | sim |  |  | Slugs de tipo ou de grupo de material do corpo do produto em que a técnica vale (NULL = qualquer). |
| 13 | `requisito` | `text` | sim |  |  | Marca do produto (product_print_attributes) exigida para a técnica valer. |
| 14 | `min_quantidade` | `integer` | sim |  |  | Quantidade mínima da técnica (R8d). Ex.: Heat Transfer em plástico a partir de 5.000. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| category_area_techniques_category_print_area_id_fkey | FOREIGN KEY | `FOREIGN KEY (category_print_area_id) REFERENCES category_print_areas(id)` | NO ACTION | NO ACTION | sim |
| category_area_techniques_max_height_check | CHECK | `CHECK (max_height IS NULL OR max_height > 0::numeric)` |  |  | sim |
| category_area_techniques_max_width_check | CHECK | `CHECK (max_width IS NULL OR max_width > 0::numeric)` |  |  | sim |
| category_area_techniques_min_quantidade_check | CHECK | `CHECK (min_quantidade IS NULL OR min_quantidade > 0)` |  |  | sim |
| category_area_techniques_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| category_area_techniques_requisito_check | CHECK | `CHECK (requisito = ANY (ARRAY['corpo_cilindrico'::text, 'preparado_sublimacao'::text, 'parede_simples'::text]))` |  |  | sim |
| category_area_techniques_tabela_preco_id_fkey | FOREIGN KEY | `FOREIGN KEY (tabela_preco_id) REFERENCES tabela_preco_gravacao_oficial(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| category_area_techniques_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX category_area_techniques_pkey ON public.category_area_techniques USING btree (id)` |
| idx_fk_category_area_techniques_tabela_preco_id | btree | tabela_preco_id | não | sim |  | `CREATE INDEX idx_fk_category_area_techniques_tabela_preco_id ON public.category_area_techniques USING btree (tabela_preco_id)` |
| uq_category_area_techniques | btree | category_print_area_id, tabela_preco_id | sim | sim |  | `CREATE UNIQUE INDEX uq_category_area_techniques ON public.category_area_techniques USING btree (category_print_area_id, tabela_preco_id, COALESCE(materiais, '{}'::text[]), COALESCE(requisito, ''::text))` |


## Policies (RLS)

### `cat_admin_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `is_admin_or_above(( SELECT auth.uid() AS uid))` |

### `cat_admin_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK | `is_admin_or_above(( SELECT auth.uid() AS uid))` |

### `cat_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `cat_select_auth`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(deleted_at IS NULL)` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_category_area_techniques_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
