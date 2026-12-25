"""Replay da cadeia historica inteira: banco limpo -> todas as migrations em ordem.

Quando uma migration pede um objeto que a cadeia nunca declarou, o harness supre a
definicao canonica a partir do banco `truth` (baseline aplicado = espelho do schema de
producao) e registra o objeto. Isso separa dois defeitos distintos:

  * objetos que a cadeia nao declara  -> precisam de uma migration de bootstrap;
  * migrations que falham por si      -> defeito proprio (DDL invalida, ordem, dados).

O numero de falhas NAO e absoluto: depende de quanto o supridor consegue suprir. Use-o
como ordem de grandeza, nao como contagem exata. A medida confiavel e a do rebuild.py.

Uso:  sudo python3 scripts/replay-migration-chain/chain.py
Saida: $PGREPLAY_DIR/chain.json
"""
import os, re, subprocess, json, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import supply
from paths import WORKDIR, SOCK, PORT, PSQL, SQLDIR, MIGRATIONS

DB = os.environ.get('PGREPLAY_DB', 'replay')
UNAVAIL = re.compile(
    r'^\s*create extension\b.*?(pg_cron|pgsodium|pg_net|wrappers|pgjwt|http|vector'
    r'|postgis|pg_graphql|supabase_vault|pgmq|pg_repack|index_advisor|hypopg)', re.I)


def sh(cmd):
    return subprocess.run(['su', 'postgres', '-c', cmd], capture_output=True, text=True)


def psql(args):
    return sh(f'{PSQL} -h {SOCK} -p {PORT} -U postgres {args}')


def main():
    print('recriando banco limpo...', flush=True)
    psql(f'-d postgres -c "drop database if exists {DB}"')
    psql(f'-d postgres -c "create database {DB}"')
    here = os.path.dirname(os.path.abspath(__file__))
    for f in ('bootstrap.sql', 'extra.sql'):
        dst = os.path.join(SQLDIR, f)
        open(dst, 'w').write(open(os.path.join(here, f)).read())
        os.chmod(dst, 0o644)
        r = psql(f'-d {DB} -q -f {dst}')
        print(f'  {f}: {r.stderr.count("ERROR")} erros', flush=True)

    files = sorted(f for f in os.listdir(MIGRATIONS) if f.endswith('.sql'))
    print(f'{len(files)} migrations', flush=True)

    falta = {'colunas': [], 'relacoes': [], 'funcoes': [], 'tipos': []}
    falhas, ok, vistos = [], 0, set()
    for n, F in enumerate(files):
        src = open(os.path.join(MIGRATIONS, F), encoding='utf-8', errors='replace').read()
        src = '\n'.join('-- [replay] ' + ln if UNAVAIL.search(ln) else ln
                        for ln in src.split('\n'))
        alias = {}
        for m in re.finditer(r'(?:from|join|update|into)\s+"?(\w+)"?\."?(\w+)"?\s+(?:as\s+)?"?(\w+)"?',
                             src, re.I):
            al = m.group(3)
            if al.lower() not in ('on', 'where', 'as', 'left', 'inner', 'join', 'group',
                                  'order', 'cross', 'lateral', 'set', 'values', 'select'):
                alias[al] = m.group(2)
        pre, done, err = [], set(), ''
        for _ in range(80):
            sql = ('\n'.join(pre) + '\n' + src) if pre else src
            out = os.path.join(SQLDIR, F)
            open(out, 'w', encoding='utf-8').write(sql)
            os.chmod(out, 0o644)
            r = psql(f'-d {DB} -v ON_ERROR_STOP=1 --single-transaction -q -f {out}')
            if r.returncode == 0:
                ok += 1
                err = ''
                break
            errs = [l for l in r.stderr.split('\n') if 'ERROR:' in l]
            err = errs[0] if errs else r.stderr.strip().split('\n')[-1]
            mc = re.search(r'ERROR:\s+column\s+"?(?:(\w+)\.)?([\w]+)"?\s+(?:of relation "(\w+)" )?does not exist', err)
            mr = re.search(r'ERROR:\s+relation\s+"(?:\w+\.)?(\w+)"\s+does not exist', err)
            mt = re.search(r'ERROR:\s+type\s+"(?:\w+\.)?(\w+)"\s+does not exist', err)
            mf = re.search(r'ERROR:\s+function\s+(?:\w+\.)?(\w+)\(', err)
            ddl, key, bucket, obj = '', None, None, None
            if mc:
                tab = mc.group(3) or alias.get(mc.group(1) or '', '')
                if tab:
                    ddl = supply.coluna(tab, mc.group(2))
                    key, bucket, obj = ('col', tab, mc.group(2)), 'colunas', f'{tab}.{mc.group(2)}'
            elif mr:
                ddl = supply.relacao(mr.group(1))
                key, bucket, obj = ('rel', mr.group(1)), 'relacoes', mr.group(1)
            elif mt:
                ddl = supply.tipo(mt.group(1))
                key, bucket, obj = ('ty', mt.group(1)), 'tipos', mt.group(1)
            elif mf:
                ddl = supply.funcao(mf.group(1))
                key, bucket, obj = ('fn', mf.group(1)), 'funcoes', mf.group(1)
            if not ddl or key in done:
                break
            done.add(key)
            pre.append(ddl)
            if (bucket, obj) not in vistos:
                vistos.add((bucket, obj))
                falta[bucket].append({'obj': obj, 'primeira_migration': F})
        if err:
            falhas.append({'migration': F,
                           'erro': re.sub(r'^.*?ERROR:', 'ERROR:', err)[:260],
                           'supridos': len(pre)})
        if (n + 1) % 250 == 0:
            print(f'... {n+1}/{len(files)} ok={ok} falhas={len(falhas)} '
                  f'faltando={sum(len(v) for v in falta.values())}', flush=True)

    json.dump({'ok': ok, 'falhas': falhas, 'nao_declarado_pela_cadeia': falta},
              open(os.path.join(WORKDIR, 'chain.json'), 'w'), indent=1, ensure_ascii=False)
    print(f'=== FIM: ok={ok}/{len(files)} falhas={len(falhas)} '
          f'objetos_nao_declarados={sum(len(v) for v in falta.values())}', flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
