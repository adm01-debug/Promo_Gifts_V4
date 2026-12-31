-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103202000_acesso_usuario_leitura_do_time.sql
-- Volta a regra anterior, que falha para quem esta logado.
drop policy if exists acesso_usuario_ler_time on public.acesso_usuario;
create policy acesso_usuario_ler_time on public.acesso_usuario
  for select to authenticated
  using (
    time_id is not null
    and time_id = (select x.time_id from public.acesso_usuario x
                    where x.user_id = auth.uid() or x.auth_user_id = auth.uid()
                    limit 1)
  );
drop function if exists public.acesso_meu_time_id();
commit;
