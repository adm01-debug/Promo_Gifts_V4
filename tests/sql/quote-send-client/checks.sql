\set ON_ERROR_STOP on
create function pg_temp.q(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000c00' || n)::uuid $$;
create function pg_temp.recusa(p_sql text, p_trecho text) returns void language plpgsql as $$
begin
  begin execute p_sql; set constraints all immediate;
  exception when others then
    if position(p_trecho in sqlerrm) = 0 then raise exception 'esperava "%", veio "%"', p_trecho, sqlerrm; end if;
    set constraints all deferred;
    return;
  end;
  raise exception 'deveria recusar com "%"', p_trecho;
end $$;
do $$ begin
  assert not has_function_privilege('anon', 'public.enviar_orcamento_ao_cliente(uuid,text[],text,text,date,boolean)', 'execute');
end $$;
set role authenticated;
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(1), ''{email}'')', 'nao_autenticado');
set test.uid = '00000000-0000-0000-0000-000000000002';
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(1), ''{email}'')', 'orcamento_nao_encontrado');
set test.uid = '00000000-0000-0000-0000-000000000001';
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(1), ''{sms}'')', 'canal_invalido');
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(1), ''{}'')', 'canal_invalido');
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(2), ''{email}'')', 'não pode ser enviado');
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(3), ''{email}'')', 'validade desta proposta venceu');
-- a simulacao passa pelas travas reais e nao grava nada
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(4), ''{email}'', p_simular => true)', 'abaixo do mínimo');
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(4), ''{email}'')', 'abaixo do mínimo');
select public.enviar_orcamento_ao_cliente(pg_temp.q(1), '{email}', p_simular => true);
reset role;
do $$ begin
  assert not exists (select 1 from public.quote_client_sends), 'simulacao nao registra';
  assert not exists (select 1 from public.evento_publicacao_falha), 'simulacao nao publica';
  assert (select status = 'pending' and last_sent_at is null from public.quotes where id = pg_temp.q(1)), 'simulacao nao muda status';
end $$;
select pg_temp.recusa('select public.enviar_orcamento_ao_cliente(pg_temp.q(1), ''{email}'', p_validade => current_date + 8)', 'só pode ser reduzida');
-- destino desligado: registra os dois canais e guarda UM fato com a cadencia
set role authenticated;
do $$ declare r jsonb := public.enviar_orcamento_ao_cliente(pg_temp.q(1), '{whatsapp,email,email}', 'cad-1', 'Retomada', current_date + 3); begin
  assert r->>'aviso_champions' = 'guardado' and jsonb_array_length(r->'envios') = 2, r::text;
end $$;
reset role;
do $$ declare f record; begin
  assert (select status = 'sent' and last_sent_at is not null and valid_until = current_date + 3 from public.quotes where id = pg_temp.q(1)), 'enviado';
  assert (select count(*) = 2 and bool_and(cadencia_id = 'cad-1' and cadencia_nome = 'Retomada') from public.quote_client_sends);
  select * into strict f from public.evento_publicacao_falha where tipo = 'orcamento.enviado';
  assert f.ids->>'champions_cadencia_id' = 'cad-1' and f.dados->'canais' = '["email", "whatsapp"]'::jsonb, f.ids::text || f.dados::text;
end $$;
-- destino ligado; sem cadencia o campo nao vai; visualizado continua visualizado; sem empresa avisa
update public.evento_destinos set ativo = true where nome = 'champions';
set role authenticated;
do $$ begin
  assert public.enviar_orcamento_ao_cliente(pg_temp.q(1), '{email}', ' ')->>'aviso_champions' = 'publicado';
  assert public.enviar_orcamento_ao_cliente(pg_temp.q(5), '{email}')->>'aviso_champions' = 'sem_empresa';
end $$;
reset role;
do $$ declare o record; begin
  select * into strict o from public.outbox where tipo = 'orcamento.enviado';
  assert not o.ids ? 'champions_cadencia_id' and o.dados ? 'validade', o.ids::text;
  assert exists (select 1 from public.outbox_entregas where evento_id = o.evento_id and destino = 'champions'), 'entrega';
  assert exists (select 1 from public.quote_client_sends where evento_id = o.evento_id), 'envio ligado ao evento';
  assert (select status = 'viewed' from public.quotes where id = pg_temp.q(5)), 'viewed preservado';
end $$;
-- com empresa e sem contato: registra o envio, nao publica e grava o motivo
set role authenticated;
do $$ declare r jsonb := public.enviar_orcamento_ao_cliente(pg_temp.q(6), '{email}'); begin
  assert r->>'aviso_champions' = 'sem_contato' and jsonb_array_length(r->'envios') = 1, r::text;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.outbox where tipo = 'orcamento.enviado') = 1, 'nada novo publicado';
  assert exists (select 1 from public.evento_publicacao_falha
                  where motivo = 'sem_contato_do_singu' and evento_id is null
                    and chave_negocio like 'orcamento:' || pg_temp.q(6) || ':enviado:%'), 'motivo gravado';
  assert (select evento_id is null from public.quote_client_sends where quote_id = pg_temp.q(6)), 'envio sem evento';
end $$;
