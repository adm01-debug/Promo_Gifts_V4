#!/usr/bin/env python3
"""anon nao le o codigo do fornecedor em v_products_public (migration 20261220150000).

Roda em PostgreSQL descartavel, nunca contra Supabase/producao:
  * padrao: container proprio `postgres:17.6`, `--network none`, SQL so por `docker exec`;
  * `--pg-bin DIR`: cluster proprio (initdb em pasta temporaria, so socket Unix), apagado ao fim.
Sem Docker e sem --pg-bin: `static-pass` local; falha em CI (nada pode passar sem verificar).

Fluxo: fixture.sql (estado do baseline) -> checagens ANTES -> migration -> checagens DEPOIS
(anon, authenticated, RPC, guardas) -> trava de deriva -> rollback -> checagens do estado original
-> migration de novo (reaplica) -> idempotencia.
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
ROOT = HERE.parents[2]
MIGRATION = ROOT / 'supabase/migrations/20261220150000_anon_esconde_codigo_fornecedor_v_products_public.sql'
ROLLBACK = ROOT / 'supabase/rollbacks/20261220150000_rollback.sql'
FIXTURE = HERE / 'fixture.sql'
DROP_ENV = ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH',
            'DATABASE_URL', 'SUPABASE_DB_URL')
ENV = {k: v for k, v in os.environ.items() if k not in DROP_ENV and not k.startswith('PG')}
OWNER_LABEL = 'claude.anon-codigo-fornecedor-test'
VIEW = 'public.v_products_public'
SAFE = ('id name sku slug primary_image_url primary_image_fallback_url set_image_url og_image_url images '
        'category_id main_category_id short_description description ai_title ai_summary ai_description brand '
        'min_quantity is_new is_featured is_bestseller is_kit allows_personalization has_commercial_packaging '
        'has_gift_box colors materials dimensions width_cm height_cm length_cm capacity_ml weight_g created_at '
        'is_active color_swatches dimensions_display updated_at').split()
# colunas que identificam o fornecedor / custo / fiscal: anon nao pode ler nenhuma
HIDDEN = ('supplier_reference sku_promo supplier_id supplier_product_url supplier_type supplier_subtype '
          'supplier_type_code supplier_subtype_code supplier_updated_at manufacturer_sku ean gtin external_id '
          'ncm_code ncm_id bitrix_product_id ipi_rate icms_rate pis_rate cofins_rate cfop csosn cest tax_regime '
          'cost_price suggested_price sale_price stock_quantity organization_id').split()
BASELINE_MD5 = {
    'fn_assert_public_contract': 'ba2f26dffae488989f9871a5ab2c8e9d',
    'fn_run_smoke_tests': '8a56388e1d8aec1399d5da584e454677',
    'fn_verify_anon_catalog_grants': '9c7858ee87b5640d50d6e68155fc0a97',
}
MD5_SQL = ("SELECT proname||'='||md5(replace(pg_get_functiondef(oid), E'\\r', '')) FROM pg_proc "
           "WHERE pronamespace='public'::regnamespace AND proname IN ('fn_assert_public_contract',"
           "'fn_run_smoke_tests','fn_verify_anon_catalog_grants') ORDER BY 1")


def missing_prerequisite(reason: str) -> int:
    if (os.environ.get('CI') in ('true', '1') or os.environ.get('GITHUB_ACTIONS') == 'true'
            or os.environ.get('REQUIRE_LIVE') == '1'):
        print(f'[anon-codigo-fornecedor] pre-requisito ausente: {reason}', file=sys.stderr)
        return 1
    print(f'[anon-codigo-fornecedor] static-pass: {reason}; nada foi verificado (REQUIRE_LIVE=1 torna obrigatorio).')
    return 0


def docker(*args: str):
    return subprocess.run(['docker', '--host=unix:///var/run/docker.sock', *args], env=ENV, text=True,
                          capture_output=True)


class DockerServer:
    def __init__(self) -> None:
        self.token = uuid.uuid4().hex
        started = docker('run', '--name', 'anon-codigo-fornecedor-test-' + self.token[:12],
                         '--label', OWNER_LABEL + '=' + self.token, '--network', 'none',
                         '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', '--detach', 'postgres:17.6')
        if started.returncode:
            raise RuntimeError('Imagem/daemon do PostgreSQL 17 indisponivel: ' + started.stderr)
        self.container = started.stdout.strip()
        self.psql = ['docker', '--host=unix:///var/run/docker.sock', 'exec', '-i', self.container,
                     'psql', '-X', '-q', '-A', '-t', '-U', 'postgres']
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
        raise RuntimeError('PostgreSQL descartavel nao iniciou em 60 s.')

    def close(self) -> None:
        inspected = docker('inspect', '--format', '{{json .Config.Labels}}', self.container)
        if inspected.returncode or json.loads(inspected.stdout).get(OWNER_LABEL) != self.token:
            raise RuntimeError('Dono do container nao confirmado; nada foi removido.')
        removed = docker('rm', '--force', '--volumes', self.container)
        if removed.returncode:
            raise RuntimeError('Nao removeu o container descartavel: ' + removed.stderr)


class LocalServer:
    def __init__(self, pg_bin: Path) -> None:
        self.bin = pg_bin
        self.root = Path(tempfile.mkdtemp(prefix='anon-codigo-fornecedor-pg-'))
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


class Runner:
    def __init__(self, psql: list[str]) -> None:
        self.psql = psql
        self.results: list[dict] = []

    def sql(self, body: str, role: str | None = None, stop: bool = False):
        prefix = '\\set VERBOSITY verbose\n' + (f'SET ROLE {role};\n' if role else '')
        cmd = self.psql + (['-v', 'ON_ERROR_STOP=1'] if stop else [])
        return subprocess.run(cmd, input=prefix + body, env=ENV, text=True, capture_output=True)

    def file(self, path: Path):
        return subprocess.run(self.psql + ['-v', 'ON_ERROR_STOP=1', '-1'], input=path.read_text(encoding='utf-8'),
                              env=ENV, text=True, capture_output=True)

    def scalar(self, body: str, role: str | None = None) -> str:
        done = self.sql(body, role)
        lines = [ln for ln in done.stdout.splitlines() if ln.strip() and ln.strip() != 'SET']
        return lines[-1].strip() if lines else ''

    def check(self, name: str, ok: bool, detail: str = '') -> None:
        self.results.append({'name': name, 'ok': bool(ok), 'detail': detail})
        print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))

    def eq(self, name: str, body: str, expected: str, role: str | None = None) -> None:
        got = self.scalar(body, role)
        self.check(name, got == expected, f'esperado={expected!r} obtido={got!r}')

    def denied(self, name: str, body: str, role: str) -> None:
        done = self.sql(body, role)
        err = done.stdout + done.stderr
        self.check(name, '42501' in err and 'permission denied' in err, err.strip()[-160:])

    def md5s(self) -> dict[str, str]:
        out = self.sql(MD5_SQL).stdout.split()
        return dict(item.split('=') for item in out)


def privileges(r: Runner, phase: str, anon_table: bool, anon_cols: set[str], rpc_anon: bool) -> None:
    # tabela/colunas (has_*_privilege, o mesmo que o PostgREST/GRANT efetivo)
    r.eq(f'{phase}: anon {"tem" if anon_table else "NAO tem"} SELECT de tabela em v_products_public',
         f"SELECT has_table_privilege('anon','{VIEW}','SELECT')", 't' if anon_table else 'f')
    cols = r.scalar(
        "SELECT coalesce(string_agg(a.attname, ' ' ORDER BY a.attnum), '') FROM pg_attribute a "
        f"WHERE a.attrelid='{VIEW}'::regclass AND a.attnum>0 AND NOT a.attisdropped "
        "AND has_column_privilege('anon', a.attrelid, a.attnum, 'SELECT')").split()
    if anon_table:
        r.check(f'{phase}: anon le as 182 colunas', len(cols) == 182, str(len(cols)))
    else:
        r.check(f'{phase}: anon le exatamente as {len(anon_cols)} colunas de vitrine', set(cols) == anon_cols,
                f'a mais={sorted(set(cols) - anon_cols)} a menos={sorted(anon_cols - set(cols))}')
    r.eq(f'{phase}: RPC get_catalog_bestseller_page {"com" if rpc_anon else "SEM"} EXECUTE para anon',
         "SELECT has_function_privilege('anon','public.get_catalog_bestseller_page(text,integer,integer)','EXECUTE')",
         't' if rpc_anon else 'f')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=Path('work/anon-codigo-fornecedor-sql'))
    parser.add_argument('--pg-bin', type=Path, help='diretorio com initdb/pg_ctl/psql (sem Docker)')
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True, exist_ok=True)

    server = None
    try:
        if args.pg_bin:
            server = LocalServer(args.pg_bin)
        elif shutil.which('docker') and docker('info').returncode == 0:
            server = DockerServer()
        else:
            return missing_prerequisite('sem Docker e sem --pg-bin')
    except RuntimeError as exc:
        return missing_prerequisite(str(exc))

    r = Runner(server.psql)
    try:
        done = r.file(FIXTURE)
        if done.returncode:
            raise RuntimeError('fixture falhou: ' + done.stderr)
        antes = r.md5s()
        r.check('fixture: guardas com o md5 do baseline', antes == BASELINE_MD5, str(antes))
        r.eq('fixture: 182 colunas na view', "SELECT count(*) FROM information_schema.columns "
             "WHERE table_schema='public' AND table_name='v_products_public'", '182')

        # ---------------- ANTES (estado do baseline) ----------------
        privileges(r, 'antes', True, set(), True)
        r.eq('antes: anon le supplier_reference (o problema)', 'SELECT supplier_reference FROM public.v_products_public '
             "WHERE sku='SKU-A'", 'FORN-REF-A', 'anon')
        r.eq('antes: anon le o codigo do fornecedor pela RPC (o problema)',
             "SELECT supplier_reference FROM public.get_catalog_bestseller_page('name',10,0) WHERE sku='SKU-A'",
             'FORN-REF-A', 'anon')

        # ---------------- MIGRATION ----------------
        done = r.file(MIGRATION)
        r.check('migration aplica numa transacao so (psql -1)', done.returncode == 0, done.stderr.strip()[-300:])

        # ---------------- DEPOIS ----------------
        privileges(r, 'depois', False, set(SAFE), False)
        for col in HIDDEN:
            r.denied(f'depois: anon NAO le {col} (view)', f'SELECT {col} FROM public.v_products_public LIMIT 1', 'anon')
        r.denied('depois: anon NAO faz select * na view', 'SELECT * FROM public.v_products_public LIMIT 1', 'anon')
        r.denied('depois: anon NAO filtra por supplier_reference', "SELECT id FROM public.v_products_public "
                 "WHERE supplier_reference = 'FORN-REF-A'", 'anon')
        r.denied('depois: anon NAO executa a RPC de mais vendidos',
                 "SELECT * FROM public.get_catalog_bestseller_page('name',10,0)", 'anon')
        r.denied('depois: anon NAO executa a RPC (best-seller-supplier)',
                 "SELECT id FROM public.get_catalog_bestseller_page('best-seller-supplier',10,0)", 'anon')
        # colunas seguras continuam para anon (o que Site/Premium pedem)
        r.eq('depois: anon le as colunas do Site (36) em v_products_public',
             f"SELECT count(*) FROM (SELECT {', '.join(SAFE[:-2])} FROM public.v_products_public) s", '2', 'anon')
        r.eq('depois: anon le as 9 colunas do Site Premium',
             'SELECT count(*) FROM (SELECT id, sku, name, min_quantity, allows_personalization, is_active, '
             'materials, dimensions_display, weight_g FROM public.v_products_public) s', '2', 'anon')
        r.eq('depois: anon filtra por is_active/slug e le sku (busca por SKU do Site)',
             "SELECT sku FROM public.v_products_public WHERE is_active = true AND slug = 'caneca-b'", 'SKU-B', 'anon')
        r.eq('depois: anon le created_at/updated_at (sitemap)', 'SELECT count(*) '
             'FROM (SELECT created_at, updated_at FROM public.v_products_public) s', '2', 'anon')
        r.eq('depois: anon conta ativos (sonda do Site, count(*) com filtro)',
             'SELECT count(*) FROM public.v_products_public WHERE is_active = true', '2', 'anon')
        r.eq('depois: v_site_products_public continua legivel por anon (view de transicao, invoker)',
             'SELECT count(*) FROM public.v_site_products_public', '2', 'anon')
        r.eq('depois: v_site_products_public com as 36 colunas',
             "SELECT count(*) FROM information_schema.columns WHERE table_schema='public' "
             "AND table_name='v_site_products_public'", '36')
        r.eq('depois: v_site_products_public (select *) devolve o codigo de vitrine sku',
             "SELECT sku FROM public.v_site_products_public WHERE slug = 'caneta-a'", 'SKU-A', 'anon')
        r.denied('depois: anon continua sem ler products', 'SELECT supplier_reference FROM public.products LIMIT 1', 'anon')
        # authenticated: nada muda
        r.eq('depois: authenticated mantem SELECT de tabela', f"SELECT has_table_privilege('authenticated','{VIEW}','SELECT')", 't')
        r.eq('depois: authenticated le supplier_reference', "SELECT supplier_reference FROM public.v_products_public "
             "WHERE sku='SKU-A'", 'FORN-REF-A', 'authenticated')
        r.eq('depois: authenticated le sku_promo', "SELECT sku_promo FROM public.v_products_public WHERE sku='SKU-B'",
             'SKU-B', 'authenticated')
        r.eq('depois: authenticated faz select *', 'SELECT count(*) FROM (SELECT * FROM public.v_products_public) s', '2',
             'authenticated')
        r.eq('depois: authenticated chama a RPC e recebe supplier_reference',
             "SELECT supplier_reference FROM public.get_catalog_bestseller_page('name',10,0) WHERE sku='SKU-A'",
             'FORN-REF-A', 'authenticated')
        r.eq('depois: authenticated chama a RPC best-seller-supplier',
             "SELECT count(*) FROM public.get_catalog_bestseller_page('best-seller-supplier',10,0)", '2', 'authenticated')
        r.eq('depois: service_role le tudo', 'SELECT count(*) FROM (SELECT * FROM public.v_products_public) s', '2',
             'service_role')
        r.eq('depois: custo continua mascarado (NULL) para authenticated',
             'SELECT count(cost_price) FROM public.v_products_public', '0', 'authenticated')
        # guardas do banco
        depois = r.md5s()
        r.check('depois: as 3 guardas foram reescritas', all(depois[k] != v for k, v in BASELINE_MD5.items()), str(depois))
        grants = r.scalar("SELECT string_agg(grantee||':'||privilege_type, ',' ORDER BY grantee) FROM "
                          "information_schema.routine_privileges WHERE routine_schema='public' AND routine_name="
                          "'fn_assert_public_contract' AND grantee IN ('anon','authenticated','service_role')")
        r.check('depois: ACL de fn_assert_public_contract preservada (so service_role)', grants == 'service_role:EXECUTE', grants)
        assertc = r.sql("SELECT check_name||'='||status FROM public.fn_assert_public_contract() "
                        "WHERE check_name IN ('anon_LE_view_publica','anon_SEM_codigo_fornecedor','anon_SEM_grant_custo')"
                        " ORDER BY 1").stdout.split()
        r.check('depois: fn_assert_public_contract passa (anon_LE_view_publica, anon_SEM_codigo_fornecedor)',
                assertc == ['anon_LE_view_publica=PASS', 'anon_SEM_codigo_fornecedor=PASS', 'anon_SEM_grant_custo=PASS'],
                str(assertc))
        verify = r.sql("SELECT object_name||'|'||issue FROM public.fn_verify_anon_catalog_grants() "
                       "WHERE object_name LIKE 'public.v_products_public%' OR object_name = 'public.get_catalog_bestseller_page'"
                       ).stdout.strip()
        r.check('depois: fn_verify_anon_catalog_grants sem alerta de v_products_public/mais vendidos', verify == '', verify)
        r.eq('depois: fn_run_smoke_tests (fonte) com a checagem nova',
             "SELECT (prosrc LIKE '%has_any_column_privilege(''anon'',''public.v_products_public'',''SELECT'')%' "
             "AND prosrc LIKE '%anon_sem_codigo_fornecedor_v_products_public%')::text FROM pg_proc "
             "WHERE proname='fn_run_smoke_tests'", 'true')

        # regressao: alguem re-concede o codigo do fornecedor -> as guardas acusam
        r.sql('GRANT SELECT (supplier_reference) ON public.v_products_public TO anon', stop=True)
        flagged = r.sql("SELECT status FROM public.fn_assert_public_contract() WHERE check_name='anon_SEM_codigo_fornecedor'"
                        ).stdout.strip()
        r.check('regressao: fn_assert_public_contract acusa re-concessao de supplier_reference', flagged == 'FAIL', flagged)
        flagged = r.sql("SELECT object_name FROM public.fn_verify_anon_catalog_grants() "
                        "WHERE issue LIKE 'VAZAMENTO: anon le coluna do codigo%'").stdout.strip()
        r.check('regressao: fn_verify_anon_catalog_grants acusa re-concessao', flagged == 'public.v_products_public.supplier_reference', flagged)
        r.sql('REVOKE SELECT (supplier_reference) ON public.v_products_public FROM anon', stop=True)
        r.sql('GRANT EXECUTE ON FUNCTION public.get_catalog_bestseller_page(text,integer,integer) TO anon', stop=True)
        flagged = r.sql("SELECT object_name FROM public.fn_verify_anon_catalog_grants() "
                        "WHERE object_name='public.get_catalog_bestseller_page'").stdout.strip()
        r.check('regressao: fn_verify_anon_catalog_grants acusa EXECUTE de anon na RPC', flagged == 'public.get_catalog_bestseller_page', flagged)
        r.sql('REVOKE EXECUTE ON FUNCTION public.get_catalog_bestseller_page(text,integer,integer) FROM anon', stop=True)

        # idempotencia: reaplicar a migration ja aplicada nao falha nem muda o estado
        done = r.file(MIGRATION)
        r.check('idempotencia: reaplicar a migration funciona', done.returncode == 0, done.stderr.strip()[-300:])
        r.check('idempotencia: guardas iguais depois da reaplicacao', r.md5s() == depois)

        # ---------------- ROLLBACK ----------------
        done = r.file(ROLLBACK)
        r.check('rollback aplica', done.returncode == 0, done.stderr.strip()[-300:])
        privileges(r, 'rollback', True, set(), True)
        r.eq('rollback: anon volta a ler supplier_reference', "SELECT supplier_reference FROM public.v_products_public "
             "WHERE sku='SKU-A'", 'FORN-REF-A', 'anon')
        r.eq('rollback: anon volta a chamar a RPC', "SELECT count(*) FROM public.get_catalog_bestseller_page('name',10,0)",
             '2', 'anon')
        r.check('rollback: as 3 guardas voltam EXATAMENTE ao baseline (md5)', r.md5s() == BASELINE_MD5, str(r.md5s()))
        r.eq('rollback: MAINTAIN/outros privilegios de authenticated intactos',
             f"SELECT has_table_privilege('authenticated','{VIEW}','SELECT')", 't')
        done = r.file(ROLLBACK)
        r.check('rollback idempotente (segunda execucao)', done.returncode == 0, done.stderr.strip()[-300:])

        # ---------------- reaplica depois do rollback ----------------
        done = r.file(MIGRATION)
        r.check('reaplica a migration depois do rollback', done.returncode == 0, done.stderr.strip()[-300:])
        privileges(r, 'reaplicada', False, set(SAFE), False)

        # ---------------- trava de deriva ----------------
        r.file(ROLLBACK)
        r.sql("CREATE OR REPLACE FUNCTION public.fn_assert_public_contract() RETURNS TABLE(check_name text, status text, "
              "detail text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'analytics' "
              "AS $$ SELECT 'x'::text, 'PASS'::text, 'derivou'::text $$", stop=True)
        done = r.file(MIGRATION)
        r.check('deriva: migration ABORTA se a guarda viva nao for a do baseline',
                done.returncode != 0 and 'derivou do baseline' in done.stderr, done.stderr.strip()[-200:])
        r.eq('deriva: aborto e atomico (anon continua com SELECT de tabela)',
             f"SELECT has_table_privilege('anon','{VIEW}','SELECT')", 't')
        r.eq('deriva: aborto e atomico (RPC continua com anon)',
             "SELECT has_function_privilege('anon','public.get_catalog_bestseller_page(text,integer,integer)','EXECUTE')", 't')
    finally:
        try:
            (args.output_dir / 'sql-test-results.json').write_text(json.dumps(r.results, indent=2, ensure_ascii=False))
        finally:
            server.close()

    failed = [x for x in r.results if not x['ok']]
    print(f'\n{len(r.results) - len(failed)}/{len(r.results)} verificacoes passaram')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
