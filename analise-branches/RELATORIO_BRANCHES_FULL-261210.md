# Relatório de branches — cobertura completa (261210)

Auditoria de triagem de volume (não byte-a-byte) das branches do repo `adm01-debug/Promo_Gifts_V4`
que ainda não tinham veredito depois da auditoria das 53 TOP/A/B/F (PR #4861, squash
`1e41fa45eada6771fb4997179a952b8df440e381`, `analise-branches/RELATORIO_BRANCHES-261210.md`).

- `main` em `5b2796b479c3604b26716dbcc0ca666b302da724` (2026-12-10 09:48:25 -0300) — SHA fixado para todos os `git diff`/`merge-base` abaixo.
- Lista de 357 branches do pedido: na prática o remoto tem **355 heads** no momento da coleta
  (`git ls-remote --heads origin`, evidência: saída de 355 linhas). Excluídos `main` e `gh-pages` →
  **353 branches processadas**.
- As 53 branches do inventário antigo (`inventario/branches.json`) e os tokens citados em
  `RELATORIO_BRANCHES.md`/`RELATORIO_BRANCHES-261210.md` foram cruzados contra os 355 heads atuais:
  **nenhuma delas (exceto `gh-pages`) existe mais no remoto hoje** — confirma o que a tarefa já
  registrava, não havia nada a excluir por "já ter veredito" além de `main`/`gh-pages`.
- PRs abertas coletadas via MCP `github_list_pull_requests` (3 páginas de 100 + página vazia):
  **296 PRs abertas**, cada uma com `head.ref`.
- Para as 57 branches sem PR aberta: `git merge-base --is-ancestor origin/<branch> origin/main`
  (1 verdadeira) e, para as 56 restantes, `git diff origin/main...origin/<branch> --stat`.

Nenhuma branch foi apagada, nenhum PR foi aberto fora desta auditoria, nenhuma escrita em `main`.
Supabase de produção não foi tocado nesta tarefa (não houve necessidade de cruzar migrations aqui —
isso é o objeto da lista "TEM_TRABALHO_NAO_MERGEADO" abaixo, para ação de outra onda).

## 1. TEM_PR_ABERTA — 296 branches

Toda branch com PR aberta associada foi deixada fora de decisão aqui — a ação é do fluxo de PRs
(ex.: skill `merge-prs`), não desta auditoria de branches. Mapeamento completo branch → nº da PR em
`analise-branches/progresso-full-261210.json` (`tem_pr_aberta`).

## 2. DESCARTÁVEIS — 37 branches (sem PR, sem trabalho exclusivo)

Confirmado por branch: `git diff origin/main...origin/<branch> --stat` sem saída (árvore idêntica à
de `main`) — ou, no caso de `computador_local`, `git merge-base --is-ancestor` = verdadeiro (ancestral
direto de `main`). Apagar qualquer uma destas é seguro, zero perda. Decisão de apagar é do dono.

| Branch | Prova |
|---|---|
| `Github_Copilotfix-eslint-peer` | diff vazio vs `main` |
| `claude/chore-gestao-produtos-261203-1343` | diff vazio vs `main` |
| `claude/chore-regulariza-migrations-pendentes-261202-0540` | diff vazio vs `main` |
| `claude/db-drop-tabelas-backup-261202-1345` | diff vazio vs `main` |
| `claude/feat-alerta-cron-falho-261202-0600` | diff vazio vs `main` |
| `claude/feat-guarda-search-path-secdef-261202-1500` | diff vazio vs `main` |
| `claude/feat-quote-items-audit-trigger-261203-1330` | diff vazio vs `main` |
| `claude/feat-quote-status-transitions-guard-261203-1930` | diff vazio vs `main` |
| `claude/fix-anon-kit-maker-fns-261203-1330` | diff vazio vs `main` |
| `claude/fix-cart-delete-secdef-261203-1330` | diff vazio vs `main` |
| `claude/fix-deps-eslint-e-fila-prs-261203-1400` | diff vazio vs `main` |
| `claude/fix-e2e-trace-secret-leak-261202-0425` | diff vazio vs `main` |
| `claude/fix-fk-auth-users-on-delete-261202-1540` | diff vazio vs `main` |
| `claude/fix-gate25-hash-create-quote-261204-1930` | diff vazio vs `main` |
| `claude/fix-geo-blocking-config-261203-1330` | diff vazio vs `main` |
| `claude/fix-kanban-erro-carregamento-261203-1330` | diff vazio vs `main` |
| `claude/fix-kit-quote-discount-sign-261202-0410` | diff vazio vs `main` |
| `claude/fix-mcp-key-revoke-trigger-261203-1330` | diff vazio vs `main` |
| `claude/fix-quote-client-placeholder-261203-1330` | diff vazio vs `main` |
| `claude/fix-quote-price-server-261202-0320` | diff vazio vs `main` |
| `claude/fix-quote-price-update-path-261202-1330` | diff vazio vs `main` |
| `claude/fix-realtime-publication-261203-1330` | diff vazio vs `main` |
| `claude/fix-replay-conferencia-dados-261205-2200` | diff vazio vs `main` |
| `claude/fix-revoga-sessao-ao-desativar-261202-1440` | diff vazio vs `main` |
| `claude/fix-revoke-anon-submit-quote-response-261203-1330` | diff vazio vs `main` |
| `claude/fix-rls-select-leak-261130-0130` | diff vazio vs `main` |
| `claude/fix-rls-select-selfref-261202-0300` | diff vazio vs `main` |
| `claude/fix-step-up-otp-email-261202-1410` | diff vazio vs `main` |
| `claude/fix-storage-recibos-entrega-261202-1425` | diff vazio vs `main` |
| `claude/infra-guard-actions-policy-261202-0350` | diff vazio vs `main` |
| `computador_local` | ancestral direto de `main` (`merge-base --is-ancestor` = true) |
| `contexto` | diff vazio vs `main` **— nota abaixo** |
| `e15-receipt-20261201105600-46644399973` | diff vazio vs `main` |
| `e15-receipt-20261204233000-47451140739` | diff vazio vs `main` |
| `e15-receipt-20261205013000-47466704273` | diff vazio vs `main` |
| `e15-receipt-20261205023000-47471220315` | diff vazio vs `main` |
| `e15-receipt-20261205151500-47571307456` | diff vazio vs `main` |

**Nota sobre `contexto`**: é a branch de infraestrutura citada em `AGENTS.md` ("Contexto gerado a cada
10 min"), não uma branch de feature/fix comum. Hoje seu conteúdo é idêntico a `main`, então não há
"trabalho perdido" a proteger — mas ela é regenerada automaticamente por rotina própria; não tratar
como lixo comum nem apagar por este relatório sem confirmar antes o mecanismo que a mantém.

## 3. TEM_TRABALHO_NAO_MERGEADO (sem PR) — 20 branches — a mais importante

Sem PR aberta e com diff real contra `main` (`git diff origin/main...origin/<branch> --stat`/`--name-only`).
Nenhuma foi tocada (só leitura). 5 marcadas **ALTO RISCO** por tocarem `supabase/migrations/**`.

| Branch | Arquivos tocados | Risco |
|---|---|---|
| `claude/chore-espelhar-remocoes-producao-261209-2110` | `supabase/migrations/20261209210000_espelhar_remocoes_de_funcoes_feitas_em_producao.sql`, `supabase/rollbacks/20261209210000_rollback.sql`, `tests/db/funcoes-removidas-em-producao.test.ts` (228 linhas) | **ALTO RISCO** — migration nova, não passou pelo `db-apply-migration.yml` |
| `claude/feat-dimensoes-qualidade-261207-1740` | 5 arquivos de app (`DimensionQualityPanel.tsx` + hook + testes + `AdminDescontinuadosPage.tsx`) + `supabase/migrations/20261207175000_grant_select_views_dimensoes.sql` + rollback + `MIGRATIONS_SYNC_LOG.md` (984 linhas) | **ALTO RISCO** — migration de GRANT em views |
| `claude/feat-mockup-credito-porta-de-entrada-261209-1730` | 7 arquivos de app (`MockupCreditosDialogs.tsx`, `MockupCreditosPanel.tsx` + testes, `useMockupCreditos.ts`, `lib/mockup/creditos.ts` + teste, `AdminPromptsIAPage.tsx`) + `supabase/migrations/20261209171000_mockup_job_e_credito_porta_de_entrada.sql` (475 linhas só a migration) + `MIGRATIONS_SYNC_LOG.md` (1983 linhas no total) | **ALTO RISCO** — migration grande, não aplicada |
| `claude/fix-pr4462-261209-1900` | `.security/rls-no-policy-allowlist.json`, `supabase/migrations/20261205140000_dicionario_material_pecas_kit.sql`, `supabase/migrations/20261205140100_kit_material_reconcile_dicionario_novo.sql` + 2 rollbacks + `MIGRATIONS_SYNC_LOG.md` (246 linhas) | **ALTO RISCO** — 2 migrations + allowlist de segurança |
| `claude/perf-spot-prices-slo-261207-0315` | `supabase/migrations/20261207031500_perf_spot_prices_indice_e_set_based.sql` + rollback + `MIGRATIONS_SYNC_LOG.md` (124 linhas) | **ALTO RISCO** — migration de índice/performance |
| `claude/fix-champions-url-261206-1830` | `supabase/functions/quote-sync-promo-champions/index.ts` + teste (21 linhas) | risco médio — edge function, deploy só via `deploy-edge-functions.yml` |
| `claude/feat-picker-lista-favoritos-261210-0120` | `src/hooks/products/useCatalogState.ts`, `src/pages/Index.tsx` + teste (64 linhas) | baixo — só app |
| `claude/fix-kit-maker-alvos-toque-validade-2612070640` | 5 arquivos de `kit-builder`/`quotes` (28 linhas) | baixo — só app |
| `claude/fix-escopo-vazio-escrita-261207-0345` | `src/lib/external-db/rest-native.test.ts` (52 linhas, só teste) | baixo — só teste |
| `claude/chore-file-size-baseline-sync-261210-0200` | `.file-size-baseline.json` (66 linhas) | baixo — config/baseline |
| `claude/chore-recibo-20261130011644-2612081345` | `supabase/MIGRATIONS_SYNC_LOG.md` (5 linhas) | baixo — só log, não é DDL |
| `claude/fix-migration-log-duplicate-261210-0210` | `supabase/MIGRATIONS_SYNC_LOG.md` (3 linhas) | baixo — só log |
| `claude/fix-migration-receipt-20261205140100-261210-0500` | `supabase/MIGRATIONS_SYNC_LOG.md` (2 linhas) | baixo — só log |
| `claude/fix-pr4548-261209-1900` | `supabase/MIGRATIONS_SYNC_LOG.md` (1 linha, remoção) | baixo — só log |
| `claude/fix-recibo-20261205140000-261209-1145` | `supabase/MIGRATIONS_SYNC_LOG.md` (2 linhas) | baixo — só log |
| `claude/fix-recibo-duplicado-e75-261209-1745` | `supabase/MIGRATIONS_SYNC_LOG.md` (2 linhas) | baixo — só log |
| `e15-receipt-20261205140000-48298655912` | `supabase/MIGRATIONS_SYNC_LOG.md` (1 linha) | baixo — só log |
| `e15-receipt-20261205180000-48222122947` | `supabase/MIGRATIONS_SYNC_LOG.md` (1 linha) | baixo — só log |
| `e15-receipt-20261205190000-48283559222` | `supabase/MIGRATIONS_SYNC_LOG.md` (1 linha) | baixo — só log |
| `e15-receipt-20261208120000-48122278013` | `supabase/MIGRATIONS_SYNC_LOG.md` (1 linha) | baixo — só log |

**As 5 ALTO RISCO são o achado principal**: 5 migrations novas (`espelhar_remocoes_de_funcoes`,
`grant_select_views_dimensoes`, `mockup_job_e_credito_porta_de_entrada`, `dicionario_material_pecas_kit`
+ `kit_material_reconcile_dicionario_novo`, `perf_spot_prices_indice_e_set_based`) e features de app
inteiras (mockup de créditos, painel de qualidade de dimensões) sem PR aberta — cada uma pode
representar trabalho real perdido se a branch for apagada sem revisão. Decisão de abrir PR/supersede
fica para outra onda, conforme o pedido.

## Não verificado / fora do escopo desta auditoria

- Conteúdo das 296 PRs abertas (CI, conflito, mergeabilidade) — não é objeto desta tarefa.
- Cruzamento de cada uma das 5 migrations ALTO RISCO contra `list_migrations` de produção — não feito
  aqui (tarefa pediu só leitura/mapeamento, sem decisão); registrar como próximo passo.
