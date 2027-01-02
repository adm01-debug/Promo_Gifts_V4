#!/usr/bin/env python3
"""Prova a migration 20270107120000 (E161: rotinas agendadas que falham em silencio).

Sobe um postgres descartavel --network none a partir de supabase/postgres (tem pg_cron de verdade),
aplica fixture.sql, agenda os jobs antigos via cron.schedule, aplica a migration, confere agenda e
objetos (check_cron_apply.sql), desfaz com o rollback (confere que voltou tudo), reaplica e confere
de novo. Depois troca o pg_cron por um cron minimo (fake_cron.sql) e roda test.sql (logica do
monitor e das correcoes). Por fim duas sessoes chamam fn_monitor_rotinas_agendadas() ao mesmo tempo.
Nunca le DATABASE_URL nem conecta em banco externo.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import sys
import time
import uuid

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MIGRATION = REPO / 'supabase/migrations/20270107120000_rotinas_que_falham_caladas.sql'
ROLLBACK = REPO / 'supabase/rollbacks/20270107120000_rollback.sql'
IMAGE = 'supabase/postgres:17.12.0.012'
LABEL = 'promo-gifts.e161-rotinas-test'
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
ENV = {k: v for k, v in os.environ.items() if not k.startswith('DOCKER_')}
USER = 'supabase_admin'
SQ = '$q$'


def docker(*args: str, stdin: str | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(DOCKER + list(args), env=ENV, text=True, capture_output=True, input=stdin)


def psql(container: str, arquivo: Path, esperado: str = '', extra: dict | None = None) -> str:
    env = ['-e', 'PGOPTIONS=-c promo.e161_skip_deriva=on'] if extra and extra.get('skip_deriva') else []
    cmd = ['exec', '-i']
    if env:
        cmd += env
    m = arquivo.read_text(encoding='utf-8').split('\n')[0]
    etiqueta = m[2:40].strip().replace(' ', '_').replace('=', '_').replace('/', '_').replace(':', '_').lower()
    cmd += [container, 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-U', USER, '-d', 'postgres']
    if extra and extra.get('set'):
        for par in extra['set']:
            cmd += ['-c', par]
    cmd += ['-c', f"select set_config('e161.case', 'E161:{etiqueta}', false);", '-f', '-']
    r = docker(*cmd, stdin=arquivo.read_text(encoding='utf-8'))
    saida_bruta = r.stdout + r.stderr
    if r.returncode or 'ERROR:' in saida_bruta:
        raise RuntimeError(f'{arquivo.name} falhou (rc={r.returncode}):\n{saida_bruta[-3000:]}')
    saida = r.stdout + r.stderr
    if esperado and esperado not in saida:
        raise RuntimeError(f'{arquivo.name}: saida sem "{esperado}":\n{saida[-3000:]}')
    return saida


def sql(container: str, texto: str) -> str:
    m = texto.strip().split('\n')[0]
    etiqueta = m[2:40].strip().replace(' ', '_').replace('=', '_').replace('/', '_').replace(':', '_').lower()
    r = docker('exec', '-i', container, 'psql', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', USER, '-d', 'postgres',
               '-c', f"select set_config('e161.case', 'E161:{etiqueta}', false);", '-f', '-', stdin=texto)
    if r.returncode:
        raise RuntimeError(f'sql falhou:\n{texto[-500:]}\n{r.stdout[-2000:]}\n{r.stderr[-2000:]}')
    linhas = [x for x in r.stdout.splitlines() if x.strip() and not x.startswith('E161:')]
    return linhas[-1].strip() if linhas else ''


def conferir(cond: object, msg: str) -> None:
    if not (cond is True or cond == 't'):
        raise RuntimeError(f'FALHOU: {msg}')


RESET = ("SET client_min_messages=warning; DROP EXTENSION IF EXISTS pg_cron CASCADE; DROP SCHEMA public CASCADE; "
         "CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO PUBLIC;")

# Jobs como estao hoje na producao (horarios antes do espalhamento da E161) + os 4 preservados.
JOBS_ANTIGOS = [
    ('cleanup-security-logs', '30 3 * * *', 'select 1'),
    ('sm-url-map-rebuild', '30 3 * * *', 'select 1'),
    ('vacuum-request-rate-limits', '30 3 * * *', 'select 1'),
    ('daily-expire-quotes', '30 3 * * *', 'select 1'),
    ('magazine-partition-maintenance', '0 4 * * *', 'select 1'),
    ('supplier-history-partition-maintenance', '0 4 * * *', 'select 1'),
    ('process-pending-products', '47 * * * *', 'select 1'),
    ('preco-conferido-api', '47 * * * *', 'select 1'),
    ('cleanup-request-rate-limits', '23 * * * *', 'select 1'),
    ('magazine-view-rollup-hourly', '5 * * * *', 'select 1'),
    ('novelties-safeguard-hourly', '5 * * * *', 'select 1'),
    ('purge-spr-history-daily', '30 3 * * *', 'select 1'),
    ('cleanup-webhook-delivery-locks-hourly', '47 * * * *', 'select 1'),
    ('refresh-mv-supplier-reliability', '23 * * * *', 'select 1'),
    ('cleanup-expired-auth-sessions', '0 4 * * *', 'select 1'),
]
ANTIGOS = {
    'cleanup-security-logs': '30 3 * * *', 'sm-url-map-rebuild': '30 3 * * *',
    'vacuum-request-rate-limits': '30 3 * * *', 'daily-expire-quotes': '30 3 * * *',
    'magazine-partition-maintenance': '0 4 * * *', 'supplier-history-partition-maintenance': '0 4 * * *',
    'process-pending-products': '47 * * * *', 'preco-conferido-api': '47 * * * *',
    'cleanup-request-rate-limits': '23 * * * *', 'magazine-view-rollup-hourly': '5 * * * *',
    'novelties-safeguard-hourly': '5 * * * *',
}


def agenda_json(container: str) -> dict:
    bruto = sql(container, "select coalesce(json_object_agg(jobname, schedule), '{}'::json) from cron.job;")
    if not bruto.startswith('{'):
        raise RuntimeError('agenda_json inesperado: jobs=%r bruto=%r' % (sql(container, 'select count(*) from cron.job;'), bruto))
    return json.loads(bruto)

def agenda_antiga(container: str) -> None:
    for nome, sched, cmd in JOBS_ANTIGOS:
        r = docker('exec', '-i', container, 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-U', USER, '-d', 'postgres',
                   '-c', "select set_config('e161.case', 'E161:agenda-antiga', false);",
                   '-c', f"select cron.schedule('{nome}', '{sched}', '{cmd}');")
        if r.returncode:
            raise RuntimeError(f'cron.schedule({nome}) falhou: {r.stderr[-1500:]}')


def phase_cron(container: str) -> None:
    print('== fase A: pg_cron real (aplicar / desfazer / reaplicar) ==')
    sql(container, RESET)
    vez = 0
    def preparar() -> None:
        nonlocal vez
        vez += 1
        ext = docker('exec', '-i', container, 'psql', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', USER, '-d', 'postgres',
                     '-c', "create extension if not exists pg_cron;",
                     '-c', "select count(*) from pg_extension where extname = 'pg_cron';")
        if ext.returncode or ext.stdout.strip().splitlines()[-1:] != ['1']:
            raise RuntimeError(f'CREATE EXTENSION pg_cron falhou: {ext.stdout[-800:]} {ext.stderr[-800:]}')
        r = docker('exec', '-i', container, 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-U', USER, '-d', 'postgres',
                   '-c', "select set_config('e161.case', 'E161:create-extension-%d', false);" % vez,
                   stdin='CREATE EXTENSION pg_cron;\n')
        if r.returncode:
            raise RuntimeError(f'CREATE EXTENSION pg_cron falhou: {r.stderr[-1500:]}')
        psql(container, HERE / 'fixture.sql')
        agenda_antiga(container)
    preparar()
    conferir(len(agenda_json(container)) == 15, 'seed: 15 jobs antigos agendados -> ' + repr(sorted(agenda_json(container).items())))

    psql(container, MIGRATION, 'CHECK APPLY: OK', {'skip_deriva': True})
    conferir(len(agenda_json(container)) == 12, 'apos aplicar: 12 jobs (11 rotinas + monitor)')
    m = sql(container, "select count(*) from cron.job where jobname = 'monitor-rotinas-agendadas';")
    conferir(m == '1', 'monitor agendado uma vez')
    psql(container, HERE / 'check_cron_apply.sql', 'CHECK APPLY: OK')

    # idempotencia: reaplicar nao duplica monitor nem jobs e nao quebra
    psql(container, MIGRATION, 'CHECK APPLY: OK', {'skip_deriva': True})
    conferir(sql(container, "select count(*) from cron.job where jobname = 'monitor-rotinas-agendadas';") == '1',
             'reaplicar nao duplica o monitor')
    conferir(len(agenda_json(container)) == 12, 'reaplicar nao duplica jobs')

    psql(container, ROLLBACK)
    print('rollback: OK')
    preparar()  # a extensao some junto com o cron do teste e o cron real relê cron.job
    j = agenda_json(container)
    conferir('monitor-rotinas-agendadas' not in j, 'rollback remove o monitor')
    for nome, sched in ANTIGOS.items():
        conferir(j.get(nome) == sched, f'rollback restaura horario de {nome} -> {j.get(nome)}')
    conferir(j.get('purge-spr-history-daily') == '30 3 * * *' and j.get('cleanup-webhook-delivery-locks-hourly') == '47 * * * *'
             and j.get('refresh-mv-supplier-reliability') == '23 * * * *' and j.get('cleanup-expired-auth-sessions') == '0 4 * * *',
             'rollback preserva os 4 jobs ja existentes')
    conferir(len(j) == 15, 'rollback devolve os 15 jobs antigos')
    objetos = sql(container, "select count(*) from pg_proc where proname in ('fn_monitor_rotinas_agendadas','fn_cron_tol_secs','fn_cron_intervalo');")
    conferir(objetos == '0', 'rollback remove as 3 funcoes do monitor')
    conferir(sql(container, "select count(*) from pg_class where oid = to_regclass('public.cron_monitor_estado');") == '0',
             'rollback remove a tabela cron_monitor_estado')
    conferir(sql(container, "select prosrc from pg_proc where oid = 'public.auto_block_extreme_offenders()'::regprocedure;").find('ON CONFLICT') < 0,
             'rollback desfaz o upsert do auto_block')
    conferir(sql(container, "select prosrc from pg_proc where oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure;").find('deadlock_detected') < 0,
             'rollback desfaz o retry de deadlock')
    v_forn = sql(container, "select prosrc from pg_proc where oid = 'public.fn_alerta_estoque_fornecedor_parado(numeric)'::regprocedure;")
    conferir('chegou até agora' in v_forn and 'chegou em' in v_forn and 'costuma chegar' in v_forn and 'sem chegar desde' in v_forn
             and 'voltou a chegar' in v_forn, 'rollback desfaz o texto de estoque do fornecedor')
    v_spot = sql(container, "select prosrc from pg_proc where oid = 'public.fn_alerta_estoque_spot_parado(numeric)'::regprocedure;")
    conferir('chegou ate agora' in v_spot and 'chegou em' in v_spot and 'sem chegar desde' in v_spot and 'voltou a chegar' in v_spot,
             'rollback desfaz o texto de estoque do SPOT')

    psql(container, MIGRATION, 'CHECK APPLY: OK', {'skip_deriva': True})
    psql(container, HERE / 'check_cron_apply.sql', 'CHECK APPLY: OK')
    print('reaplicar: OK')


def phase_logica(container: str) -> None:
    print('== fase B: logica do monitor e das correcoes (cron minimo) ==')
    sql(container, RESET)
    psql(container, HERE / 'fixture.sql')
    psql(container, HERE / 'fake_cron.sql')
    # aplica a migration sobre o cron minimo (sem pg_cron: o agendamento e o espalhamento sao pulados)
    psql(container, MIGRATION, '', {'skip_deriva': True})
    saida = psql(container, HERE / 'test.sql', 'TESTES DA LOGICA: OK')
    print(saida.strip())

    # 7) DOIS AO MESMO TEMPO: duas sessoes chamam o monitor em paralelo.
    # o advisory lock serializa: uma avisa, a outra le o estado ja gravado (sem aviso nem quebra novos).
    print('== fase B: concorrencia ==')
    # limpa o cenario do test.sql e monta um job com falha, ativo, em outro jobid
    docker('exec', '-i', container, 'psql', '-X', '-q', '-U', USER, '-d', 'postgres', stdin="""
SET client_min_messages=warning;
TRUNCATE public.workspace_notifications, public.cron_monitor_estado, cron.job_run_details, cron.job RESTART IDENTITY;
INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('concorrente', '30 * * * *', 'select 1', true);
INSERT INTO cron.job_run_details (jobid, status, start_time, end_time, return_message)
  SELECT jobid, 'failed', now() - interval '4 minutes', now() - interval '4 minutes' + interval '1 second', 'ERROR: boom' FROM cron.job;
UPDATE cron.job SET active = false;
""")
    cmd = ['--host=unix:///var/run/docker.sock', 'exec', '-i', container, 'psql', '-X', '-t', '-A', '-v', 'ON_ERROR_STOP=1',
           '-U', USER, '-d', 'postgres', '-c', "select set_config('e161.case','E161:concorrencia',false);" , '-c', 'SELECT public.fn_monitor_rotinas_agendadas();']
    procs = [subprocess.Popen(cmd, env=ENV, text=True, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                              stderr=subprocess.PIPE) for _ in range(2)]
    outs = [p.communicate(timeout=60) for p in procs]
    for (out, err), p in zip(outs, procs):
        if p.returncode:
            raise RuntimeError(f'concorrencia: psql rc={p.returncode}: {err[-1500:]}')
    res = [json.loads(o.strip()) for o, _ in outs]
    avisos = sum(int(r.get('avisos', 0)) for r in res)
    quebras = sum(int(r.get('quebras', 0)) for r in res)
    conferir(avisos == 2, f'concorrencia: 2 avisos no total (veio {avisos}) -> {res}')
    conferir(quebras == 1, f'concorrencia: 1 quebra no total (veio {quebras}) -> {res}')
    conferir(sql(container, "select count(*) from public.workspace_notifications;") == '2', 'concorrencia: 2 notificacoes')
    conferir(sql(container, "select count(*) from public.cron_monitor_estado;") == '1', 'concorrencia: 1 incidente')
    print('concorrencia: OK')


def main() -> int:
    if not MIGRATION.exists():
        print(f'migration ausente: {MIGRATION}', file=sys.stderr)
        return 2
    token = uuid.uuid4().hex
    r = docker('run', '--detach', '--network', 'none', '--label', f'{LABEL}={token}',
               '-e', f'POSTGRES_USER={USER}', '-e', 'POSTGRES_PASSWORD=descartavel', '-e', 'POSTGRES_DB=postgres', IMAGE)
    if r.returncode:
        print('Docker indisponivel: ' + r.stderr.strip(), file=sys.stderr)
        return 2
    container = r.stdout.strip()
    try:
        for _ in range(90):
            if docker('exec', container, 'psql', '-U', USER, '-d', 'postgres', '-Atc', 'select 1').stdout.strip() == '1':
                break
            time.sleep(1)
        else:
            raise RuntimeError('PostgreSQL descartavel nao subiu.')
        time.sleep(12)  # initdb + entrypoint do supabase/postgres: o servidor reinicia e o pg_cron so carrega depois
        phase_cron(container)
        phase_logica(container)
        print('E161: TODOS OS TESTES PASSARAM')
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