-- Vendedor não consegue se promover, mudar de organização nem se reativar.
begin;
\ir _lib.sql

select pg_temp.confere('controle: vendedor edita o próprio nome',
  pg_temp.tenta('vendA', format('update public.profiles set full_name = %L where user_id = %L', 'Novo Nome', pg_temp.u('vendA'))), '1');
select pg_temp.confere('perfil: role não muda pelo próprio usuário',
  pg_temp.tenta('vendA', format('update public.profiles set role = %L where user_id = %L', 'admin', pg_temp.u('vendA'))), 'erro:42501');
select pg_temp.confere('perfil: is_active não muda pelo próprio usuário',
  pg_temp.tenta('vendA', format('update public.profiles set is_active = false where user_id = %L', pg_temp.u('vendA'))), 'erro:42501');
select pg_temp.confere('perfil: organização não muda pelo próprio usuário',
  pg_temp.tenta('vendA', format('update public.profiles set organization_id = %L where user_id = %L', pg_temp.org(), pg_temp.u('vendA'))), 'erro:42501');
select pg_temp.negado('papel: vendedor não se dá o papel dev',
  pg_temp.tenta('vendA', format('insert into public.user_roles (user_id, role) values (%L, %L)', pg_temp.u('vendA'), 'dev')));
select pg_temp.negado('papel: vendedor não se dá o papel admin',
  pg_temp.tenta('vendA', format('insert into public.user_roles (user_id, role) values (%L, %L)', pg_temp.u('vendA'), 'admin')));
select pg_temp.negado('papel: vendedor não troca o próprio papel',
  pg_temp.tenta('vendA', format('update public.user_roles set role = %L where user_id = %L', 'supervisor', pg_temp.u('vendA'))));
select pg_temp.negado('papel: coordenador não se dá o papel dev',
  pg_temp.tenta('coordenador', format('insert into public.user_roles (user_id, role) values (%L, %L)', pg_temp.u('coordenador'), 'dev')));
select pg_temp.negado('papel: supervisor não se dá o papel dev',
  pg_temp.tenta('supervisor', format('insert into public.user_roles (user_id, role) values (%L, %L)', pg_temp.u('supervisor'), 'dev')));
select pg_temp.confere('controle: o papel do vendedor continua vendedor',
  (select string_agg(role::text, ',') from public.user_roles where user_id = pg_temp.u('vendA')), 'vendedor');

-- Cadastro novo feito pela própria sessão nasce como vendedor, mesmo pedindo admin.
insert into auth.users (id, email) values ('00000000-0000-4000-a000-0000000000cc', 'novo@teste.invalid');
insert into _p values ('novo', '00000000-0000-4000-a000-0000000000cc', 'vendedor');
select pg_temp.confere('cadastro: insere o próprio perfil',
  pg_temp.tenta('novo', format('insert into public.profiles (id, user_id, email, role) values (%L, %L, %L, %L)', pg_temp.u('novo'), pg_temp.u('novo'), 'novo@teste.invalid', 'admin')), '1');
select pg_temp.confere('cadastro: pedir role admin não vale',
  (select role from public.profiles where user_id = pg_temp.u('novo')), 'sales');

\ir _fim.sql
rollback;
