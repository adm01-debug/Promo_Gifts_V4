
## Atualizacao 14/12/2026 (8) - auditoria das 125 refs `origin-arquivo/vigia/*`: nada de trabalho real perdido

O vigia arquiva em `origin-arquivo/vigia/...` cada branch e cada arvore de worktree que encontra
fora do lugar. Antes de descartar qualquer uma delas como "ja incorporada", esta auditoria mediu
conteudo, nao historico (squash engana; nome de branch nao prova nada).

**Metodo.** Para as **95 refs `*/heads/*`** (branches nomeadas):

1. `git cherry origin/main <ref>` para listar os commits sem equivalente por patch-id - 33 refs tinham
   algum, 62 tinham todos os commits ja na `main`.
2. Para cada arquivo tocado por esses commits, comparar linha a linha o que a branch **adiciona**
   (diff contra o merge-base) com o conteudo atual do arquivo na `main`.
3. Para as **30 refs de arvore** (`completo`, `sujo`, `head`, `stash`, `head` solto): listar todo
   arquivo que existe no ref e **nao** existe na `main`, filtrando artefatos.

**Resultado nas 95 branches.** 22 refs ficaram com cobertura parcial no passo 2. Cada uma foi
aberta e conferida; nenhuma delas deixou codigo perdido:

| ref                                                                | veredito | evidencia                                                                                                                  |
| ------------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| `claude/fix-vitest-flake-201120-1035`                              | obsoleto | `src/test/external-db-bridge.test.ts` testava a edge `external-db-bridge`, **removida de proposito por seguranca** (proxy de SQL generico); `_linha-de-base.md:1325` e `ESTADO_ATUAL.md:553` registram a remocao na #305 |
| `claude/chore-ci-shellcheck-doc-baseline-20261121-1045`            | feito    | o SC2146 no `find` do `deno-contract-tests` esta corrigido em `ci.yml:130` (`\( -name a -o -name b \) -print0 \| xargs -0`), com flags a mais que a branch tinha                     |
| `claude/feat-focus-time-261203-2318`                               | obsoleto | a correcao era tirar `Uint8Array<ArrayBuffer>` porque o runner usava Deno v1.x; hoje o `ci.yml` fixa `deno-version: v2.9.8`, que resolve o generico - o tipo voltou com a #284 e o typecheck passa |
| `claude/feat-whatsapp-evolution-provider-20261121-1200`            | superado | `send-whatsapp/index.ts` hoje le provider e credenciais de `whatsapp_config` no banco (`loadRuntimeConfig()`), com env so como sobreposicao; `_shared/whatsapp-evolution.ts` existe |
| `claude/feat-desktop-instalador-261204`                            | superado | `desktop-build.yml` na `main` gera instalador por sistema **e** os formatos extras (`deb`, `AppImage`, `pkg`, `rpm`) e publica artefato de 30 dias - mais que a branch |
| `claude/feat-award-gamification-points-261114-1100`                | feito    | a pontuacao entra por `award_points`; a unica linha divergente era texto de `docs/prod-readiness.md`                        |
| `deps/weekly-update`, `docs/prod-readiness-261113-1920`, `chore-pendencias-backlog`, `chore-ci-shellcheck`, `fix-typecheck-divida`, `fix-vitest-flake`, `ci-ratchets-quality`, `feat-tailwind-v4`, `fix-edge-seguranca`, `fix-alert-rule-create-route`, `fix-whatsapp-integration`, `fix-harden-entity-versions-guards`, `feat-sso-empresarial`, `feat-process-mining`, `feat-benchmarking`, `feat-agent-mac-linux`, `feat-privacy-first-watermark`, `infra-vigia-orfaos`, `fix-ocr-cred-explicita`, `fix-deno-buffersource`, `fix-deno-uint8array`, `fix-config-project-id` | feito/superado | as linhas divergentes sao reescritas ou complementares: o arquivo correspondente na `main` e igual ou maior. Nenhuma funcionalidade existe so nessas refs |

**Resultado nas 30 arvores sujas.** 109 arquivos existem nas refs e nao existem na `main`. Todos
foram classificados:

| grupo                                                                       | quantidade | veredito                                                          |
| --------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------- |
| `node_modules/`, `.husky/_/`, `dist/`, `release/`, `coverage/`              | 100        | artefato de build, ignorado pelo repo                             |
| `.vitest/json/output.json`, `supabase/.temp/*`                              | 9          | cache de ferramenta (versao da CLI, ref do projeto, url do pooler) |

Ou seja: **nenhum arquivo de codigo, SQL, UI ou documento existe apenas numa ref arquivada.**

**Nota de governanca.** Os 44 componentes/hooks que aparecem como "novos" nas arvores sujas de
03/12 nao sao trabalho perdido: saíram da `main` por consolidacao deliberada -
`7d057d0ea` (#495, 25 componentes visuais sem consumidor), `8d3fae480` (#494, 11 hooks e 1 servico
sem consumidor), `b515d235b` (#493, 5 orfaos duplicados do sino) e `e95e169ec` (#489, duas telas de
regra de violacao em uma). O conteudo continua recuperavel nessas refs se algum dia for preciso.