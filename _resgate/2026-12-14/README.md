# Resgate de trabalho de agente — 14/12/2026

Arquivos encontrados em `~/projetos/_tmp/copilot` (pasta descartável) que **não existem em
nenhuma branch deste repositório**: procurado por nome de arquivo nas 50 refs `origin/*` e por
símbolo (`buildSecurityLevels`, `MIN_DETECTIONS`, `REPEAT_FAILURE_THRESHOLD`, `PublicRateLimit`,
`TABLES_TO_EXPLAIN`, `classifyArchive`, `CLAIM_STATUS`, `CotacaoMultiCanal`) em todas elas —
zero ocorrências. São trabalho parcial de agente, nunca commitado.

Esta pasta **não está integrada e não é buildada**. É quarentena de conteúdo: preserva byte a byte
o que só existia no disco (e que a limpeza de `_tmp` apagaria). Não importe nada daqui sem antes
decidir destino, dependências e teste.

## Código

| Arquivo | Destino previsto pelos imports | Feature |
| --- | --- | --- |
| `useSecurityLevels.ts` / `useSecurityLevels2.ts` | `src/hooks/infrastructure/useSecurityLevels.ts` | SLO 4 — cobertura de detecção→mitigação lendo `bot_detection_log` (30 dias, mínimo de detecções) |
| `useSecurityLevels.test.ts` | `src/hooks/infrastructure/useSecurityLevels.test.ts` | testes puros de `buildSecurityLevels` |
| `SecurityLevelsCard.tsx` / `SecurityLevelsCard2.tsx` | `src/components/infrastructure/SecurityLevelsCard.tsx` | card de status (bom / atenção / indefinido) com `Card`/`Badge`/`Skeleton` |
| `rlguard.ts` | `supabase/functions/_shared/rate-limit-guard.ts` | PLC-38 — rate limit transacional via RPC `check_rate_limit`, falha aberta, porque `RateLimiter` em memória não vale entre instâncias |

## Correção de proveniência (verificado em 14/12/2026)

A tabela abaixo substitui a atribuição original, que supunha que **todos** os arquivos eram trabalho
deste repositório. A comparação byte a byte com a `main` de cada projeto de origem mostra que só
quatro pertencem ao `Promo_Gifts_V4`; os demais são cópias de trabalho **já entregue** em outros
repositórios. Nenhum deles é trabalho perdido.

| Arquivo | Repositório de origem | Estado na `main` de origem | Evidência |
| --- | --- | --- | --- |
| `rlguard.ts` | `Promo_Gifts_V4` | **entregue** | PR #5423 |
| `useSecurityLevels.ts` / `useSecurityLevels2.ts` | `Promo_Gifts_V4` | **entregue** (variante `useSecurityLevels.ts`) | PR #5426, PR #5430 |
| `useSecurityLevels.test.ts` | `Promo_Gifts_V4` | **entregue** | PR #5426 |
| `SecurityLevelsCard.tsx` / `SecurityLevelsCard2.tsx` | `Promo_Gifts_V4` | **entregue** (variante `SecurityLevelsCard.tsx`) | PR #5426 |
| `novabusca.test.tsx` | `Loggi_Flow_V2` → `src/pages/CotacaoMultiCanal.novaBusca.test.tsx` | **entregue, conteúdo idêntico** | commit `40cd15631` (PR #1089) |
| `obs11.test.tsx` | `Loggi_Flow_V2` → `src/components/common/WidgetErrorBoundary.test.tsx` | **entregue, conteúdo idêntico** | commit `9114d2cba` (PR #1085) |
| `obs14.test.tsx` | `Loggi_Flow_V2` → `src/components/admin/TelemetriaCabecalho.test.tsx` | **entregue, versão mais nova no repo** | commit `4b8e51555` (PR #1088) |
| `header-help-center.test.tsx` | `Sentinela_V2` → `src/test/header-help-center.test.tsx` | **entregue, versão mais nova no repo** | `git ls-tree origin/main` |
| `db-perf.lib.ts` | `Brindes_Sicoob_V2` → `scripts/db-performance-audit.lib.mjs` | **entregue, versão mais nova no repo** | `git ls-tree origin/main` |
| `drtest.ts` | `Brindes_Sicoob_V2` → testes de `scripts/db/dr-claims.lib.mjs` | **entregue, versão mais nova no repo** | `git ls-tree origin/main` |

Como a comparação foi feita:

```
diff <(git -C ~/projetos/<repo> show origin/main:<caminho>) <arquivo desta pasta>
```

`IDENTICOS` = o arquivo da quarentena é byte a byte o que já está na `main`; `versão mais nova` = o
arquivo da quarentena é um estado intermediário do mesmo trabalho, evoluído depois na `main` do repo
de origem.

**Consequência:** os seis arquivos dos outros repositórios podem ser tratados como cópia de
segurança histórica. Nada em `Loggi_Flow_V2`, `Sentinela_V2` ou `Brindes_Sicoob_V2` depende desta
pasta — não abra trabalho neles citando este `_resgate`.

## Documentos de engenharia

| Arquivo | Conteúdo |
| --- | --- |
| `regras-dominio.md` | regras de domínio com `arquivo:linha` (guards, papéis, permissões granulares, RLS) |
| `sec.md` | auditoria das 125 refs `origin-arquivo/vigia/*` por conteúdo |
| `sec9.md` / `sec14.md` | seções 9 e 14 da auditoria de segurança |

## Como foi verificado que não existe no repo

```
git grep -l <símbolo> $(git for-each-ref --format='%(refname:short)' refs/remotes/origin)
git ls-tree -r --name-only origin/<branch> | grep -i <nome>
```
