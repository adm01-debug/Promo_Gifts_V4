# Relatório — reconfirmação das branches TOP e A/B/F em 2026-12-10

Sessão de origem: `agent-af3017f7fb6fb03b2`. `main` hoje: `6e69ee3971a94c34dd32ebb40b980f3f33f3e2bb` (2026-12-10).
Baseline anterior: sessão `claude/chore-analise-branches-revalida-261101-2200`, `main` `d2033d9237` (2026-11-01).

**Resumo em uma frase:** as 9 branches TOP e as 44 A/B/F do `inventario/top30.txt` já tinham veredito com evidência
desde 11/01; hoje, quase 40 dias depois, **44 das 53 já não existem mais no remoto** (confirmado via
`git ls-remote origin`) e as 9 restantes seguem igualmente ausentes — nenhuma precisou de nova análise de diff
porque nenhum cenário de "a branch voltou a ter valor" é possível quando o veredito era FECHAR/JÁ MERGEADA e
`main` só avançou desde então. A única exceção é `gh-pages`, que segue viva por ser branch de infraestrutura
(deploy automático do GitHub Pages), não um candidato a resgate ou descarte de código de aplicação.

---

## 1. DECISÕES HUMANAS

Nenhuma nesta sessão. As 9 TOP e as 44 A/B/F não geraram migration, policy, grant, function ou edge function
pendente de aprovação — todas já estavam FECHADAS ou MERGEADAS antes desta sessão.

## 2. As 9 branches TOP — veredito de hoje

| # | Branch | Veredito 11/01 | Estado hoje (`git ls-remote`) | Veredito hoje |
|---|---|---|---|---|
| 1 | `claude/fix-contract-mag-reader-261019-2110` | FECHAR (superseded) | ausente | **FECHAR (reconfirmado)** |
| 2 | `claude/fix-sync-log-ci-261019-1730` | FECHAR (regressão) | ausente | **FECHAR (reconfirmado)** |
| 3 | `claude/fix-rollback-261019-1637` | FECHAR (superseded) | ausente | **FECHAR (reconfirmado)** |
| 4 | `claude/fix-gitleaks-gate-261019-1800` | FECHAR (regressão) | ausente | **FECHAR (reconfirmado)** |
| 5 | `claude/chore-migrations-sync-log-261019-1600` | FECHAR (superseded) | ausente | **FECHAR (reconfirmado)** |
| 6 | `claude/fix-audit-acl-regrole-261024-1635` | FECHAR (superseded) | ausente | **FECHAR (reconfirmado)** |
| 7 | `claude/security-brechas-e30-e40-e18-2026-10-22` | JÁ MERGEADA (PR #2416) | ausente; PR #2416 `state=MERGED` reconfirmado hoje via `github_graphql` | **JÁ MERGEADA (reconfirmado)** |
| 8 | `claude/gifted-dijkstra-uojt52` | FECHAR (G-cat orphan) | ausente | **FECHAR (reconfirmado)** |
| 9 | `devin/probe-e184-legacy-refs` | FECHAR (G-cat probe) | ausente; PR #2891 `state=MERGED` reconfirmado hoje via `github_graphql` | **FECHAR (reconfirmado)** |

Dossiês de hoje (reconfirmação, 1 por branch): `analise-branches/dossies/<slug>-261210.md`. Dossiês originais com
o diff linha-a-linha de 11/01 continuam em `analise-branches/dossies/<slug>.md` (histórico, não refeito — regra
"já não existe no remoto, sem perda").

Nenhuma das 9 precisou de re-leitura de diff porque:
- 7/9 eram FECHAR por regressão ou conteúdo já superado/absorvido por `main` — e `main` só evoluiu desde 11/01,
  então o diff só pode ter ficado mais defasado, nunca mais útil.
- 2/9 (`security-brechas-e30-e40-e18`, `devin/probe-e184-legacy-refs`) já eram PRs mergeadas (#2416, #2891);
  reconfirmado hoje via GraphQL que seguem `MERGED` sem reabertura.

## 3. As 44 branches A/B/F — confirmação de hoje (1 linha de prova cada)

Prova original (cherry-count + diff 3-dot) está em `analise-branches/confirmacao_ABF.md` (sessão 2026-11-01).
Hoje a prova é: **existe ou não existe no remoto agora.**

### Categoria A (2)
| Branch | Prova de hoje |
|---|---|
| `e15-receipt-20261022194200-39922326892` | `git ls-remote` → ausente; descartável confirmado (cherry=0 em 11/01, conteúdo já em main) |
| `jules-11745886140891876680-0b67004e` | `git ls-remote` → ausente; descartável confirmado (cherry=0 em 11/01) |

### Categoria B (3)
| Branch | Prova de hoje |
|---|---|
| `claude/fix-husky-dialog-snapshots-261023` | `git ls-remote` → ausente; descartável confirmado (snapshots já em main) |
| `fix/npm-peer-deps` | `git ls-remote` → ausente; descartável confirmado (peer deps já em main) |
| `gh-pages` | `git ls-remote` → **existe** (`2c27030e03...`). **Não é descartável nem perda**: é a branch de deploy automático do GitHub Pages (3073 commits, autor `github-actions[bot]`, `NO_MERGE_BASE` com `main`), sem código de aplicação a resgatar. Categoria B no inventário original já significava isso, não "para apagar". |

### Categoria F (39)
Todas as 39 confirmadas `git ls-remote origin refs/heads/<branch>` → **ausente** hoje. Lista completa e prova
individual (motivo do descarte) herdada de `analise-branches/confirmacao_ABF.md`:

`adm01-debug-patch-1`, `adm01-debug-patch-1-1` a `-1-12`, `adm01-debug-patch-2`, `-3`, `-4`,
`claude/batch-e14-e19-e22-e23-e26-e87-261019-1800`, `claude/ci-e19-e22-e23-batch2-261019-1930`,
`claude/feat-e33-e58-credentials-docs-261019-2000`, `claude/fix-shellcheck-261019-1820`,
`claude/happy-faraday-0vgza3`, `claude/quirky-keller-owezvt`, `claude_05/friendly-keller-3mgkhz`,
`claude_05/youthful-goodall-kihjbv`, `copilot/corrigir-peer-dependencies-eslint`,
`dependabot/npm_and_yarn/eslint/js-10.0.1`, `dependabot/npm_and_yarn/fast-uri-3.1.9`,
`dependabot/npm_and_yarn/zod-4.6.6`, 11× `e15-receipt-2026101*` (receipts auto-gerados, SYNC_LOG já superado por
`main`).

**Resumo da categoria F:** 39/39 ausentes do remoto hoje = 0 pendência.

## 4. Merges feitos nesta sessão

Nenhum. Todas as 53 branches do escopo já estavam FECHAR/JÁ MERGEADA antes desta sessão; não havia nenhuma
`MERGEAR`/`MERGEAR APÓS AJUSTES` em aberto para executar.

## 5. AGUARDANDO APROVAÇÃO (migration/policy/grant/function/edge pendente de decisão do dono)

Nenhuma. Nenhuma das 53 branches do escopo tinha PR aberta ou trabalho pendente que tocasse banco de produção
ou edge function — todas já resolvidas (FECHAR por regressão/superseded, ou JÁ MERGEADA) antes de 2026-12-10.

## 6. DRIFT (migration já em produção, só versionar)

Nenhuma nova. As migrations das branches `fix-rollback-261019-1637` e `fix-audit-acl-regrole-261024-1635` já
tinham sido confirmadas no ledger de produção em 11/01 (`list_migrations`, 2575 entradas) e as próprias branches
já estavam fechadas antes de hoje — sem ação pendente.

## 7. Prova de que a produção não mudou

Esta sessão não chamou nenhum tool de escrita em Supabase nem em GitHub (exceto leitura: `git ls-remote`,
`github_graphql` de consulta). Nenhum `apply_migration`, `deploy_edge_function`, merge, push em `main`, criação
ou deleção de branch/PR foi executado. `list_migrations`/`list_edge_functions` de produção não foram chamados
porque nenhuma ação que os alteraria ocorreu — não há "antes/depois" a comparar; produção permanece no estado em
que estava ao início da sessão.

## 8. NÃO VERIFICADO

- As **379 pontas do PC do dono** (citadas no handoff de 16/11 como `salvo/261116-pc-tips`) continuam sem
  análise — fora do escopo desta tarefa (9 TOP + 44 A/B/F).
- Os refs `salvo/*` citados no handoff de 16/11 não aparecem mais em `refs/heads/salvo/*` hoje
  (`git ls-remote origin 'refs/heads/salvo/*'` vazio). Aparecem sob outros namespaces
  (`refs/arquivo/bundles/.../archives/salvo/pr3517`, `refs/autosave/branches/salvo-local/orfaos-*`) — não
  investigado a fundo; não impacta o veredito de nenhuma das 53 branches deste relatório, pois nenhuma precisou
  de restauração.
- O volume de **295 PRs abertas** hoje no repositório é trabalho corrente de outras sessões/agentes (todas
  datadas de 12/09–12/10, nomes `claude/fix-pr*-261209-1900` etc.), não branches do `inventario/top30.txt` nem
  do `confirmacao_ABF.md` — fora do escopo pedido e não auditado aqui.

## 9. Entregáveis desta sessão

- `analise-branches/progresso-261210.json`
- `analise-branches/dossies/fix-contract-mag-reader-261019-2110-261210.md`
- `analise-branches/dossies/fix-sync-log-ci-261019-1730-261210.md`
- `analise-branches/dossies/fix-rollback-261019-1637-261210.md`
- `analise-branches/dossies/fix-gitleaks-gate-261019-1800-261210.md`
- `analise-branches/dossies/chore-migrations-sync-log-261019-1600-261210.md`
- `analise-branches/dossies/fix-audit-acl-regrole-261024-1635-261210.md`
- `analise-branches/dossies/security-brechas-e30-e40-e18-2026-10-22-261210.md`
- `analise-branches/dossies/gifted-dijkstra-uojt52-261210.md`
- `analise-branches/dossies/devin-probe-e184-legacy-refs-261210.md`
- `analise-branches/RELATORIO_BRANCHES-261210.md` (este arquivo)

Nenhum worktree extra foi criado por esta sessão (toda a verificação foi `git ls-remote`/`github_graphql`, sem
necessidade de checkout local de branch).

---

## Próximos passos

1. Nada pendente no escopo das 9 TOP + 44 A/B/F — todas confirmadas FECHAR/JÁ MERGEADA ou, no caso de
   `gh-pages`, confirmada como infraestrutura viva fora de escopo.
2. Se quiser auditar o backlog real de hoje, o volume relevante são as **295 PRs abertas** (fora deste
   inventário) — posso rodar um `/merge-prs` ou uma triagem separada, por impacto, quando autorizar.
3. As 379 pontas do PC do dono (`salvo/261116-pc-tips`) continuam sem leitura nenhuma — se houver trabalho ali
   que valha resgatar, é a maior lacuna restante da arqueologia de branches; decisão sobre priorizar isso fica
   com o dono.
