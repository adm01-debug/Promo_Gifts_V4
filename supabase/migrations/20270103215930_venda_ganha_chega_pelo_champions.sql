-- Negocio vira "ganho" pelo mesmo caminho do orcamento aprovado: o retorno do Promo Champions.
--
-- Rollback: supabase/rollbacks/20270103215930_rollback.sql
--
-- Pessoa logada nao marca nem cria negocio ganho a mao; so passa quando o orcamento ligado a ele ja esta aprovado ou
-- convertido, status que so o Champions grava. "Perdido" e as outras etapas nao mudam. Quando o Champions aprova ou recusa
-- o orcamento, o negocio ligado a ele acompanha. Hoje ha 0 negocios. Reaplicavel.

create or replace function public.fn_crm_deals_ganho_pelo_champions()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if (new.stage = 'won' or new.status = 'won')
     and (tg_op = 'INSERT' or (old.stage, old.status) is distinct from (new.stage, new.status))
     and auth.uid() is not null
     and not exists (select 1 from quotes q where q.id = new.quote_id and q.status in ('approved', 'converted')) then
    raise exception 'Venda ganha é registrada no Promo Champions e aparece aqui sozinha.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_crm_deals_ganho_pelo_champions() from public, anon, authenticated;
drop trigger if exists trg_crm_deals_ganho_pelo_champions on public.crm_deals;
create trigger trg_crm_deals_ganho_pelo_champions before insert or update on public.crm_deals
  for each row execute function public.fn_crm_deals_ganho_pelo_champions();

create or replace function public.fn_crm_deals_segue_orcamento()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_etapa text := case when new.status in ('approved', 'converted') then 'won' else 'lost' end;
begin
  update crm_deals
     set stage = v_etapa, status = v_etapa, stage_source = 'quote', closed_at = coalesce(closed_at, now()), updated_at = now()
   where quote_id = new.id and deleted_at is null and status is distinct from v_etapa;
  return null;
end;
$$;
revoke all on function public.fn_crm_deals_segue_orcamento() from public, anon, authenticated;
drop trigger if exists trg_quotes_negocio_acompanha on public.quotes;
create trigger trg_quotes_negocio_acompanha after update of status on public.quotes
  for each row when (old.status is distinct from new.status and new.status in ('approved', 'converted', 'rejected'))
  execute function public.fn_crm_deals_segue_orcamento();
