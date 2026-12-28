#!/usr/bin/env python3
"""Prova a migration 20261226143000 (malha de eventos + registro de envio do orcamento).

Sobe um postgres:17 descartavel sem rede, aplica fixture.sql, a migration DUAS vezes
(tem de ser reaplicavel), test.sql e por fim o rollback. Nunca le DATABASE_URL nem
conecta em banco externo.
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
MIGRATION = REPO / 'qa/migrations-draft/_archived/superadas/20261226143000_barramento_eventos_e_envio_de_orcamento.sql'
ROLLBACK = REPO / 'supabase/rollbacks/20261226143000_rollback.sql'
IMAGE = 'postgres:17'
LABEL = 'promo-gifts.envio-orcamento-test'
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
ENV = {k: v for k, v in os.environ.items() if not k.startswith('DOCKER_')}


def docker(*args: str, stdin: str | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(DOCKER + list(args), env=ENV, text=True, capture_output=True, input=stdin)


def psql(container: str, arquivo: Path) -> None:
    r = docker('exec', '-i', container, 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres',
               stdin=arquivo.read_text(encoding='utf-8'))
    if r.returncode:
        raise RuntimeError(f'{arquivo.name} falhou:\n{r.stdout[-2000:]}\n{r.stderr[-2000:]}')
    if arquivo.name == 'test.sql':
        print(r.stdout.strip())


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
        time.sleep(2)  # o entrypoint reinicia o servidor uma vez depois do initdb
        for arquivo in (HERE / 'fixture.sql', MIGRATION, MIGRATION, HERE / 'test.sql', ROLLBACK):
            psql(container, arquivo)
        sobra = docker('exec', container, 'psql', '-U', 'postgres', '-Atc',
                       "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace "
                       "where n.nspname = 'public' and c.relname in ('outbox','outbox_entregas','evento_inbox',"
                       "'evento_destinos','evento_publicacao_falha','quote_client_sends','evento_fila_saude')").stdout.strip()
        if sobra != '0':
            raise RuntimeError(f'rollback deixou {sobra} objeto(s) para tras.')
        print('rollback: OK')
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
