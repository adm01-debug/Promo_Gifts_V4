-- E267: validade editavel (20270106100000). Roda depois de checks.sql, sobre o mesmo banco.
\set ON_ERROR_STOP on
create function pg_temp.deve_falhar(p_sql text, p_marca text) returns void language plpgsql as $$
declare v_hint text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint is distinct from p_marca and sqlstate is distinct from p_marca then
      raise exception 'falhou por outro motivo: % / % (esperado %)', sqlerrm, v_hint, p_marca;
    end if;
    return;
  end;
  raise exception 'deveria ter falhado (%): %', p_marca, p_sql;
end $$;
create function pg_temp.hoje() returns date language sql as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

insert into public.profiles values ('00000000-0000-0000-0000-00000000000e') on conflict do nothing;
insert into public.user_roles values ('00000000-0000-0000-0000-00000000000e', 'coordenador')
  on conflict do nothing;

do $$ begin
  assert (select validity_days = 7 from public.quote_commercial_rules), 'nasce em 7';
end $$;
insert into public.quotes (valid_until) values (pg_temp.hoje() + 7);
select pg_temp.deve_falhar('insert into public.quotes (valid_until) values (pg_temp.hoje() + 8)', 'validade_maxima');

-- vendedor nao altera
set test.uid = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
do $$ declare n int; begin
  update public.quote_commercial_rules set validity_days = 60;
  get diagnostics n = row_count; assert n = 0, 'vendedor nao altera';
end $$;
reset role;

-- coordenador altera, e so os parametros
set test.uid = '00000000-0000-0000-0000-00000000000e';
set role authenticated;
do $$ declare n int; begin
  update public.quote_commercial_rules set validity_days = 15;
  get diagnostics n = row_count; assert n = 1, 'coordenador altera';
  update public.quote_commercial_rules set validity_days = 15;
end $$;
select pg_temp.deve_falhar('update public.quote_commercial_rules set validity_days = 0', '23514');
select pg_temp.deve_falhar('update public.quote_commercial_rules set validity_days = 91', '23514');
select pg_temp.deve_falhar('update public.quote_commercial_rules set validity_days = null', '23502');
select pg_temp.deve_falhar('update public.quote_commercial_rules set updated_by = null', '42501');
update public.quote_commercial_rules set validity_days = 1;
update public.quote_commercial_rules set validity_days = 90;
update public.quote_commercial_rules set validity_days = 15;
reset role;
do $$ begin
  assert (select count(*) = 1 and min(validity_days) = 15
            and min(updated_by::text) = '00000000-0000-0000-0000-00000000000e'
            from public.quote_commercial_rules), 'linha unica, valor e autor';
end $$;

-- o novo teto vale na hora, tambem para quem grava o orcamento como vendedor
set test.uid = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
insert into public.quotes (valid_until) values (pg_temp.hoje() + 10);
insert into public.quotes (id, status) values ('00000000-0000-0000-0000-000000000e15', 'pending');
select pg_temp.deve_falhar('insert into public.quotes (valid_until) values (pg_temp.hoje() + 16)', 'validade_maxima');
reset role;
do $$ begin
  assert (select valid_until = pg_temp.hoje() + 15 from public.quotes
           where id = '00000000-0000-0000-0000-000000000e15'), 'sem data recebe o parametro';
  -- orcamento de 14 dias anterior a regra segue legivel e intacto
  assert (select valid_until = pg_temp.hoje() + 14 from public.quotes
           where id = '00000000-0000-0000-0000-000000000014'), 'antigo intacto';
end $$;
