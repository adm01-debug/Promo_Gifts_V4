#!/usr/bin/env python3
"""Testes do coletor diario de catalogo SPOT em PostgreSQL descartavel.

Transporte (nunca DATABASE_URL, credenciais Supabase ou host externo):
  * padrao: container `postgres:17.6` proprio, `--network none`, SQL so via `docker exec`;
  * `--pg-bin DIR`: cluster descartavel proprio (initdb em diretorio temporario,
    socket Unix, `listen_addresses=''`), parado e apagado no fim.

O que e verificado:
  1. a migration 20261213150000 aplica num banco limpo com os stubs de fixture.sql;
  2. as 14 assercoes de assert.sql (promocao, desativacao por ausencia, trava de feed
     truncado, ciclo completo, guard de frescor, permissoes e cron);
  3. um caminho negativo: p_items que nao e array precisa ser recusado.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MIGRATION = REPO / 'supabase' / 'migrations' / '20261213150000_spot_catalog_daily_sync.sql'
EXPECTED_CASES = 14


def missing_prerequisite(check: str, reason: str, code: int = 1) -> int:
    """Espelho de scripts/lib/missing-prerequisite.sh: estrito em CI, static-pass fora."""
    if (os.environ.get('CI') in ('true', '1') or os.environ.get('GITHUB_ACTIONS') == 'true'
            or os.environ.get('REQUIRE_LIVE') == '1'):
        print(f'[{check}] pre-requisito ausente: {reason}', file=sys.stderr)
        print(f'[{check}] modo estrito (CI ou REQUIRE_LIVE=1): a verificacao nao pode ser pulada.', file=sys.stderr)
        return code or 1
    print(f'[{check}] static-pass: {reason}; nada foi verificado (REQUIRE_LIVE=1 torna obrigatorio).')
    return 0


DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
DROP_ENV = ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH',
            'DATABASE_URL', 'SUPABASE_DB_URL')
ENV = {k: v for k, v in os.environ.items() if k not in DROP_ENV and not k.startswith('PG')}
OWNER_LABEL = 'codex.spot-catalog-sync-test'


def docker(*args: str, **kwargs):
    return subprocess.run(DOCKER + list(args), env=ENV, text=True, capture_output=True, **kwargs)


class DockerServer:
    def __init__(self) -> None:
        self.token = uuid.uuid4().hex
        started = docker('run', '--name', 'spot-catalog-sync-test-' + self.token[:12],
                         '--label', OWNER_LABEL + '=' + self.token, '--network', 'none',
                         '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', '--detach', 'postgres:17.6')
        if started.returncode:
            raise RuntimeError('Imagem/daemon PostgreSQL 17 indisponivel: ' + started.stderr)
        self.container = started.stdout.strip()
        self.psql = DOCKER + ['exec', '-i', self.container, 'psql', '-X', '-q', '-A', '-t', '-U', 'postgres']
        # GUARD: a imagem responde num servidor TEMPORARIO durante o init (ver runner
        # de device-trust); esperar o marcador de conclusao e uma query real.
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
        raise RuntimeError('PostgreSQL descartavel nao terminou a inicializacao em 60 segundos.')

    def close(self) -> None:
        inspected = docker('inspect', '--format', '{{json .Config.Labels}}', self.container)
        if inspected.returncode or json.loads(inspected.stdout).get(OWNER_LABEL) != self.token:
            raise RuntimeError('Nao foi possivel confirmar a posse do container; nada foi removido.')
        removed = docker('rm', '--force', '--volumes', self.container)
        if removed.returncode:
            raise RuntimeError('Nao foi possivel remover o container descartavel: ' + removed.stderr)


class LocalServer:
    """Cluster descartavel proprio: diretorio temporario novo, nenhum listener TCP."""

    def __init__(self, pg_bin: Path) -> None:
        self.bin = pg_bin
        self.root = Path(tempfile.mkdtemp(prefix='spot-catalog-sync-pg-'))
        self.wrap: list[str] = []
        if os.geteuid() == 0:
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
            raise RuntimeError(f'{Path(cmd[0]).name} falhou: {done.stderr or done.stdout}')

    def close(self) -> None:
        if self.started:
            self.started = False
            subprocess.run(self.wrap + [str(self.bin / 'pg_ctl'), '-D', str(self.data), '-m', 'immediate', 'stop'],
                           env=ENV, text=True, capture_output=True)
        shutil.rmtree(self.root, ignore_errors=True)


def run_cases(psql: list[str], output: Path, transport: str) -> int:
    results: list[dict] = []
    transcript: list[str] = []

    def sql(body: str):
        return subprocess.run(psql + ['-v', 'ON_ERROR_STOP=1'], env=ENV, text=True,
                              capture_output=True, input=body)

    def record(name: str, passed: bool, **details) -> None:
        results.append({'case': name, 'passed': bool(passed), **details})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)

    def apply(label: str, body: str) -> None:
        response = sql(body)
        (output / f'{label}.log').write_text(response.stdout + response.stderr)
        transcript.append(label + '\n' + response.stdout + response.stderr)
        if response.returncode:
            raise RuntimeError(f'{label} falhou: ' + (response.stderr or response.stdout).strip()[:2000])

    apply('fixture', (HERE / 'fixture.sql').read_text())
    apply('migration', MIGRATION.read_text())

    assertion = sql((HERE / 'assert.sql').read_text())
    (output / 'assert.log').write_text(assertion.stdout + assertion.stderr)
    transcript.append('assert\n' + assertion.stdout + assertion.stderr)
    if assertion.returncode:
        record('assert.sql executou sem erro', False, error=(assertion.stderr or assertion.stdout)[-2000:])
    else:
        passed = [line.split('PASS ', 1)[1].strip() for line in assertion.stderr.splitlines()
                  if line.startswith('PASS ') or 'PASS ' in line]
        record('assert.sql executou sem erro', True)
        record(f'assert.sql reportou {EXPECTED_CASES} casos',
               len(passed) == EXPECTED_CASES, got=len(passed), expected=EXPECTED_CASES)

    # Caminho negativo: p_items precisa ser array.
    negative = sql("SELECT public.fn_spot_catalog_deactivate_absent(gen_random_uuid(), '\"texto\"'::jsonb);")
    transcript.append('negative\n' + negative.stdout + negative.stderr)
    record('deactivate recusa p_items que nao e array',
           negative.returncode != 0 and 'array' in negative.stderr,
           exitCode=negative.returncode, error=negative.stderr.strip()[-400:])

    # Caminho negativo: p_run_id nulo.
    negative2 = sql("SELECT public.fn_spot_catalog_deactivate_absent(NULL, '[]'::jsonb);")
    transcript.append('negative2\n' + negative2.stdout + negative2.stderr)
    record('deactivate recusa p_run_id nulo',
           negative2.returncode != 0 and 'p_run_id' in negative2.stderr,
           exitCode=negative2.returncode, error=negative2.stderr.strip()[-400:])

    # Caminho negativo: p_limit invalido em promote.
    negative3 = sql("SELECT public.fn_spot_catalog_promote_pending(0);")
    transcript.append('negative3\n' + negative3.stdout + negative3.stderr)
    record('promote recusa p_limit menor que 1',
           negative3.returncode != 0 and 'p_limit' in negative3.stderr,
           exitCode=negative3.returncode, error=negative3.stderr.strip()[-400:])

    ok = all(r['passed'] for r in results)
    summary = {'ok': ok, 'transport': transport, 'migration': MIGRATION.name,
               'cases': results, 'total': len(results), 'failed': [r['case'] for r in results if not r['passed']]}
    (output / 'summary.json').write_text(json.dumps(summary, indent=2, ensure_ascii=False))
    (output / 'transcript.log').write_text('\n\n'.join(transcript))
    print(f"\n{len(results) - len(summary['failed'])}/{len(results)} verificacoes PASS"
          f" -> {output / 'summary.json'}", flush=True)
    return 0 if ok else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=Path('work/spot-catalog-sync-sql'))
    parser.add_argument('--pg-bin', type=Path,
                        help='Usar cluster descartavel proprio deste diretorio bin do PostgreSQL em vez de Docker.')
    args = parser.parse_args()
    if not MIGRATION.is_file() or not MIGRATION.read_text().strip():
        raise RuntimeError(f'Migration ausente: {MIGRATION}')
    if args.pg_bin is None and docker('ps').returncode:
        return missing_prerequisite('spot-catalog-sync-sql', 'docker daemon indisponivel (ou use --pg-bin)')
    if args.pg_bin is not None and not (args.pg_bin / 'initdb').is_file():
        raise RuntimeError(f'initdb nao encontrado em {args.pg_bin}')
    output = args.output_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    server = LocalServer(args.pg_bin) if args.pg_bin else DockerServer()
    try:
        return run_cases(server.psql, output,
                         'cluster descartavel local; socket unix apenas' if args.pg_bin
                         else 'docker exec local; network none; sem portas publicadas')
    finally:
        server.close()


if __name__ == '__main__':
    sys.exit(main())
