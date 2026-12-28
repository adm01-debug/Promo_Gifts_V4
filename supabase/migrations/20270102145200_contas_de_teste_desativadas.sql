-- Contas criadas por testes automaticos em novembro/2026: entrada desativada e bloqueada no servidor.
--
-- Rollback: supabase/rollbacks/20270102145200_rollback.sql
--
-- Sao 49, dos tres dominios de teste abaixo. Nada e apagado: conta, papel e o que os testes criaram ficam, e o estado anterior de
-- cada uma vai para ops.contas_de_teste_desativadas. As contas dos robos de verificacao, de outro dominio, nao entram.
-- Para sem mudar nada se a contagem for outra, ou se alguma tiver orcamento, pedido ou entrada nos ultimos 30 dias. Reaplicavel.

create table if not exists ops.contas_de_teste_desativadas (
  user_id           uuid primary key,
  estava_ativa      boolean,
  bloqueio_anterior timestamptz,
  guardado_em       timestamptz not null default now()
);
revoke all on ops.contas_de_teste_desativadas from public, anon, authenticated;

do $$
declare
  v_ids uuid[];
  v_em_uso integer;
begin
  select array_agg(u.id) into v_ids from auth.users u
   where split_part(lower(u.email), '@', 2) in ('rls-tests.local', 'test.internal', 'discount-approval.test');
  if coalesce(cardinality(v_ids), 0) <> 49 then
    raise exception 'Esperava 49 contas de teste, achei %. Nada foi mudado.', coalesce(cardinality(v_ids), 0);
  end if;
  select count(*) into v_em_uso from auth.users u
   where u.id = any (v_ids)
     and (u.last_sign_in_at > now() - interval '30 days'
          or exists (select 1 from public.quotes q where u.id in (q.seller_id, q.created_by))
          or exists (select 1 from public.orders o where o.seller_id = u.id));
  if v_em_uso > 0 then
    raise exception '% conta(s) com orcamento, pedido ou entrada recente. Nada foi mudado.', v_em_uso;
  end if;

  insert into ops.contas_de_teste_desativadas (user_id, estava_ativa, bloqueio_anterior)
  select u.id, p.is_active, u.banned_until from auth.users u left join public.profiles p on p.user_id = u.id
   where u.id = any (v_ids)
  on conflict (user_id) do nothing;
  insert into public.admin_audit_log (action, resource_type, resource_id, details, source)
  select 'user.deactivate', 'user', p.user_id::text, jsonb_build_object('motivo', 'conta de teste'), 'migration 20270102145200'
    from public.profiles p where p.user_id = any (v_ids) and p.is_active is not false;
  update public.profiles set is_active = false where user_id = any (v_ids) and is_active is not false;
  -- a tela barra pelo perfil; o servidor de login, pelo bloqueio
  update auth.users set banned_until = '2999-12-31' where id = any (v_ids) and banned_until is distinct from '2999-12-31';
end $$;
