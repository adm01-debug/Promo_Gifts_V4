-- Partições mensais: a rotina agendada cria as do ano que vem, já protegidas.
begin;
\ir _lib.sql

select public.fn_ensure_history_partitions(18) is not null as h, public.magazine_ensure_view_event_partitions(18) is not null as m \gset

create temp table _meses as
  select t.tabela, t.prefixo || to_char(m, 'YYYY_MM') as particao, m::date as mes
  from (values ('supplier_products_raw_history', 'supplier_products_raw_history_p'),
               ('magazine_public_view_events', 'magazine_public_view_events_')) t(tabela, prefixo),
       generate_series(date_trunc('year', now()) + interval '1 year',
                       date_trunc('year', now()) + interval '1 year 11 months', interval '1 month') m
  where m <= date_trunc('month', now()) + interval '18 months';

select pg_temp.confere(tabela || ': meses do ano que vem sem partição',
         coalesce(string_agg(particao, ' ') filter (where c.oid is null), ''), '')
  from _meses left join pg_class c on c.relname = particao and c.relnamespace = 'public'::regnamespace
  group by tabela;

select pg_temp.confere(tabela || ': partições novas com RLS',
         coalesce(string_agg(particao, ' ') filter (where not c.relrowsecurity), ''), '')
  from _meses join pg_class c on c.relname = particao and c.relnamespace = 'public'::regnamespace
  group by tabela;

select pg_temp.confere(tabela || ': visitante sem acesso direto às partições',
         coalesce(string_agg(particao, ' ') filter (where has_table_privilege('anon', c.oid, 'select')), ''), '')
  from _meses join pg_class c on c.relname = particao and c.relnamespace = 'public'::regnamespace
  group by tabela;

\ir _fim.sql
rollback;
