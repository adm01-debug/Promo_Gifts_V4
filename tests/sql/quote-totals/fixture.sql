-- Tabelas minimas do calculo do orcamento, com as colunas e os gatilhos que a migration usa.
do $$ begin
  create role anon; create role authenticated; create role service_role;
exception when duplicate_object then null; end $$;

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft',
  subtotal numeric(10,2), discount_percent numeric(5,2), discount_amount numeric(10,2) check (discount_amount >= 0),
  shipping_type text, shipping_cost numeric(10,2), total numeric(10,2) check (total >= 0),
  negotiation_markup_percent numeric(5,2) default 0, real_subtotal numeric(10,2), real_discount_percent numeric(5,2),
  updated_at timestamptz default now()
);
create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  quantity integer not null, unit_price numeric(10,2) not null,
  personalization_cost numeric(10,2), has_personalization boolean default false,
  product_variant_id uuid, updated_at timestamptz default now()
);
create table public.quote_item_personalizations (
  id uuid primary key default gen_random_uuid(),
  quote_item_id uuid not null references public.quote_items(id) on delete cascade,
  total_cost numeric(10,2)
);

create function public.fn_quotes_recalc_subtotal_from_items() returns trigger language plpgsql as $$ begin return coalesce(new, old); end $$;
create function public.fn_qip_propagate_to_quote_items() returns trigger language plpgsql as $$ begin return coalesce(new, old); end $$;
create function public.fn_quotes_calc_real_values() returns trigger language plpgsql as $$ begin return new; end $$;
create trigger trg_quotes_recalc_from_items after insert or delete or update on public.quote_items
  for each row execute function public.fn_quotes_recalc_subtotal_from_items();
create trigger trg_qip_propagate after insert or delete or update on public.quote_item_personalizations
  for each row execute function public.fn_qip_propagate_to_quote_items();
create trigger trg_quotes_calc_real_values
  before insert or update of subtotal, discount_amount, negotiation_markup_percent on public.quotes
  for each row execute function public.fn_quotes_calc_real_values();
