# public.supplier_freshness_alert_log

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
| 1 | `id` | `bigint` | não |  | a |  |
| 2 | `supplier_id` | `uuid` | não |  |  |  |
| 3 | `canal` | `text` | não |  |  |  |
| 4 | `situacao` | `text` | não |  |  |  |
| 5 | `severidade` | `text` | não |  |  |  |
| 6 | `mensagem` | `text` | não |  |  |  |
| 7 | `ultimo_dado_novo_em` | `timestamp with time zone` | sim |  |  |  |
| 8 | `atraso_horas` | `numeric` | sim |  |  |  |
| 9 | `falhas` | `bigint` | sim |  |  |  |
| 10 | `aberto_em` | `timestamp with time zone` | não | `now()` |  |  |
| 11 | `ultima_confirmacao_em` | `timestamp with time zone` | não | `now()` |  |  |
| 12 | `resolvido_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| supplier_freshness_alert_log_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| supplier_freshness_alert_log_supplier_id_fkey | FOREIGN KEY | `FOREIGN KEY (supplier_id) REFERENCES suppliers(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_supplier_freshness_alert_aberto | btree | aberto_em | não | sim |  | `CREATE INDEX idx_supplier_freshness_alert_aberto ON public.supplier_freshness_alert_log USING btree (aberto_em DESC)` |
| supplier_freshness_alert_log_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX supplier_freshness_alert_log_pkey ON public.supplier_freshness_alert_log USING btree (id)` |
| uq_supplier_freshness_alert_open | btree | supplier_id, canal | sim | sim | `(resolvido_em IS NULL)` | `CREATE UNIQUE INDEX uq_supplier_freshness_alert_open ON public.supplier_freshness_alert_log USING btree (supplier_id, canal) WHERE (resolvido_em IS NULL)` |


## Policies (RLS)

### `supplier_freshness_alert_admin_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |

### `supplier_freshness_alert_service`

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
