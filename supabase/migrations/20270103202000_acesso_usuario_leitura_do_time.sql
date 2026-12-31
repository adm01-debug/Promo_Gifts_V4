-- Leitura de acesso_usuario por quem esta logado: a regra do time consultava a propria tabela e o banco recusava.
--
-- Rollback: supabase/rollbacks/20270103202000_rollback.sql
--
-- Mesmo texto do kit 0.23.0 (promo_acessos_modelo.sql): o time de quem esta logado vem de uma funcao. Cada um le
-- a propria linha e a dos colegas do mesmo time, como a regra ja dizia. Nao muda dado. Reaplicavel.

create or replace function public.acesso_meu_time_id()
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select u.time_id
    from public.acesso_usuario u
   where (u.user_id = auth.uid() or u.auth_user_id = auth.uid())
     and u.ativo
     and (u.valido_ate is null or u.valido_ate > now())
   limit 1
$$;
revoke all on function public.acesso_meu_time_id() from public, anon;
grant execute on function public.acesso_meu_time_id() to authenticated, service_role;

drop policy if exists acesso_usuario_ler_time on public.acesso_usuario;
create policy acesso_usuario_ler_time on public.acesso_usuario
  for select to authenticated
  using (
    time_id is not null and time_id = public.acesso_meu_time_id()
  );
