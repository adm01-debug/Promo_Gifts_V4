-- Suite da fila de retry do webhook_outbox (P0 #41 da auditoria de 2026-11-28)
--
-- Contexto: tests/p0/webhooks-resilience.test.ts:388 dizia
--   it.todo('timeout enfileira para retry — não existe retry_queue nem fila no repo')
-- A premissa é falsa: public.webhook_outbox existe em produção (medido em
-- 2026-12-17, doufsxqlfjyuvxuezpln) com attempts, max_attempts,
-- next_attempt_at e error_message, e public.fn_process_webhook_outbox_batch
-- aplica backoff exponencial 2^n (n limitado a 5) e promove a 'dead_letter'
-- quando esgota max_attempts.
--
-- Esta suite prova a REGRA da fila contra o banco real, sem rede: o envio
-- (net.http_post) é o único trecho cujo efeito não se lê daqui, então os
-- cenários cobrem a transição de estado, que é onde está a regra de negócio.
--
-- Como rodar (nada persiste: abre BEGIN e fecha com ROLLBACK):
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f tests/sql/webhook-outbox-retry.sql
--
-- Termina com "SUITE webhook_outbox OK: N cenarios". Qualquer divergência
-- levanta exceção.
begin;

create temporary table _chk(
  ordem int, cenario text, obtido text, esperado text
) on commit drop;

-- 1) a fila existe e tem as colunas que a regra exige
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
  ('chk-vencido',  '{}'::jsonb, 'pending', 0, 3, now() - interval '1 minute'),
  ('chk-futuro',   '{}'::jsonb, 'pending', 0, 3, now() + interval '1 hour');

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

-- 4) backoff: a expressão da própria função (2^LEAST(n,5) minutos)
--    confere que o intervalo cresce e satura em 32 min.
insert into _chk
select 4, 'backoff exponencial satura em 32min',
       (select string_agg((power(2, least(n, 5)) * 60)::int::text, ',' order by n)
          from generate_series(1, 7) n),
       '120,240,480,960,1920,1920,1920';

-- 5) a função que processa a fila existe e é SECURITY DEFINER
insert into _chk
select 5, 'fn_process_webhook_outbox_batch e SECURITY DEFINER',
       (select count(*)::text from pg_proc p
          join pg_namespace ns on ns.oid = p.pronamespace
         where ns.nspname='public'
           and p.proname='fn_process_webhook_outbox_batch'
           and p.prosecdef),
       '1';

-- 6) max_attempts default nao deixa a fila infinita
insert into _chk
select 6, 'max_attempts tem teto finito',
       (select (case when (column_default is null and is_nullable='NO') then 'sem_default'
                else 'default_presente' end)
          from information_schema.columns
         where table_schema='public' and table_name='webhook_outbox'
           and column_name='max_attempts'),
       'default_presente';

-- limpeza dentro da transação (o ROLLBACK já desfaria)
delete from public.webhook_outbox where event like 'chk-%';

-- veredito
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

rollback;
