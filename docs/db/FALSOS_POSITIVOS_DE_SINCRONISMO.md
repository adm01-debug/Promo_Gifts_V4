# Falsos positivos de sincronismo (repositório × ledger × banco)

Antes de agir sobre "falta aplicar" ou "há drift", ache o caso abaixo. Nenhum deles autoriza DDL.

| Sinal | O que pode ser de verdade | Como provar |
|---|---|---|
| Versão "ausente" numa comparação com o snapshot do ledger | o JSON/dump do baseline é antigo (caso E25, `20260916193000`) | preflight E15 `--require-live` ou `SELECT` em `supabase_migrations.schema_migrations` |
| "pendente" no `MIGRATIONS_SYNC_LOG.md` | linha antiga; a versão já foi aplicada | idem |
| Versão no ledger com timestamp diferente do arquivo | aplicada por MCP, que gera a própria versão | comparar pelo nome e pelo objeto |
| Versão no ledger e objeto ausente | o objeto vive em **outro banco** (ex.: `20261206140000`, função do Departamento Pessoal); foi removido depois de propósito; ou a DDL é condicional (`IF to_regclass(...)`) e a tabela não existe | procurar migration posterior e o cabeçalho do arquivo |
| Versão no ledger com `statements` vazio | registro por `repair-only` ou pelo workflow: o ledger sozinho não prova o efeito | conferir o objeto no catálogo |
| Objeto presente | pode vir de versão anterior da mesma função: presença não prova corpo | comparar `pg_get_functiondef` |
| `db diff` recria objeto idêntico | ruído de aspas, qualificação ou `FOR ALL` implícito | `supabase/baseline/drift-allowlist.txt` (entrada específica e justificada) |
| Tabela nova sem migration | partição criada por cron | `pg_inherits` / `relispartition` |
