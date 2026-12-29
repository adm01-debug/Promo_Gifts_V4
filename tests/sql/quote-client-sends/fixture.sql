-- Minimo do banco de que a migration 20261226143000 depende. Nao e o schema real: so o que ela toca.

-- A imagem postgres:17 pura nao traz os roles do Supabase; a fixture os usa logo abaixo.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

create schema auth;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

create table public.organizations (id uuid primary key);
create table public.org_members (organization_id uuid, user_id uuid, coord boolean default false);
create function public.user_is_org_member(p_org uuid) returns boolean language sql stable security definer
  set search_path = '' as $$ select exists (select 1 from public.org_members m where m.organization_id = p_org and m.user_id = auth.uid()) $$;
create function public.is_coord_or_above(p_user uuid) returns boolean language sql stable security definer
  set search_path = '' as $$ select exists (select 1 from public.org_members m where m.user_id = p_user and m.coord) $$;

create table public.quotes (
  id uuid primary key, quote_number text not null, organization_id uuid not null references public.organizations(id),
  client_id uuid, contact_id uuid, seller_id uuid not null, created_by uuid, assigned_to uuid,
  status text default 'draft', total numeric(10,2), valid_until date
);

insert into public.organizations values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2');
insert into public.org_members values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', false), -- vendedor dono
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000002', false), -- colega sem relacao
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000003', true),  -- coordenador
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000004', true);  -- coordenador de OUTRA organizacao
insert into public.quotes (id, quote_number, organization_id, client_id, contact_id, seller_id, total, valid_until) values
  ('00000000-0000-0000-0000-00000000c001', '10001/26', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-000000000001', 1234.50, '2027-01-15'),
  ('00000000-0000-0000-0000-00000000c002', '10002/26', '00000000-0000-0000-0000-0000000000a1',
   null, null, '00000000-0000-0000-0000-000000000001', 10, null),
  ('00000000-0000-0000-0000-00000000c003', '10003/26', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-00000000e001', null, '00000000-0000-0000-0000-000000000001', 50, null);
grant select on public.quotes, public.organizations to authenticated; -- em producao a RLS de quotes ainda filtra
