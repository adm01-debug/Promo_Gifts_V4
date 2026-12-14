# public.esteira_rpcs_protegidas

> RPCs internas da esteira (medallion/ETL) que nao podem ser executaveis por anon/authenticated. Mantida pelo relock automatico 20261214140000.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | sim |
| policies | 0 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `assinatura` | `text` | não |  |  |  |
| 2 | `motivo` | `text` | não | `'pipeline ETL interno - nao exposta a authenticated'::text` |  |  |
| 3 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| esteira_rpcs_protegidas_pkey | PRIMARY KEY | `PRIMARY KEY (assinatura)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| esteira_rpcs_protegidas_pkey | btree | assinatura | sim | sim |  | `CREATE UNIQUE INDEX esteira_rpcs_protegidas_pkey ON public.esteira_rpcs_protegidas USING btree (assinatura)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
