"""Caminhos do harness. Sobrescreva por variavel de ambiente."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.environ.get('REPO_ROOT', os.path.dirname(os.path.dirname(HERE)))
WORKDIR = os.environ.get('PGREPLAY_DIR', '/tmp/pgreplay')
SOCK = os.environ.get('PGREPLAY_SOCK', os.path.join(WORKDIR, 'sock'))
PORT = os.environ.get('PGREPLAY_PORT', '55432')
PSQL = os.environ.get('PSQL_BIN', '/usr/lib/postgresql/17/bin/psql')
SQLDIR = os.path.join(WORKDIR, 'sql')
MIGRATIONS = os.path.join(REPO, 'supabase', 'migrations')
BASELINE = os.path.join(REPO, 'supabase', 'baseline', '20261224231000_baseline_schema.sql')
os.makedirs(SQLDIR, exist_ok=True)
