#!/usr/bin/env python3
"""R1 (código Promo, PR 1): trava de imutabilidade, livro só-inclusão, unicidade, RLS e rollback
da migration 20261219100000 num PostgreSQL descartável.

Transport (never DATABASE_URL, Supabase credentials or an external host):
  * default: owned `postgres:17.6` container, `--network none`, SQL only via `docker exec`;
  * `--pg-bin DIR`: owned throwaway cluster (initdb in a fresh temp dir, Unix socket only,
    `listen_addresses=''`), stopped and deleted at the end.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import queue
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid


def missing_prerequisite(check: str, reason: str, code: int = 1) -> int:
    """Mirror of scripts/lib/missing-prerequisite.sh: strict in CI, static-pass outside.

    GUARD: a gate must never exit 0 in CI without having verified anything.
    """
    if (os.environ.get('CI') in ('true', '1') or os.environ.get('GITHUB_ACTIONS') == 'true'
            or os.environ.get('REQUIRE_LIVE') == '1'):
        print(f'[{check}] pre-requisito ausente: {reason}', file=sys.stderr)
        print(f'[{check}] modo estrito (CI ou REQUIRE_LIVE=1): a verificacao nao pode ser pulada.',
              file=sys.stderr)
        return code or 1
    print(f'[{check}] static-pass: {reason}; nada foi verificado (REQUIRE_LIVE=1 torna obrigatorio).')
    return 0


HERE = Path(__file__).resolve().parent
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
# Never inherit selectors that could point psql/docker at another server.
DROP_ENV = ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH',
            'DATABASE_URL', 'SUPABASE_DB_URL')
ENV = {k: v for k, v in os.environ.items() if k not in DROP_ENV and not k.startswith('PG')}
OWNER_LABEL = 'claude.promo-code-test'
def docker(*args: str, **kwargs):
    return subprocess.run(DOCKER + list(args), env=ENV, text=True, capture_output=True, **kwargs)


class DockerServer:
    def __init__(self) -> None:
        self.token = uuid.uuid4().hex
        started = docker('run', '--name', 'promo-code-test-' + self.token[:12],
                         '--label', OWNER_LABEL + '=' + self.token, '--network', 'none',
                         '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', '--detach', 'postgres:17.6')
        if started.returncode:
            raise RuntimeError('Local PostgreSQL 17 image/daemon unavailable: ' + started.stderr)
        self.container = started.stdout.strip()
        self.psql = DOCKER + ['exec', '-i', self.container, 'psql', '-X', '-q', '-A', '-t', '-U', 'postgres']
        # GUARD: the image answers on a TEMPORARY server during init (see device-trust runner);
        # wait for the completion marker plus a real query before running the fixture.
        marker = 'PostgreSQL init process complete; ready for start up.'
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            logs = docker('logs', self.container)
            if marker in logs.stdout + logs.stderr:
                probe = subprocess.run(self.psql + ['-c', 'SELECT 1'], env=ENV, text=True, capture_output=True)
                if probe.returncode == 0 and probe.stdout.strip() == '1':
                    return
            time.sleep(0.25)
        self.close()
        raise RuntimeError('Disposable PostgreSQL did not finish initialization in 60 seconds.')

    def close(self) -> None:
        inspected = docker('inspect', '--format', '{{json .Config.Labels}}', self.container)
        if inspected.returncode or json.loads(inspected.stdout).get(OWNER_LABEL) != self.token:
            raise RuntimeError('Container ownership could not be verified; no container was removed.')
        removed = docker('rm', '--force', '--volumes', self.container)
        if removed.returncode:
            raise RuntimeError('Could not remove the owned disposable container: ' + removed.stderr)


class LocalServer:
    """Throwaway cluster owned by this run: fresh temp dir, no TCP listener."""

    def __init__(self, pg_bin: Path) -> None:
        self.bin = pg_bin
        self.root = Path(tempfile.mkdtemp(prefix='promo-code-pg-'))
        self.wrap: list[str] = []
        if os.geteuid() == 0:  # initdb/postgres refuse to run as root
            shutil.chown(self.root, user='postgres')
            self.wrap = ['runuser', '-u', 'postgres', '--']
        self.data = self.root / 'data'
        self.started = False
        self.run(str(pg_bin / 'initdb'), '-D', str(self.data), '-A', 'trust', '-U', 'postgres', '--no-sync')
        self.run(str(pg_bin / 'pg_ctl'), '-D', str(self.data), '-w', '-l', str(self.root / 'server.log'),
                 '-o', f"-c listen_addresses='' -k {self.root} -p 5432 -c fsync=off", 'start')
        self.started = True
        self.psql = self.wrap + [str(pg_bin / 'psql'), '-h', str(self.root), '-p', '5432',
                                 '-X', '-q', '-A', '-t', '-U', 'postgres', '-d', 'postgres']

    def run(self, *cmd: str) -> None:
        done = subprocess.run(self.wrap + list(cmd), env=ENV, text=True, capture_output=True)
        if done.returncode:
            self.close()
            raise RuntimeError(f'{Path(cmd[0]).name} failed: {done.stderr or done.stdout}')

    def close(self) -> None:
        if self.started:
            self.started = False
            subprocess.run(self.wrap + [str(self.bin / 'pg_ctl'), '-D', str(self.data), '-m', 'immediate', 'stop'],
                           env=ENV, text=True, capture_output=True)
        shutil.rmtree(self.root, ignore_errors=True)


def claims(uid: str | None, role: str | None) -> str:
    prefix = '\\set VERBOSITY verbose\n'
    if role:
        prefix += f'SET ROLE {role};\n'
    if uid is not None:
        value = json.dumps({'sub': uid, 'role': role or 'authenticated'}) if uid else ''
        prefix += f"SELECT set_config('request.jwt.claims','{value}',false) IS NULL;\n"
    return prefix


class Session:
    """Interactive psql connection (a real, separate backend) for concurrency cases."""

    def __init__(self, psql: list[str], uid: str, role: str = 'authenticated') -> None:
        self.proc = subprocess.Popen(psql, env=ENV, text=True, bufsize=1, stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        self.lines: queue.Queue[str] = queue.Queue()
        threading.Thread(target=self._pump, daemon=True).start()
        self.seq = 0
        self.pending: str | None = None
        self.send(claims(uid, role))
        if self.wait(10) is None:
            raise RuntimeError('Concurrency session did not start.')

    def _pump(self) -> None:
        for line in self.proc.stdout:
            self.lines.put(line.rstrip('\n'))

    def send(self, body: str) -> None:
        self.seq += 1
        self.pending = f'__done_{self.seq}__'
        self.proc.stdin.write(body + f"\nSELECT '{self.pending}';\n")
        self.proc.stdin.flush()

    def wait(self, timeout: float) -> list[str] | None:
        """Lines produced by the last statement, or None if it is still blocked."""
        out: list[str] = []
        deadline = time.monotonic() + timeout
        while True:
            try:
                line = self.lines.get(timeout=max(0.0, deadline - time.monotonic()))
            except queue.Empty:
                self._partial = out
                return None
            if line == self.pending:
                return out
            if line.strip() and line.strip() != 'f':
                out.append(line.strip())

    def resume(self, timeout: float) -> list[str] | None:
        got = self.wait(timeout)
        return None if got is None else getattr(self, '_partial', []) + got

    def close(self) -> None:
        try:
            self.proc.stdin.close()
            self.proc.wait(timeout=10)
        except Exception:  # noqa: BLE001 - best effort; server teardown kills the backend anyway
            self.proc.kill()


ADM = '00000000-0000-0000-0000-00000000000a'   # admin (is_admin)
SEL = '00000000-0000-0000-0000-00000000000b'   # vendedor (não admin)
P = {n: f'd0000000-0000-0000-0000-00000000000{n}' for n in range(1, 10)}
V1, V2, V9 = (f'f0000000-0000-0000-0000-00000000000{n}' for n in (1, 2, 9))
CV = {n: f'e0000000-0000-0000-0000-00000000000{n}' for n in range(1, 5)}
CAT = 'c0000000-0000-0000-0000-000000000001'
MG = 'a0000000-0000-0000-0000-000000000001'
ROOT = HERE.parents[2]
MIGRATION = ROOT / 'supabase/migrations/20261219100000_r1_codigo_promo_fundacao.sql'
ROLLBACK = ROOT / 'supabase/rollbacks/20261219100000_rollback.sql'
TABLES = ['product_families', 'product_family_rules', 'product_code_counters',
          'product_code_registry', 'product_code_aliases', 'product_code_correction_log']


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=Path('work/promo-code-sql'))
    parser.add_argument('--pg-bin', type=Path,
                        help='Use an owned throwaway local cluster from this PostgreSQL bin dir instead of Docker.')
    args = parser.parse_args()
    if args.pg_bin is None and docker('ps').returncode:
        return missing_prerequisite('promo-code-sql', 'docker daemon indisponivel (ou use --pg-bin)')
    if args.pg_bin is not None and not (args.pg_bin / 'initdb').is_file():
        raise RuntimeError(f'initdb not found in {args.pg_bin}')
    for f in (HERE / 'fixture.sql', HERE / 'seed.sql', MIGRATION, ROLLBACK):
        if not f.is_file() or not f.read_text().strip():
            raise RuntimeError(f'Required file is missing or empty: {f}')
    output = args.output_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    server = LocalServer(args.pg_bin) if args.pg_bin else DockerServer()
    try:
        return run_cases(server.psql, output)
    finally:
        server.close()


def run_cases(psql: list[str], output: Path) -> int:
    results: list[dict] = []
    transcript: list[str] = []
    fixture, seed = (HERE / 'fixture.sql').read_text(), (HERE / 'seed.sql').read_text()
    migration, rollback = MIGRATION.read_text(), ROLLBACK.read_text()

    def sql(body: str, uid: str | None = None, role: str | None = None, db: str | None = None):
        prefix = f'\\c {db}\n' if db else ''
        return subprocess.run(psql + ['-v', 'ON_ERROR_STOP=1'], env=ENV, text=True, capture_output=True,
                              input=prefix + claims(uid, role) + body)

    def record(name: str, passed: bool, **details) -> None:
        results.append({'case': name, 'passed': bool(passed), **details})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)

    def case(name, body, expected='t', state=None, uid=None, role=None, db=None, contains=None):
        """expected = última linha de saída; state = SQLSTATE esperado (a execução tem de falhar)."""
        r = sql(body, uid, role, db)
        lines = [x for x in r.stdout.strip().splitlines() if x and x != 'f']
        last = lines[-1] if lines else ''
        if state is not None:
            passed = r.returncode != 0 and f'{state}:' in r.stderr and (contains is None or contains in r.stderr)
        else:
            passed = r.returncode == 0 and (expected is None or last == str(expected))
        record(name, passed, exitCode=r.returncode, expected=expected, expectedSQLSTATE=state,
               output=last, error=r.stderr.strip())
        transcript.append(name + '\n' + r.stdout + r.stderr)

    def check(name: str, got, expected) -> None:
        record(name, got == expected, output=got, expected=expected)
        transcript.append(f'{name}\n{got!r}')

    def txn(body: str) -> str:
        return 'BEGIN;\n' + body + '\nROLLBACK;'

    def cnt(dml: str) -> str:
        return f'WITH x AS ({dml} RETURNING 1) SELECT count(*) FROM x;'

    def reserve(fam: str) -> str:
        """Trecho do §8.2 do plano: trava o contador e devolve o próximo número."""
        return (f"INSERT INTO public.product_code_counters AS c (family_code, last_seq) VALUES ('{fam}', 1) "
                f"ON CONFLICT (family_code) DO UPDATE SET last_seq = c.last_seq + 1, updated_at = now() "
                f"RETURNING last_seq;")

    def book(code: str, product: int, fam: str, seq: int, kind='produto', variant: str | None = None) -> str:
        v = f"'{variant}'" if variant else 'NULL'
        return (f"INSERT INTO public.product_code_registry (code, kind, product_id, variant_id, family_code, seq) "
                f"VALUES ('{code}', '{kind}', '{P[product]}', {v}, '{fam}', {seq});")

    def must_run(label: str, body: str, db: str | None = None) -> None:
        r = sql(body, db=db)
        (output / f'{label}.log').write_text(r.stdout + r.stderr)
        if r.returncode:
            raise RuntimeError(f'{label} falhou: {r.stderr}')

    # ── Preparação: fixture + migration real + dados sintéticos ─────────────
    must_run('fixture', fixture)
    must_run('migration', 'BEGIN;\n' + migration + '\nCOMMIT;')
    must_run('seed', seed)

    # ── (A) Estrutura e permissões ──────────────────────────────────────────
    case('PostgreSQL 16+ é usado', "SELECT current_setting('server_version_num')::int >= 160000;")
    in_list = ','.join(f"'{t}'" for t in TABLES)
    case('6 tabelas novas existem em public',
         f"SELECT count(*) = 6 FROM pg_tables WHERE schemaname='public' AND tablename IN ({in_list});")
    case('RLS ligada nas 6 tabelas',
         f"SELECT bool_and(relrowsecurity) FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ({in_list});")
    case('Cada tabela tem policy de leitura authenticated e de service_role',
         f"SELECT count(*) = 12 FROM pg_policies WHERE schemaname='public' AND tablename IN ({in_list});")
    case('3 colunas novas existem (products, product_variants, color_variations)',
         "SELECT count(*) = 3 FROM information_schema.columns WHERE table_schema='public' AND "
         "((table_name='products' AND column_name='promo_code') OR (table_name='product_variants' AND column_name='promo_code') "
         "OR (table_name='color_variations' AND column_name='promo_abbr'));")
    case('anon não tem nenhum privilégio nas 6 tabelas',
         "SELECT NOT bool_or(has_table_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')) "
         f"FROM unnest(ARRAY[{in_list}]) t;")
    case('authenticated só tem SELECT nas 6 tabelas',
         "SELECT bool_and(has_table_privilege('authenticated', 'public.' || t, 'SELECT')) "
         "AND NOT bool_or(has_table_privilege('authenticated', 'public.' || t, 'INSERT,UPDATE,DELETE,TRUNCATE')) "
         f"FROM unnest(ARRAY[{in_list}]) t;")
    case('service_role não apaga nem trunca livro, contador, apelido nem log',
         "SELECT NOT bool_or(has_table_privilege('service_role', 'public.' || t, 'DELETE,TRUNCATE')) FROM unnest(ARRAY"
         "['product_code_registry','product_code_counters','product_code_aliases','product_code_correction_log']) t;")
    case('anon não executa fn_correct_promo_code; authenticated executa',
         "SELECT NOT has_function_privilege('anon','public.fn_correct_promo_code(uuid,text,text)','EXECUTE') "
         "AND has_function_privilege('authenticated','public.fn_correct_promo_code(uuid,text,text)','EXECUTE');")
    case('Funções de gatilho não são executáveis por anon nem authenticated',
         "SELECT NOT bool_or(has_function_privilege(r, p.oid, 'EXECUTE')) FROM pg_proc p, unnest(ARRAY['anon','authenticated']) r "
         "WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('fn_block_promo_code_change','fn_promo_code_append_only',"
         "'fn_product_code_registry_guard','fn_product_code_counter_guard','fn_product_families_guard');")
    case('fn_correct_promo_code é SECURITY DEFINER com search_path fixo',
         "SELECT prosecdef AND proconfig::text LIKE '%search_path=public, pg_temp%' FROM pg_proc "
         "WHERE oid='public.fn_correct_promo_code(uuid,text,text)'::regprocedure;")
    case('Índices únicos parciais existem (variante e abreviação de cor); products não tem índice próprio (unicidade vem do livro)',
         "SELECT count(*) = 2 FROM pg_indexes WHERE schemaname='public' AND indexname IN "
         "('product_variants_promo_code_key','color_variations_promo_abbr_key') AND indexdef LIKE 'CREATE UNIQUE INDEX%IS NOT NULL%' "
         "AND NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND tablename='products' AND indexdef LIKE '%promo_code%');")
    case('As tabelas nasceram vazias',
         "SELECT (SELECT count(*) FROM public.product_families)+(SELECT count(*) FROM public.product_family_rules)"
         "+(SELECT count(*) FROM public.product_code_counters)+(SELECT count(*) FROM public.product_code_registry)"
         "+(SELECT count(*) FROM public.product_code_aliases)+(SELECT count(*) FROM public.product_code_correction_log)"
         "+(SELECT count(*) FROM public.products WHERE promo_code IS NOT NULL)"
         "+(SELECT count(*) FROM public.product_variants WHERE promo_code IS NOT NULL)"
         "+(SELECT count(*) FROM public.color_variations WHERE promo_abbr IS NOT NULL) = 0;")

    # ── (B) Siglas (product_families) e regras ──────────────────────────────
    for code in ('A', 'ABCDE', 'abc', 'AB1'):
        case(f"Sigla inválida '{code}' é recusada", f"INSERT INTO public.product_families (code, name) VALUES ('{code}', 'x');",
             state='23514')
    case('Status inválido é recusado',
         "INSERT INTO public.product_families (code, name, status) VALUES ('ZZZ', 'x', 'ativa');", state='23514')
    case('Sigla aprovada sem aprovador é recusada',
         "INSERT INTO public.product_families (code, name, status) VALUES ('ZZZ', 'x', 'aprovada');", state='23514')
    must_run('familias', f"""
      INSERT INTO public.product_families (code, name, product_type, material_group_id) VALUES
        ('AAA','Família A','tipo A','{MG}'), ('BBB','Família B',NULL,NULL), ('CCC','Família C proposta',NULL,NULL),
        ('EEE','Família E',NULL,NULL);
      UPDATE public.product_families SET status='aprovada', approved_at=now(), approved_by='{ADM}' WHERE code IN ('AAA','BBB','EEE');""")
    case('Sigla aprovada não pode ser renomeada', "UPDATE public.product_families SET code='AAB' WHERE code='AAA';",
         state='P0001')
    case('DELETE de sigla aprovada é recusado', "DELETE FROM public.product_families WHERE code='AAA';", state='P0001')
    case('TRUNCATE de siglas é recusado', 'TRUNCATE public.product_families CASCADE;', state='P0001')
    case('Sigla desativada não pode ser apagada',
         txn("UPDATE public.product_families SET status='desativada' WHERE code='BBB'; DELETE FROM public.product_families WHERE code='BBB';"),
         state='P0001')
    case('Sigla só proposta e sem uso pode sair (rollback da carga)',
         txn(cnt("DELETE FROM public.product_families WHERE code='CCC'")), expected=1, role='service_role', uid='')
    case('Regra categoria+material aceita',
         txn(f"INSERT INTO public.product_family_rules (family_code, category_id, material_group_id) VALUES ('AAA','{CAT}','{MG}');"
             "SELECT count(*) FROM public.product_family_rules;"), expected=1)
    case('Regra duplicada (categoria+material) é recusada',
         txn(f"INSERT INTO public.product_family_rules (family_code, category_id, material_group_id) VALUES ('AAA','{CAT}','{MG}'), ('BBB','{CAT}','{MG}');"),
         state='23505')
    case('Regra duplicada só por categoria (material nulo) também é recusada',
         txn(f"INSERT INTO public.product_family_rules (family_code, category_id) VALUES ('AAA','{CAT}'), ('BBB','{CAT}');"),
         state='23505')
    case('Regra para sigla inexistente é recusada',
         f"INSERT INTO public.product_family_rules (family_code, category_id) VALUES ('QQQ','{CAT}');", state='23503')
    case('Sigla com regra não pode ser apagada (FK)',
         txn(f"INSERT INTO public.product_family_rules (family_code, category_id) VALUES ('CCC','{CAT}'); DELETE FROM public.product_families WHERE code='CCC';"),
         state='23503')

    # ── (C) Contador e livro (modelo §8.2) ──────────────────────────────────
    case('Livro recusa número que o contador não reservou', book('AAA-0001', 1, 'AAA', 1), state='P0001',
         contains='não foi reservado')
    case('Livro recusa sigla que não está aprovada',
         txn("INSERT INTO public.product_code_counters (family_code, last_seq) VALUES ('CCC', 1);" + book('CCC-0001', 1, 'CCC', 1)),
         state='P0001', contains='não está aprovada')
    case('Livro recusa código com formato inválido', txn(reserve('AAA') + book('aaa-0001', 1, 'AAA', 1)), state='23514')
    case('Livro recusa código de produto com sufixo de cor', txn(reserve('AAA') + book('AAA-0001-AZR', 1, 'AAA', 1)),
         state='23514')
    case('Livro recusa variante sem variant_id',
         txn(reserve('AAA') + book('AAA-0001-AZR', 1, 'AAA', 1, kind='variante')), state='23514')
    case('Livro recusa código cujo número difere do seq', txn(reserve('AAA') + book('AAA-0002', 1, 'AAA', 1)), state='23514')
    case('Livro recusa número acima do contador', txn(reserve('AAA') + book('AAA-0009', 1, 'AAA', 9)), state='P0001')
    case('Livro recusa sigla diferente do prefixo do código', txn(reserve('BBB') + book('AAA-0001', 1, 'BBB', 1)),
         state='23514')
    must_run('emissao-1', 'BEGIN;' + reserve('AAA') + book('AAA-0001', 1, 'AAA', 1) + 'COMMIT;')
    must_run('emissao-2', 'BEGIN;' + reserve('AAA') + book('AAA-0002', 2, 'AAA', 2) + 'COMMIT;')
    must_run('emissao-3', 'BEGIN;' + reserve('BBB') + book('BBB-0001', 3, 'BBB', 1) + 'COMMIT;')
    must_run('emissao-variantes', 'BEGIN;'
             + book('AAA-0001-AZR', 1, 'AAA', 1, kind='variante', variant=V1)
             + book('AAA-0001-VRM-GG', 1, 'AAA', 1, kind='variante', variant=V2) + 'COMMIT;')
    case('Contador e livro refletem as emissões',
         "SELECT (SELECT last_seq FROM public.product_code_counters WHERE family_code='AAA') = 2 "
         "AND (SELECT count(*) FROM public.product_code_registry) = 5;")
    case('Código repetido é recusado (PK do livro)', txn(reserve('AAA') + book('AAA-0001', 4, 'AAA', 1)), state='23505')
    case('Variante com sufixo de cor minúsculo é recusada',
         book('AAA-0001-azr', 1, 'AAA', 1, kind='variante', variant=V9), state='23514')
    case('Livro recusa UPDATE de coluna que não é de anulação',
         "UPDATE public.product_code_registry SET issued_by='" + ADM + "' WHERE code='AAA-0001';", state='P0001')
    case('Livro recusa trocar o produto de um código',
         f"UPDATE public.product_code_registry SET product_id='{P[5]}' WHERE code='AAA-0001';", state='P0001')
    case('Livro aceita anular (voided_at + motivo)',
         txn(cnt("UPDATE public.product_code_registry SET voided_at=now(), void_reason='teste' WHERE code='AAA-0002'")), expected=1)
    case('Anulação sem motivo é recusada',
         "UPDATE public.product_code_registry SET voided_at=now() WHERE code='AAA-0002';", state='23514')
    case('Código já anulado não muda mais',
         txn("UPDATE public.product_code_registry SET voided_at=now(), void_reason='a' WHERE code='AAA-0002';"
             "UPDATE public.product_code_registry SET void_reason='b' WHERE code='AAA-0002';"), state='P0001')
    case('DELETE no livro é recusado', "DELETE FROM public.product_code_registry WHERE code='AAA-0002';", state='P0001')
    case('TRUNCATE no livro é recusado (com CASCADE; sem CASCADE o próprio Postgres já recusa por causa da FK de products)',
         'TRUNCATE public.product_code_registry CASCADE;', state='P0001')
    case('Contador adulterado para trás é recusado (R1: cinto e suspensório)',
         "UPDATE public.product_code_counters SET last_seq = 1 WHERE family_code='AAA';", state='P0001', contains='para trás')
    case('Contador não pode ser apagado', "DELETE FROM public.product_code_counters WHERE family_code='AAA';", state='P0001')
    case('TRUNCATE no contador é recusado', 'TRUNCATE public.product_code_counters;', state='P0001')
    case('Contador fora da faixa é recusado',
         "UPDATE public.product_code_counters SET last_seq = 1000000 WHERE family_code='AAA';", state='23514')
    case('Contador avançando é aceito',
         txn(cnt("UPDATE public.product_code_counters SET last_seq = last_seq + 1 WHERE family_code='AAA'")), expected=1)
    case('Número queimado por anulação não volta: próximo número continua à frente',
         txn("UPDATE public.product_code_registry SET voided_at=now(), void_reason='t' WHERE code='AAA-0002';" + reserve('AAA')),
         expected=3)

    # ── (D) Trava de imutabilidade e unicidade nas colunas ──────────────────
    pc = lambda n, c: f"UPDATE public.products SET promo_code='{c}' WHERE id='{P[n]}';"  # noqa: E731
    case('Código fora do livro não grava (FK composta)', pc(4, 'AAA-0099'), state='23503')
    case('Código de outro produto não grava (FK composta)', pc(4, 'AAA-0001'), state='23503')
    case('Formato inválido de código de produto é recusado', pc(4, 'abc'), state='23514')
    case('Código de variante não cabe em produto', pc(4, 'AAA-0001-AZR'), state='23514')
    must_run('liga-codigos', pc(1, 'AAA-0001') + pc(2, 'AAA-0002') + pc(3, 'BBB-0001'))
    case('Primeira gravação NULL -> código funcionou', f"SELECT promo_code FROM public.products WHERE id='{P[1]}';",
         expected='AAA-0001')
    case('Mesmo código em dois produtos é recusado (livro: o código pertence a um só produto)', pc(4, 'AAA-0001'), state='23503')
    case('R1a: UPDATE do código já gravado para outro código é recusado', pc(1, 'AAA-0002'), state='P0001')
    case('R1a: UPDATE do código já gravado para NULL é recusado',
         f"UPDATE public.products SET promo_code=NULL WHERE id='{P[1]}';", state='P0001')
    case('R1a: regravar o mesmo valor não dispara a trava',
         cnt(f"UPDATE public.products SET promo_code=promo_code WHERE id='{P[1]}'"), expected=1)
    case('Outras colunas do produto com código seguem editáveis (trava não atrapalha a esteira)',
         txn(cnt(f"UPDATE public.products SET name='novo nome', supplier_reference='X1', sku_promo='Y1' WHERE id='{P[1]}'")),
         expected=1)
    case('Gatilho genérico existente (updated_at) segue funcionando',
         txn(f"UPDATE public.products SET name='n' WHERE id='{P[1]}'; "
             f"SELECT updated_at >= now() - interval '1 minute' FROM public.products WHERE id='{P[1]}';"))
    case('Produto sem código segue editável', cnt(f"UPDATE public.products SET name='x' WHERE id='{P[4]}'"), expected=1)
    case('Limite conhecido: com a GUC de correção ligada o gatilho deixa passar (a marca fica no livro/log)',
         txn(f"SET LOCAL app.promo_code_correction='on'; UPDATE public.products SET promo_code=NULL WHERE id='{P[1]}';"
             f"SELECT promo_code IS NULL FROM public.products WHERE id='{P[1]}';"))
    vc = lambda v, c: f"UPDATE public.product_variants SET promo_code='{c}' WHERE id='{v}';"  # noqa: E731
    case('Variante: código fora do livro não grava', vc(V1, 'AAA-0001-ZZZ'), state='23503')
    case('Variante: código de outra variante não grava', vc(V1, 'AAA-0001-VRM-GG'), state='23503')
    case('Variante: código de produto não cabe', vc(V1, 'AAA-0001'), state='23514')
    must_run('liga-variantes', vc(V1, 'AAA-0001-AZR') + vc(V2, 'AAA-0001-VRM-GG'))
    case('Variante: código gravado não muda', vc(V1, 'AAA-0001-VRM-GG'), state='P0001')
    case('Variante: código gravado não vira NULL',
         f"UPDATE public.product_variants SET promo_code=NULL WHERE id='{V1}';", state='P0001')
    case('Variante: mesmo código em duas variantes é recusado (índice único parcial)',
         txn(f"SET LOCAL app.promo_code_correction='on'; UPDATE public.product_variants SET promo_code=NULL WHERE id='{V2}'; "
             f"UPDATE public.product_variants SET promo_code='AAA-0001-AZR' WHERE id='{V2}';"), state='23505')
    case('color_variations.promo_abbr aceita 3 letras',
         f"UPDATE public.color_variations SET promo_abbr='AZL' WHERE id='{CV[1]}';", expected=None)
    case('Abreviação repetida na mesma organização é recusada',
         f"UPDATE public.color_variations SET promo_abbr='AZL' WHERE id='{CV[2]}';", state='23505')
    case('Mesma abreviação em outra organização é aceita',
         txn(cnt(f"UPDATE public.color_variations SET promo_abbr='AZL' WHERE id='{CV[4]}'")), expected=1)
    case('Abreviação com minúscula ou número é recusada',
         f"UPDATE public.color_variations SET promo_abbr='az1' WHERE id='{CV[2]}';", state='23514')
    case('Abreviação com 2 letras é recusada',
         f"UPDATE public.color_variations SET promo_abbr='AZ' WHERE id='{CV[2]}';", state='23514')
    case('Várias cores sem abreviação (NULL) convivem',
         "SELECT count(*) >= 2 FROM public.color_variations WHERE promo_abbr IS NULL;")

    # ── (E) fn_correct_promo_code (única porta de correção) ─────────────────
    fx = lambda n, fam='AAA', why='família errada': f"SELECT public.fn_correct_promo_code('{P[n]}','{fam}','{why}');"  # noqa: E731
    case('anon não executa a correção', fx(3), state='42501', uid='', role='anon')
    case('Vendedor (não admin) é recusado', fx(3), state='42501', uid=SEL, role='authenticated', contains='forbidden')
    case('Sem usuário (uid vazio) é recusado', fx(3), state='42501', uid='', role='authenticated')
    case('service_role sem usuário também é recusado (só is_admin)', fx(3), state='42501', uid='', role='service_role')
    case('Motivo em branco é recusado', fx(3, why='  '), state='22023', uid=ADM, role='authenticated')
    case('Produto sem código Promo: não há o que corrigir', fx(4), state='22023', uid=ADM, role='authenticated')
    case('Sigla ainda proposta não serve', fx(3, 'CCC'), state='22023', uid=ADM, role='authenticated')
    case('Sigla inexistente não serve', fx(3, 'QQQ'), state='22023', uid=ADM, role='authenticated')
    case('Mesma sigla não é correção', fx(3, 'BBB'), state='22023', uid=ADM, role='authenticated', contains='já pertence')
    case('Produto com variante já codificada é recusado', fx(1, 'BBB'), state='P0001', uid=ADM, role='authenticated')
    case('Produto que apareceu em orçamento é recusado',
         txn(f"INSERT INTO public.quote_items (quote_id, product_id) VALUES (gen_random_uuid(), '{P[3]}');" + fx(3)),
         state='P0001', uid=ADM, role='authenticated', contains='orçamento')
    case('Produto que apareceu em pedido é recusado',
         txn(f"INSERT INTO public.order_items (product_id) VALUES ('{P[3]}');" + fx(3)),
         state='P0001', uid=ADM, role='authenticated')
    case('Produto em revista publicada é recusado',
         txn("INSERT INTO public.magazines (id, status) VALUES ('99000000-0000-0000-0000-000000000001','published');"
             f"INSERT INTO public.magazine_items (magazine_id, product_id) VALUES ('99000000-0000-0000-0000-000000000001','{P[3]}');" + fx(3)),
         state='P0001', uid=ADM, role='authenticated')
    case('Produto em revista só rascunho pode ser corrigido',
         txn("INSERT INTO public.magazines (id, status) VALUES ('99000000-0000-0000-0000-000000000002','draft');"
             f"INSERT INTO public.magazine_items (magazine_id, product_id) VALUES ('99000000-0000-0000-0000-000000000002','{P[3]}');" + fx(3)),
         expected='AAA-0003', uid=ADM, role='authenticated')
    # Correção real, confirmada (efeito persistido): P3 BBB-0001 -> AAA-0003
    r = sql(fx(3), ADM, 'authenticated')
    transcript.append('correção real\n' + r.stdout + r.stderr)
    check('Correção real devolve o número novo (AAA-0003, contador estava em 2)', r.stdout.strip().splitlines()[-1:], ['AAA-0003'])
    case('Produto passa a ter o código novo', f"SELECT promo_code FROM public.products WHERE id='{P[3]}';", expected='AAA-0003')
    case('Código antigo fica no livro, anulado, com motivo',
         "SELECT voided_at IS NOT NULL AND void_reason LIKE '%família errada%' FROM public.product_code_registry WHERE code='BBB-0001';")
    case('Código antigo virou apelido promo_anterior',
         f"SELECT count(*) = 1 FROM public.product_code_aliases WHERE product_id='{P[3]}' AND alias_code='BBB-0001' AND alias_kind='promo_anterior';")
    case('Correção ficou na trilha com quem fez',
         f"SELECT code_old='BBB-0001' AND code_new='AAA-0003' AND done_by='{ADM}' FROM public.product_code_correction_log WHERE product_id='{P[3]}';")
    case('A porta fecha ao fim: nova alteração direta continua recusada',
         pc(3, 'AAA-0001'), state='P0001')
    case('GUC de correção não vaza para a sessão depois da função',
         txn(fx(3, 'BBB') + "SELECT current_setting('app.promo_code_correction') = 'off';"),
         expected='t', uid=ADM, role='authenticated')
    case('Número queimado (BBB-0001) não volta: próximo da sigla BBB é o 2', txn(reserve('BBB')), expected=2)
    case('Mais de 9.999 por sigla gera 5 dígitos (D7)',
         txn("RESET ROLE; INSERT INTO public.product_code_counters (family_code, last_seq) VALUES ('EEE', 9999); SET ROLE authenticated;" + fx(2, 'EEE')),
         expected='EEE-10000', uid=ADM, role='authenticated')

    # ── (F) Apelidos e trilha: só inclusão ──────────────────────────────────
    ali = lambda code='X-1', kind='manual': (f"INSERT INTO public.product_code_aliases (product_id, alias_code, alias_kind) "  # noqa: E731
                                             f"VALUES ('{P[5]}', '{code}', '{kind}');")
    case('Apelido novo entra', txn(ali() + 'SELECT count(*) FROM public.product_code_aliases;'), expected=2)
    case('Apelido duplicado (mesmo código, tipo e produto) é recusado', txn(ali() + ali()), state='23505')
    case('Tipo de apelido inválido é recusado', ali(kind='qualquer'), state='23514')
    case('Apelido em branco é recusado', ali(code='  '), state='23514')
    case('UPDATE em apelido é recusado',
         "UPDATE public.product_code_aliases SET source='x' WHERE alias_code='BBB-0001';", state='P0001')
    case('DELETE em apelido é recusado', "DELETE FROM public.product_code_aliases;", state='P0001')
    case('TRUNCATE em apelido é recusado', 'TRUNCATE public.product_code_aliases;', state='P0001')
    case('Índices de busca por apelido existem (lower + trigrama GIN)',
         "SELECT count(*) = 2 FROM pg_indexes WHERE schemaname='public' AND indexname IN "
         "('product_code_aliases_code_lower_idx','product_code_aliases_code_trgm_idx') AND "
         "(indexdef LIKE '%lower(alias_code)%gin_trgm_ops%' OR indexdef LIKE '%(lower(alias_code))%');")
    case('UPDATE na trilha de correção é recusado',
         "UPDATE public.product_code_correction_log SET reason='x';", state='P0001')
    case('DELETE na trilha de correção é recusado', 'DELETE FROM public.product_code_correction_log;', state='P0001')
    case('TRUNCATE na trilha de correção é recusado', 'TRUNCATE public.product_code_correction_log;', state='P0001')

    # ── (G) RLS: anon fora, authenticated só lê ─────────────────────────────
    for t in TABLES:
        case(f'anon não lê {t}', f'SELECT count(*) FROM public.{t};', state='42501', uid='', role='anon')
        case(f'authenticated lê {t}', f'SELECT count(*) >= 0 FROM public.{t};', uid=SEL, role='authenticated')
        case(f'authenticated não escreve em {t}', f'DELETE FROM public.{t};', state='42501', uid=SEL, role='authenticated')
    case('authenticated vê as linhas do livro (policy de leitura)',
         'SELECT count(*) > 0 FROM public.product_code_registry;', uid=SEL, role='authenticated')
    case('authenticated sem uid (sub vazio) não vê linha nenhuma (policy)',
         'SELECT count(*) FROM public.product_code_registry;', expected=0, uid='', role='authenticated')
    case('authenticated não insere no livro',
         book('BBB-0009', 5, 'BBB', 9), state='42501', uid=ADM, role='authenticated')
    case('authenticated não escreve no contador',
         "UPDATE public.product_code_counters SET last_seq = last_seq + 1;", state='42501', uid=ADM, role='authenticated')
    case('authenticated não chama a função de gatilho', 'SELECT public.fn_block_promo_code_change();',
         state='42501', uid=SEL, role='authenticated')
    case('service_role emite pelo mesmo caminho (reserva + livro), com os gatilhos valendo',
         txn(reserve('BBB') + book('BBB-0002', 5, 'BBB', 2) + "SELECT count(*) FROM public.product_code_registry WHERE family_code='BBB';"),
         expected=2, uid='', role='service_role')
    case('service_role também não altera coluna do livro', "UPDATE public.product_code_registry SET batch_id = gen_random_uuid();",
         state='P0001', uid='', role='service_role')
    case('service_role não apaga do livro (sem privilégio)', 'DELETE FROM public.product_code_registry;',
         state='42501', uid='', role='service_role')

    # ── (H) Concorrência: mesma sigla, duas sessões reais ───────────────────
    s1, s2 = Session(psql, '', None), Session(psql, '', None)
    try:
        s1.send('BEGIN;\n' + reserve('BBB'))
        check('S1 reserva o próximo número da sigla BBB (2)', s1.wait(5), ['2'])
        s2.send('BEGIN;\n' + reserve('BBB'))
        check('S2 pedindo a mesma sigla fica esperando (linha do contador travada)', s2.wait(2), None)
        s1.send(book('BBB-0002', 6, 'BBB', 2) + '\nCOMMIT;')
        check('S1 grava no livro e confirma', s1.wait(5), [])
        got = s2.resume(10)
        check('S2 destrava e recebe o número seguinte (3), sem repetir', got, ['3'])
        s2.send(book('BBB-0003', 7, 'BBB', 3) + '\nCOMMIT;')
        check('S2 grava no livro e confirma', s2.wait(5), [])
        s1.send('BEGIN;\n' + reserve('BBB'))
        check('S1 reserva o 4 e depois desfaz', s1.wait(5), ['4'])
        s1.send('ROLLBACK;')
        check('S1 desfaz', s1.wait(5), [])
    finally:
        s1.close()
        s2.close()
    case('Sem repetição: livro tem 1 (anulado), 2 e 3; o 4 desfeito não deixou rastro e o contador voltou a 3',
         "SELECT (SELECT string_agg(seq::text, ',' ORDER BY seq) FROM public.product_code_registry "
         "WHERE family_code='BBB' AND kind='produto') = '1,2,3' "
         "AND (SELECT last_seq FROM public.product_code_counters WHERE family_code='BBB') = 3;")

    # ── (I) Rollback da migration em banco separado ─────────────────────────
    must_run('rb-db', 'CREATE DATABASE rbtest;')
    must_run('rb-fixture', fixture, db='rbtest')
    must_run('rb-seed-base', seed, db='rbtest')
    must_run('rb-migration', 'BEGIN;\n' + migration + '\nCOMMIT;', db='rbtest')
    case('Rollback recusa se já existe código emitido',
         txn("INSERT INTO public.product_families (code,name,status,approved_at,approved_by) VALUES "
             f"('RBK','x','aprovada',now(),'{ADM}');" + reserve('RBK') + book('RBK-0001', 1, 'RBK', 1) + rollback),
         state='P0001', contains='rollback recusado', db='rbtest')
    case('Rollback roda limpo no banco vazio e remove tabelas, colunas, funções e gatilhos novos',
         txn(rollback + f"SELECT (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ({in_list})) = 0 "
             "AND (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND column_name IN ('promo_code','promo_abbr')) = 0 "
             "AND (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('fn_correct_promo_code',"
             "'fn_block_promo_code_change','fn_promo_code_append_only','fn_product_code_registry_guard','fn_product_code_counter_guard',"
             "'fn_product_families_guard')) = 0 "
             "AND (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname <> 'trg_products_updated_at') = 0 "
             "AND (SELECT count(*) FROM public.products) = 9 AND (SELECT count(*) FROM public.product_variants) = 3 "
             "AND (SELECT count(*) FROM pg_trigger WHERE tgname = 'trg_products_updated_at') = 1;"),
         db='rbtest')
    case('Migration reaplica depois do rollback (idempotência do ciclo)',
         'BEGIN;\n' + rollback + migration + "SELECT count(*) = 6 FROM pg_tables WHERE schemaname='public' AND tablename IN ("
         + in_list + ');\nROLLBACK;', db='rbtest')

    passed = sum(1 for x in results if x['passed'])
    (output / 'sql-test-results.json').write_text(json.dumps(
        {'passed': passed, 'failed': len(results) - passed, 'cases': results}, ensure_ascii=False, indent=2))
    (output / 'sql-tests.log').write_text('\n\n'.join(transcript))
    print(f'\n{passed}/{len(results)} verificações passaram')
    return 0 if passed == len(results) else 1


if __name__ == '__main__':
    sys.exit(main())
