# public.ci_vitality_alerts

> Alertas de vitalidade da CI. No maximo um aberto por (repo, veredito); fechado automaticamente quando a verificacao seguinte volta a ok.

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
| 2 | `repo` | `text` | não |  |  |  |
| 3 | `verdict` | `text` | não |  |  |  |
| 4 | `reason` | `text` | não |  |  |  |
| 5 | `aberto_em` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `resolvido_em` | `timestamp with time zone` | sim |  |  |  |
| 7 | `snapshot_id` | `uuid` | sim |  |  |  |
| 8 | `detalhe` | `jsonb` | não | `'{}'::jsonb` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ci_vitality_alerts_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| ci_vitality_alerts_snapshot_id_fkey | FOREIGN KEY | `FOREIGN KEY (snapshot_id) REFERENCES ci_vitality_snapshots(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ci_vitality_alerts_aberto_idx | btree | repo, aberto_em | não | sim | `(resolvido_em IS NULL)` | `CREATE INDEX ci_vitality_alerts_aberto_idx ON public.ci_vitality_alerts USING btree (repo, aberto_em DESC) WHERE (resolvido_em IS NULL)` |
| ci_vitality_alerts_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX ci_vitality_alerts_pkey ON public.ci_vitality_alerts USING btree (id)` |
| ci_vitality_alerts_um_aberto_idx | btree | repo, verdict | sim | sim | `(resolvido_em IS NULL)` | `CREATE UNIQUE INDEX ci_vitality_alerts_um_aberto_idx ON public.ci_vitality_alerts USING btree (repo, verdict) WHERE (resolvido_em IS NULL)` |


## Policies (RLS)

### `ci_vitality_alerts_service_only`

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
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
