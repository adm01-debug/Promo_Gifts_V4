"""Supridor que le definicoes canonicas do banco `truth` (baseline aplicado)."""
import subprocess, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import SOCK, PORT, PSQL, SQLDIR

_N=[0]
def q(sql, db='truth'):
    _N[0]+=1
    f=os.path.join(SQLDIR, f'_q{_N[0]%8}.sql')
    open(f,'w',encoding='utf-8').write(sql)
    os.chmod(f,0o644)
    r=subprocess.run(['su','postgres','-c',
        f'{PSQL} -h {SOCK} -p {PORT} -U postgres -d {db} -tAX -f {f}'],
        capture_output=True,text=True)
    if r.returncode!=0:
        import sys; print(f'  [supply] consulta falhou: {r.stderr.strip()[:140]}', file=sys.stderr, flush=True)
        return ''
    return r.stdout.strip()

def coluna(tab, col):
    sql=f"""select format('ALTER TABLE %I.%I ADD COLUMN IF NOT EXISTS %I %s%s;',
        n.nspname,c.relname,a.attname,format_type(a.atttypid,a.atttypmod),
        case when a.attgenerated <> '' then ' GENERATED ALWAYS AS ('||pg_get_expr(d.adbin,d.adrelid)||') STORED'
             else coalesce(' DEFAULT '||pg_get_expr(d.adbin,d.adrelid),'') end)
      from pg_attribute a join pg_class c on c.oid=a.attrelid
        join pg_namespace n on n.oid=c.relnamespace
        left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
      where c.relname='{tab}' and a.attname='{col}' and a.attnum>0 and not a.attisdropped
        and n.nspname in ('public','analytics','internal') limit 1"""
    return q(sql)

def tabela(tab):
    """CREATE TABLE a partir do catalogo: colunas, tipos, defaults, not null. Sem FKs."""
    sql=f"""select format('CREATE TABLE IF NOT EXISTS %I.%I (%s);', n.nspname, c.relname,
        string_agg(format('%I %s%s%s', a.attname, format_type(a.atttypid,a.atttypmod),
          case when a.attgenerated <> '' then ' GENERATED ALWAYS AS ('||pg_get_expr(d.adbin,d.adrelid)||') STORED'
               else coalesce(' DEFAULT '||pg_get_expr(d.adbin,d.adrelid),'') end,
          case when a.attnotnull and a.attgenerated = '' then ' NOT NULL' else '' end), ', ' order by a.attnum))
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
        join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
        left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
      where c.relname='{tab}' and c.relkind='r' and n.nspname in ('public','analytics','internal')
      group by n.nspname,c.relname limit 1"""
    out=q(sql)
    if out:
        pk=q(f"""select format('ALTER TABLE %I.%I ADD CONSTRAINT %I PRIMARY KEY (%s);',
            n.nspname,c.relname,con.conname,
            (select string_agg(quote_ident(att.attname),',') from unnest(con.conkey) k
              join pg_attribute att on att.attrelid=c.oid and att.attnum=k))
          from pg_constraint con join pg_class c on c.oid=con.conrelid
            join pg_namespace n on n.oid=c.relnamespace
          where c.relname='{tab}' and con.contype='p'
            and n.nspname in ('public','analytics','internal') limit 1""")
        if pk: out = out+'\n'+pk
    return out

def relacao(rel):
    """tabela, view ou matview."""
    kind=q(f"""select c.relkind from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where c.relname='{rel}' and n.nspname in ('public','analytics','internal')
        and c.relkind in ('r','v','m') limit 1""")
    if kind=='r': return tabela(rel)
    if kind in ('v','m'):
        verbo = 'CREATE OR REPLACE VIEW' if kind=='v' else 'CREATE MATERIALIZED VIEW IF NOT EXISTS'
        return q(f"""select format('{verbo} %I.%I AS %s', n.nspname, c.relname,
            pg_get_viewdef(c.oid,true))
          from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where c.relname='{rel}' and n.nspname in ('public','analytics','internal') limit 1""")
    return ''

def funcao(fn):
    """todas as sobrecargas, como CREATE OR REPLACE."""
    out=q(f"""select string_agg(pg_get_functiondef(p.oid), E';\n') from pg_proc p
        join pg_namespace n on n.oid=p.pronamespace
        where p.proname='{fn}' and n.nspname in ('public','analytics','internal')
          and p.prokind in ('f','p')""")
    return (out+';') if out else ''

def tipo(ty):
    t=q(f"""select t.typtype from pg_type t join pg_namespace n on n.oid=t.typnamespace
        where t.typname='{ty}' and n.nspname in ('public','analytics','internal') limit 1""")
    if t=='e':
        return q(f"""select format('DO $x$ BEGIN CREATE TYPE %I.%I AS ENUM (%s); EXCEPTION WHEN duplicate_object THEN NULL; END $x$;',
            n.nspname,t.typname,(select string_agg(quote_literal(e.enumlabel),',' order by e.enumsortorder)
              from pg_enum e where e.enumtypid=t.oid))
          from pg_type t join pg_namespace n on n.oid=t.typnamespace
          where t.typname='{ty}' and n.nspname in ('public','analytics','internal') limit 1""")
    if t=='d':
        return q(f"""select format('DO $x$ BEGIN CREATE DOMAIN %I.%I AS %s%s; EXCEPTION WHEN duplicate_object THEN NULL; END $x$;',
            n.nspname,t.typname,format_type(t.typbasetype,t.typtypmod),
            coalesce(' DEFAULT '||t.typdefault,''))
          from pg_type t join pg_namespace n on n.oid=t.typnamespace
          where t.typname='{ty}' and n.nspname in ('public','analytics','internal') limit 1""")
    if t=='c':
        return q(f"""select format('DO $x$ BEGIN CREATE TYPE %I.%I AS (%s); EXCEPTION WHEN duplicate_object THEN NULL; END $x$;',
            n.nspname,t.typname,(select string_agg(format('%I %s',a.attname,format_type(a.atttypid,a.atttypmod)),',' order by a.attnum)
              from pg_attribute a where a.attrelid=t.typrelid and a.attnum>0 and not a.attisdropped))
          from pg_type t join pg_namespace n on n.oid=t.typnamespace
          where t.typname='{ty}' and n.nspname in ('public','analytics','internal') limit 1""")
    return ''
