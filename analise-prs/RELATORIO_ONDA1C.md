# Relatório — Onda 1c (PRs #4750-#4854)

## 0. Achado mais importante: possível force-push em `main`

Confirmado via GitHub REST `compare` API (não é cache nem eventual-consistency):

```
GET /repos/adm01-debug/Promo_Gifts_V4/compare/6e69ee3971a94c34dd32ebb40b980f3f33f3e2bb...00e5788b02148a02d21fd54c5615f279c91f2615
→ status: "behind", ahead_by: 0, behind_by: 8, merge_base_commit: 00e5788b0
```

- HEAD atual de `main`: `6e69ee397` ("chore(security): allowlist... (#4542)", committed
  2026-12-10T11:43:45Z).
- `00e5788b0` ("chore(ci): consolida os 3 fixes de Gate 1 presos em deadlock circular (#4860)",
  committed 2026-12-10T10:48:01-03:00) está **8 commits na frente** de `main` atual, e `main`
  não tem nenhum commit que não esteja também em `00e5788b0` (`ahead_by: 0`).
- Isso só é possível se `main` foi movido (reset/force-push) para um ponto **anterior** a
  `00e5788b0` entre 10:48 e 11:43 (horário de Brasília) do dia 2026-12-10, e a PR #4542 foi
  squash-mergeada em cima desse estado revertido.
- `branch protection` de `main` tem `required_status_checks.enforcement_level: "non_admins"` —
  ou seja, qualquer sessão autenticada como admin (a conta `adm01-debug`, usada por todas as
  sessões de agente via o App/PAT configurado) pode fazer push direto/force, inclusive sobre
  `main`.
- **Consequência prática:** o commit que desbloqueava o deadlock circular do Gate 1 (recibos de
  migration ausentes + drift de baseline de tamanho de arquivo) parece não estar mais em `main`.
  Isso explica por que, mesmo depois de eu ter visto `#4860` mergeado nesta mesma sessão, as PRs
  continuam provavelmente bloqueadas pelo mesmo Gate 1.13.3 (E055) — o problema pode ter voltado.
- **Eu não tomei nenhuma ação sobre `main`** (não revertive, não forcei de volta, não mergeei
  nada que dependesse disso). Isso viola a regra Git #1 do `AGENTS.md` ("nunca force-push em
  main") — recomendo o dono investigar com prioridade máxima quem/o quê fez isso (auditoria de
  eventos do repositório, não disponível para mim via MCP) antes de confiar em qualquer merge
  recente de outras sessões.
- Evidência completa em `analise-prs/baseline/main-onda1c.json`.

## 1. Causa raiz do FAILURE quase universal nas 98 PRs do range

PR #4752 foi usada como piloto (dossiê `dossies/pr-4752.md`). O job "Gate Final - Deploy Ready"
falhava por dois gates:
- `Gate 1.13.3 — Migration receipts (E055)`: migration `20261205140000` aplicada em produção há
  >24h sem recibo em `supabase/MIGRATIONS_SYNC_LOG.md`.
- `Gate E40 - Schema Drift Check / Migrations x Canonical schema`: drift de ledger.

Esse gate roda contra o estado do ledger/schema vivo, **independente do diff da PR** — por isso
bloqueava `Gate Final - Deploy Ready` (required, `strict=true`) em praticamente qualquer PR aberta
contra `main`, não só as que tocam migrations. O commit `00e5788b0` (#4860) resolvia isso — mas
ver seção 0: pode ter sido perdido.

## 2. Classificação das 98 PRs do range

Ver `analise-prs/progresso-onda1c.json` para a lista completa com evidência por PR. Resumo:

| Veredito | Qtde | PRs |
|---|---|---|
| AGUARDANDO_HUMANO | 7 | #4780, #4786, #4829, #4844, #4846, #4847, #4848 |
| JÁ_IMPLEMENTADA_OU_SUPERSEDIDA (NÃO VERIFICADO após achado da seção 0) | 5 | #4798, #4803, #4828, #4836, #4842 |
| AGUARDA_PR_BASE (empilhada, base ≠ main) | 2 | #4775, #4777 |
| MERGEADA | 0 | — |
| NÃO_PROCESSADO | 84 | demais |

Nenhuma PR foi mergeada nesta sessão. Motivo: **todas** as 98 PRs do range têm
`mergeable_state` de `behind` ou `CONFLICTING` contra o `main` atual (nenhuma está realmente
pronta para merge direto sob `strict`), e **nenhuma branch foi criada por esta sessão** — toda
correção exige o fluxo de supersede (regra 2.2: branch nova a partir da branch da PR, rebase,
nova PR). Dado o volume (98 PRs), a instabilidade de `main` (seção 0) e o fato de 3 ondas
paralelas estarem mexendo no mesmo repositório ao mesmo tempo, não foi seguro nem seria
produtivo abrir dezenas de PRs de supersede nesta sessão — qualquer uma correria risco de ficar
obsoleta em minutos pela ação de outra sessão.

### Detalhamento

**AGUARDANDO_HUMANO** (tocam `supabase/migrations/**` ou `.github/workflows/**`, ou são draft
com migration — regra 4 do dono):
- #4780 — toca migration `.sql` real (remoção de segredo do repo — revisar por segurança)
- #4786 — toca migration `.sql` real (quarentena de `20261203190000`)
- #4829 — toca `.github/workflows/db-apply-migration.yml`
- #4844 — toca `.github/workflows/schema-snapshot-export.yml`
- #4847 — draft, toca `.github/workflows/db-data-backup.yml` (workflow novo de backup)
- #4846 — draft, toca migration `.sql` nova (fecha bucket `avatars` público — segurança)
- #4848 — draft, toca migration `.sql` nova (fecha bucket `mockup-assets` público — segurança)

**JÁ_IMPLEMENTADA_OU_SUPERSEDIDA** (propunham a mesma correção do ledger de migrations que
`#4860` consolidou — **mas ver achado da seção 0, pode ter voltado a ser necessário**):
- #4798, #4803, #4828, #4836, #4842

**AGUARDA_PR_BASE** (empilhadas sobre `claude/fix-pacote-f4a-estoque-asia-categorias-261209-1900`,
não sobre `main`):
- #4775, #4777 (ambas com checks verdes — mergeáveis tão logo a PR-base integre `main`)

**NÃO_PROCESSADO** (84 PRs): a maioria mostra `mergeable_state=CONFLICTING` (código realmente
desatualizado/conflitante com `main`, que avançou muito desde a criação em `261209-1900`) ou
`MERGEABLE` com `check_rollup=FAILURE` que pode ser resquício do deadlock da seção 1/0 — exigem
supersede individual (rebase + nova PR + nova rodada de CI) antes de qualquer merge. A mais
barata e segura para processar primeiro é **#4751** (dossiê próprio: 1 arquivo, docs/allowlist,
checks verdes, só falta rebase).

## 3. O que verifiquei e o que não verifiquei

- Verificado com evidência direta (GraphQL/REST do GitHub): título, autor, base/head, arquivos
  tocados, `mergeable_state`, `statusCheckRollup` de todas as 98 PRs do range.
- Verificado com log de CI real: causa-raiz do FAILURE em #4752 (run 48297215732).
- Verificado via `compare` API: estado real de `main` vs. `00e5788b0`.
- NÃO VERIFICADO: se o diff de #4836 é idêntico ao de `00e5788b0`; se `main` está atualmente
  bloqueada pelo mesmo Gate 1.13.3 que motivou #4860 (precisaria disparar CI numa PR nova); causa
  exata do aparente reset de `main` (sem acesso a audit log via MCP).

## 4. Próximos passos (3, por impacto, executáveis)

1. **Confirmar se houve force-push indevido em `main`** e, se sim, decidir se restaura o estado
   que incluía `#4860` (e dependências) — hoje o deadlock do Gate 1 pode estar bloqueando de novo
   toda PR nova/atualizada do repositório, não só as desta onda.
2. **Revisar e decidir as 7 PRs AGUARDANDO_HUMANO** — duas são correções de segurança prontas
   (fechar buckets de storage públicos: #4846, #4848) que só esperam aprovação humana para a
   migration.
3. **Autorizar a continuidade do supersede em lote** das ~84 PRs NÃO_PROCESSADO (prioridade:
   #4751 primeiro, depois as `MERGEABLE` sem conflito) — trabalho mecânico mas extenso, melhor
   dividido entre sessões subsequentes agora que a causa-raiz do CI vermelho está documentada.
