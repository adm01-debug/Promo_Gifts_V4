-- So o que a migration 20270103110000 toca. A malha de eventos vem do kit real (20270101000000).
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
create table public.organizations (id uuid primary key);
create table public.org_members (organization_id uuid, user_id uuid, coord boolean);
create function public.user_is_org_member(p_org uuid) returns boolean language sql stable security definer
  set search_path = '' as $$ select exists (select 1 from public.org_members m where m.organization_id = p_org and m.user_id = auth.uid()) $$;
create function public.is_coord_or_above(p_user uuid) returns boolean language sql stable security definer
  set search_path = '' as $$ select exists (select 1 from public.org_members m where m.user_id = p_user and m.coord) $$;
create table public.quotes (
  id uuid primary key, quote_number text not null, organization_id uuid not null references public.organizations(id),
  client_id uuid, contact_id uuid, seller_id uuid not null, created_by uuid, assigned_to uuid,
  status text default 'pending', total numeric(10,2), valid_until date, last_sent_at timestamptz
);
-- representa as travas adiadas de quotes (desconto, pedido minimo)
create function public.trava_teste() returns trigger language plpgsql as $$
begin
  if new.status = 'sent' and new.total < 5 then raise exception 'abaixo do mínimo' using errcode = '23514'; end if;
  return null;
end $$;
create constraint trigger trava_teste after insert or update on public.quotes
  deferrable initially deferred for each row execute function public.trava_teste();

insert into public.organizations values ('00000000-0000-0000-0000-0000000000a1');
insert into public.org_members values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', false),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000002', false);
insert into public.quotes (id, quote_number, organization_id, client_id, seller_id, status, total, valid_until)
select ('00000000-0000-0000-0000-00000000c00' || n)::uuid, n || '/26', '00000000-0000-0000-0000-0000000000a1',
       case when n <> 5 then '00000000-0000-0000-0000-00000000e001'::uuid end,
       '00000000-0000-0000-0000-000000000001', st, tot, current_date + dias
  from (values (1, 'pending', 1234.50, 7), (2, 'draft', 100, 7), (3, 'pending', 100, -3),
               (4, 'pending', 1, 7), (5, 'viewed', 100, 7), (6, 'pending', 100, 7)) v(n, st, tot, dias);
-- o 6 tem empresa e nao tem contato; os outros tem os dois
update public.quotes set contact_id = '00000000-0000-0000-0000-00000000d001'
 where id <> '00000000-0000-0000-0000-00000000c006';
