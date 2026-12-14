
## 9. Commits inalcançáveis — `git fsck` (2026-12-14)

As auditorias anteriores (seções 1–8) cobriram branches, PRs e tags. Faltava a camada que **nenhuma
referência aponta**: `git fsck --unreachable --no-reflogs` achou **339 commits** inalcançáveis, todos
de 2026-12-07 a 2026-12-14 — trabalho de agente que ficou sem branch, sem PR e sem tag.

**Nada foi apagado.** Os 339 foram enviados para o remoto como `refs/arquivo/unreachable-20261214/<sha>`
(326 novos + 13 que já existiam de rodadas anteriores, **0 falhas**). As 56 heads locais `claude/*`
também foram arquivadas em `refs/arquivo/soltos-20261214/*` (101 refs) e a verificação
`git rev-list --count <sha> --not --remotes=origin --tags --glob='refs/arquivo/*'` deu **0 órfãs**.

### 9.1 Triagem — 145 commits com conteúdo diferente de `main`

Filtrando o ruído (`WIP on`, `index on`, `chore(contexto)`, fotos completas de 5k–66k arquivos) sobram
**180 commits reais / 1.418 pares commit:arquivo**. Desses, **145** têm conteúdo que difere de `main`
e **não estão contidos** nela (`git rev-list --count <commit> --not origin/main` ≥ 1).

Nenhum dos 145 toca arquivo inexistente em `main` (`aus=0` em todos) — o que já indicava versões
anteriores de trabalho entregue, não código inédito.

Prova em duas camadas:

1. `git rev-list --objects origin/main -- <121 caminhos tocados>` → **2.003 blobs** que já passaram pela
   `main` nessas trilhas. Dos **363 pares** commit:arquivo, **87** têm blob **idêntico byte a byte** a um
   desses — o conteúdo exato já esteve em `main`.
2. Para os 276 restantes, comparação de conteúdo: os identificadores introduzidos pelo commit foram
   procurados no arquivo atual da `main`. **90 dos 137 pares de código estão 100% presentes**; os 47
   restantes foram conferidos um a um, abaixo.

### 9.2 Onde cada candidato vive hoje

| Candidato (fsck) | Assunto | Onde o trabalho está |
| --- | --- | --- |
| `2b7e6038a` / `3dd69effa` | widget de feedback (N-242) + mutation | `main`: `src/components/FeedbackWidget.tsx`, `src/pages/AdminFeedbackPage.tsx`, migration `20261206000000_feedback_widget.sql` (tabela `app_feedback` com RLS) |
| `a1d296927` / `e7b3d3ed4` | barra de status (N-244/N-335) | `main`: `src/components/SystemStatusBar.tsx` montado em `MainLayout.tsx:82`, `src/lib/systemStatus.ts`, `systemStatusFetch.ts` + testes |
| `f9266a338` | histórico/teste de webhook (N-188) | `main` tem versão **posterior**: guarda compartilhada `_shared/webhookUrlGuard.ts` e auth real por `auth.getUser()` |
| `21ee609ab` / `3ce6932f9` / `b05c8e668` / `d42d9b4bf` | Web Push (N-051) | `main`: `20261208234000_web_push_subscriptions.sql` + `20261208234100_web_push_dispatch_trigger.sql` (timestamps renomeados) |
| `6af42d40e` / `8ac1a64b2` / `a4204ea45` | chaves de API na sidebar (N-182) | `main`: `categories.ts:429` (`api-usage`), `bottomNavData.ts:173`, rota em `App.tsx:986` |
| `949e20200` / `d538234f4` | `start_date`/`end_date` no contrato v1 | `main`: `public-api/index.ts:148-151,490-491` aceita os dois nomes (N-199); `openapi.yaml` documenta `from`/`to` |
| `f52038c59` | senha do Redis no compose | **PR #619** aberta (Regra 8 — infra) |
| `11e3bc61e` | escalada não escala despachante mudo | **PR #609** aberta (Regra 8 — DDL) |
| `eda04541b` | alerta de particionamento fantasma | **PR #615** aberta (Regra 8 — DDL) |
| `99d31541f` | vigia não cobra rotina sem cron | **PR #607** aberta (Regra 8 — DDL) |
| `7e01bfbe2` | limpa câmeras semeadas | **PR #599** aberta (Regra 8 — deleção de dado) |
| `50fcca065` | revoga `EXECUTE` das rotinas internas | já em `main` (#532/#537/#550) |
| `5f60133a9` / `f4c20cb2e` | selftest de retenção ignora fotos reais | já em `main` (`tests/rls`, `scripts/check-*`) |
| `580a11eb6` | centrais de monitoramento | `main`: `src/pages/MonitoringCentersPage.tsx` |

### 9.3 Conclusão

Os commits inalcançáveis são **forks pré-merge** do mesmo trabalho: o agente commitou local, o resultado
foi para `main` por outra PR, e os commits originais ficaram soltos. Não há funcionalidade inédita
escondida neles — e o que ainda não está em `main` está nas 5 PRs abertas de Regra 8, com o mesmo
conteúdo.

Ficam preservados no remoto até decisão do dono sobre retenção:

- `refs/arquivo/unreachable-20261214/*` — 339 refs (commits inalcançáveis)
- `refs/arquivo/soltos-20261214/*` — 101 refs (heads locais `claude/*`)