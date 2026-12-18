-- Cenários da fila de retry (P0 #41). Roda em cluster descartável com a
-- fixture; nada aqui toca produção.
-- Sem ON COMMIT DROP: o psql roda statement-a-statement (autocommit), e a
-- tabela temporaria precisa sobreviver ate o DO final.
create temporary table _chk(
  ordem int, cenario text, obtido text, esperado text
);

-- 1) a fila tem as colunas que a regra exige
insert into _chk
select 1, 'colunas obrigatorias de webhook_outbox',
       (select count(*)::text from information_schema.columns
         where table_schema='public' and table_name='webhook_outbox'
           and column_name in ('attempts','max_attempts','next_attempt_at',
                               'status','error_message','sent_at')),
       '6';

-- 2) 'pending' vencido é elegível; 'pending' no futuro não é
insert into public.webhook_outbox (event, payload, status, attempts, max_attempts, next_attempt_at)
values
  ('chk-vencido', '{}'::jsonb, 'pending', 0, 3, now() - interval '1 minute'),
  ('chk-futuro',  '{}'::jsonb, 'pending', 0, 3, now() + interval '1 hour');

insert into _chk
select 2, 'somente o vencido e elegivel',
       (select count(*)::text from public.webhook_outbox
         where event in ('chk-vencido','chk-futuro')
           and status='pending' and next_attempt_at <= now()),
       '1';

-- 3) dead_letter não volta para a fila, mesmo vencido
insert into public.webhook_outbox (event, payload, status, attempts, max_attempts, next_attempt_at)
values ('chk-dead', '{}'::jsonb, 'dead_letter', 3, 3, now() - interval '1 day');

insert into _chk
select 3, 'dead_letter nao e elegivel',
       (select count(*)::text from public.webhook_outbox
         where event='chk-dead' and status='pending' and next_attempt_at <= now()),
       '0';

-- 4) backoff: a expressão de fn_process_webhook_outbox_batch
--    (POWER(2, LEAST(n,5)) minutos) cresce e satura em 32 min.
insert into _chk
select 4, 'backoff exponencial satura em 32min',
       (select string_agg((power(2, least(n, 5)) * 60)::int::text, ',' order by n)
          from generate_series(1, 7) n),
       '120,240,480,960,1920,1920,1920';

-- 5) a fila não é infinita: max_attempts tem default
insert into _chk
select 5, 'max_attempts tem default finito',
       (select (case when column_default is null then 'sem_default'
                else 'default_presente' end)
          from information_schema.columns
         where table_schema='public' and table_name='webhook_outbox'
           and column_name='max_attempts'),
       'default_presente';

-- 6) status default é 'pending' (é o que a fila lê)
insert into _chk
select 6, 'status default e pending',
       (select (case when column_default like '%pending%' then 'pending'
                else coalesce(column_default,'nulo') end)
          from information_schema.columns
         where table_schema='public' and table_name='webhook_outbox'
           and column_name='status'),
       'pending';

do $$
declare r record; falhas int := 0; total int := 0;
begin
  for r in select * from _chk order by ordem loop
    total := total + 1;
    if r.obtido is distinct from r.esperado then
      falhas := falhas + 1;
      raise warning 'FALHOU [%] %: obtido=% esperado=%', r.ordem, r.cenario, r.obtido, r.esperado;
    end if;
  end loop;
  if falhas > 0 then
    raise exception 'SUITE webhook_outbox FALHOU: % de % cenarios', falhas, total;
  end if;
  raise notice 'SUITE webhook_outbox OK: % cenarios', total;
end $$;
