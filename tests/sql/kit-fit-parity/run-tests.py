#!/usr/bin/env python3
"""Paridade TS x SQL de encaixe/peso do Kit Builder num PostgreSQL descartável.

Transporte: container `postgres:17.6` próprio, `--network none`, SQL só via `docker exec`.
Nunca usa DATABASE_URL, credencial Supabase ou host externo.

Aplica, nesta ordem: fixture.sql (superfície mínima de products) -> última migration do
repositório que redefine public.fn_check_item_fits -> assert.sql (a regra canônica do TS:
capacidade útil = volume interno * 0.75 e o item precisa caber nas dimensões em alguma
orientação).
"""
from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys
import uuid

DOCKER = ['docker']
IMAGE = 'postgres:17.6'
HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent.parent
MIGRATION_NAME = '20261213130000_kit_fit_parity_packing_efficiency.sql'


def missing_prerequisite(reason: str) -> int:
    """GUARD: espelho de scripts/lib/missing-prerequisite.sh — nunca passar em CI sem verificar."""
    if (os.environ.get('CI') in ('true', '1')
            or os.environ.get('GITHUB_ACTIONS') == 'true'
            or os.environ.get('REQUIRE_LIVE') == '1'):
        print(f'[kit-fit-parity] pre-requisito ausente: {reason}', file=sys.stderr)
        print('[kit-fit-parity] modo estrito: a verificacao nao pode ser pulada.', file=sys.stderr)
        return 1
    print(f'[kit-fit-parity] static-pass: {reason}; nada foi verificado (REQUIRE_LIVE=1 torna obrigatorio).')
    return 0


def docker(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(DOCKER + list(args), capture_output=True, text=True)


def main() -> int:
    if docker('ps').returncode != 0:
        return missing_prerequisite('docker daemon indisponivel')

    migration = REPO / 'supabase' / 'migrations' / MIGRATION_NAME
    if not migration.is_file():
        print(f'[kit-fit-parity] migration ausente: {migration}', file=sys.stderr)
        return 1

    name = 'kit-fit-parity-' + uuid.uuid4().hex[:12]
    started = docker('run', '-d', '--name', name, '--network', 'none',
                     '-e', 'POSTGRES_PASSWORD=parity', '-e', 'POSTGRES_DB=parity', IMAGE)
    if started.returncode != 0:
        print(started.stderr, file=sys.stderr)
        return 1
    try:
        # GUARD: espera o initdb terminar. pg_isready responde no servidor
        # TEMPORARIO do initdb, que o entrypoint derruba logo depois; migrar
        # nesse instante pega "database system is shutting down".
        marker = 'PostgreSQL init process complete; ready for start up.'
        for _ in range(120):
            logs = docker('logs', name)
            if marker in logs.stdout + logs.stderr:
                probe = docker('exec', name, 'psql', '-X', '-q', '-A', '-t',
                               '-U', 'postgres', '-d', 'parity', '-c', 'SELECT 1')
                if probe.returncode == 0 and probe.stdout.strip() == '1':
                    break
            subprocess.run(['sleep', '0.5'])
        else:
            print(docker('logs', name).stdout, file=sys.stderr)
            return 1

        docker('cp', str(migration), f'{name}:/tmp/migration.sql')
        for script in ('fixture.sql', 'assert.sql'):
            docker('cp', str(HERE / script), f'{name}:/tmp/{script}')
        steps = [('/tmp/fixture.sql', 'fixture'),
                 ('/tmp/migration.sql', 'migration'),
                 ('/tmp/assert.sql', 'assert')]
        for path, label in steps:
            run = docker('exec', name, 'psql', '-U', 'postgres', '-d', 'parity',
                         '-v', 'ON_ERROR_STOP=1', '-q', '-f', path)
            if run.returncode != 0:
                print(f'[kit-fit-parity] falhou em {label}:', file=sys.stderr)
                print(run.stdout, file=sys.stderr)
                print(run.stderr, file=sys.stderr)
                return 1
            print(f'[kit-fit-parity] {label}: ok')
        print('[kit-fit-parity] PASS')
        return 0
    finally:
        docker('rm', '--force', '--volumes', name)


if __name__ == '__main__':
    sys.exit(main())
