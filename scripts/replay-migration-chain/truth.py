"""Cria o banco `truth`: o baseline aplicado num banco limpo.

O baseline (supabase/baseline/) e o espelho do schema de producao, entao `truth` serve de
fonte canonica para o supridor (supply.py) — sem depender de parse de SQL por regex.

Uso:  sudo python3 scripts/replay-migration-chain/truth.py
"""
import os, re, subprocess, sys, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import SOCK, PORT, PSQL, SQLDIR, BASELINE

DB = 'truth'


def sh(cmd):
    return subprocess.run(['su', 'postgres', '-c', cmd], capture_output=True, text=True)


def psql(args):
    return sh(f'{PSQL} -h {SOCK} -p {PORT} -U postgres {args}')


def main():
    psql(f'-d postgres -c "drop database if exists {DB}"')
    psql(f'-d postgres -c "create database {DB}"')
    here = os.path.dirname(os.path.abspath(__file__))
    for f in ('bootstrap.sql', 'extra.sql'):
        dst = os.path.join(SQLDIR, f)
        open(dst, 'w').write(open(os.path.join(here, f)).read())
        os.chmod(dst, 0o644)
        psql(f'-d {DB} -q -f {dst}')
    # O usuario `postgres` nao le ~joaquim_ataides (home 750) e o psql SAI COM
    # CODIGO 0 quando nao consegue abrir o arquivo — sem esta copia o harness
    # relatava "0 erros" com 0 objetos criados.
    base_copy = os.path.join(SQLDIR, os.path.basename(BASELINE))
    open(base_copy, 'w', encoding='utf-8', errors='surrogateescape').write(
        open(BASELINE, encoding='utf-8', errors='surrogateescape').read())
    os.chmod(base_copy, 0o644)
    r = psql(f'-d {DB} -q -f {base_copy}')
    if 'Permission denied' in r.stderr or 'No such file' in r.stderr:
        raise SystemExit(f'postgres nao conseguiu ler {base_copy}: { r.stderr.strip()}')
    errs = [l for l in r.stderr.split('\n') if 'ERROR:' in l]
    print(f'baseline aplicado com {len(errs)} erros (esperados: privilegio "maintain" do '
          f'PG17, publication e extensoes que so o Supabase tem):', flush=True)
    for k, v in collections.Counter(
            re.sub(r'^.*?ERROR:', 'ERROR:', e)[:70] for e in errs).most_common(10):
        print(f'   {v:5d} {k}')
    out = psql(f"""-d {DB} -tAF'|' -c "
        select 'tabelas', count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where n.nspname in ('public','analytics','internal') and c.relkind='r'
        union all select 'views', count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where n.nspname in ('public','analytics','internal') and c.relkind='v'
        union all select 'funcoes', count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
          where n.nspname in ('public','analytics','internal')
        union all select 'colunas', count(*) from information_schema.columns
          where table_schema in ('public','analytics','internal')" """)
    print(out.stdout.strip())
    if out.stdout.strip():
        tabelas = int(out.stdout.strip().split('\n')[0].split('|')[1])
        if tabelas < 100:
            raise SystemExit(
                f'ABORTADO: baseline criou {tabelas} tabelas, esperado ~450. '
                f'o psql nao aplicou o arquivo (rode com PSQL_BIN apontando para '
                f'postgresql/17 e confira as permissoes).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
