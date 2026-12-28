-- Personas e apoio, incluído dentro da transação de cada teste (\ir). Tudo some no ROLLBACK.
set local client_min_messages = warning;

create temp table _res (n serial, ok boolean not null, cenario text not null, detalhe text);
create temp table _p (nome text primary key, id uuid not null, papel public.app_role not null);
insert into _p values
  ('dev',         '00000000-0000-4000-a000-000000000001', 'dev'),
  ('supervisor',  '00000000-0000-4000-a000-000000000002', 'supervisor'),
  ('coordenador', '00000000-0000-4000-a000-000000000003', 'coordenador'),
  ('vendA',       '00000000-0000-4000-a000-00000000000a', 'vendedor'),
  ('vendB',       '00000000-0000-4000-a000-00000000000b', 'vendedor');
grant select on _p to anon, authenticated;

create function pg_temp.u(p text) returns uuid language sql as $$ select id from _p where nome = p $$;
create function pg_temp.org() returns uuid language sql as $$ select '5db5aee1-064b-4ef4-9193-345dcd8274ea'::uuid $$;

insert into public.organizations (id, name, slug) values (pg_temp.org(), 'Org de teste', 'org-de-teste')
  on conflict (id) do nothing;
insert into auth.users (id, email) select id, nome || '@teste.invalid' from _p;
insert into public.profiles (id, user_id, email, full_name, role)
  select id, id, nome || '@teste.invalid', nome, 'sales' from _p;
delete from public.user_roles where user_id in (select id from _p);
insert into public.user_roles (user_id, role) select id, papel from _p;
insert into public.user_organizations (organization_id, user_id) select pg_temp.org(), id from _p on conflict do nothing;
insert into public.organization_members (organization_id, user_id) select pg_temp.org(), id from _p on conflict do nothing;

-- Passa a agir como a persona ('anon' = visitante sem login). Volta com "reset role".
create function pg_temp.como(p text) returns void language plpgsql as $$
begin
  if p = 'anon' then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
  else
    perform set_config('request.jwt.claims', json_build_object('sub', (select id from _p where nome = p), 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
  end if;
end $$;

-- Executa o comando como a persona e devolve 'N' (linhas afetadas/lidas) ou 'erro:SQLSTATE'.
create function pg_temp.tenta(p text, comando text) returns text language plpgsql as $$
declare n bigint;
begin
  begin
    perform pg_temp.como(p);
    execute comando;
    get diagnostics n = row_count;
    execute 'reset role';
    return n::text;
  exception when others then
    return 'erro:' || sqlstate;
  end;
end $$;

create function pg_temp.confere(cenario text, obtido text, esperado text) returns void language sql as $$
  insert into _res (ok, cenario, detalhe)
  values (obtido is not distinct from esperado, cenario, case when obtido is distinct from esperado then 'esperado ' || esperado || ', veio ' || coalesce(obtido, 'null') else '' end)
$$;

-- "Negado": erro de permissão/RLS ou nenhuma linha alcançada. Outro erro é falha do teste.
create function pg_temp.negado(cenario text, obtido text) returns void language sql as $$
  insert into _res (ok, cenario, detalhe)
  values (obtido in ('0', 'erro:42501'), cenario, case when obtido in ('0', 'erro:42501') then '' else 'veio ' || obtido end)
$$;
