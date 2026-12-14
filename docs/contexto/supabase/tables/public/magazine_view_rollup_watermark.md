# public.magazine_view_rollup_watermark

> MANTIDO (catalogado 2026-12-09): Linha única que guarda até onde as visualizações públicas da revista já foram somadas, para a soma horária não contar duas | Uso: Cron magazine-view-rollup-hourly (5 * * * *, cron_jobs.json) chama public.magazine_rollup_view_counts(), que lê e atualiza a tabela (baseline:66926-66956).… || Anterior: Registro singleton de marca d’água que coordena o processamento exactly-once dos eventos públicos de visualização para atualizar view_count.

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
| 1 | `id` | `boolean` | não | `true` |  |  |
| 2 | `last_rolled_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| magazine_view_rollup_watermark_id_check | CHECK | `CHECK (id)` |  |  | sim |
| magazine_view_rollup_watermark_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| magazine_view_rollup_watermark_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX magazine_view_rollup_watermark_pkey ON public.magazine_view_rollup_watermark USING btree (id)` |


## Policies (RLS)

### `admin_only`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))` |
| WITH CHECK | `is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
