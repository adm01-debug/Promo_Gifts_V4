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
| `db-perf.lib.ts` | `scripts/db/db-performance-audit.lib.ts` | PLA-T012 — regras do gate `db-performance-audit.mjs`; `inspect_query_plan` devolve erro como texto e o gate ficava verde com EXPLAIN quebrado |
| `drtest.ts` | teste de `scripts/db/dr-claims.lib.mjs` | QA-66 — alegações de DR contra evidência do banco (`archive_mode`, replicação, versionamento) |
| `novabusca.test.tsx` | junto de `CotacaoMultiCanal` | auditoria 2026-12-14: `handleSearch` fazia `setCarriers([])` sem aviso; teste fixa confirmação na segunda busca e preservação das cotações ao cancelar |
| `header-help-center.test.tsx` | `src/components/Header.test.tsx` | navegação do help center no header |
| `obs11.test.tsx` / `obs14.test.tsx` | junto dos componentes correspondentes | observabilidade dos itens 11 e 14 da auditoria |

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
