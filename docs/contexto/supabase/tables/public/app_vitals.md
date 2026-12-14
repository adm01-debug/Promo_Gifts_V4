# public.app_vitals

> Web Vitals reais (LCP/CLS/INP/TTFB) enviados pelo front via edge app-vitals-ingest -> record_app_vital(). Sem PII (rota normalizada). Leitura só admin/dev (get_app_health_summary). Retenção 30 dias (cron app_vitals_purge_weekly).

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
| 2 | `metric_name` | `text` | não |  |  |  |
| 3 | `metric_value` | `double precision` | não |  |  |  |
| 4 | `rating` | `text` | sim |  |  |  |
| 5 | `request_id` | `text` | sim |  |  |  |
| 6 | `page_url` | `text` | sim |  |  |  |
| 7 | `user_agent` | `text` | sim |  |  |  |
| 8 | `user_id` | `uuid` | sim |  |  |  |
| 9 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| app_vitals_metric_name_check | CHECK | `CHECK (char_length(metric_name) >= 1 AND char_length(metric_name) <= 32)` |  |  | sim |
| app_vitals_metric_value_check | CHECK | `CHECK (metric_value >= 0::double precision)` |  |  | sim |
| app_vitals_page_url_check | CHECK | `CHECK (page_url IS NULL OR char_length(page_url) <= 512)` |  |  | sim |
| app_vitals_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| app_vitals_rating_check | CHECK | `CHECK (rating IS NULL OR (rating = ANY (ARRAY['good'::text, 'needs-improvement'::text, 'poor'::text])))` |  |  | sim |
| app_vitals_request_id_check | CHECK | `CHECK (request_id IS NULL OR char_length(request_id) <= 128)` |  |  | sim |
| app_vitals_user_agent_check | CHECK | `CHECK (user_agent IS NULL OR char_length(user_agent) <= 512)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| app_vitals_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX app_vitals_pkey ON public.app_vitals USING btree (id)` |
| idx_app_vitals_created_at_metric | btree | created_at, metric_name | não | sim |  | `CREATE INDEX idx_app_vitals_created_at_metric ON public.app_vitals USING btree (created_at, metric_name)` |


## Policies (RLS)

### `Admins can view app vitals`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((auth.jwt() ->> 'role'::text) = ANY (ARRAY['admin'::text, 'dev'::text, 'supervisor'::text]))` |
| WITH CHECK |  |

### `app_vitals_select_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'dev'::app_role))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
