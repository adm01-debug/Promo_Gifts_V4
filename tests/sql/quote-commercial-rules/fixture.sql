-- Espelho minimo do schema real que 20270103100000 toca.
create role anon; create role authenticated; create role service_role;
create schema auth;
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth, public to authenticated, anon, service_role;

create type public.app_role as enum ('dev', 'supervisor', 'admin', 'manager', 'agente', 'coordenador', 'vendedor');
create table public.profiles (user_id uuid primary key);
create table public.user_roles (
  user_id uuid not null, role public.app_role not null, granted_by uuid, unique (user_id, role)
);
create function public.is_coord_or_above(_user_id uuid default auth.uid()) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles
                  where user_id = _user_id and role in ('dev', 'supervisor', 'admin', 'manager')) $$;
create function public.has_role(_user_id uuid, _role public.app_role) returns boolean
  language sql stable set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
grant select on public.user_roles to authenticated;
create function public.user_is_org_member(org_id uuid) returns boolean
  language sql stable as $$ select org_id = '00000000-0000-0000-0000-0000000000f0'::uuid $$;

create table public.admin_audit_log (resource_type text, details jsonb, user_id uuid);
create function public.fn_audit_row_change() returns trigger language plpgsql security definer
  set search_path = public as $$
begin
  insert into public.admin_audit_log values (tg_table_name, jsonb_build_object('new', to_jsonb(new)), auth.uid());
  return coalesce(new, old);
end $$;

create table public.seller_discount_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(user_id) on delete cascade,
  max_discount_percent numeric not null default 5.0,
  approval_required_above numeric default 10.0,
  approval_required_above_amount numeric,
  notes text, set_by uuid,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create function public.fn_ensure_seller_discount_limit() returns trigger language plpgsql
  security definer set search_path = public as $$
begin
  if new.role = 'vendedor' then
    insert into public.seller_discount_limits (user_id, max_discount_percent, set_by, notes)
    values (new.user_id, 0, coalesce(new.granted_by, new.user_id),
      'Limite criado automaticamente quando user virou vendedor (A1-2). Admin deve configurar valor real.')
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;
create trigger trg_ensure_limit after insert on public.user_roles
  for each row execute function public.fn_ensure_seller_discount_limit();

create table public.products (id uuid primary key default gen_random_uuid(), cost_price numeric);
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-0000-0000-0000000000f0',
  status text default 'draft', valid_until date, sent_at timestamptz,
  subtotal numeric default 0, discount_percent numeric default 0, discount_amount numeric default 0,
  real_discount_percent numeric default 0, notes text
);
create table public.quote_items (
  id uuid primary key default gen_random_uuid(), quote_id uuid references public.quotes(id),
  product_id uuid, quantity integer, unit_price numeric
);
create function public.set_quote_sent_at() returns trigger language plpgsql as $$
begin
  if new.status = 'sent' and new.sent_at is null then new.sent_at := now(); end if;
  return new;
end $$;
create trigger trg_set_quote_sent_at before insert or update on public.quotes
  for each row execute function public.set_quote_sent_at();
grant select, insert, update on public.quotes, public.quote_items, public.seller_discount_limits to authenticated;

-- a = vendedor automatico (0%), b = excecao 5%, c = gestao 100%
insert into public.profiles values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.user_roles values ('00000000-0000-0000-0000-00000000000a', 'vendedor');
insert into public.user_roles values ('00000000-0000-0000-0000-00000000000c', 'admin');
insert into public.seller_discount_limits (user_id, max_discount_percent) values
  ('00000000-0000-0000-0000-00000000000b', 5), ('00000000-0000-0000-0000-00000000000c', 100);
-- orcamento antigo com validade de 14 dias, gravado antes da regra
insert into public.quotes (id, valid_until) values
  ('00000000-0000-0000-0000-000000000014', (now() at time zone 'America/Sao_Paulo')::date + 14);
