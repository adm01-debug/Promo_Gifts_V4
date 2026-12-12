# RELATORIO_PRS_ONDA1A.md — Triagem da onda 1a (99 PRs: #4424–#4615)

**Sessão:** worktree `agent-a932bf6ca2bdd54b6`
**Data:** 2026-12-10
**Main SHA no início/fim da sessão:** `6e69ee397` (sem alteração — nenhum merge executado nesta onda)
**Lista completa:** ver `analise-prs/progresso-onda1a.json` (99 entradas, uma por PR).

## Contexto importante para as próximas ondas/sessões

- Há 295 PRs abertas no total, 3 ondas paralelas. Esta onda cobriu os 99 números listados na tarefa.
- `main` já avançou **muito** além da faixa numérica desta onda: o log recente de `main` mostra PRs mergeadas até **#4860/#4858/#4857**, enquanto esta onda cobre PRs criadas entre #4424 e #4615 (criadas 2026-12-05 a 2026-12-07). Ou seja, **várias PRs desta lista competem com funcionalidades que outras sessões já entregaram por um número de PR diferente**. Confirmei pelo menos 1 duplicata certa e 1 provável (ver abaixo) só com uma amostra pequena — recomendo que a próxima onda cruze cada candidato a merge com o log de `main` antes de agir, não só com o próprio número da PR.
- **Nenhuma das 99 PRs estava com `mergeable_state=clean`** no momento da triagem (cache coletado ~11:42 do dia: 45 `behind`, 51 `dirty`/`CONFLICTING`, 1 `blocked`, 2 `unknown`). Isso bate com uma releitura ao vivo de amostra (ex. #4487: `mergeable_state=behind`, Gate 1 e Gate E40 em `failure` no SHA de 3 dias atrás).
- Pelo menos parte das PRs (ex. #4487) tem **`auto_merge` habilitado pelo próprio dono** (squash) — é o próprio GitHub que vai mergear automaticamente assim que (a) a branch estiver atualizada com `main` e (b) os checks passarem. Isso **não dispensa** a regra de "branch alheia é somente leitura": eu não posso chamar `update_pr_branch` nela; a correção correta continua sendo o fluxo de supersede (branch nova a partir da branch da PR, rebase em `main`, PR nova "supersede #n").

## Método usado nesta onda

1. Coletado metadado (título, autor, arquivos tocados, draft, mergeable_state) de todas as 99 PRs via GraphQL em lotes.
2. Classificação automática por regra de exclusão (AGENTS.md + instruções da tarefa): qualquer PR tocando `supabase/migrations/**` (ou `migrations-snapshot/`) ou `.github/**`, release-please, ou Dependabot que toque `.github/workflows` → **AGUARDANDO HUMANO**, sem exceção.
3. Para o restante ("candidatos"), verificação cruzada com o log recente de `main` (52 commits desde 2026-12-06) por tema, com confirmação por `git show --stat`/diff em 3 casos de maior suspeita de duplicidade.
4. Leitura de diff completo (`github_get_pr_diff`) em 1 caso para separar "já implementada" de "incremento real" (#4561).
5. Sem execução de merge, rebase ou push em nenhuma branch nesta onda — nenhuma regra de "somente leitura" foi violada.

## Resultado por veredito

| Veredito | Qtde | 
|---|---|
| AGUARDANDO_HUMANO | 48 |
| NAO_PROCESSADO | 50 |
| JA_IMPLEMENTADA | 1 |
| **Total** | **99** |

### JÁ IMPLEMENTADA (1)

- **#4595** — duplicada por `main` commit `25cde3914` / PR **#4852** (mesmos 2 itens de menu Admin). Evidência em `analise-prs/dossies/pr-4595.md`.

### AGUARDANDO HUMANO (48) — motivo resumido

- **1 release-please**: #4424.
- **3 Dependabot**: #4590, #4591 (grupos agregados, checar changelog), #4592 (bump de `actions/setup-node` em 43 arquivos `.github/workflows/*`).
- **43 tocam `supabase/migrations/**` (DDL de produção)**: #4480, #4484, #4490, #4491, #4497, #4499, #4501, #4505, #4513, #4514, #4515, #4516, #4517, #4524, #4525, #4526, #4531, #4532, #4533, #4534, #4535, #4538, #4541, #4543, #4544, #4545, #4546, #4552, #4555, #4556, #4558, #4560, #4562, #4563, #4567, #4568, #4569, #4570, #4571, #4573, #4594, #4603 (42) + #4565 que toca `.github/workflows/*` (CI).
- **1 provável duplicata que precisa de decisão humana** (não é exclusão de regra 8, é risco de duplicidade/conflito de guarda): #4596 — ver `analise-prs/dossies/pr-4596.md`.

Lista completa com evidência (arquivo de migration/workflow específico) para cada uma das 48: ver `analise-prs/progresso-onda1a.json`.

**Achados notáveis dentro do lote de migrations** (apenas reporte, nenhuma ação):
- #4526 e #4534 reusam a migration `20261205190000_modelo_gravacao_por_categoria_canetas_metal.sql`, que **já está em `main`** via commit `cf42add40` / PR **#4469**. Precisa checagem humana de sobreposição antes de aplicar.
- #4569 e #4570 tocam a mesma migration-base `20261130011644_fix_select_self_reference_catalog_policies.sql` — avaliar juntas (possível conflito/ordem).

### NÃO PROCESSADO (50)

Nenhuma delas tem `mergeable_state=clean`; todas precisariam do fluxo de supersede (branch nova + rebase em `main` + PR nova + esperar ~20 checks + squash-merge) para serem mergeadas. Dado o volume (50 PRs × ciclo completo de CI, cada um levando vários minutos) e o tempo desta sessão, **nenhuma foi executada** — ficam para a próxima sessão/onda. Dentro desse grupo, destaco por evidência already coletada:

- **#4561** — analisado a fundo via diff completo: **não é duplicata** de nada em `main` (ver dossiê). É o candidato mais maduro para a próxima sessão mergear primeiro (diff pequeno, 2 arquivos, só lib + teste).
- **#4596** — ver acima, reclassificado como AGUARDANDO_HUMANO por risco de duplicidade com #4636 (main).
- **Candidatos de diff mínimo e risco baixo** (bons para priorizar primeiro na próxima onda): #4548 (1 linha, remove recibo duplicado em log, sem SQL), #4574 (2 arquivos, CSS/touch targets), #4579 (2 arquivos), #4580 (1 arquivo), #4581 (2 arquivos), #4586 (2 arquivos), #4589 (3 arquivos, fix de permissão), #4600 (1 arquivo + testes), #4606 (2 arquivos .md, docs-only).
- **Dependências internas identificadas** (processar na mesma leva): #4519 ↔ #4547 (mesmo arquivo de teste `QuoteValidityBanner.test.tsx`); #4593 ↔ #4601 (mesmo `ProductionLeadTimeCard.tsx`); #4602 ↔ #4603 (#4603 é AGUARDANDO_HUMANO por migration, #4602 é o companheiro de front).

Lista completa com arquivos tocados e motivo de não execução: ver `analise-prs/progresso-onda1a.json`.

## Garantias desta onda (regras invioláveis)

- Nenhuma branch alheia foi tocada: nenhum `update_pr_branch`, nenhum commit, nenhum push, nenhum rebase em branch de PR.
- Nenhuma PR foi mergeada, fechada, comentada ou editada.
- Nenhum check/workflow/teste foi afrouxado (`.github/**` não foi tocado; nenhum `--no-verify`, `skip`, `@ts-ignore`, `eslint-disable` adicionado).
- Nenhum segredo foi lido, exposto ou citado.
- Toda escrita no GitHub nesta onda ocorreu exclusivamente via MCP `GITHUB - MCP - FOREVER`.
- `main` não foi alterado (apenas leitura: `get_repo`, `get_combined_status`, `list_check_runs`, GraphQL, `get_pr_diff`, `git log`/`git show` local no fetch de `origin/main`).

## Próximos passos (para a próxima sessão/onda, nesta mesma lista)

1. Mergear os ~9 candidatos de diff mínimo e risco baixo listados acima via fluxo de supersede (branch nova + PR nova + squash), começando por #4561, #4548, #4579, #4580, #4581, #4586, #4589, #4600, #4606.
2. Levar ao dono a lista de 48 AGUARDANDO_HUMANO (migrations/workflows/Dependabot/duplicidade) para decisão — nenhuma delas deve ser mergeada por agente.
3. Processar os 41 candidatos restantes (telas admin novas, kit-builder, etc.) com o fluxo completo de supersede, verificando primeiro contra o log de `main` (que avança rápido) para evitar re-trabalho em algo já entregue por outra PR.
