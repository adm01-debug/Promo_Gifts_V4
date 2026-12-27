# public.crm_deals

> Negocio (deal) do CRM interno da Promo Brindes. Substituto do deal do Bitrix24. Nasce de um orcamento (quote_id preenchido) ou avulso (quote_id NULL, source = manual).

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
| 2 | `quote_id` | `uuid` | sim |  |  |  |
| 3 | `deal_number` | `bigint` | não |  | d |  |
| 4 | `organization_id` | `uuid` | sim |  |  |  |
| 5 | `title` | `text` | não |  |  |  |
| 6 | `stage` | `text` | não | `'new'::text` |  | Etapa do funil: new, qualified, proposal_sent, negotiation, won, lost (derivada de quotes.status no envio). |
| 7 | `status` | `text` | não | `'open'::text` |  | open enquanto o negócio está em disputa; won/lost quando fecha. |
| 8 | `amount` | `numeric(14,2)` | não | `0` |  |  |
| 9 | `currency` | `text` | não | `'BRL'::text` |  |  |
| 10 | `quote_number` | `text` | sim |  |  |  |
| 11 | `client_id` | `uuid` | sim |  |  |  |
| 12 | `contact_id` | `uuid` | sim |  |  |  |
| 13 | `client_name` | `text` | sim |  |  |  |
| 14 | `client_company` | `text` | sim |  |  |  |
| 15 | `client_email` | `text` | sim |  |  |  |
| 16 | `client_phone` | `text` | sim |  |  |  |
| 17 | `seller_id` | `uuid` | sim |  |  |  |
| 18 | `pdf_url` | `text` | sim |  |  | Link assinado (7 dias) do PDF da proposta enviado ao cliente. |
| 19 | `source` | `text` | não | `'promo_gifts'::text` |  | promo_gifts = criado pelo envio do orcamento ao CRM; manual = criado pelo vendedor direto no CRM (inclusive negocio que sobreviveu ao orcamento apagado). |
| 20 | `created_by` | `uuid` | sim | `auth.uid()` |  |  |
| 21 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 22 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 23 | `last_synced_at` | `timestamp with time zone` | não | `now()` |  |  |
| 24 | `closed_at` | `timestamp with time zone` | sim |  |  |  |
| 25 | `deleted_at` | `timestamp with time zone` | sim |  |  | Soft-delete: null = negócio ativo. Leitura (RLS/hooks) filtra deleted_at IS NULL. |
| 26 | `stage_source` | `text` | não | `'quote'::text` |  | Origem da etapa atual: quote (derivada do status do orçamento no envio) ou manual (movida na tela de negócios). |
| 27 | `quote_deleted_at` | `timestamp with time zone` | sim |  |  | Preenchido quando o orcamento de origem foi apagado e o negocio foi preservado (quote_id virou NULL e source virou manual). |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| crm_deals_amount_check | CHECK | `CHECK (amount >= 0::numeric)` |  |  | sim |
| crm_deals_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| crm_deals_quote_id_fkey | FOREIGN KEY | `FOREIGN KEY (quote_id) REFERENCES quotes(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| crm_deals_quote_ou_manual_ck | CHECK | `CHECK (quote_id IS NOT NULL OR source = 'manual'::text)` |  |  | sim |
| crm_deals_stage_check | CHECK | `CHECK (stage = ANY (ARRAY['new'::text, 'qualified'::text, 'proposal_sent'::text, 'negotiation'::text, 'won'::text, 'lost'::text]))` |  |  | sim |
| crm_deals_stage_source_check | CHECK | `CHECK (stage_source = ANY (ARRAY['quote'::text, 'manual'::text]))` |  |  | sim |
| crm_deals_status_check | CHECK | `CHECK (status = ANY (ARRAY['open'::text, 'won'::text, 'lost'::text]))` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.crm_deal_items | crm_deal_items_deal_id_fkey | deal_id | CASCADE |
| public.quotes | quotes_crm_deal_id_fkey | crm_deal_id | SET NULL |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| crm_deals_ativos_idx | btree | id | não | sim | `(deleted_at IS NULL)` | `CREATE INDEX crm_deals_ativos_idx ON public.crm_deals USING btree (id) WHERE (deleted_at IS NULL)` |
| crm_deals_client_idx | btree | client_id | não | sim |  | `CREATE INDEX crm_deals_client_idx ON public.crm_deals USING btree (client_id)` |
| crm_deals_created_at_idx | btree | created_at | não | sim |  | `CREATE INDEX crm_deals_created_at_idx ON public.crm_deals USING btree (created_at DESC)` |
| crm_deals_deal_number_key | btree | deal_number | sim | sim |  | `CREATE UNIQUE INDEX crm_deals_deal_number_key ON public.crm_deals USING btree (deal_number)` |
| crm_deals_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX crm_deals_pkey ON public.crm_deals USING btree (id)` |
| crm_deals_quote_id_unique | btree | quote_id | sim | sim | `(quote_id IS NOT NULL)` | `CREATE UNIQUE INDEX crm_deals_quote_id_unique ON public.crm_deals USING btree (quote_id) WHERE (quote_id IS NOT NULL)` |
| crm_deals_seller_idx | btree | seller_id | não | sim |  | `CREATE INDEX crm_deals_seller_idx ON public.crm_deals USING btree (seller_id)` |
| crm_deals_stage_idx | btree | stage | não | sim |  | `CREATE INDEX crm_deals_stage_idx ON public.crm_deals USING btree (stage)` |


## Policies (RLS)

### `crm_deals_select_linked`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((deleted_at IS NULL) AND (is_coord_or_above(( SELECT auth.uid() AS uid)) OR is_supervisor_or_above(( SELECT auth.uid() AS uid)) OR (seller_id = ( SELECT auth.uid() AS uid)) OR (created_by = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1    FROM quotes q   WHERE ((q.id = crm_deals.quote_id) AND ((q.seller_id = ( SELECT auth.uid() AS uid)) OR (q.created_by = ( SELECT auth.uid() AS uid)) OR (q.assigned_to = ( SELECT auth.uid() AS uid))))))))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_crm_deal_preserva_orcamento | BEFORE | UPDATE | ROW | enabled | public.fn_crm_deal_preserva_orcamento_removido |


## Grants

| role | privilégios |
|---|---|
| authenticated | SELECT |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
