"""Prova de reconstrucao: banco limpo -> baseline -> migrations posteriores ao baseline.

Uso:  sudo python3 scripts/replay-migration-chain/rebuild.py
Pre-requisito: cluster PostgreSQL local de pe (ver README.md).
"""
import os, re, subprocess, sys, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import WORKDIR, SOCK, PORT, PSQL, SQLDIR, MIGRATIONS, BASELINE

DB = os.environ.get('PGREPLAY_DB', 'rebuild')
# O corte NAO e o carimbo do nome do arquivo de baseline: e a data em que o
# snapshot foi tirado. O baseline 20261224231000 diz "Gerado em 2026-12-15" —
# as 40 migrations entre 15/12 e o carimbo nunca rodavam no replay, e por isso
# `public.crm_deals` (criada em 20261221120000) dava "does not exist" no replay
# mesmo existindo em producao. Trocar o corte e decisao de arquitetura (REGRA 7);
# aqui so se mede a cadeia a partir da verdade do snapshot.
CUT = os.environ.get('PGREPLAY_CUT', '20261215')

# extensoes que o Supabase gerenciado tem e um PostgreSQL stock nao: nao sao
# defeito da cadeia, so ruido do harness.
UNAVAIL = re.compile(
    r'^\s*create extension\b.*?(pg_cron|pgsodium|pg_net|wrappers|pgjwt|http|vector'
    r'|postgis|pg_graphql|supabase_vault|pgmq|pg_repack|index_advisor|hypopg)', re.I)


def sh(cmd):
    return subprocess.run(['su', 'postgres', '-c', cmd], capture_output=True, text=True)


def psql(args):
    return sh(f'{PSQL} -h {SOCK} -p {PORT} -U postgres {args}')


def main():
    psql(f'-d postgres -c "drop database if exists {DB}"')
    psql(f'-d postgres -c "create database {DB}"')
    for f in ('bootstrap.sql', 'extra.sql'):
        src = os.path.join(os.path.dirname(os.path.abspath(__file__)), f)
        dst = os.path.join(SQLDIR, f)
        open(dst, 'w').write(open(src).read())
        os.chmod(dst, 0o644)
        r = psql(f'-d {DB} -q -f {dst}')
        print(f'{f}: {r.stderr.count("ERROR")} erros', flush=True)

    base_copy = os.path.join(SQLDIR, os.path.basename(BASELINE))
    open(base_copy, 'w', encoding='utf-8', errors='surrogateescape').write(
        open(BASELINE, encoding='utf-8', errors='surrogateescape').read())
    os.chmod(base_copy, 0o644)
    r = psql(f'-d {DB} -q -f {base_copy}')
    if 'Permission denied' in r.stderr:
        raise SystemExit(f'postgres nao conseguiu ler {base_copy}: {r.stderr.strip()}')
    errs = [l for l in r.stderr.split('\n') if 'ERROR:' in l]
    print(f'\nbaseline: {len(errs)} erros', flush=True)
    for k, v in collections.Counter(
            re.sub(r'^.*?ERROR:', 'ERROR:', e)[:70] for e in errs).most_common(8):
        print(f'   {v:5d} {k}', flush=True)

    files = sorted(f for f in os.listdir(MIGRATIONS)
                   if f.endswith('.sql') and f.split('_')[0] >= CUT)
    print(f'\n{len(files)} migrations posteriores a {CUT}:', flush=True)
    ok, bad = 0, []
    for F in files:
        src = open(os.path.join(MIGRATIONS, F), encoding='utf-8', errors='replace').read()
        src = '\n'.join('-- [replay] ' + ln if UNAVAIL.search(ln) else ln
                        for ln in src.split('\n'))
        out = os.path.join(SQLDIR, F)
        open(out, 'w', encoding='utf-8').write(src)
        os.chmod(out, 0o644)
        r = psql(f'-d {DB} -v ON_ERROR_STOP=1 --single-transaction -q -f {out}')
        if r.returncode == 0:
            ok += 1
            print(f'  OK    {F}', flush=True)
        else:
            e = [l for l in r.stderr.split('\n') if 'ERROR:' in l]
            if e and 'does not exist' in e[0]:
                print(f'        (objeto ausente no baseline — lacuna do snapshot, '
                      f'nao da migration)', flush=True)
            msg = re.sub(r'^.*?ERROR:', 'ERROR:', e[0])[:170] if e else r.stderr.strip()[-170:]
            bad.append((F, msg))
            print(f'  FALHA {F}: {msg}', flush=True)
    print(f'\n=== {ok}/{len(files)} aplicaram; {len(bad)} falharam', flush=True)
    return 0 if not bad else 1


if __name__ == '__main__':
    sys.exit(main())
