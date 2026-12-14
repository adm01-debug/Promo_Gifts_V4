# public.product_families

> R1: siglas de família do código Promo. Só emite com status aprovada. Sigla nunca se reaproveita nem se apaga depois de aprovada.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 2 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |
| usada por views | public.v_r1_produto_familia |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `code` | `text` | não |  |  |  |
| 2 | `name` | `text` | não |  |  |  |
| 3 | `product_type` | `text` | sim |  |  |  |
| 4 | `material_group_id` | `uuid` | sim |  |  |  |
| 5 | `status` | `text` | não | `'proposta'::text` |  |  |
| 6 | `approved_at` | `timestamp with time zone` | sim |  |  |  |
| 7 | `approved_by` | `uuid` | sim |  |  |  |
| 8 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_families_aprovada_tem_aprovador | CHECK | `CHECK (status <> 'aprovada'::text OR approved_at IS NOT NULL AND approved_by IS NOT NULL)` |  |  | sim |
| product_families_code_formato | CHECK | `CHECK (code ~ '^[A-Z]{2,4}$'::text)` |  |  | sim |
| product_families_material_group_id_fkey | FOREIGN KEY | `FOREIGN KEY (material_group_id) REFERENCES material_groups(id)` | NO ACTION | NO ACTION | sim |
| product_families_name_nao_vazio | CHECK | `CHECK (btrim(name) <> ''::text)` |  |  | sim |
| product_families_pkey | PRIMARY KEY | `PRIMARY KEY (code)` |  |  | sim |
| product_families_status_valido | CHECK | `CHECK (status = ANY (ARRAY['proposta'::text, 'aprovada'::text, 'desativada'::text]))` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.product_code_counters | product_code_counters_family_code_fkey | family_code | NO ACTION |
| public.product_code_registry | product_code_registry_family_code_fkey | family_code | NO ACTION |
| public.product_family_rules | product_family_rules_family_code_fkey | family_code | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_families_pkey | btree | code | sim | sim |  | `CREATE UNIQUE INDEX product_families_pkey ON public.product_families USING btree (code)` |


## Policies (RLS)

### `product_families_all_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |

### `product_families_select_auth`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(( SELECT auth.uid() AS uid) IS NOT NULL)` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_product_families_guard | BEFORE | DELETE OR UPDATE | ROW | enabled | public.fn_product_families_guard |
| trg_product_families_sem_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.fn_product_families_guard |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
