#!/usr/bin/env python3
"""Valida o motor do de-para de categoria e o painel de cobertura num PostgreSQL 17 local e descartavel.

Roda as migrations reais 20261208210000, 20261208230000 e 20261208233000 (e o rollback da 233000) sobre
uma fixture minima. Sem DATABASE_URL, sem credencial do Supabase, sem host externo e sem porta publicada:
o unico transporte e docker exec pelo socket local. Mesmo padrao de tests/sql/device-trust.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import uuid


def missing_prerequisite(check: str, reason: str, code: int = 1) -> int:
    """Espelho de scripts/lib/missing-prerequisite.sh: estrito no CI, static-pass fora dele.

    GUARD: um gate nunca pode sair 0 no CI sem ter verificado nada.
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
REPO = HERE.parents[2]
MIGRATIONS = [REPO / 'supabase/migrations' / name for name in (
    '20261208210000_depara_categoria_mais_especifica.sql',
    '20261208230000_depara_xbz_asia_spot.sql',
    '20261208233000_depara_cobertura.sql',
)]
ROLLBACK = REPO / 'supabase/rollbacks/20261208233000_rollback.sql'
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
SELECTORS = ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH')
ENV = {key: value for key, value in os.environ.items() if key not in SELECTORS}
OWNER_LABEL = 'promo.depara-categoria-test'

SM = "'841cd690-210a-422a-908c-7676828db272'::uuid"
XBZ = "'d6718a29-e954-4c1b-bd84-03ea24884900'::uuid"
ASIA = "'d2734e23-d633-4819-bb15-e51aa44e2118'::uuid"
SPOT = "'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid"
QUEBRA = "'e0000000-0000-4000-8000-000000000001'::uuid"
OUTROS = 'c0000000-0000-0000-0000-000000000000'
C = {n: f'ca000000-0000-4000-8000-00000000000{n}' for n in range(1, 9)}
ADMIN = '0a000000-0000-4000-8000-000000000001'
SELLER = '0a000000-0000-4000-8000-000000000002'


def cat(n: int) -> str:
    return f"'{C[n]}'::uuid"


def raw_sm(matriz: str) -> str:
    return "jsonb_build_object('matriz_de_categorias', " + "'" + matriz.replace("'", "''") + "')"


# Carga da Asia usada pelos casos do painel: produtos criados agora e ha 100 dias, padronizacoes recentes e
# antigas. Esperado em 30 dias: 6 novos (2 final, 1 mae, 3 sem), 2 ativos em mae, codigos 999/600/610.
COVERAGE_SETUP = f"""
INSERT INTO public.products (supplier_id, category_id, is_active, created_at, deleted_at) VALUES
  ({ASIA}, {cat(2)}, true, now(), NULL),
  ({ASIA}, {cat(7)}, true, now(), NULL),
  ({ASIA}, {cat(3)}, true, now(), NULL),
  ({ASIA}, NULL, true, now(), NULL),
  ({ASIA}, '{OUTROS}', true, now(), NULL),
  ({ASIA}, {cat(8)}, true, now(), NULL),
  ({ASIA}, {cat(5)}, true, now() - interval '100 days', NULL),
  ({ASIA}, {cat(5)}, false, now() - interval '100 days', NULL),
  ({ASIA}, {cat(2)}, true, now(), now());
INSERT INTO public.supplier_products_raw (id, supplier_id, supplier_reference, raw_data, updated_at) VALUES
  ('7a000000-0000-4000-8000-000000000001', {ASIA}, 'A1', '{{"categorias": {{"500": "", "999": "", "120": ""}}}}', now()),
  ('7a000000-0000-4000-8000-000000000002', {ASIA}, 'A2', '{{"categorias": {{"999": "", "600": "", "610": ""}}}}', now()),
  ('7a000000-0000-4000-8000-000000000003', {ASIA}, 'A3', '{{"categorias": {{"888": ""}}}}', now() - interval '100 days');
INSERT INTO public.produtos_padronizacao (raw_id, supplier_id, supplier_reference, status, updated_at) VALUES
  ('7a000000-0000-4000-8000-000000000001', {ASIA}, 'A1', 'promoted', now()),
  ('7a000000-0000-4000-8000-000000000002', {ASIA}, 'A2', 'promoted', now()),
  ('7a000000-0000-4000-8000-000000000003', {ASIA}, 'A3', 'promoted', now() - interval '100 days');
"""


def docker(*args: str, **kwargs):
    return subprocess.run(DOCKER + list(args), env=ENV, text=True, capture_output=True, **kwargs)


def cleanup_owned_container(container_id: str, token: str) -> None:
    inspected = docker('inspect', '--format', '{{json .Config.Labels}}', container_id)
    if inspected.returncode or json.loads(inspected.stdout).get(OWNER_LABEL) != token:
        raise RuntimeError('Nao foi possivel confirmar que o container e deste teste; nada foi removido.')
    removed = docker('rm', '--force', '--volumes', container_id)
    if removed.returncode:
        raise RuntimeError('Nao foi possivel remover o container descartavel deste teste: ' + removed.stderr)


def main() -> int:
    if docker('ps').returncode:
        return missing_prerequisite('depara-categoria-sql', 'docker daemon indisponivel')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=Path('work/depara-categoria-sql'))
    args = parser.parse_args()
    output = args.output_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    for path in [HERE / 'fixture.sql', *MIGRATIONS, ROLLBACK]:
        if not path.is_file() or not path.read_text().strip():
            raise RuntimeError(f'SQL obrigatorio ausente ou vazio: {path}')
    token = uuid.uuid4().hex
    started = docker('run', '--name', 'depara-categoria-test-' + token[:12],
                     '--label', OWNER_LABEL + '=' + token, '--network', 'none',
                     '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', '--detach', 'postgres:17.6')
    if started.returncode:
        raise RuntimeError('Imagem/daemon do PostgreSQL 17 local indisponivel: ' + started.stderr)
    container = started.stdout.strip()
    try:
        return run_cases(container, output)
    finally:
        cleanup_owned_container(container, token)


def run_cases(container: str, output: Path) -> int:
    results = []
    transcript = []
    psql = ['exec', '-i', container, 'psql', '-X', '-q', '-A', '-t', '-U', 'postgres',
            '-v', 'ON_ERROR_STOP=1']

    def sql(body, uid=None, role=None):
        prefix = '\\set VERBOSITY verbose\n'
        if role:
            prefix += f'SET ROLE {role};\n'
        if uid is not None:
            prefix += f"SELECT set_config('request.jwt.claim.sub','{uid}',false) \\g /dev/null\n"
        return docker(*psql, input=prefix + body)

    def record(name, passed, **details):
        results.append({'case': name, 'passed': bool(passed), **details})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)

    def case(name, body, expected='t', state=None, uid=None, role=None, warning=None):
        response = sql(body, uid, role)
        lines = response.stdout.strip().splitlines()
        last = lines[-1] if lines else ''
        if state is None:
            passed = response.returncode == 0 and (expected is None or last == str(expected))
        else:
            passed = response.returncode != 0 and f'{state}:' in response.stderr
        if warning is not None:
            passed = passed and warning in response.stderr
        record(name, passed, exitCode=response.returncode, expected=expected,
               expectedSQLSTATE=state, expectedWarning=warning, output=last,
               error=response.stderr.strip()[-2000:])
        transcript.append(name + '\n' + response.stdout + response.stderr)
        return response

    def transaction(body):
        return 'BEGIN;\n' + body + '\nROLLBACK;'

    # GUARD: o servidor TEMPORARIO do docker-entrypoint tambem responde a pg_isready; espera o marcador
    # de fim do init e so entao sonda com SELECT 1 (mesma correcao do device-trust, #3764).
    marker = 'PostgreSQL init process complete; ready for start up.'
    deadline = time.monotonic() + 60
    while time.monotonic() < deadline:
        logs = docker('logs', container)
        if marker in logs.stdout + logs.stderr:
            probe = docker('exec', container, 'psql', '-X', '-q', '-A', '-t',
                           '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', 'SELECT 1')
            if probe.returncode == 0 and probe.stdout.strip() == '1':
                break
        time.sleep(0.25)
    else:
        raise RuntimeError('O PostgreSQL descartavel nao terminou de iniciar em 60 segundos.')

    setup = sql((HERE / 'fixture.sql').read_text())
    (output / 'fixture.log').write_text(setup.stdout + setup.stderr)
    if setup.returncode:
        raise RuntimeError('Fixture local falhou: ' + setup.stderr)
    for migration in MIGRATIONS:
        applied = sql(migration.read_text())
        (output / (migration.stem + '.log')).write_text(applied.stdout + applied.stderr)
        record('Migration aplica na fixture: ' + migration.name, applied.returncode == 0,
               exitCode=applied.returncode, error=applied.stderr.strip()[-2000:])
        if applied.returncode:
            raise RuntimeError(f'Migration {migration.name} falhou na fixture: ' + applied.stderr)

    fwd = MIGRATIONS[-1].read_text()
    back = ROLLBACK.read_text()

    case('PostgreSQL 17', "SELECT current_setting('server_version_num')::int BETWEEN 170000 AND 179999;")
    case('Papel authenticated nao passa por cima de RLS',
         "SELECT NOT rolsuper AND NOT rolbypassrls FROM pg_roles WHERE rolname='authenticated';")
    case('Migrations marcam vitrines para ignorar e cadastram o campo de categoria de XBZ, Asia e Spot',
         "SELECT (SELECT ignorar_na_categorizacao FROM supplier_categories WHERE id='5c000000-0000-4000-8000-000000000001')"
         " AND (SELECT ignorar_na_categorizacao FROM supplier_categories WHERE id='5c000000-0000-4000-8000-000000000002')"
         f" AND (SELECT count(*) FROM supplier_field_mappings WHERE target_field='categories' AND supplier_id IN ({XBZ},{ASIA},{SPOT}))=4;")

    # --- extracao dos codigos nos 4 formatos -------------------------------------------------------------
    case('Extracao So Marcas: todos os codigos separados por |, na ordem do fornecedor',
         "SELECT string_agg(codigo || '#' || ordem, ',' ORDER BY ordem) FROM "
         f"fn_depara_codigos({SM}, {raw_sm('Lançamentos|Escritório|Caneta Personalizada')}, NULL);",
         expected='Lançamentos#1,Escritório#2,Caneta Personalizada#3')
    case('Extracao Asia: chaves do objeto categorias',
         "SELECT string_agg(codigo, ',' ORDER BY codigo) FROM "
         f"""fn_depara_codigos({ASIA}, '{{"categorias": {{"500": "Canetas plásticas", "120": "Canetas"}}}}', NULL);""",
         expected='120,500')
    case('Extracao Spot: TypeCode_SubTypeCode e TypeCode',
         "SELECT string_agg(codigo, ',' ORDER BY codigo) FROM "
         f"""fn_depara_codigos({SPOT}, '{{"TypeCode": "77", "SubTypeCode": "7701"}}', NULL);""",
         expected='77,77_7701')
    case('Extracao Spot sem SubTypeCode: so o TypeCode',
         "SELECT string_agg(codigo, ',' ORDER BY codigo) FROM "
         f"""fn_depara_codigos({SPOT}, '{{"TypeCode": "77", "SubTypeCode": ""}}', NULL);""",
         expected='77')
    case('Extracao XBZ: path de cada item de supplier_categories da padronizacao',
         "SELECT string_agg(codigo || '#' || ordem, ',' ORDER BY ordem) FROM "
         f"""fn_depara_codigos({XBZ}, '{{}}', '{{"supplier_categories": [{{"path": "/brindes/Novidades"}}, {{"path": "/brindes/Cadernos"}}]}}');""",
         expected='/brindes/Novidades#1,/brindes/Cadernos#2')
    case('Extracao: fornecedor sem campo de categoria nao devolve codigo',
         "SELECT count(*) FROM fn_depara_codigos(gen_random_uuid(), '{\"matriz_de_categorias\": \"Escritório\"}', NULL);",
         expected=0)

    # --- destino do de-para (fn_depara_categoria) por formato ----------------------------------------------
    case('De-para So Marcas: fica com o codigo mais fundo e ignora a vitrine',
         f"SELECT fn_depara_categoria({SM}, {raw_sm('Lançamentos|Escritório|Caneta Personalizada')}, NULL) = {cat(2)};")
    case('De-para Asia: codigo 120 (vitrine, ligado a folha mais funda) e ignorado',
         f"""SELECT fn_depara_categoria({ASIA}, '{{"categorias": {{"500": "", "120": ""}}}}', NULL) = {cat(2)};""")
    case('De-para Spot: TypeCode_SubTypeCode (nivel 2) ganha do TypeCode (nivel 1)',
         f"""SELECT fn_depara_categoria({SPOT}, '{{"TypeCode": "77", "SubTypeCode": "7701"}}', NULL) = {cat(2)};""")
    case('De-para Spot: no empate de nivel, TypeCode_SubTypeCode (prioridade 22) vence o TypeCode (23)',
         f"""SELECT fn_depara_categoria({SPOT}, '{{"TypeCode": "78", "SubTypeCode": "7801"}}', NULL) = {cat(2)};""")
    case('De-para XBZ: path cadastrado na padronizacao',
         f"""SELECT fn_depara_categoria({XBZ}, '{{}}', '{{"supplier_categories": [{{"path": "/brindes/Novidades"}}, {{"path": "/brindes/Cadernos"}}]}}') = {cat(4)};""")

    # --- motor na importacao (fn_promote_padronizacao) ------------------------------------------------------
    def promote(name, args, expected, **kw):
        case(name, transaction(f'SELECT test_promote({args});'), expected=expected, **kw)

    promote('Importacao le todos os codigos e fica com o mais fundo (produto novo)',
            f"{SM}, {raw_sm('Escritório|Caderno Personalizado|Caneta Personalizada')}", C[4])
    promote('Importacao ignora codigo marcado (Lançamentos aponta para a folha mais funda)',
            f"{SM}, {raw_sm('Lançamentos|Escritório')}", C[1])
    promote('Importacao com so codigos ignorados deixa o produto novo em Outros',
            f"""{ASIA}, '{{"categorias": {{"120": ""}}}}'""", OUTROS)
    promote('Nunca tira produto de subcategoria final (outro ramo)',
            f"{SM}, {raw_sm('Caneta Personalizada')}, NULL, true, {cat(6)}", C[6])
    promote('Nunca tira produto de subcategoria final (destino mais fundo em outro galho)',
            f"{SM}, {raw_sm('Caderno Personalizado')}, NULL, true, {cat(2)}", C[2])
    promote('Nunca sobe de nivel (categoria-mae nivel 2, de-para aponta para o avo)',
            f"{SM}, {raw_sm('Escritório')}, NULL, true, {cat(3)}", C[3])
    promote('Nunca troca de ramo (categoria-mae BAR, de-para aponta para PAPELARIA)',
            f"{SM}, {raw_sm('Caneta Personalizada')}, NULL, true, {cat(5)}", C[5])
    promote('Aprofunda dentro do mesmo ramo (mae nivel 1 -> folha nivel 2)',
            f"{SM}, {raw_sm('Caneta Personalizada')}, NULL, true, {cat(1)}", C[2])
    promote('Aprofunda dentro do mesmo ramo (mae nivel 2 -> folha nivel 3)',
            f"{SM}, {raw_sm('Caderno Personalizado')}, NULL, true, {cat(3)}", C[4])
    promote('Produto existente sem categoria recebe o destino do de-para',
            f"{SM}, {raw_sm('Caneta Personalizada')}, NULL, true, NULL", C[2])
    promote('Respeita locked_fields: categoria travada nao muda',
            f"{SM}, {raw_sm('Caneta Personalizada')}, NULL, true, {cat(1)}, ARRAY['category_id']", C[1])
    promote('Respeita locked_fields: travado sem categoria continua sem (nem fallback)',
            f"{SM}, {raw_sm('Caneta Personalizada')}, NULL, true, NULL, ARRAY['category_id']", 'null')
    promote('Erro no de-para vira WARNING e a importacao segue (produto novo em Outros)',
            f"""{QUEBRA}, '{{"X": "1"}}'""", OUTROS, warning='de-para de categoria falhou')
    promote('Erro no de-para nao mexe na categoria do produto existente',
            f"""{QUEBRA}, '{{"X": "1"}}', NULL, true, {cat(1)}""", C[1], warning='de-para de categoria falhou')
    promote('Importacao Asia (chaves de categorias)',
            f"""{ASIA}, '{{"categorias": {{"500": "", "120": ""}}}}'""", C[2])
    promote('Importacao Spot (TypeCode_SubTypeCode)',
            f"""{SPOT}, '{{"TypeCode": "77", "SubTypeCode": "7701"}}'""", C[2])
    promote('Importacao XBZ (path da padronizacao)',
            f"""{XBZ}, '{{}}', '[{{"path": "/brindes/Novidades"}}, {{"path": "/brindes/Cadernos"}}]'""",
            C[4])

    # --- painel de cobertura --------------------------------------------------------------------------------
    case('Cobertura (30 dias): novos em final/mae/sem, ativos em mae e codigos sem mapeamento',
         transaction(COVERAGE_SETUP + "SET ROLE authenticated;\n"
                     f"SELECT set_config('request.jwt.claim.sub','{ADMIN}',true) \\g /dev/null\n"
                     "SELECT string_agg(concat_ws('|', fornecedor, novos, novos_subcategoria_final, novos_categoria_mae,"
                     " novos_sem_categoria, ativos_categoria_mae, codigos_sem_mapeamento, produtos_com_codigo_sem_mapeamento), ';')"
                     " FROM fn_depara_cobertura(30);"),
         expected='Asia Import|6|2|1|3|2|3|4')
    case('Codigos sem mapeamento (30 dias): sem cadastro, sem destino e destino inativo; ignorado e mapeado ficam fora',
         transaction(COVERAGE_SETUP + "SET ROLE authenticated;\n"
                     f"SELECT set_config('request.jwt.claim.sub','{ADMIN}',true) \\g /dev/null\n"
                     "SELECT string_agg(concat_ws('|', codigo, coalesce(nome_codigo, '-'), motivo, produtos), ';')"
                     f" FROM fn_depara_codigos_sem_mapeamento(30, {ASIA});"),
         expected='999|-|sem_cadastro|2;600|Sem destino|sem_destino|1;610|Destino inativo|sem_destino|1')
    case('Periodo maior inclui a carga antiga (codigo 888)',
         transaction(COVERAGE_SETUP + "SET ROLE authenticated;\n"
                     f"SELECT set_config('request.jwt.claim.sub','{ADMIN}',true) \\g /dev/null\n"
                     "SELECT codigos_sem_mapeamento || '|' || produtos_com_codigo_sem_mapeamento FROM fn_depara_cobertura(365);"),
         expected='4|5')
    case('Filtro por fornecedor: outro fornecedor nao ve os codigos da Asia',
         transaction(COVERAGE_SETUP + "SET ROLE authenticated;\n"
                     f"SELECT set_config('request.jwt.claim.sub','{ADMIN}',true) \\g /dev/null\n"
                     f"SELECT count(*) FROM fn_depara_codigos_sem_mapeamento(30, {SPOT});"),
         expected=0)
    case('Cobertura sem dados devolve vazio', 'SELECT count(*) FROM fn_depara_cobertura(30);',
         expected=0, uid=ADMIN, role='authenticated')
    case('Nao-admin nao ve a cobertura (42501)', 'SELECT * FROM fn_depara_cobertura(30);',
         state='42501', uid=SELLER, role='authenticated')
    case('Nao-admin nao ve os codigos (42501)', 'SELECT * FROM fn_depara_codigos_sem_mapeamento(30, NULL);',
         state='42501', uid=SELLER, role='authenticated')
    case('anon nao executa as funcoes do painel nem a extracao',
         "SELECT NOT has_function_privilege('anon','public.fn_depara_cobertura(integer)','EXECUTE')"
         " AND NOT has_function_privilege('anon','public.fn_depara_codigos_sem_mapeamento(integer,uuid)','EXECUTE')"
         " AND NOT has_function_privilege('anon','public.fn_depara_codigos(uuid,jsonb,jsonb)','EXECUTE')"
         " AND has_function_privilege('authenticated','public.fn_depara_cobertura(integer)','EXECUTE')"
         " AND has_function_privilege('authenticated','public.fn_depara_codigos_sem_mapeamento(integer,uuid)','EXECUTE');")
    case('Funcoes do painel sao SECURITY INVOKER com search_path fixo',
         "SELECT bool_and(NOT prosecdef AND proconfig @> ARRAY['search_path=public, pg_temp']) AND count(*)=2"
         " FROM pg_proc WHERE oid IN ('public.fn_depara_cobertura(integer)'::regprocedure,"
         " 'public.fn_depara_codigos_sem_mapeamento(integer,uuid)'::regprocedure);")

    # --- reaplicar e desfazer -------------------------------------------------------------------------------
    case('Reaplicar a 20261208233000 e seguro',
         transaction(fwd + f"\nSELECT fn_depara_categoria({SM}, {raw_sm('Escritório|Caneta Personalizada')}, NULL) = {cat(2)};"))
    case('Rollback tira o painel e a importacao continua escolhendo o mesmo destino',
         transaction(back + "\nSELECT to_regprocedure('public.fn_depara_cobertura(integer)') IS NULL"
                     " AND to_regprocedure('public.fn_depara_codigos_sem_mapeamento(integer,uuid)') IS NULL"
                     " AND to_regprocedure('public.fn_depara_codigos(uuid,jsonb,jsonb)') IS NULL"
                     f" AND fn_depara_categoria({SM}, {raw_sm('Lançamentos|Escritório|Caneta Personalizada')}, NULL) = {cat(2)}"
                     f""" AND fn_depara_categoria({SPOT}, '{{"TypeCode": "77", "SubTypeCode": "7701"}}', NULL) = {cat(2)}"""
                     f""" AND fn_depara_categoria({XBZ}, '{{}}', '{{"supplier_categories": [{{"path": "/brindes/Cadernos"}}]}}') = {cat(4)};"""))
    case('Rollback seguido de promocao continua funcionando',
         transaction(back + f"\nSELECT test_promote({SM}, {raw_sm('Escritório|Caneta Personalizada')});"),
         expected=C[2])

    summary = {
        'migrations': [str(path) for path in MIGRATIONS], 'rollback': str(ROLLBACK),
        'sha256': {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in [*MIGRATIONS, ROLLBACK]},
        'postgres': '17', 'productionTouched': False,
        'transport': 'local docker exec; network none; no published ports',
        'tests': len(results), 'passed': sum(row['passed'] for row in results),
        'failed': sum(not row['passed'] for row in results), 'cases': results,
    }
    (output / 'sql-test-results.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2) + '\n')
    (output / 'sql-tests.log').write_text('\n'.join(transcript))
    print(json.dumps({key: value for key, value in summary.items() if key != 'cases'}), flush=True)
    return 1 if summary['failed'] else 0


if __name__ == '__main__':
    raise SystemExit(main())
