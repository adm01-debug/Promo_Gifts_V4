#!/usr/bin/env python3
"""Prova a migration 20270101000400 (registro de envio do orcamento).

Sobe um postgres:17 descartavel sem rede, aplica fixture.sql, a migration DUAS
vezes (tem de ser reaplicavel) e test.sql. Nunca le DATABASE_URL nem conecta em
banco externo.

Origem: suite tests/sql/envio-orcamento/ da PR #5759, recortada para o que o
resgate traz (quote_client_sends + registrar_envio_orcamento). A malha de
eventos usada aqui vem do kit promo-tarefas (20270101000000_promo_eventos.sql).

Uso: python3 tests/sql/quote-client-sends/run-tests.py
"""
from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys
import time
import uuid

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MIGRATION = REPO / 'supabase/migrations/20270101000400_quote_client_sends.sql'
KIT = REPO / 'supabase/migrations/20270101000000_promo_eventos.sql'
IMAGE = 'postgres:17'
LABEL = 'promo-gifts.quote-client-sends-test'
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
ENV = {k: v for k, v in os.environ.items() if not k.startswith('DOCKER_')}


def docker(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(DOCKER + list(args), env=ENV, text=True, capture_output=True)


def psql(container: str, arquivo: Path) -> None:
    r = docker('exec', '-i', container, 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres')
    dados = arquivo.read_text(encoding='utf-8')
    p = subprocess.run(DOCKER + ['exec', '-i', container, 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1',
                                 '-U', 'postgres', '-d', 'postgres'],
                       env=ENV, text=True, capture_output=True, input=dados)
    if p.returncode:
        raise RuntimeError(f'{arquivo.name} falhou:\n{p.stdout[-2000:]}\n{p.stderr[-2000:]}')
    if arquivo.name == 'test.sql':
        print(p.stdout.strip())


def main() -> int:
    token = uuid.uuid4().hex
    r = docker('run', '--detach', '--network', 'none', '--label', f'{LABEL}={token}',
               '-e', 'POSTGRES_PASSWORD=descartavel', IMAGE)
    if r.returncode:
        print('Docker indisponivel: ' + r.stderr.strip(), file=sys.stderr)
        return 2
    container = r.stdout.strip()
    try:
        for _ in range(60):
            if docker('exec', container, 'psql', '-U', 'postgres', '-Atc', 'select 1').stdout.strip() == '1':
                break
            time.sleep(1)
        else:
            raise RuntimeError('PostgreSQL descartavel nao subiu.')
        time.sleep(2)
        for arquivo in (HERE / 'fixture.sql', KIT, MIGRATION, MIGRATION, HERE / 'test.sql'):
            psql(container, arquivo)
        print('quote_client_sends: migration + reaplicacao + test.sql OK')
        return 0
    except RuntimeError as erro:
        print(str(erro), file=sys.stderr)
        return 1
    finally:
        labels = docker('inspect', '--format', '{{index .Config.Labels "' + LABEL + '"}}', container).stdout.strip()
        if labels == token:
            docker('rm', '--force', '--volumes', container)


if __name__ == '__main__':
    sys.exit(main())
