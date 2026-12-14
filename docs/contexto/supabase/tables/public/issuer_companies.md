# public.issuer_companies

> DD-133: empresas emissoras/faturadoras da Promo (razao social + CNPJ do rodape da proposta). Cadastro preenchido pelo dono.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `legal_name` | `text` | não |  |  |  |
| 3 | `trade_name` | `text` | sim |  |  |  |
| 4 | `cnpj` | `text` | não |  |  |  |
| 5 | `sort_order` | `integer` | não | `0` |  |  |
| 6 | `archived_at` | `timestamp with time zone` | sim |  |  |  |
| 7 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| issuer_companies_cnpj_check | CHECK | `CHECK (cnpj ~ '^[0-9A-Z]{14}$'::text)` |  |  | sim |
| issuer_companies_cnpj_key | UNIQUE | `UNIQUE (cnpj)` |  |  | sim |
| issuer_companies_legal_name_check | CHECK | `CHECK (btrim(legal_name) <> ''::text)` |  |  | sim |
| issuer_companies_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.quotes | quotes_issuer_company_id_fkey | issuer_company_id | RESTRICT |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| issuer_companies_cnpj_key | btree | cnpj | sim | sim |  | `CREATE UNIQUE INDEX issuer_companies_cnpj_key ON public.issuer_companies USING btree (cnpj)` |
| issuer_companies_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX issuer_companies_pkey ON public.issuer_companies USING btree (id)` |


## Policies (RLS)

### `issuer_companies_admin_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` |

### `issuer_companies_admin_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` |
| WITH CHECK | `has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` |

### `issuer_companies_auth_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `true` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_issuer_companies_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
