\set ON_ERROR_STOP on
create function pg_temp.como(p_uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p_uid, ''), false); end $$;
create function pg_temp.recusa(p_sql text, p_esperado text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm <> p_esperado then raise exception 'esperava "%", veio "%"', p_esperado, sqlerrm; end if;
    return;
  end;
  raise exception 'deveria recusar com "%": %', p_esperado, p_sql;
end $$;

-- 1. anon nao executa; quem nao esta logado e recusado
do $$ begin
  if has_function_privilege('anon', 'public.registrar_envio_orcamento(uuid,text)', 'execute') then raise exception 'anon executa a RPC'; end if;
  -- kit 0.20.1 concede EXECUTE a authenticated de proposito (security definer na mesma transacao do usuario).
  -- A escrita continua so pela funcao: outbox segue sem GRANT para o app (checado na linha abaixo).
  if has_table_privilege('authenticated', 'public.outbox', 'select') or has_table_privilege('anon', 'public.quote_client_sends', 'select') then raise exception 'grant aberto'; end if;
  if has_table_privilege('authenticated', 'public.quote_client_sends', 'insert') then raise exception 'authenticated insere envio direto'; end if;
end $$;

set role authenticated;
select pg_temp.como(null);
select pg_temp.recusa($q$select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c001','email')$q$, 'nao_autenticado');
-- 2. canal invalido, colega sem relacao, coordenador de outra organizacao, orcamento inexistente
select pg_temp.como('00000000-0000-0000-0000-000000000001');
select pg_temp.recusa($q$select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c001','sms')$q$, 'canal_invalido');
select pg_temp.recusa($q$select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c999','email')$q$, 'orcamento_nao_encontrado');
select pg_temp.como('00000000-0000-0000-0000-000000000002');
select pg_temp.recusa($q$select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c001','email')$q$, 'orcamento_nao_encontrado');
select pg_temp.como('00000000-0000-0000-0000-000000000004');
select pg_temp.recusa($q$select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c001','email')$q$, 'orcamento_nao_encontrado');

-- 3. destinos desligados: o envio e gravado e o fato fica guardado (sem_destino), nada na outbox
select pg_temp.como('00000000-0000-0000-0000-000000000001');
select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c001','whatsapp');
reset role;
do $$ declare f record; begin
  if (select count(*) from public.quote_client_sends where canal = 'whatsapp' and evento_id is null) <> 1 then raise exception 'envio nao gravado'; end if;
  if (select count(*) from public.outbox) <> 0 then raise exception 'outbox deveria estar vazia com destinos desligados'; end if;
  select * into f from public.evento_publicacao_falha where motivo = 'sem_destino';
  if f.tipo <> 'orcamento.enviado' or f.dados->'canais' <> '["whatsapp"]'::jsonb or f.ids->>'singu_empresa_id' is null then raise exception 'fato sem destino nao guardado: %', to_jsonb(f); end if;
end $$;

-- 4. destino ligado: republica o guardado e o envio novo vai para a outbox com o contrato certo
update public.evento_destinos set ativo = true where nome = 'singu';
select public.eventos_republicar_sem_destino('orcamento.enviado', 100);
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-000000000003'); -- coordenador pode
select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c001','email');
select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c003','email'); -- sem contato
select public.registrar_envio_orcamento('00000000-0000-0000-0000-00000000c002','email'); -- sem empresa
reset role;
do $$ declare o record; begin
  if (select count(*) from public.outbox where tipo = 'orcamento.enviado') <> 3 then raise exception 'esperava 3 eventos na outbox, ha %', (select count(*) from public.outbox); end if;
  if (select count(*) from public.outbox_entregas where destino = 'singu') <> 3 or exists (select 1 from public.outbox_entregas where destino = 'champions') then raise exception 'entregas erradas'; end if;
  select * into o from public.outbox where dados->'canais' = '["email"]'::jsonb and ids->>'gifts_orcamento_id' = '00000000-0000-0000-0000-00000000c001';
  if o.versao <> 1 or o.origem <> 'gifts' then raise exception 'envelope errado'; end if;
  if o.ids <> '{"gifts_orcamento_id":"00000000-0000-0000-0000-00000000c001","singu_empresa_id":"00000000-0000-0000-0000-00000000e001","singu_contato_id":"00000000-0000-0000-0000-00000000f001"}'::jsonb then raise exception 'ids: %', o.ids; end if;
  if o.dados->>'numero' <> '10001/26' or (o.dados->>'valor_total')::numeric <> 1234.50 or o.dados->>'validade' <> '2027-01-16T02:59:59Z'
     or o.dados->>'enviado_em' !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$' then raise exception 'dados: %', o.dados; end if;
  select * into o from public.outbox where ids->>'gifts_orcamento_id' = '00000000-0000-0000-0000-00000000c003';
  if o.ids ? 'singu_contato_id' or o.dados ? 'validade' then raise exception 'nulo foi para o evento: % %', o.ids, o.dados; end if;
  if (select count(*) from public.quote_client_sends where evento_id is not null) <> 2 then raise exception 'evento_id nao gravado no envio'; end if;
  if (select count(*) from public.evento_publicacao_falha where motivo = 'sem_empresa_do_singu') <> 1 then raise exception 'orcamento sem empresa deveria ficar registrado'; end if;
end $$;

-- 5. leitura: vendedor ve os envios dos seus orcamentos; colega nao; outra organizacao nao
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-000000000001');
do $$ begin if (select count(*) from public.quote_client_sends) <> 4 then raise exception 'vendedor deveria ver 4, ve %', (select count(*) from public.quote_client_sends); end if; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000002');
do $$ begin if (select count(*) from public.quote_client_sends) <> 0 then raise exception 'colega ve envio alheio'; end if; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000004');
do $$ begin if (select count(*) from public.quote_client_sends) <> 0 then raise exception 'outra organizacao ve envio'; end if; end $$;
reset role;

-- 6. apagar o orcamento nao apaga o historico do envio
delete from public.quotes where id = '00000000-0000-0000-0000-00000000c003';
do $$ begin if (select count(*) from public.quote_client_sends where quote_number = '10003/26' and quote_id is null) <> 1 then raise exception 'historico do envio sumiu'; end if; end $$;
select 'envio-orcamento: OK' as resultado;
