# public.product_publication_holds

> Portão de qualidade (20261209070000): produto novo da esteira sem imagem ou sem preço fica fora do site até ter os dois. released_at preenchido = publicado automaticamente. Nunca apagar linhas.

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
| 1 | `product_id` | `uuid` | não |  |  |  |
| 2 | `reasons` | `text[]` | não | `'{}'::text[]` |  | Motivos atuais da espera: sem_imagem, sem_preco. Vazio depois da liberação. |
| 3 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 4 | `released_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| product_publication_holds_pkey | PRIMARY KEY | `PRIMARY KEY (product_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| product_publication_holds_open_idx | btree | created_at | não | sim | `(released_at IS NULL)` | `CREATE INDEX product_publication_holds_open_idx ON public.product_publication_holds USING btree (created_at) WHERE (released_at IS NULL)` |
| product_publication_holds_pkey | btree | product_id | sim | sim |  | `CREATE UNIQUE INDEX product_publication_holds_pkey ON public.product_publication_holds USING btree (product_id)` |


## Policies (RLS)

### `product_publication_holds_admin_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_above(auth.uid())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
