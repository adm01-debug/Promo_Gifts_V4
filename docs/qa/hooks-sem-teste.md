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

## Sem teste direto

| Arquivo | Risco |
| --- | --- |
| `discountApprovalResponder.ts` | Fluxo financeiro de aprovacao de desconto; hoje so coberto de forma indireta por `discountApprovalFlow.test.ts`. Candidato a teste proprio com client mockado. |
| `quoteTemplateItemGuard.ts` | Guard de item de template; sem teste direto. |
| `restoredDraftBase.ts` | Base do rascunho restaurado; sem teste direto. |
| `useQuoteBuilderState.helpers.ts` | Conversao de item/produto (inclui `min_quantity`) usada pelo builder; exercitada indiretamente pelos testes do `useQuoteBuilderState`. |
| `useQuoteBuilderState.validity.ts` | Sincronizacao de validade com presets (funcao pura); sem teste direto. |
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
