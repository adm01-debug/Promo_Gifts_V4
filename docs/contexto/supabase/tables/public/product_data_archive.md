# public.product_data_archive

> Cópia das linhas apagadas das tabelas filhas de produto (gatilho trg_arquivo_*). Sem FK, imutável, leitura só para admin. Regra do dono 08/12/2026: nunca apagar os dados dos produtos.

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
| 1 | `id` | `bigint` | não |  | a |  |
| 2 | `tabela` | `text` | não |  |  | schema.tabela de origem |
| 3 | `linha` | `jsonb` | não |  |  | to_jsonb(OLD) da linha apagada |
| 4 | `apagado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 5 | `apagado_por` | `uuid` | sim |  |  | auth.uid() de quem apagou (NULL em rotina sem usuário) |
| 6 | `papel_db` | `text` | sim |  |  | papel efetivo do banco (current_setting(role)); current_user dentro de SECURITY DEFINER seria sempre o dono |
| 7 | `origem` | `text` | sim |  |  | app.write_source da sessão (pipeline, migration, ...) |
| 8 | `product_id` | `uuid` | sim |  |  | linha->>product_id quando existir e for uuid |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_data_archive_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_data_archive_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX product_data_archive_pkey ON public.product_data_archive USING btree (id)` |
| product_data_archive_product_idx | btree | product_id, apagado_em | não | sim | `(product_id IS NOT NULL)` | `CREATE INDEX product_data_archive_product_idx ON public.product_data_archive USING btree (product_id, apagado_em) WHERE (product_id IS NOT NULL)` |
| product_data_archive_tabela_idx | btree | tabela, apagado_em | não | sim |  | `CREATE INDEX product_data_archive_tabela_idx ON public.product_data_archive USING btree (tabela, apagado_em)` |


## Policies (RLS)

### `product_data_archive_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_product_data_archive_imutavel | BEFORE | DELETE OR UPDATE | ROW | enabled | public.fn_product_data_archive_imutavel |
| trg_product_data_archive_imutavel_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.fn_product_data_archive_imutavel |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
