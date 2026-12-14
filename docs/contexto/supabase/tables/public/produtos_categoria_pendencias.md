# public.produtos_categoria_pendencias

> Produtos ativos cuja categoria exige escolha humana (pacote F4a). Só admin lê. A rotina nunca decide por pessoa: categoria travada (locked_fields) ou Prata humana não muda.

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
| 2 | `product_id` | `uuid` | não |  |  |  |
| 3 | `motivo` | `text` | não |  |  |  |
| 4 | `categoria_atual_id` | `uuid` | sim |  |  |  |
| 5 | `categoria_sugerida_id` | `uuid` | sim |  |  |  |
| 6 | `detalhe` | `text` | sim |  |  |  |
| 7 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `resolvido_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| produtos_categoria_pendencias_categoria_atual_id_fkey | FOREIGN KEY | `FOREIGN KEY (categoria_atual_id) REFERENCES categories(id)` | NO ACTION | NO ACTION | sim |
| produtos_categoria_pendencias_categoria_sugerida_id_fkey | FOREIGN KEY | `FOREIGN KEY (categoria_sugerida_id) REFERENCES categories(id)` | NO ACTION | NO ACTION | sim |
| produtos_categoria_pendencias_motivo_check | CHECK | `CHECK (motivo = ANY (ARRAY['outros_sem_destino'::text, 'inativa_sem_substituta'::text, 'vinculo_em_categoria_inativa_travado'::text, 'trava_humana_principal_diverge'::text, 'sem_principal_na_pca'::text]))` |  |  | sim |
| produtos_categoria_pendencias_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| produtos_categoria_pendencias_product_id_fkey | FOREIGN KEY | `FOREIGN KEY (product_id) REFERENCES products(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_pcp_motivo | btree | motivo | não | sim | `(resolvido_em IS NULL)` | `CREATE INDEX idx_pcp_motivo ON public.produtos_categoria_pendencias USING btree (motivo) WHERE (resolvido_em IS NULL)` |
| produtos_categoria_pendencias_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX produtos_categoria_pendencias_pkey ON public.produtos_categoria_pendencias USING btree (id)` |
| uq_pcp_produto_motivo_aberta | btree | product_id, motivo | sim | sim | `(resolvido_em IS NULL)` | `CREATE UNIQUE INDEX uq_pcp_produto_motivo_aberta ON public.produtos_categoria_pendencias USING btree (product_id, motivo) WHERE (resolvido_em IS NULL)` |


## Policies (RLS)

### `pcp_select_admin`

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
