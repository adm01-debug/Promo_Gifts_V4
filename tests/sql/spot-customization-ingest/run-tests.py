#!/usr/bin/env python3
"""Harness do coletor SPOT CustomizationTables.

Aplica fixture.sql + a migration real em um Postgres descartavel e roda assert.sql.
Nenhuma conexao com producao. Sem container: sai com `missing_prerequisite` (exit 0)
em CI, exit 2 fora dela (mesmo contrato de tests/sql/custom-kits-rls).
"""
import os
import pathlib
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[2]
MIGRATION = REPO / "supabase/migrations/20261213140000_spot_customization_weekly_sync.sql"
IMAGE = "postgres:17.6"


def fail_missing(msg: str) -> int:
    print(f"missing_prerequisite: {msg}")
    in_ci = os.environ.get("CI") or os.environ.get("REQUIRE_LIVE")
    return 0 if in_ci else 2


def docker_ok() -> bool:
    try:
        return subprocess.run(["docker", "version", "--format", "{{.Server.Version}}"],
                              capture_output=True, text=True, timeout=60).returncode == 0
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return False


def main() -> int:
    if not MIGRATION.exists():
        print(f"missing_prerequisite: migration ausente {MIGRATION}")
        return 1
    if not docker_ok():
        return fail_missing("docker indisponivel")

    name = "spot-cust-ingest-test"
    subprocess.run(["docker", "rm", "-f", name], capture_output=True)
    run = subprocess.run(
        ["docker", "run", "-d", "--name", name, "--network", "none",
         "-e", "POSTGRES_PASSWORD=test", "-e", "POSTGRES_DB=test", IMAGE],
        capture_output=True, text=True)
    if run.returncode != 0:
        return fail_missing(f"docker run falhou: {run.stderr.strip()[:300]}")

    def psql(path: pathlib.Path, label: str) -> bool:
        with open(path, "rb") as fh:
            r = subprocess.run(["docker", "exec", "-i", "-e", "PGPASSWORD=test", name,
                                "psql", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "test",
                                "-q", "-f", "-"], stdin=fh, capture_output=True, text=True)
        ok = r.returncode == 0
        print(f"{label}: {'ok' if ok else 'FALHOU'}")
        if not ok:
            print((r.stderr or r.stdout)[-1500:])
        return ok

    try:
        def ready() -> bool:
            return subprocess.run(
                ["docker", "exec", "-e", "PGPASSWORD=test", name,
                 "psql", "-U", "postgres", "-d", "test", "-tAc", "select 1"],
                capture_output=True).returncode == 0

        attempts = 0
        while attempts < 90:
            if ready() and ready():  # o server real reinicia depois do initdb temporario
                break
            subprocess.run(["sleep", "1"])
            attempts += 1
        else:
            return fail_missing("postgres nao subiu")

        if not psql(HERE / "fixture.sql", "fixture"):
            return 1
        if not psql(MIGRATION, "migration"):
            return 1
        if not psql(HERE / "assert.sql", "assert"):
            return 1
        print("PASS")
        return 0
    finally:
        subprocess.run(["docker", "rm", "-f", name], capture_output=True)


if __name__ == "__main__":
    sys.exit(main())
