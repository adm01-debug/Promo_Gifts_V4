# public.tags

> Catálogo de tags da aplicação, com escopo organizacional, nome/slug, cor e estado. A associação de tags a produtos é mantida em public.product_tags. Mantém também o contexto das correções de RLS registradas anteriormente.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 6 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |
| usada por views | public.v_product_tags_public, public.v_products_with_tags, public.v_super_filtro_options, public.v_tags_public |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  | Identificador UUID da tag. |
| 2 | `organization_id` | `uuid` | não |  |  | Organização à qual a tag pertence. |
| 3 | `name` | `character varying(100)` | não |  |  | Nome de exibição da tag. |
| 4 | `slug` | `character varying(100)` | não |  |  | Slug da tag para identificação em URLs ou integrações. |
| 5 | `color_hex` | `character varying(7)` | sim |  |  | Cor da tag em formato hexadecimal, quando informada. |
| 6 | `description` | `text` | sim |  |  | Descrição da tag. |
| 7 | `usage_count` | `integer` | sim | `0` |  | Contagem de usos da tag, mantida como valor agregado. |
| 8 | `is_active` | `boolean` | sim | `true` |  | Indica se a tag está ativa para uso. |
| 9 | `created_at` | `timestamp with time zone` | sim | `now()` |  | Data e hora de criação da tag. |
| 10 | `updated_at` | `timestamp with time zone` | sim | `now()` |  | Data e hora da última atualização da tag. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tags_organization_id_fkey | FOREIGN KEY | `FOREIGN KEY (organization_id) REFERENCES organizations(id)` | NO ACTION | NO ACTION | sim |
| tags_organization_id_slug_key | UNIQUE | `UNIQUE (organization_id, slug)` |  |  | sim |
| tags_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.product_tags | product_tags_tag_id_fkey | tag_id | CASCADE |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_tags_slug_active | btree | slug | não | sim | `(is_active = true)` | `CREATE INDEX idx_tags_slug_active ON public.tags USING btree (slug) WHERE (is_active = true)` |
| idx_tags_slug_org_unique | btree | slug, organization_id | sim | sim |  | `CREATE UNIQUE INDEX idx_tags_slug_org_unique ON public.tags USING btree (slug, organization_id)` |
| tags_organization_id_slug_key | btree | organization_id, slug | sim | sim |  | `CREATE UNIQUE INDEX tags_organization_id_slug_key ON public.tags USING btree (organization_id, slug)` |
| tags_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tags_pkey ON public.tags USING btree (id)` |


## Policies (RLS)

### `tags_anon_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | anon |
| USING | `(is_active = true)` |
| WITH CHECK |  |

### `tags_oa_del`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_org_owner_or_admin(organization_id)` |
| WITH CHECK |  |

### `tags_oa_ins`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `is_org_owner_or_admin(organization_id)` |

### `tags_oa_upd`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_org_owner_or_admin(organization_id)` |
| WITH CHECK | `is_org_owner_or_admin(organization_id)` |

### `tags_select_org`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `user_belongs_to_org(organization_id)` |
| WITH CHECK |  |

### `tags_select_public`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | anon, authenticated |
| USING | `true` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| set_updated_at_trigger | BEFORE | UPDATE | ROW | enabled | public.set_updated_at |


## Grants

| role | privilégios |
|---|---|
| anon | SELECT |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
