# public.product_category_assignments_arquivo

> Vinculos de product_category_assignments que sairam da PCA (pacote F4a). Nada se apaga: a linha vem para ca antes de sair. Leitura so para admin.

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
| 1 | `id` | `uuid` | não |  |  |  |
| 2 | `product_id` | `uuid` | não |  |  |  |
| 3 | `category_id` | `uuid` | não |  |  |  |
| 4 | `is_primary` | `boolean` | sim |  |  |  |
| 5 | `display_order` | `integer` | sim |  |  |  |
| 6 | `created_at` | `timestamp with time zone` | sim |  |  |  |
| 7 | `arquivado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `motivo` | `text` | não |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_category_assignments_arquivo_pkey | PRIMARY KEY | `PRIMARY KEY (id, arquivado_em)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_category_assignments_arquivo_pkey | btree | id, arquivado_em | sim | sim |  | `CREATE UNIQUE INDEX product_category_assignments_arquivo_pkey ON public.product_category_assignments_arquivo USING btree (id, arquivado_em)` |


## Policies (RLS)

### `pca_arquivo_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
