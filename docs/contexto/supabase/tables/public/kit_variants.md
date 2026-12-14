# public.kit_variants

> Variações nomeadas de um kit mestre, com snapshots de caixa/itens/personalização, quantidade, preço e ordenação próprios.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 4 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `kit_master_id` | `uuid` | não |  |  |  |
| 3 | `label` | `text` | não |  |  |  |
| 4 | `sort_order` | `integer` | não | `0` |  |  |
| 5 | `box_data` | `jsonb` | sim |  |  |  |
| 6 | `items_data` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 7 | `personalization_data` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 8 | `kit_quantity` | `integer` | não | `1` |  |  |
| 9 | `total_price` | `numeric(12,2)` | não | `0` |  |  |
| 10 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 11 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| kit_variants_kit_master_id_fkey | FOREIGN KEY | `FOREIGN KEY (kit_master_id) REFERENCES custom_kits(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| kit_variants_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_kit_variants_kit_master_id | btree | kit_master_id | não | sim |  | `CREATE INDEX idx_kit_variants_kit_master_id ON public.kit_variants USING btree (kit_master_id)` |
| kit_variants_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX kit_variants_pkey ON public.kit_variants USING btree (id)` |


## Policies (RLS)

### `Owner can delete variants`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM custom_kits k   WHERE ((k.id = kit_variants.kit_master_id) AND (k.user_id = ( SELECT auth.uid() AS uid)))))` |
| WITH CHECK |  |

### `kit_variants_insert_owner_or_editor`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | public |
| USING |  |
| WITH CHECK | `((EXISTS ( SELECT 1    FROM custom_kits k   WHERE ((k.id = kit_variants.kit_master_id) AND (k.user_id = ( SELECT auth.uid() AS uid))))) OR is_kit_editor(kit_master_id, ( SELECT auth.uid() AS uid)))` |

### `kit_variants_select_owner_collab_or_admin`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `((EXISTS ( SELECT 1    FROM custom_kits k   WHERE ((k.id = kit_variants.kit_master_id) AND (k.user_id = ( SELECT auth.uid() AS uid))))) OR is_admin(( SELECT auth.uid() AS uid)) OR is_kit_viewer(kit_master_id, ( SELECT auth.uid() AS uid)))` |
| WITH CHECK |  |

### `kit_variants_update_owner_or_editor`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | public |
| USING | `((EXISTS ( SELECT 1    FROM custom_kits k   WHERE ((k.id = kit_variants.kit_master_id) AND (k.user_id = ( SELECT auth.uid() AS uid))))) OR is_kit_editor(kit_master_id, ( SELECT auth.uid() AS uid)))` |
| WITH CHECK | `((EXISTS ( SELECT 1    FROM custom_kits k   WHERE ((k.id = kit_variants.kit_master_id) AND (k.user_id = ( SELECT auth.uid() AS uid))))) OR is_kit_editor(kit_master_id, ( SELECT auth.uid() AS uid)))` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
