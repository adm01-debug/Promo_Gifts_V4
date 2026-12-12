# Triagem onda 3 — 63 PRs do backlog (`NAO_PROCESSADO`), só leitura

Nenhuma branch, push, comentário ou merge foi feito nesta triagem. Objetivo: classificar antes de gastar
tempo resolvendo conflito em PR que já está implementada, fora de escopo, ou que precisa do dono.

Dossiês completos: `analise-prs/dossies-onda3/parte1-triagem.md` (32 PRs) e `parte2-triagem.md` (31 PRs).

## Contagem (63 PRs)

| Veredito | Qtd |
|---|---|
| CANDIDATA_A_MERGE | 39 |
| AGUARDANDO_HUMANO (DDL/migration/edge) | 20 |
| JÁ_IMPLEMENTADA | 3 |
| CONFLITO_REAL (sem tocar banco) | 1 |
| FORA_DE_ESCOPO | 0 |

## JÁ_IMPLEMENTADA — reportar, não fechar (regra do projeto)

- **#4600** — `VariantStockRowActions` já importado e renderizado em `VariantStockTable.tsx` na `main`.
- **#4764** — `FreightDataGapsPanel.tsx` + `useProductDimensionGaps.ts` + wiring em `AdminFreteSettingsPage.tsx`
  já idênticos na `main` (commit `efc9f2a8c`).
- **#4768** — teste do `QuoteValidityBanner` (59 linhas) já existe na `main`.

## CONFLITO_REAL sem tocar banco

- **#4806** — `mergeable_state: CONFLICTING`; toca os mesmos arquivos-hub do item abaixo.

## Risco de conflito em cascata (7 PRs nos mesmos arquivos-hub)

`SidebarReorganized.tsx`, `admin-routes.tsx`, `lazy-pages.ts`, `route-matrix.ts`, `.file-size-baseline.json`,
`audit/supabase-reference-catalog.temporary.json`: #4754, #4756, #4757, #4772, #4806, #4800, #4841.
Mergear mais de uma sem rebase intermediário gera conflito em cascata — processar uma a uma, rebaseando a
próxima a cada merge.

## Pares que precisam de decisão conjunta

- **#4792 + #4830** — migração de equipe Vercel (`.vercel/project.json`) + CORS da edge `image-proxy`. Mesma
  decisão de negócio; ambas tocam infra → AGUARDANDO_HUMANO.
- **#4824 + #4854** — bloqueio de MOQ no frontend (#4824) e trigger de MOQ no banco via migration (#4854).
  Complementares, não conflitam em arquivo. #4854 é AGUARDANDO_HUMANO (migration); #4824 é candidata a merge
  independente.

## Bugs reais confirmados (não implementados ainda, diff pequeno)

- **#4843** — `className` não chega no `<img>`, só na div. Fix de 2 linhas — melhor candidata para ir primeiro.
- **#4790** — duplicar kit não valida preço via RPC server-side.
- **#4799** — 3 telas ainda leem a tabela `suppliers` direto em vez da view pública.

## AGUARDANDO_HUMANO (20 — todas por tocar `supabase/migrations/**` ou edge function)

#4493, #4496, #4753 (+ `mergeable_state: dirty`, precisa rebase além da aprovação), #4758, #4759, #4767,
#4769, #4776, #4779, #4783, #4787, #4789, #4752, #4754, #4756, #4757, #4782, #4792, #4830, #4841, #4854.

(Conteúdo das migrations não foi analisado a fundo — só confirmado que tocam banco/edge, conforme regra do
AGENTS.md de nunca mergear DDL sem decisão do dono.)

## CANDIDATA_A_MERGE (39 — válidas, não implementadas, sem tocar banco/CI; nenhuma foi corrigida/mergeada ainda)

#4474, 4488, 4492, 4520, 4549, 4554, 4564, 4566, 4574, 4575, 4581, 4583, 4585, 4588, 4589, 4598, 4601, 4612,
4750, 4802, 4772, 4778, 4788, 4790, 4799, 4800, 4801, 4808, 4810, 4817, 4824, 4825, 4826, 4827, 4843, 4845,
4849, 4850.

Observação: #4849 e #4850 tocam `scripts/check-*`/`scripts/preflight-*` (gates de CI) — não são
migration/edge, mas são governança sensível; revisar com atenção extra antes de mergear.

## NÃO VERIFICADO em profundidade

#4778, #4824, #4826, #4827, #4845, #4849, #4850 — confirmado que não tocam banco/edge, mas o diff completo
não foi lido linha a linha nesta triagem.

## Bloqueio atual (não relacionado a nenhuma PR individual)

O Gate 1.13 (`check-policies-baseline.mjs`) está vermelho em **toda** PR aberta do repo: 7 tabelas com RLS
policies existem em produção (`doufsxqlfjyuvxuezpln`) sem migration correspondente no repo nem no dump de
schema de 08/12 — `kit_component_print_library`, `product_print_attributes`, `product_data_archive`,
`product_publication_holds`, `supplier_freshness_config`, `supplier_freshness_alert_log`,
`supplier_products_raw_history_archive`. Confirmação e correção dependem de acesso de leitura ao Supabase
(`SUPABASE - GESTÃO DE PRODUTOS`), que está pedindo reautorização do dono.
