-- Estado canonico de PRIVILEGIO e POLICY, medido direto no banco alvo do
-- drift-check (rodado com psql, um statement por linha).
--
-- Por que nao usar o dump: `supabase db dump --schema` filtra as linhas de
-- `pg_class` pelo schema pedido, mas as de `pg_init_privs` (estado de privilegio
-- de objetos criados com REVOKE/GRANT explicito) ficam de fora. Medido em
-- 2026-12: `stock_daily_summary` e `stock_snapshots` saem no dump com
-- `GRANT SELECT` para `authenticated` e no banco o SELECT nao existe
-- (`{postgres=arwdDxtm,anon=xtm,authenticated=xtm,service_role=arwdDxtm}`).
-- Usar o dump aqui mascararia drift real de permissao.
--
-- Substituir os dois arrays pelos do gate (SCHEMAS) e pelos papeis auditados.
-- Gerado pelo drift-check: estado canonico de privilegio e policy medido
-- direto no banco (o dump de schema nao devolve pg_init_privs).
-- Gerado pelo drift-check: estado canonico de privilegio e policy medido
-- direto no banco (o dump de schema nao devolve pg_init_privs).
with schemas(n) as (select unnest(array['public'])),
     papeis(r) as (select unnest(array['anon', 'authenticated', 'service_role'])),
     tabelas as (
       select n.nspname as esquema, c.relname as nome
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in (select n from schemas) and c.relkind in ('r', 'p', 'v', 'm', 'f')
     )
select format('grant %s on table "%s"."%s" to "%s";',
               lower(p.priv::text), t.esquema, t.nome, l.r)
from tabelas t cross join papeis l
cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) as p(priv)
where has_table_privilege(l.r, format('%I.%I', t.esquema, t.nome), p.priv)
union all
select format('create policy "%s" on "%s"."%s";', pol.policyname, pol.schemaname, pol.tablename)
from pg_policies pol
where pol.schemaname in (select n from schemas)
order by 1;
