# public.supplier_freshness_config

> Limites de frescor por canal usados por v_supplier_freshness. honesto_desde: carimbos de variant_supplier_sources.last_synced_at anteriores a esta data foram gravados sem checar mudanca e nao contam como dado novo. ignorar_fornecedores: fornecedores sem rotina naquele canal.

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
| usada por views | public.v_supplier_freshness |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `canal` | `text` | não |  |  |  |
| 2 | `limite_atrasado_horas` | `integer` | não |  |  |  |
| 3 | `limite_parado_horas` | `integer` | não |  |  |  |
| 4 | `limite_falhas` | `integer` | sim |  |  |  |
| 5 | `severidade_parado` | `text` | não | `'warning'::text` |  |  |
| 6 | `honesto_desde` | `timestamp with time zone` | não | `now()` |  |  |
| 7 | `ignorar_fornecedores` | `uuid[]` | não | `'{}'::uuid[]` |  |  |
| 8 | `ativo` | `boolean` | não | `true` |  |  |
| 9 | `observacao` | `text` | sim |  |  |  |
| 10 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| supplier_freshness_config_canal_check | CHECK | `CHECK (canal = ANY (ARRAY['catalogo'::text, 'estoque'::text, 'preco'::text, 'site'::text, 'imagem'::text]))` |  |  | sim |
| supplier_freshness_config_check | CHECK | `CHECK (limite_parado_horas >= limite_atrasado_horas)` |  |  | sim |
| supplier_freshness_config_limite_atrasado_horas_check | CHECK | `CHECK (limite_atrasado_horas > 0)` |  |  | sim |
| supplier_freshness_config_limite_falhas_check | CHECK | `CHECK (limite_falhas IS NULL OR limite_falhas > 0)` |  |  | sim |
| supplier_freshness_config_pkey | PRIMARY KEY | `PRIMARY KEY (canal)` |  |  | sim |
| supplier_freshness_config_severidade_parado_check | CHECK | `CHECK (severidade_parado = ANY (ARRAY['critical'::text, 'warning'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| supplier_freshness_config_pkey | btree | canal | sim | sim |  | `CREATE UNIQUE INDEX supplier_freshness_config_pkey ON public.supplier_freshness_config USING btree (canal)` |


## Policies (RLS)

### `supplier_freshness_config_admin_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |

### `supplier_freshness_config_service`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
