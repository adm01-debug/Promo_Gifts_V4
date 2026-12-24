# Origem da quarentena — resgate 14/12/2026

Estes 17 arquivos existiam apenas em `~/projetos/_tmp/copilot` (pasta descartável, fora de
qualquer repositório) e não existiam em nenhuma ref de `adm01-debug/Promo_Gifts_V4` —
conferido por nome de arquivo em todas as `origin/*` e por símbolo
(`buildSecurityLevels`, `MIN_DETECTIONS`, `REPEAT_FAILURE_THRESHOLD`, `PublicRateLimit`,
`TABLES_TO_EXPLAIN`, `classifyArchive`, `CLAIM_STATUS`, `CotacaoMultiCanal`) em todas elas.

Foi resgatado em duas etapas, sem perda:

| Ref | O que é |
| --- | --- |
| `refs/arquivo/2026-12-14/sem-pr/copilot/chore-resgate-tmp-agente-261214-1038` | ref de arquivamento (tag-like) no GitHub, criada 14/12/2026 |
| `copilot/chore-resgate-tmp-agente-copia-261214` | branch com estes mesmos bytes, agora na `main` |

> **Atenção à proveniência:** "não existir em nenhuma ref de `Promo_Gifts_V4`" não significa ser
> trabalho deste repositório. A comparação byte a byte com a `main` dos outros projetos mostrou que
> **6 dos 10 arquivos de código pertencem a `Loggi_Flow_V2`, `Sentinela_V2` e `Brindes_Sicoob_V2`** e
> já estão entregues lá. Só `rlguard.ts` e o conjunto `useSecurityLevels`/`SecurityLevelsCard` são
> deste repositório. Ver "Correção de proveniência" no `README.md`.

## Por que quarentena e não `src/`

Cada arquivo aqui é trabalho **parcial**: não tem consumidor no app, alguns têm variantes
concorrentes (`useSecurityLevels.ts` vs `useSecurityLevels2.ts`,
`SecurityLevelsCard.tsx` vs `SecurityLevelsCard2.tsx`) e os testes foram escritos contra
componentes que não estão neste lote. Importar para `src/` sem decidir qual variante é a
boa criaria código morto e teste vermelho — exatamente o que a regra de "nenhum trabalho
perdido, nada pela metade" proíbe.

A quarentena é compilada? **Não.** `tsconfig.app.json` cobre só `src/`; ESLint também.
`npm run typecheck` e `npm run lint:baseline` rodam verdes com a pasta presente (verificado
nesta branch: `tsc --noEmit` sem erro, baseline 0 erros).

## Destino de cada arquivo

Ver a tabela do `README.md` ao lado. Ao integrar qualquer um, mover (não copiar) para o
caminho de destino, resolver qual variante fica e ligar a um consumidor real.
