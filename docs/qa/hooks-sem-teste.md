# Hooks e helpers de dinheiro do orcamento: cobertura de teste

Levantado em 2026-12-13 comparando cada arquivo de `src/hooks/quotes/*.ts` com os
testes de `src/hooks/quotes/__tests__/` (mesmo nome base). Inventario pedido pelo
item "P1 - linha 18 - docs/qa/hooks-sem-teste.md + testes dos hooks do dinheiro".

## Cobertos

| Arquivo | Testes |
| --- | --- |
| `quoteCacheInvalidation.ts` | `quoteCacheInvalidation.test.ts` |
| `quoteDraftApply.ts` | `quoteDraftApply.test.ts` |
| `quoteHelpers.ts` | `quoteHelpers.validation.test.ts` |
| `quoteMarkup.ts` | `quoteMarkup.test.ts` |
| `stale-price-guard.ts` | `stalePriceGuard.test.ts` (novo, 13/12) |
| `discount-approval-guard.ts` | `discountApprovalGuard.test.ts` (novo, 13/12) |
| `useQuoteBuilderCalcs.ts` | `useQuoteBuilderCalcs.test.tsx` (novo, 13/12) |
| `useAutoSaveQuote.ts` | `useAutoSaveQuote.test.ts` |
| `useDiscountApproval.ts` | `useDiscountApproval.test.ts`, `.transactional.test.tsx` |
| `useSellerDiscountLimits.ts` | `useSellerDiscountLimits.test.ts`, `.guard.test.ts` |
| `useQuoteBuilderState.ts` | `useQuoteBuilderState.moq.test.tsx`, `.draftHandoff.test.tsx`, `useQuoteBuilderState.test.tsx` |
| `useQuoteConcurrencyGuard.ts` | `useQuoteConcurrencyGuard.test.ts` |
| `useQuoteFunnel.ts` | `useQuoteFunnel.test.ts` |
| `useQuoteIssuerCompany.ts` | `useQuoteIssuerCompany.test.ts` |
| `useQuoteItems.ts` | `useQuoteItems.test.ts` (+ `moq-prefill.*`) |
| `useQuoteLifecycle.ts` | `useQuoteLifecycle.test.tsx` |
| `useQuoteTemplates.ts` | `useQuoteTemplates.test.ts` |
| `useQuoteVersions.ts` | `useQuoteVersions.test.ts` |
| `useQuotes.ts` | `useQuotes.test.ts`, `.deleteNoToast.regression.test.tsx` |
| `discountApprovalResponder.ts` | `discountApprovalResponder.test.ts` (7 casos): sem usuario, versao ausente, aprovacao/rejeicao pela RPC, 40001, 23514 e erro desconhecido. |
| `quoteTemplateItemGuard.ts` | `quoteTemplateItemGuard.test.ts` (novo, 13/12): item minimo, campos opcionais tipados, personalizacoes e posicao do item reprovado. |
| `restoredDraftBase.ts` | `restoredDraftBase.test.ts` (novo, 13/12): mescla tela-vence/rascunho-sobrevive, esquecer base e chave `new`. |
| `useQuoteBuilderState.validity.ts` | `useQuoteBuilderStateValidity.test.ts` (novo, 13/12): presets, fora de preset, passado e data invalida. |
| `useQuoteBuilderState.helpers.ts` | `useQuoteBuilderStateHelpers.money.test.ts` (novo, 13/12): preço unitário, mínimo do fornecedor, área em cm² da personalização, pre-fill de carrinho/coleção/URL e restauração de desconto/frete ao abrir orçamento. |

## Sem teste direto

| Arquivo | Risco |
| --- | --- |
| `useQuoteDeliveryHandlers.ts` | Handlers de entrega do builder; exercitados indiretamente. |
| `useFreightPlanOptions.ts` | Opcoes de frete; coberto por `tests/unit/freight-*`. |
| `useQuoteApprovalPublic.ts`, `usePublicQuoteApproval.ts`, `useQuotePublicPortal.ts` | Portal publico do cliente; coberto por e2e/edge, sem teste de unidade. |
| `useQuoteClientLogos.ts`, `useQuoteHistory.ts`, `useQuoteItemCounts.ts`, `useQuoteViewedMap.ts`, `useNextQuoteNumberPreview.ts`, `useProdutoPersonalizacao.ts` | Sem teste direto; sem calculo de dinheiro proprio. |

## Tipos puros

`quoteTypes.ts`, `quoteTemplateTypes.ts` e `index.ts` nao tem logica a testar.

## Como revalidar

```bash
for f in src/hooks/quotes/*.ts; do b=$(basename "$f" .ts); [ "$b" = "index" ] && continue; \
  echo "$b|$(ls src/hooks/quotes/__tests__/ | grep -c "^$b\.")"; done
```
