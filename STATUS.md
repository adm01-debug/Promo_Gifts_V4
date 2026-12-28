# 📡 Status do Projeto

> Este arquivo deixou de ser o "estado atual" em 2026-09-05: ficava congelado por meses
> (a versão anterior descrevia sessões de 2026-06-02/03 como estado corrente).
> O estado vivo do sistema está em fontes que se atualizam sozinhas.

## Números do repositório (gerados por `npm run docs:counts`)

| Métrica | Valor |
|---|---|
| Migrations versionadas | <!-- counts:migrations -->3.482<!-- /counts:migrations --> |
| Edge functions | <!-- counts:edge_functions -->119<!-- /counts:edge_functions --> |
| Workflows de CI | <!-- counts:workflows -->94<!-- /counts:workflows --> |
| Componentes React (`.tsx`) | <!-- counts:components -->1.156<!-- /counts:components --> |
| Páginas React (`.tsx`) | <!-- counts:pages -->251<!-- /counts:pages --> |
| Arquivos de teste em `src/` | <!-- counts:test_files -->1.307<!-- /counts:test_files --> |

> Blocos `<!-- counts:* -->` são reescritos por `node scripts/generate-doc-counts.mjs --write`;
> `node scripts/generate-doc-counts.mjs --check` reprova o CI quando algum número fica defasado.
> Cobertura, policies e RLS **não** entram aqui: exigem banco vivo e ficam em `docs/SCHEMA_REFERENCE.md`.

| O que você quer saber | Onde está |
|---|---|
| Nota técnica atual, gaps e roadmap | Último relatório em [`docs/reports/`](./docs/reports/README.md) |
| O que mudou por PR | [`CHANGELOG.md`](./CHANGELOG.md) |
| Produção está no ar? | Workflow **Uptime Monitor** (a cada 15 min) e issues com label `uptime` |
| Deploy falhou? | Workflow **Deployment Failure Alert** e issues com label `deploy-failure` |
| CI de `main` | Actions → runs no HEAD de `main`; required check `Gate Final - Deploy Ready` |
| Banco canônico (schema, contagens) | [`docs/SCHEMA_REFERENCE.md`](./docs/SCHEMA_REFERENCE.md) (REGRA #8 do `CLAUDE.md`) |
| Incidentes e resposta | [`docs/incident-response.md`](./docs/incident-response.md) e [`docs/INCIDENTS/`](./docs/INCIDENTS/) |
| Dívida técnica | Issues com label `tech-debt` no milestone **Dívida técnica — Q4 2026** |

Histórico das sessões de redeploy (2026-05/06): [`docs/redeploy/SESSIONS.md`](./docs/redeploy/SESSIONS.md).
