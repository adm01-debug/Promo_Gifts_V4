#!/usr/bin/env python3
"""Testes reais do orcamento do Kit Maker em PostgreSQL descartavel.

Transporte (nunca DATABASE_URL, credenciais Supabase ou host externo):
  * padrao: container `postgres:17.6` proprio, `--network none`, SQL so via `docker exec`;
  * `--pg-bin DIR`: cluster descartavel proprio (initdb em diretorio temporario,
    socket Unix, `listen_addresses=''`), parado e apagado no fim.

O que e verificado:
  1. a funcao real `create_kit_quote_transactional` e extraida da migration
     20261201060002_kit_quote_server_fit_weight_min_qty.sql (sem copia no fixture) e
     aplica num banco limpo com os stubs de fixture.sql;
  2. as 16 assercoes de assert.sql: sessoes, payload, preco divergente, pedido minimo,
     encaixe, volume, sobrepeso, sucesso (total do servidor, tags, arte, variante),
     repeticao idempotente, request id reutilizado com outro payload, variante de outro
     produto, linhagem sem correspondencia, artwork_urls fora de array e permissoes;
  3. o corpo aplicado continua com os cinco marcadores do contrato de revalidacao.
"""
from __future__ import annotations

import argparse
import hashlib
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
MIGRATION = REPO / 'supabase' / 'migrations' / '20261201060002_kit_quote_server_fit_weight_min_qty.sql'
FUNCTION_MARKER = 'CREATE OR REPLACE FUNCTION public.create_kit_quote_transactional('
FUNCTION_END = '$function$;'
EXPECTED_CASES = 16
CONTRACT_MARKERS = ('fn_kit_quote_assert_server_price', 'fn_check_item_fits', 'box_weight_kg',
                    'effective_min_quantity', 'artwork_urls', 'product_variant_id')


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
OWNER_LABEL = 'codex.kit-quote-test'


def docker(*args: str, **kwargs):
    return subprocess.run(DOCKER + list(args), env=ENV, text=True, capture_output=True, **kwargs)


class DockerServer:
    def __init__(self) -> None:
        self.token = uuid.uuid4().hex
        started = docker('run', '--name', 'kit-quote-test-' + self.token[:12],
                         '--label', OWNER_LABEL + '=' + self.token, '--network', 'none',
                         '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', '--detach', 'postgres:17.6')
        if started.returncode:
            raise RuntimeError('Imagem/daemon PostgreSQL 17 indisponivel: ' + started.stderr)
        self.container = started.stdout.strip()
        self.psql = DOCKER + ['exec', '-i', self.container, 'psql', '-X', '-q', '-A', '-t', '-U', 'postgres']
        # GUARD: a imagem responde num servidor TEMPORARIO durante o init; esperar o
        # marcador de conclusao e uma query real antes de aplicar qualquer SQL.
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
        self.root = Path(tempfile.mkdtemp(prefix='kit-quote-pg-'))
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


def extract_target_function(source: str) -> str:
    """Recorta o CREATE OR REPLACE da funcao alvo, sem copia no fixture."""
    start = source.find(FUNCTION_MARKER)
    if start < 0:
        raise RuntimeError('Marcador da funcao alvo nao encontrado na migration.')
    end = source.find(FUNCTION_END, start)
    if end < 0:
        raise RuntimeError('Fim do corpo da funcao alvo nao encontrado na migration.')
    return source[start:end + len(FUNCTION_END)]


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

    source = MIGRATION.read_text()
    target = extract_target_function(source)
    (output / 'target-function.sql').write_text(target + '\n')

    # Os GRANTs da migration acompanham a funcao; sao parte do contrato de acesso.
    grants = ("REVOKE ALL ON FUNCTION public.create_kit_quote_transactional(uuid, jsonb, jsonb) FROM PUBLIC;\n"
              "GRANT EXECUTE ON FUNCTION public.create_kit_quote_transactional(uuid, jsonb, jsonb)\n"
              "  TO authenticated;\n")

    apply('fixture', (HERE / 'fixture.sql').read_text())
    apply('target-function', target)
    apply('grants', grants)

    assertion = sql((HERE / 'assert.sql').read_text())
    (output / 'assert.log').write_text(assertion.stdout + assertion.stderr)
    transcript.append('assert\n' + assertion.stdout + assertion.stderr)
    if assertion.returncode:
        record('assert.sql executou sem erro', False, error=(assertion.stderr or assertion.stdout)[-2000:])
    else:
        passed = [line.split('PASS ', 1)[1].strip() for line in assertion.stderr.splitlines()
                  if 'PASS caso_' in line]
        record('assert.sql executou sem erro', True)
        record(f'assert.sql reportou {EXPECTED_CASES} casos',
               len(passed) == EXPECTED_CASES, got=len(passed), expected=EXPECTED_CASES)

    live = sql("SELECT pg_get_functiondef('public.create_kit_quote_transactional(uuid,jsonb,jsonb)'::regprocedure);")
    transcript.append('definition\n' + live.stdout + live.stderr)
    definition = live.stdout
    missing = [marker for marker in CONTRACT_MARKERS if marker not in definition]
    record('corpo aplicado mantem os marcadores do contrato de revalidacao',
           live.returncode == 0 and not missing, missing=missing,
           error=live.stderr.strip()[-400:])

    # `prosrc` guarda o corpo literal entre os delimitadores: comparar o md5 prova que o
    # banco de teste roda exatamente o codigo da migration, sem copia nem drift.
    delimiter = FUNCTION_END.rstrip(';')
    body = target.split(delimiter, 1)[1].rsplit(delimiter, 1)[0].replace('\r\n', '\n')
    digest = sql("SELECT md5(prosrc) FROM pg_proc "
                 "WHERE oid = 'public.create_kit_quote_transactional(uuid,jsonb,jsonb)'::regprocedure;")
    record('corpo aplicado corresponde exatamente ao recorte da migration',
           digest.stdout.strip() == hashlib.md5(body.encode()).hexdigest(),
           got=digest.stdout.strip(), expected=hashlib.md5(body.encode()).hexdigest())

    # -----------------------------------------------------------------
    # Concorrencia real: dois clientes com a MESMA request id e payload.
    # Sao duas conexoes distintas; o pg_advisory_xact_lock da funcao tem de
    # serializar, e o segundo tem de receber o mesmo orcamento sem criar linha.
    # -----------------------------------------------------------------
    sql("UPDATE harness.server_state SET server_total = 100, price_error = NULL;")
    actor = '00000000-0000-0000-0000-0000000000f1'
    request = '00000000-0000-0000-0000-0000000000e1'
    itens = ("jsonb_build_array(harness.item_ok('00000000-0000-0000-0000-0000000000b1', 2, 0), "
             "harness.item_ok('00000000-0000-0000-0000-0000000000a1', 4, 1))")
    chamada = (f"SELECT (public.create_kit_quote_transactional('{request}'::uuid, "
               f"harness.quote_payload(100), {itens})).id;")
    cabecalho = f"SELECT set_config('harness.actor_id', '{actor}', false);"

    antes = sql("SELECT (SELECT count(*) FROM public.quotes) || '/' || (SELECT count(*) FROM public.kit_quote_requests);")
    antes_txt = antes.stdout.strip()

    primeiro = subprocess.Popen(psql + ['-v', 'ON_ERROR_STOP=1'], env=ENV, text=True,
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    primeiro.stdin.write(f"BEGIN;\n{cabecalho}\n{chamada}\nSELECT pg_sleep(2);\nCOMMIT;\n")
    primeiro.stdin.close()
    primeiro.stdin = None  # communicate() nao deve tentar reflush
    time.sleep(0.8)

    inicio = time.monotonic()
    segundo = subprocess.run(psql + ['-v', 'ON_ERROR_STOP=1'], env=ENV, text=True, capture_output=True,
                             input=f"{cabecalho}\n{chamada}\n")
    esperou = time.monotonic() - inicio

    saida_a, erro_a = primeiro.communicate(timeout=120)
    transcript.append('concorrencia A\n' + saida_a + erro_a)
    transcript.append('concorrencia B\n' + segundo.stdout + segundo.stderr)

    def uuid_da(txt: str) -> str:
        achados = [l.strip() for l in txt.splitlines()
                   if len(l.strip()) == 36 and l.strip().count('-') == 4]
        return achados[-1] if achados else ''

    id_a, id_b = uuid_da(saida_a), uuid_da(segundo.stdout)
    record('concorrencia: o segundo cliente espera o lock transacional',
           esperou >= 1.0, esperouSegundos=round(esperou, 2))
    record('concorrencia: os dois clientes recebem o mesmo orcamento',
           bool(id_a) and id_a == id_b, idPrimeiro=id_a, idSegundo=id_b,
           erroA=erro_a.strip()[-300:], erroB=segundo.stderr.strip()[-300:])
    depois = sql("SELECT (SELECT count(*) FROM public.quotes) || '/' || (SELECT count(*) FROM public.kit_quote_requests);")
    record('concorrencia: apenas um orcamento e um pedido gravados',
           antes_txt.split('/')[0].isdigit() and depois.stdout.strip().split('/')[0].isdigit()
           and int(depois.stdout.strip().split('/')[0]) - int(antes_txt.split('/')[0]) == 1
           and int(depois.stdout.strip().split('/')[1]) - int(antes_txt.split('/')[1]) == 1,
           antes=antes_txt, depois=depois.stdout.strip())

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
    parser.add_argument('--output-dir', type=Path, default=Path('work/kit-quote-sql'))
    parser.add_argument('--pg-bin', type=Path,
                        help='Usar cluster descartavel proprio deste diretorio bin do PostgreSQL em vez de Docker.')
    args = parser.parse_args()
    if not MIGRATION.is_file() or not MIGRATION.read_text().strip():
        raise RuntimeError(f'Migration ausente: {MIGRATION}')
    if args.pg_bin is None and docker('ps').returncode:
        return missing_prerequisite('kit-quote-sql', 'docker daemon indisponivel (ou use --pg-bin)')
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
