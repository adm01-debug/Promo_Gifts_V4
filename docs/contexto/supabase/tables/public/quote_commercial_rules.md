# public.quote_commercial_rules

> Parametros comerciais do orcamento (linha unica). Editado pelo Coordenador Comercial e administradores.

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


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `singleton` | `boolean` | não | `true` |  |  |
| 3 | `default_discount_percent` | `numeric` | não | `10` |  | Desconto que o vendedor da sozinho quando nao tem excecao propria em seller_discount_limits. |
| 4 | `min_order_value` | `numeric` | não | `3500` |  |  |
| 5 | `min_order_mode` | `text` | não | `'avisar'::text` |  | avisar = so mostra o aviso; bloquear = abaixo do minimo so a gestao comercial envia ao cliente. |
| 6 | `updated_by` | `uuid` | sim |  |  |  |
| 7 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `validity_days` | `integer` | não | `7` |  | Validade da proposta em dias corridos: prazo padrao e maximo. O vendedor reduz, nunca aumenta. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| quote_commercial_rules_default_discount_percent_check | CHECK | `CHECK (default_discount_percent >= 0::numeric AND default_discount_percent <= 100::numeric)` |  |  | sim |
| quote_commercial_rules_min_order_mode_check | CHECK | `CHECK (min_order_mode = ANY (ARRAY['avisar'::text, 'bloquear'::text]))` |  |  | sim |
| quote_commercial_rules_min_order_value_check | CHECK | `CHECK (min_order_value >= 0::numeric)` |  |  | sim |
| quote_commercial_rules_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| quote_commercial_rules_singleton_check | CHECK | `CHECK (singleton)` |  |  | sim |
| quote_commercial_rules_singleton_key | UNIQUE | `UNIQUE (singleton)` |  |  | sim |
| quote_commercial_rules_updated_by_fkey | FOREIGN KEY | `FOREIGN KEY (updated_by) REFERENCES profiles(user_id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| quote_commercial_rules_validity_days_check | CHECK | `CHECK (validity_days >= 1 AND validity_days <= 90)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| quote_commercial_rules_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX quote_commercial_rules_pkey ON public.quote_commercial_rules USING btree (id)` |
| quote_commercial_rules_singleton_key | btree | singleton | sim | sim |  | `CREATE UNIQUE INDEX quote_commercial_rules_singleton_key ON public.quote_commercial_rules USING btree (singleton)` |


## Policies (RLS)

### `quote_commercial_rules_select`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(( SELECT auth.uid() AS uid) IS NOT NULL)` |
| WITH CHECK |  |

### `quote_commercial_rules_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_coord_or_above(( SELECT auth.uid() AS uid)) OR has_role(( SELECT auth.uid() AS uid), 'coordenador'::app_role))` |
| WITH CHECK | `(is_coord_or_above(( SELECT auth.uid() AS uid)) OR has_role(( SELECT auth.uid() AS uid), 'coordenador'::app_role))` |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_audit_quote_commercial_rules | AFTER | INSERT OR DELETE OR UPDATE | ROW | enabled | public.fn_audit_row_change |
| trg_propagate_default_discount | AFTER | UPDATE | ROW | enabled | public.fn_propagate_default_discount |
| trg_quote_commercial_rules_stamp | BEFORE | UPDATE | ROW | enabled | public.fn_quote_commercial_rules_stamp |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |


Grants por coluna:

| coluna | role | privilégios |
|---|---|---|
| default_discount_percent | authenticated | UPDATE |
| min_order_mode | authenticated | UPDATE |
| min_order_value | authenticated | UPDATE |
| validity_days | authenticated | UPDATE |
