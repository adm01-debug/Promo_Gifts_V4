-- Rollback de 20261221120000_crm_deals_quote_sync.sql
DROP FUNCTION IF EXISTS public.fn_sync_quote_to_crm(uuid, text);

ALTER TABLE IF EXISTS public.quotes DROP CONSTRAINT IF EXISTS quotes_crm_deal_id_fkey;
DROP INDEX IF EXISTS public.quotes_crm_deal_id_idx;
ALTER TABLE IF EXISTS public.quotes DROP COLUMN IF EXISTS crm_synced_at;
ALTER TABLE IF EXISTS public.quotes DROP COLUMN IF EXISTS crm_deal_id;

DROP POLICY IF EXISTS crm_deal_items_select_from_deal ON public.crm_deal_items;
DROP POLICY IF EXISTS crm_deals_select_linked ON public.crm_deals;
DROP TABLE IF EXISTS public.crm_deal_items;
DROP TABLE IF EXISTS public.crm_deals;