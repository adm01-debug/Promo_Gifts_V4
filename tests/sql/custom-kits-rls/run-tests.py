#!/usr/bin/env python3
"""Two-user RLS and concurrency tests for public.custom_kits in a disposable PostgreSQL.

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
OWNER_LABEL = 'codex.custom-kits-rls-test'
TABLE = 'public.custom_kits'
A = '00000000-0000-0000-0000-00000000000a'  # vendedor
B = '00000000-0000-0000-0000-00000000000b'  # vendedor
C = '00000000-0000-0000-0000-00000000000c'  # supervisor (is_supervisor_or_above)
D = '00000000-0000-0000-0000-00000000000d'  # papel 'coordenador' (fora da lista viva)
KA = '10000000-0000-0000-0000-00000000000a'
KB = '10000000-0000-0000-0000-00000000000b'
KD = '10000000-0000-0000-0000-00000000000d'
NEW = '10000000-0000-0000-0000-0000000000ff'
OWN = '((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)))'
E = '00000000-0000-0000-0000-00000000000e'  # colaborador permission=edit no kit de A
F = '00000000-0000-0000-0000-00000000000f'  # colaborador permission=view no kit de A
G = '00000000-0000-0000-0000-000000000010'  # vendedor alheio ao kit de A
MIGRATION = HERE.parents[2] / 'supabase/migrations/20261224100000_kit_collaborator_access.sql'
NEW2 = '10000000-0000-0000-0000-0000000000e2'  # segundo kit do dono A (secao 7)
SAVE_PAYLOAD = ('{"status":"draft","kit_quantity":1,"box_price":0,"items_price":0,'
                '"personalization_price":0,"total_price":0,"volume_usage_percent":0,'
                '"name":"%s","items_data":[],"personalization_data":{}}')
# Snapshot of pg_policies for public.custom_kits read from production on 2026-12-01.
LIVE_POLICIES = {
    'ck_delete_own_or_coord': ['DELETE', '{authenticated}', OWN, None],
    'ck_insert_self': ['INSERT', '{authenticated}', None, '(user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid))'],
    'ck_select_own_or_coord': ['SELECT', '{authenticated}', OWN, None],
    'ck_update_own_or_coord': ['UPDATE', '{authenticated}', OWN, OWN],
}


def docker(*args: str, **kwargs):
    return subprocess.run(DOCKER + list(args), env=ENV, text=True, capture_output=True, **kwargs)


class DockerServer:
    def __init__(self) -> None:
        self.token = uuid.uuid4().hex
        started = docker('run', '--name', 'custom-kits-rls-test-' + self.token[:12],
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
        self.root = Path(tempfile.mkdtemp(prefix='custom-kits-rls-pg-'))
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


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=Path('work/custom-kits-rls-sql'))
    parser.add_argument('--pg-bin', type=Path,
                        help='Use an owned throwaway local cluster from this PostgreSQL bin dir instead of Docker.')
    args = parser.parse_args()
    if args.pg_bin is None and docker('ps').returncode:
        return missing_prerequisite('custom-kits-rls-sql', 'docker daemon indisponivel (ou use --pg-bin)')
    if args.pg_bin is not None and not (args.pg_bin / 'initdb').is_file():
        raise RuntimeError(f'initdb not found in {args.pg_bin}')
    fixture = HERE / 'fixture.sql'
    if not fixture.is_file() or not fixture.read_text().strip():
        raise RuntimeError(f'Required fixture is missing or empty: {fixture}')
    output = args.output_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    server = LocalServer(args.pg_bin) if args.pg_bin else DockerServer()
    try:
        return run_cases(server.psql, output, fixture,
                         'local throwaway cluster; unix socket only' if args.pg_bin
                         else 'local docker exec; network none; no published ports')
    finally:
        server.close()


def run_cases(psql: list[str], output: Path, fixture: Path, transport: str) -> int:
    results: list[dict] = []
    transcript: list[str] = []

    def sql(body: str, uid: str | None = None, role: str | None = None):
        return subprocess.run(psql + ['-v', 'ON_ERROR_STOP=1'], env=ENV, text=True, capture_output=True,
                              input=claims(uid, role) + body)

    def record(name: str, passed: bool, **details) -> None:
        results.append({'case': name, 'passed': bool(passed), **details})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)

    def case(name, body, expected='t', state=None, uid=None, role=None):
        response = sql(body, uid, role)
        lines = [x for x in response.stdout.strip().splitlines() if x and x != 'f']
        last = lines[-1] if lines else ''
        passed = ((response.returncode == 0 and (expected is None or last == str(expected)))
                  if state is None else response.returncode != 0 and f'{state}:' in response.stderr)
        record(name, passed, exitCode=response.returncode, expected=expected,
               expectedSQLSTATE=state, output=last, error=response.stderr.strip())
        transcript.append(name + '\n' + response.stdout + response.stderr)

    def check(name: str, got, expected) -> None:
        record(name, got == expected, output=got, expected=expected)
        transcript.append(f'{name}\n{got!r}')

    def as_user(uid: str, body: str, expected, **kw):
        return case(kw.pop('name'), body, expected=expected, uid=uid, role='authenticated', **kw)

    def rolled_back(body: str) -> str:
        return 'BEGIN;\n' + body + '\nROLLBACK;'

    def name_of(kit: str) -> str:
        return f"SELECT name FROM {TABLE} WHERE id='{kit}';"

    setup = sql(fixture.read_text())
    (output / 'fixture.log').write_text(setup.stdout + setup.stderr)
    if setup.returncode:
        raise RuntimeError('Local fixture failed: ' + setup.stderr)

    migration = sql(MIGRATION.read_text())
    (output / 'migration.log').write_text(migration.stdout + migration.stderr)
    if migration.returncode:
        raise RuntimeError('Migration under test failed: ' + migration.stderr)

    # ── Fixture fidelity ────────────────────────────────────────────────────
    case('PostgreSQL 16+ is used', "SELECT current_setting('server_version_num')::int >= 160000;")
    case('Authenticated test role cannot bypass RLS',
         "SELECT NOT rolsuper AND NOT rolbypassrls FROM pg_roles WHERE rolname='authenticated';")
    case('RLS enabled and not forced (as in production)',
         f"SELECT relrowsecurity AND NOT relforcerowsecurity FROM pg_class WHERE oid='{TABLE}'::regclass;")
    live = sql("SELECT json_object_agg(policyname, json_build_array(cmd, roles::text, qual, with_check)) "
               "FROM pg_policies WHERE schemaname='public' AND tablename='custom_kits';")
    live_policies = json.loads(live.stdout.strip() or '{}')
    check('Owner/coordinator policies are unchanged by the collaborator migration',
          {k: v for k, v in live_policies.items() if k in LIVE_POLICIES}, LIVE_POLICIES)
    check('Migration adds exactly the two collaborator policies',
          sorted(set(live_policies) - set(LIVE_POLICIES)),
          ['ck_select_collaborator', 'ck_update_collaborator_edit'])
    sel = live_policies.get('ck_select_collaborator') or ['', '', '', '']
    upd = live_policies.get('ck_update_collaborator_edit') or ['', '', '', '']
    check('ck_select_collaborator is scoped to authenticated collaborators',
          'is_kit_collaborator' in (sel[2] or '') and sel[1] == '{authenticated}', True)
    check('ck_update_collaborator_edit requires edit permission in USING and WITH CHECK',
          'is_kit_editor' in (upd[2] or '') and 'is_kit_editor' in (upd[3] or ''), True)
    check('is_kit_collaborator is SECURITY DEFINER after the migration',
          sql("SELECT prosecdef::text FROM pg_proc "
              "WHERE oid='public.is_kit_collaborator(uuid,uuid)'::regprocedure;").stdout.strip(), 'true')
    check('is_kit_editor is SECURITY DEFINER',
          sql("SELECT prosecdef::text FROM pg_proc "
              "WHERE oid='public.is_kit_editor(uuid,uuid)'::regprocedure;").stdout.strip(), 'true')
    case('Anonymous has no table privilege',
         f"SELECT NOT has_table_privilege('anon','{TABLE}','SELECT,INSERT,UPDATE,DELETE');")
    case('Anonymous SELECT is denied', f'SELECT count(*) FROM {TABLE};', state='42501', uid='', role='anon')

    # ── (1) Two sellers: no cross read/write ────────────────────────────────
    as_user(A, f'SELECT string_agg(name, \',\' ORDER BY name) FROM {TABLE};', 'kit A', name='A lists only own kit')
    as_user(B, f'SELECT string_agg(name, \',\' ORDER BY name) FROM {TABLE};', 'kit B', name='B lists only own kit')
    as_user(B, f"SELECT count(*) FROM {TABLE} WHERE id='{KA}';", 0, name='B cannot SELECT kit A by id')
    as_user(B, f"WITH x AS (UPDATE {TABLE} SET name='hacked' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;", 0,
            name='B UPDATE on kit A affects zero rows')
    as_user(B, f"WITH x AS (DELETE FROM {TABLE} WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;", 0,
            name='B DELETE on kit A affects zero rows')
    as_user(B, f"WITH x AS (UPDATE {TABLE} SET user_id='{B}' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;", 0,
            name='B cannot take ownership of kit A')
    case('Kit A untouched after B attempts', f"SELECT name='kit A' AND user_id='{A}' FROM {TABLE} WHERE id='{KA}';")

    # ── (2) INSERT/UPDATE ownership checks ──────────────────────────────────
    as_user(A, f"INSERT INTO {TABLE}(id,user_id,name) VALUES('{NEW}','{B}','forged');", None, state='42501',
            name='A INSERT with user_id of B is denied')
    as_user(A, rolled_back(f"INSERT INTO {TABLE}(id,name) VALUES('{NEW}','no owner') RETURNING user_id;"), A,
            name='INSERT without user_id is stamped with caller (trigger)')
    as_user(A, f"UPDATE {TABLE} SET user_id='{B}' WHERE id='{KA}';", None, state='42501',
            name='Owner cannot hand kit to another seller (WITH CHECK)')
    as_user('', f'SELECT count(*) FROM {TABLE};', 0, name='Authenticated without uid sees nothing')
    as_user('', f"INSERT INTO {TABLE}(id,name) VALUES('{NEW}','anon-ish');", None, state='42501',
            name='Authenticated without uid cannot INSERT')

    # ── (3) Elevated user sees and edits both ───────────────────────────────
    as_user(C, f'SELECT count(*) FROM {TABLE};', 3, name='Supervisor C sees every kit')
    as_user(C, rolled_back(f"WITH x AS (UPDATE {TABLE} SET name=name||' (C)' WHERE id IN ('{KA}','{KB}') RETURNING 1) SELECT count(*) FROM x;"), 2,
            name='Supervisor C updates kits of A and B')
    as_user(C, rolled_back(f"WITH x AS (DELETE FROM {TABLE} WHERE id='{KB}' RETURNING 1) SELECT count(*) FROM x;"), 1,
            name='Supervisor C deletes kit of B')
    as_user(C, f"INSERT INTO {TABLE}(id,user_id,name) VALUES('{NEW}','{A}','for A');", None, state='42501',
            name='Supervisor C cannot INSERT on behalf of A (ck_insert_self has no bypass)')
    # Live behavior, not an endorsement: is_supervisor_or_above lists dev/supervisor/admin/manager only.
    as_user(D, f'SELECT string_agg(name, \',\' ORDER BY name) FROM {TABLE};', 'kit D',
            name="Role 'coordenador' is not coord_or_above in the live function: D sees only own kit")
    as_user(D, f"WITH x AS (UPDATE {TABLE} SET name='x' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;", 0,
            name="Role 'coordenador' UPDATE on kit A affects zero rows")

    # ── (4) A and B on two simultaneous connections ─────────────────────────
    sa, sb = Session(psql, A), Session(psql, B)
    try:
        sa.send(f"BEGIN; WITH x AS (UPDATE {TABLE} SET name='A-tx' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;")
        check('A locks own kit inside open transaction', sa.wait(5), ['1'])
        sb.send(f"BEGIN; WITH x AS (UPDATE {TABLE} SET name='B-tx' WHERE id='{KB}' RETURNING 1) SELECT count(*) FROM x;")
        check('B updates own kit concurrently without waiting', sb.wait(3), ['1'])
        sb.send(f"WITH x AS (UPDATE {TABLE} SET name='leak' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;")
        check('B UPDATE on locked kit A returns 0 immediately (RLS filters before row lock)', sb.wait(3), ['0'])
        sa.send(f"WITH x AS (UPDATE {TABLE} SET name='leak' WHERE id='{KB}' RETURNING 1) SELECT count(*) FROM x;")
        check('A UPDATE on locked kit B returns 0 immediately (no deadlock)', sa.wait(3), ['0'])
        sb.send(f"SELECT count(*) FROM {TABLE} WHERE id='{KA}';")
        check('B still cannot read kit A mid-transaction', sb.wait(3), ['0'])
        sa.send('COMMIT;')
        check('A commits', sa.wait(5), [])
        sb.send('COMMIT;')
        check('B commits', sb.wait(5), [])
    finally:
        sa.close()
        sb.close()
    case('Each kit keeps only its owner write after concurrent cross attempts',
         f"SELECT string_agg(name, ',' ORDER BY id) FROM {TABLE} WHERE id IN ('{KA}','{KB}');", 'A-tx,B-tx')

    # ── (5) Simultaneous UPDATE on the same kit: last write wins ────────────
    s1, s2 = Session(psql, A), Session(psql, A)
    try:
        s1.send(f"BEGIN; UPDATE {TABLE} SET name='first' WHERE id='{KA}';")
        check('First owner tab holds the row', s1.wait(5), [])
        s2.send(f"WITH x AS (UPDATE {TABLE} SET name='second' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;")
        check('Second owner tab waits for the row lock', s2.wait(0.7), None)
        s1.send('COMMIT;')
        check('First owner tab commits', s1.wait(5), [])
        check('Second owner tab completes after release', s2.resume(5), ['1'])
    finally:
        s1.close()
        s2.close()
    case('Last committed write wins on same kit', f"SELECT name='second' FROM {TABLE} WHERE id='{KA}';")
    case('Direct UPDATE does not bump revision (optimistic control lives in save_custom_kit_atomic)',
         f"SELECT revision=0 FROM {TABLE} WHERE id='{KA}';")

    so, sc = Session(psql, A), Session(psql, C)
    try:
        so.send(f"BEGIN; UPDATE {TABLE} SET name='owner' WHERE id='{KA}';")
        check('Owner holds kit A', so.wait(5), [])
        sc.send(f"WITH x AS (UPDATE {TABLE} SET name='supervisor' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;")
        check('Supervisor write on same kit waits for owner', sc.wait(0.7), None)
        so.send('COMMIT;')
        check('Owner commits', so.wait(5), [])
        check('Supervisor write applies after owner commit', sc.resume(5), ['1'])
    finally:
        so.close()
        sc.close()
    case('Owner vs supervisor: last committed write wins', name_of(KA), 'supervisor')

    # ?? (6) Colaborador do kit (KMC-020) ????????????????????????????????????
    as_user(E, f"SELECT name FROM {TABLE} WHERE id='{KA}';", 'supervisor',
            name='Edit collaborator E reads kit A')
    as_user(E, f'SELECT count(*) FROM {TABLE};', 1,
            name='Edit collaborator E lists only the kit shared with them')
    as_user(E, rolled_back(f"WITH x AS (UPDATE {TABLE} SET name='E' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;"), 1,
            name='Edit collaborator E updates kit A')
    as_user(E, f"WITH x AS (DELETE FROM {TABLE} WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;", 0,
            name='Edit collaborator E cannot DELETE kit A')
    as_user(E, f"UPDATE {TABLE} SET user_id='{E}' WHERE id='{KA}';", None, state='42501',
            name='Edit collaborator E cannot take ownership of kit A (trigger guard)')
    as_user(E, f"UPDATE {TABLE} SET user_id=NULL WHERE id='{KA}';", None, state='42501',
            name='Edit collaborator E cannot blank the owner to be re-stamped by the sync trigger')
    case('Kit A still belongs to A after the collaborator attempts',
         f"SELECT user_id::text FROM {TABLE} WHERE id='{KA}';", A)
    as_user(E, f"SELECT count(*) FROM public.kit_collaborators WHERE kit_id='{KA}';", 1,
            name='Edit collaborator E sees only the own collaborator row, not the F invitation')
    as_user(E, f"SELECT count(*) FROM public.kit_collaborators WHERE user_id='{F}';", 0,
            name='Edit collaborator E cannot read the invitation row of F')
    as_user(F, f"SELECT count(*) FROM {TABLE} WHERE id='{KA}';", 1,
            name='View collaborator F reads kit A')
    as_user(F, f"WITH x AS (UPDATE {TABLE} SET name='F' WHERE id='{KA}' RETURNING 1) SELECT count(*) FROM x;", 0,
            name='View collaborator F cannot UPDATE kit A')
    as_user(G, f"SELECT count(*) FROM {TABLE} WHERE id='{KA}';", 0,
            name='Outsider G still cannot read kit A')
    as_user(G, f"SELECT count(*) FROM public.kit_collaborators WHERE kit_id='{KA}';", 0,
            name='Outsider G cannot read collaborator rows')
    as_user(E, f"SELECT public.is_kit_collaborator('{KB}', '{B}')::text;", 'false',
            name='is_kit_collaborator refuses to answer about another user (not dev)')
    as_user(E, f"SELECT public.is_kit_editor('{KA}', '{E}')::text;", 'true',
            name='is_kit_editor resolves the caller own edit grant')

    # ?? (7) RPCs: salvar, fixar e favoritar com colaborador ?????????????????
    REQ_E, REQ_F, REQ_G = (str(uuid.uuid4()) for _ in range(3))
    save = ("SELECT (public.save_custom_kit_atomic('%s', '%s', %d, '%s'::jsonb) ->> '%s')::text;")
    as_user(E, save % (REQ_E, KA, 0, SAVE_PAYLOAD % 'E saved', 'revision'), '1',
            name='Edit collaborator E saves kit A through save_custom_kit_atomic (revision 1)')
    as_user(E, save % (REQ_E, KA, 0, SAVE_PAYLOAD % 'E saved', 'name'), 'E saved',
            name='Replay of the same request_id returns the stored kit (idempotent)')
    as_user(E, save % (REQ_E, KA, 0, SAVE_PAYLOAD % 'E saved', 'revision'), '1',
            name='Replay does not bump revision again')
    as_user(F, 'SELECT public.save_custom_kit_atomic(%r, %r, 1, %r::jsonb);'
            % (REQ_F, KA, SAVE_PAYLOAD % 'F saved'), None, state='40001',
            name='View collaborator F cannot save kit A (40001)')
    as_user(G, 'SELECT public.save_custom_kit_atomic(%r, %r, 1, %r::jsonb);'
            % (REQ_G, KA, SAVE_PAYLOAD % 'G saved'), None, state='40001',
            name='Outsider G cannot save kit A (40001)')
    as_user(E, f"SELECT (to_jsonb(public.set_custom_kit_favorite('{KA}', true)) ->> 'is_favorite')::text;", 'true',
            name='Edit collaborator E favorites kit A through the official RPC')
    as_user(F, f"SELECT public.set_custom_kit_favorite('{KA}', false);", None, state='42501',
            name='View collaborator F cannot favorite kit A (42501)')
    as_user(G, f"SELECT public.set_custom_kit_favorite('{KA}', true);", None, state='42501',
            name='Outsider G cannot favorite kit A (42501)')
    as_user(A, f"SELECT (to_jsonb(public.set_custom_kit_favorite('{KA}', false)) ->> 'is_favorite')::text;", 'false',
            name='Owner A can clear the favorite through the same RPC')
    case('Favorite does not bump revision (an open tab stays saveable)',
         f"SELECT revision::text FROM {TABLE} WHERE id='{KA}';", '1')
    as_user(E, f"SELECT (to_jsonb(public.set_custom_kit_pinned('{KA}', true)) ->> 'is_pinned')::text;", 'true',
            name='Edit collaborator E pins the shared kit')
    as_user(A, f"INSERT INTO {TABLE}(id,name) VALUES('{NEW2}','kit A2') RETURNING id::text;", NEW2,
            name='Owner A creates a second kit to test the pin sweep')
    as_user(A, f"SELECT (to_jsonb(public.set_custom_kit_pinned('{NEW2}', true)) ->> 'is_pinned')::text;", 'true',
            name='Owner A pins his own second kit')
    case('Pin sweep is scoped to the kit owner: the shared kit is unpinned, D and B untouched',
         f"SELECT string_agg(id::text || '=' || is_pinned::text, ',' ORDER BY id) FROM {TABLE} "
         f"WHERE id IN ('{KA}','{NEW2}','{KB}','{KD}');",
         f"{KA}=false,{KB}=false,{KD}=false,{NEW2}=true")
    as_user(G, f"SELECT public.set_custom_kit_pinned('{NEW2}', true);", None, state='42501',
            name='Outsider G cannot pin the kit of A (42501)')
    case('Pin does not bump revision either',
         f"SELECT revision::text FROM {TABLE} WHERE id='{NEW2}';", '0')

    summary = {
        'fixture': str(fixture.relative_to(HERE.parents[2])), 'productionTouched': False,
        'transport': transport, 'tests': len(results),
        'passed': sum(r['passed'] for r in results), 'failed': sum(not r['passed'] for r in results),
        'cases': results,
    }
    (output / 'sql-test-results.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2) + '\n')
    (output / 'sql-tests.log').write_text('\n'.join(transcript))
    print(json.dumps({k: v for k, v in summary.items() if k != 'cases'}), flush=True)
    return 1 if summary['failed'] else 0


if __name__ == '__main__':
    raise SystemExit(main())
