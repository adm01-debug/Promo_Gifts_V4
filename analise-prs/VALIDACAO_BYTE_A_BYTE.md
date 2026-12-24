# Validação byte a byte das PRs abertas — 2026-12-11

`main` no momento da análise: `77ca2ce5f4f9b7d49569ba3c113eaaf09c62f90a`

Método, em duas provas independentes por PR:

1. **Árvore**: `git merge-base main <head>` e `git diff <merge-base> <head>`. Diff vazio = a árvore da branch é idêntica à de um commit que já é ancestral da `main` → nenhum byte exclusivo.
2. **Linhas e arquivos**: toda linha adicionada pela PR (normalizada, ≥12 caracteres úteis) é procurada no conteúdo que a `main` tem hoje nos mesmos arquivos; e todo arquivo que a PR cria é procurado na `main`.

Uma PR só entra na lista abaixo quando as duas provas dão zero: zero linha adicionada ausente e zero arquivo criado ausente.

## PRs cujo trabalho está comprovadamente na `main`

| PR | Branch | head SHA | Prova |
|---|---|---|---|
| #4688 | `claude/feat-lacunas-frete-261209-1340` | `a8e1c8c25b403ada6c9b1164dd5176410f43a4ce` | árvore idêntica ao merge-base (ancestral da `main`); `FreightDataGapsPanel.tsx` e `useProductDimensionGaps.ts` presentes na `main` |
| #4693 | `claude/feat-favoritos-picker-listas-261209-1600` | `5e085e8f66bd28cc42ee5d0966add326adb21d02` | árvore idêntica ao merge-base (ancestral da `main`) |
| #4704 | `claude/feat-validade-preco-produto-261210-0010` | `e9b10cff33e5e921b48a9e544330a232a4aa1f9e` | árvore idêntica ao merge-base (ancestral da `main`) |
| #4705 | `claude/fix-token-redaction-logger-261210-0030` | `c9785e712ba00251ebdeb78c8352b9668d0591c7` | árvore idêntica ao merge-base (ancestral da `main`) |
| #4706 | `claude/feat-kits-semelhantes-builder-261210-0045` | `2d5cc074bcd8de9467b189844c7ae15b0a043ea9` | árvore idêntica ao merge-base (ancestral da `main`) |
| #4707 | `claude/feat-inteligencia-produto-pdp-261210-0100` | `6cee381c844833082968c2b19968e37691c067e6` | árvore idêntica ao merge-base (ancestral da `main`) |
| #4709 | `claude/fix-voz-preco-invalido-261210-0330` | `5918d1b5b3dabcc5b823a51fe6c7a9e990f3a681` | árvore idêntica ao merge-base (ancestral da `main`) |
| #4710 | `claude/feat-c6-comparar-zoom-historico-261210-0500` | `87419f0d4ce6a95c3690b141d2fd938f699dce80` | árvore idêntica ao merge-base (ancestral da `main`) |
| #4751 | `claude/fix-lint0029-print-template-261209-1745` | `7fff78755496454184081b2edfadc601fc58a5d9` | árvore idêntica ao merge-base (ancestral da `main`) |
| #4547 | `claude/fix-filesize-4519-261207-0400` | `65ba987138ced49e732861bd27f9869f0c3d1f48` | a `main` é byte a byte idêntica à head da PR no único arquivo que ela toca |
| #4606 | `claude/chore-doc-cliente-definir-2612081255` | `3311d0ad80d8b714dd706003f9bd02a1dba701e7` | a `main` é byte a byte idêntica à head da PR nos 2 arquivos que ela toca |
| #4548 | `claude/fix-recibo-duplicado-20261205160000-261207-0430` | `076171b5a3f678972609addb3ed9b4013310e855` | só remove a linha `pendente` duplicada da version `20261205160000`; a `main` já tem 1 só ocorrência, e é o recibo E15 aplicado |
| #4594 | `claude/fix-credenciais-metadado-view-261207-0925` | `20b1cc39f6c978904e533d32465cefc63f59c192` | 0 de 101 linhas adicionadas ausentes; 2 arquivos criados, ambos na `main` |
| #4667 | `claude/fix-bronze-gatilho-lote-estoque-261208-1910` | `d8e71b4fbe10b2a7646a91de7f73dbd3c928f7a9` | 0 de 332 linhas adicionadas ausentes; 4 arquivos criados, todos na `main` |
| #4695 | `claude/feat-margem-badge-orcamento-261209-1730` | `d070c88ad401699981adc297a152c60b88426cc4` | 0 de 21 linhas adicionadas ausentes; nenhum arquivo criado |
| #4697 | `claude/feat-modo-foco-cheatsheet-comparador-261209-1830` | `71810e15e4d15f079c840678e6f22abbb46a3a92` | 0 de 13 linhas adicionadas ausentes; nenhum arquivo criado |
| #4701 | `claude/feat-tabs-carrinhos-261209-2255` | `2351a8c3927f9732e5cdf243b0c0c85cec1f5e5d` | 0 de 13 linhas adicionadas ausentes; nenhum arquivo criado |

## PRs que ainda têm trabalho fora da `main`

Das 373 PRs abertas analisadas: **17** estão na lista acima, **9** não têm nenhuma mudança própria por outra razão já coberta ali, e as demais **356** ainda carregam conteúdo que a `main` não tem. Distribuição por quantidade de linhas adicionadas ausentes da `main`:

| Linhas ausentes | PRs |
|---|---|
| 0 (ver tabela acima) | 7 |
| 1 a 3 | 27 |
| 4 a 20 | 37 |
| mais de 20 | 291 |

As de 1 a 3 linhas são, em geral, PRs cujo trabalho foi quase todo absorvido e sobrou uma linha de registro (ledger, log de migrations). As de mais de 20 linhas são trabalho real pendente e estão sendo resgatadas em lotes.

## O que isto autoriza

Só as 17 da primeira tabela podem ter a branch excluída. Nenhuma outra branch ou PR foi excluída.

## Como repetir a verificação

Os dois scripts usados ficaram em `/tmp` (sessão de nuvem, descartável). O método está descrito acima e é reproduzível com `git merge-base`, `git diff` e `git cat-file` — não depende de ferramenta própria.
