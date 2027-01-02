\set ON_ERROR_STOP on
create function pg_temp.deve_falhar(p_sql text, p_hint text) returns void language plpgsql as $$
declare v_hint text;
begin
  begin
    execute p_sql;
    set constraints all immediate;
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint is distinct from p_hint and sqlstate is distinct from p_hint then
      raise exception 'falhou por outro motivo: % / % (esperado %)', sqlerrm, v_hint, p_hint;
    end if;
    set constraints all deferred;
    return;
  end;
  raise exception 'deveria ter falhado (%): %', p_hint, p_sql;
end $$;
create function pg_temp.hoje() returns date language sql as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function pg_temp.limite(p text) returns numeric language sql security definer as
  $$ select max_discount_percent from public.seller_discount_limits
      where user_id = ('00000000-0000-0000-0000-00000000000' || p)::uuid $$;

-- 1. desconto padrao
do $$ begin
  assert (select default_discount_percent = 10 and min_order_value = 3500 and min_order_mode = 'avisar'
            from public.quote_commercial_rules), 'parametros iniciais';
  assert (select count(*) from public.quote_commercial_rules) = 1, 'linha unica';
  assert pg_temp.limite('a') = 10, 'automatico passa a 10';
  assert pg_temp.limite('b') = 5 and pg_temp.limite('c') = 100, 'excecao preservada';
  assert not exists (select 1 from public.seller_discount_limits where approval_required_above is not null),
    'sem bloqueio mesmo com aprovacao';
end $$;
insert into public.user_roles values ('00000000-0000-0000-0000-00000000000d', 'vendedor');
do $$ begin assert pg_temp.limite('d') = 10, 'vendedor novo nasce no padrao'; end $$;

-- vendedor le e nao altera
set test.uid = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
do $$ declare n int; begin
  assert (select count(*) from public.quote_commercial_rules) = 1, 'vendedor le';
  update public.quote_commercial_rules set default_discount_percent = 50;
  get diagnostics n = row_count; assert n = 0, 'vendedor nao altera';
end $$;
select pg_temp.deve_falhar('insert into public.quote_commercial_rules default values', '42501');
select pg_temp.deve_falhar('delete from public.quote_commercial_rules', '42501');
select pg_temp.deve_falhar('update public.quote_commercial_rules set updated_by = null', '42501');
reset role;
-- gestao altera, propaga so para quem segue o padrao e fica registrado
set test.uid = '00000000-0000-0000-0000-00000000000c';
set role authenticated;
update public.quote_commercial_rules set default_discount_percent = 12;
reset role;
do $$ begin
  assert pg_temp.limite('a') = 12 and pg_temp.limite('d') = 12 and pg_temp.limite('b') = 5, 'propagacao';
  assert (select updated_by = '00000000-0000-0000-0000-00000000000c' from public.quote_commercial_rules), 'autor';
  assert exists (select 1 from public.admin_audit_log where resource_type = 'quote_commercial_rules'
                    and details->'new'->>'default_discount_percent' = '12'), 'trilha';
end $$;
-- tela antiga grava valor proprio => vira excecao; voltar ao padrao recupera
update public.seller_discount_limits set max_discount_percent = 20 where user_id = '00000000-0000-0000-0000-00000000000d';
do $$ begin
  assert (select not uses_default and max_discount_percent = 20 from public.seller_discount_limits
           where user_id = '00000000-0000-0000-0000-00000000000d'), 'vira excecao';
end $$;
update public.seller_discount_limits set uses_default = true where user_id = '00000000-0000-0000-0000-00000000000d';
do $$ begin assert pg_temp.limite('d') = 12, 'volta ao padrao'; end $$;

-- 2. validade
insert into public.quotes (id, valid_until) values ('00000000-0000-0000-0000-000000000001', pg_temp.hoje() + 7);
update public.quotes set valid_until = pg_temp.hoje() + 3 where id = '00000000-0000-0000-0000-000000000001';
select pg_temp.deve_falhar('insert into public.quotes (valid_until) values (pg_temp.hoje() + 8)', 'validade_maxima');
select pg_temp.deve_falhar('update public.quotes set valid_until = pg_temp.hoje() + 8 where id = ''00000000-0000-0000-0000-000000000001''', 'validade_maxima');
-- rascunho antigo de 14 dias: edita outros campos, mas nao sai do rascunho sem corrigir a data
update public.quotes set notes = 'x' where id = '00000000-0000-0000-0000-000000000014';
select pg_temp.deve_falhar('update public.quotes set status = ''pending'' where id = ''00000000-0000-0000-0000-000000000014''', 'validade_maxima');
-- sem data: recebe os 7 dias ao sair do rascunho
insert into public.quotes (id, status) values ('00000000-0000-0000-0000-000000000002', 'pending');
do $$ begin assert (select valid_until = pg_temp.hoje() + 7 from public.quotes
  where id = '00000000-0000-0000-0000-000000000002'), 'preenche 7 dias'; end $$;
-- enviada: so reduz; vencida: reemite
update public.quotes set status = 'sent' where id = '00000000-0000-0000-0000-000000000001';
select pg_temp.deve_falhar('update public.quotes set valid_until = pg_temp.hoje() + 5 where id = ''00000000-0000-0000-0000-000000000001''', 'validade_so_reduz');
update public.quotes set valid_until = pg_temp.hoje() + 1 where id = '00000000-0000-0000-0000-000000000001';
-- limpar a data nao libera aumento: nem numa gravacao, nem em duas seguidas
update public.quotes set valid_until = null where id = '00000000-0000-0000-0000-000000000001';
update public.quotes set valid_until = null where id = '00000000-0000-0000-0000-000000000001';
do $$ begin assert (select valid_until = pg_temp.hoje() + 1 from public.quotes
  where id = '00000000-0000-0000-0000-000000000001'), 'nulo mantem a validade enviada'; end $$;
select pg_temp.deve_falhar('update public.quotes set valid_until = pg_temp.hoje() + 7 where id = ''00000000-0000-0000-0000-000000000001''', 'validade_so_reduz');
-- rascunho nunca enviado continua livre para limpar, aumentar e reduzir
insert into public.quotes (id, valid_until) values ('00000000-0000-0000-0000-000000000006', pg_temp.hoje() + 2);
update public.quotes set valid_until = null where id = '00000000-0000-0000-0000-000000000006';
do $$ begin assert (select valid_until is null from public.quotes
  where id = '00000000-0000-0000-0000-000000000006'), 'rascunho aceita sem data'; end $$;
update public.quotes set valid_until = pg_temp.hoje() + 7 where id = '00000000-0000-0000-0000-000000000006';
update public.quotes set valid_until = pg_temp.hoje() + 4 where id = '00000000-0000-0000-0000-000000000006';
update public.quotes set status = 'expired', valid_until = pg_temp.hoje() - 1 where id = '00000000-0000-0000-0000-000000000001';
update public.quotes set status = 'draft', valid_until = pg_temp.hoje() + 7 where id = '00000000-0000-0000-0000-000000000001';

-- 3. pedido minimo: modo avisar nao trava
set test.uid = '00000000-0000-0000-0000-00000000000a';
insert into public.quotes (id, status, subtotal) values ('00000000-0000-0000-0000-000000000003', 'sent', 100);
update public.quote_commercial_rules set min_order_mode = 'bloquear';
select pg_temp.deve_falhar('insert into public.quotes (status, subtotal) values (''sent'', 3499.99)', 'pedido_minimo');
select pg_temp.deve_falhar('insert into public.quotes (status, subtotal, discount_percent) values (''sent'', 3600, 10)', 'pedido_minimo');
-- rascunho pode; no minimo exato pode; subir e enviar na mesma transacao pode; outros campos de enviado antigo podem
insert into public.quotes (status, subtotal) values ('draft', 1), ('sent', 3500);
begin;
  insert into public.quotes (id, status, subtotal) values ('00000000-0000-0000-0000-000000000004', 'sent', 1);
  update public.quotes set subtotal = 4000 where id = '00000000-0000-0000-0000-000000000004';
commit;
update public.quotes set notes = 'visto' where id = '00000000-0000-0000-0000-000000000003';
select pg_temp.deve_falhar('update public.quotes set subtotal = 10 where id = ''00000000-0000-0000-0000-000000000004''', 'pedido_minimo');
-- a gestao comercial libera
set test.uid = '00000000-0000-0000-0000-00000000000c';
insert into public.quotes (status, subtotal) values ('sent', 100);

-- 4. margem
insert into public.products values ('00000000-0000-0000-0000-0000000000a1', 10), ('00000000-0000-0000-0000-0000000000a2', null);
insert into public.quotes (id, real_discount_percent) values ('00000000-0000-0000-0000-000000000005', 25);
insert into public.quote_items (quote_id, product_id, quantity, unit_price) values
  ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a1', 100, 24),
  ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a2', 1, 999);
set role authenticated;
do $$ declare r jsonb := public.quote_margin_alert('00000000-0000-0000-0000-000000000005'); begin
  assert (r->>'abaixo_de_2x')::boolean and (r->>'multiplo_do_custo')::numeric = 1.8
     and (r->>'itens_sem_custo')::int = 1 and (r->>'margem_percentual')::numeric = 44.4, r::text;
end $$;
update public.quotes set real_discount_percent = 0 where id = '00000000-0000-0000-0000-000000000005';
do $$ begin
  assert not (public.quote_margin_alert('00000000-0000-0000-0000-000000000005')->>'abaixo_de_2x')::boolean, '2,4x';
  assert not (public.quote_margin_alert('00000000-0000-0000-0000-000000000003')->>'custo_disponivel')::boolean, 'sem item';
end $$;
set test.uid = '00000000-0000-0000-0000-00000000000a';
select pg_temp.deve_falhar('select public.quote_margin_alert(''00000000-0000-0000-0000-000000000005'')', '42501');
reset role;
set role anon;
select pg_temp.deve_falhar('select * from public.quote_commercial_rules', '42501');
reset role;
