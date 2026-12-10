# Triagem final do código morto — 2026-12-09

Medição, não suposição. Cada linha traz a evidência que a sustenta, no estado da
`main` em `fd709d8f53`. Complementa `2026-11-18-inventario-trabalho-nao-ligado.md`.

## 1. Como a lista foi produzida

O inventário anterior classificava por **nome do arquivo**, o que gera falso
positivo para quem é carregado por `import()` dinâmico (`lazyWithRetry(...)` em
`src/routes/lazy-pages.ts`, `App.tsx`, `AdminCadastrosPage.tsx`). A varredura nova
conta **símbolos exportados**: monta o corpus de `src/` sem testes, conta cada
identificador e só declara morto o arquivo cujos símbolos exportados aparecem no
máximo uma vez **e** cujo nome de arquivo aparece no máximo uma vez.

Resultado: **24 arquivos**, contra 118 do método por nome. Os falsos positivos
conhecidos caíram: `RateLimitDashboardPage` (`src/routes/lazy-pages.ts:229`),
`EngravingRegistrationPage` (`AdminCadastrosPage.tsx:34`), `UnauthorizedPage`
(`lazy-pages.ts:16`), `GlobalOfflineAlert` (`App.tsx:35-39`), `SystemStatusPage`
(`admin-routes.tsx:54,150` e `lazy-pages.ts:227`), `LiveSurfacesSection`
(montado em `AdminTelemetriaPage.tsx:239-241` via `lazy`),
`SimilarKitsWidget` (na PR #4706) e `ProductIntelligence` (na PR #4707).

## 2. Veredicto dos 24

| Arquivo | Linhas | Veredicto | Evidência |
| --- | --- | --- | --- |
| `src/components/search/voice/VoiceOverlaySections.tsx` | 201 | **Duplicata inferior** | O overlay vivo já tem sugestões + entrada de texto + rodapé em `VoiceSuggestionsPanel.tsx` (173 l), montado em `VoiceSearchOverlay.tsx:350` |
| `src/components/mockup/TemplatePreview.tsx` | 197 | **Duplicata sem consumidor** | Nenhuma tabela/fluxo de templates de mockup em uso (`mockup_templates` só aparece em `src/integrations/supabase/types.ts`) |
| `src/components/common/StatusTimeline.tsx` | 267 | **Duplicata** | `QuoteViewPage` usa `QuoteStatusTimeline` (`src/components/quotes/QuoteStatusTimeline.tsx`) |
| `src/components/common/GlassElements.tsx` | 183 | **Utilitário de estilo** | Sem consumidor; o visual equivalente é feito por classes em `src/index.css` |
| `src/components/products/ProductHoverPreview.tsx` | 145 | **Não encaixa sem refazer card** | `ProductCard.tsx` (1127 l) já tem hover próprio (`:592`); montar exigiria mexer no card central do catálogo |
| `src/components/products/ProductSectionNav.tsx` | 118 | **Não encaixa sem seções** | `ProductDetail.tsx` não tem `id` de seção nem navegação; montar a nav exigiria renomear/seccionar a página inteira |
| `src/components/kit-builder/KitTemplates.tsx` | 112 | **Mock estático** | A biblioteca usa `kit_templates` do banco; os "templates" aqui são nomes fixos sem produto real |
| `src/lib/supabase/rls-validator.ts` | 149 | **Infra não usada** | Nenhum script/edge consome; o gate equivalente é `scripts/check-sensitive-tables-rls.mjs` |
| `src/lib/supabase/rest-client.ts` | 125 | **Infra não usada** | Tráfego passa por `src/lib/db/postgrest.ts` e `supabase-direct.ts` |
| `src/services/orderService.ts` | 100 | **AUSENTE de propósito** | Só o teste `src/services/__tests__/orderService.test.ts` importa; pedidos vivem no CRM externo (FT-028) |
| `src/components/layout/PageHeader.tsx` | 58 | **Não encaixa** | Padrão de cabeçalho das páginas é inline; trocar exigiria refazer o layout de todas |
| `src/components/admin/telemetry/OptimizationMetricsCards.tsx` | 98 | **Coberto pela página** | `AdminTelemetriaPage` mede os mesmos números em `AppHealthDashboard`/`DegradedBlocksCard` |
| `src/lib/export-collection-pdf.ts` + `src/utils/productPdfExport.ts` | 105 + 300 | **Fluxo incompleto** | Sem botão de exportação em lote no catálogo; ver §3 |
| `src/lib/auth/safeMfaCall.ts`, `apply-seller-scope.ts`, `token-audit.ts` | 77/52/43 | **Infra não usada** | Nenhum chamador em `src/`; o MFA e o escopo são aplicados nos hooks de auth vivos |
| `src/lib/console-filter.ts`, `src/lib/navigation/filter-dev-only-items.ts`, `src/lib/design-policy.ts`, `src/lib/system/dev-infra-messages.ts`, `src/deploy-version.ts` | 70/47/20/12/6 | **Infra de dev** | Nenhum consumidor; não é funcionalidade de negócio |
| `src/components/common/BulkActionsBar.tsx` | 71 | **Duplicata** | A tabela de estoque já tem barra de ações por variação (PR #4702) |
| `src/services/quoteItemsReorder.ts` | 62 | **Não encaixa** | Reordenar itens do orçamento exigiria UI de drag no construtor (834 l de baseline, sem espaço) |
| `src/utils/security-audit.ts` | 23 | **Infra não usada** | Gate equivalente em `scripts/` |
| Demais (`RecentlyViewedBar`, `QuickViewGallery`, `ViewAllGallery`, `ExpertChatButton`, `QuoteBuilderNavigation`, `DevOnlyBridgeOverlay`, `ConnectionErrorDetailsDialog`, `ErrorDetailsDialog`, `CategorySelect`) | — | **Já adjudicados** | Ver `2026-11-18-inventario-trabalho-nao-ligado.md` e `2026-11-18-correcao-do-inventario.md` |

Nenhum dos 24 esconde funcionalidade pronta: são duplicatas, mocks estáticos,
infra sem chamador ou peças que exigiriam refazer telas centrais.

## 3. Fluxos que parecem órfãos mas estão ligados — não remover

Dois pares de arquivos entraram na lista por nome e **são usados**; conferido no
código, não no nome:

| Arquivo | Consumidor real |
| --- | --- |
| `src/lib/export-collection-pdf.ts` (105 l) | `useCatalogSelection.ts:258` (import dinâmico) dentro de `handleBulkPDF` (`:92`), ligado à UI por `CatalogBulkModals.tsx:36` → `BulkActionBar.tsx:169-173` |
| `src/utils/productPdfExport.ts` (300 l) | `AdminProductFormPage.tsx:611-613` (import dinâmico) |
| `src/lib/navigation/filter-dev-only-items.ts` (47 l) | módulo de navegação; não é código de produto |
| `src/lib/supabase/rls-validator.ts` (149 l) | gate equivalente em `scripts/check-sensitive-tables-rls.mjs` — a lib não roda em runtime |

Conclusão: **nenhum fluxo incompleto novo sobrou nesta varredura**. A varredura
por nome de arquivo (método antigo) é o que produzia a impressão de órfão; o
`import()` dinâmico é a causa em todos os casos acima.

## 4. Itens do backlog que já estão FEITOS (não refazer)

O `docs/estado/backlog/funcionalidades.md` está desatualizado nestes pontos —
verificado no código, não no documento:

| Item | Marcado como | Estado real | Evidência |
| --- | --- | --- | --- |
| FT-080 arredondamento monetário | AUSENTE | **FEITO** | `price-calculator.ts:79,91,101` arredonda cada linha por `lineCents`/`fromCents` (`src/lib/money.ts:19` `toCents`) |
| FT-088 encaixe/peso no servidor | AUSENTE | **FEITO** | `src/hooks/kit-builder/useKitFitsValidation.ts:42` chama `fn_check_item_fits` (migration `20261108030200_ft088_fn_check_item_fits.sql`) |
| FT-064 sugestões rápidas na busca | AUSENTE | **FEITO** | `useGlobalSearch.ts:276` `useQuickSuggestions()`, renderizado em `SmartSearchInput.tsx:339` |
| FT-118 conflito 40001 sem UI | AUSENTE | **FEITO** | `useKitAutoSave.ts:230` detecta `code === '40001'` |
| FT-119 recuperar após interrupção | AUSENTE | **FEITO** | `useKitAutoSave.ts:419` (`beforeunload`) + `KitBuilderPage.tsx:72` (restauração) |
| FT-110 filtro/rótulo "Publicado" | AUSENTE | **FEITO** | Rótulo corrigido: `src/lib/kit-builder/persistence.ts` `getKitStatusBadge` devolve "Pronto" para `ready` e "Publicado" só para `published`/`shared`, travado por `persistence.ts` __tests__ `status-classification.test.ts` (decisão D7). Filtro "Publicados" não deve ser criado: D7 registra que o app nunca grava `published`/`shared` (21 `draft` + 1 `ready` em produção), então o botão nasceria sempre vazio |
| BI marca mock como real (`useClientBI.ts:124`) | achado P1 | **FEITO** | `useClientBI.ts:120` devolve `topCategories: []` no caminho real |

## 5. Fila única que travava todo o repositório

O gate `Gate 1.13.3 — Migration receipts (E055)` reprovava **todas** as PRs
abertas porque `20261205180000` foi aplicada sem recibo. A PR automática #4712
(`e15-receipt-...`) trazia o recibo, mas ficou em `action_required` (run criada
por `app/github-actions` exige aprovação manual). Aprovadas as runs
`48229466903` e `48229466907`, o gate ficou verde e a #4712 foi mergeada em
2026-12-09T05:22:18Z. Sem isso, nenhuma das 15 PRs desta sessão conseguiria
mergear.

## 6. Auditoria de 2026-11-28 e 2026-12-05: o que o código já resolveu

A auditoria `docs/auditoria-planejado-nao-implementado-2026-11-28/` e a
revalidação de 2026-12-05 apontam órfãos e telas "implementadas errado" que o
`main` de hoje já resolveu. Conferido nesta triagem, com evidência de código —
não repetir o trabalho:

| Item da auditoria | Veredicto hoje | Evidência |
| --- | --- | --- |
| `DiscountApprovalQueue.tsx` (350 l.) órfão, "fila de aprovação sem tela" | **Superado — fluxo vivo** | Lista e métricas ficam em `DiscountManagementPanel.tsx:616,629` (aba `/admin/usuarios?tab=discounts`); detalhe/aprovação em `DiscountRequestDetailPage.tsx` (rota `/admin/aprovacoes-desconto/:id` em `admin-routes.tsx:95`). O componente antigo virou duplicata |
| `SellerDiscountLimitsPanel.tsx` órfão | **Superado — tela viva** | `src/pages/admin/SellerDiscountLimitsAdminPage.tsx` (`/admin/limites-desconto`, `admin-routes.tsx:76`) cobre limite por vendedor + impacto das solicitações |
| `ProductPersonalizationManager.tsx` órfão | **Ligado** | `src/pages/tools/EngravingRegistrationPage.tsx:8,68` usa `@/components/admin/personalization-manager`; a cópia da raiz `src/components/admin/ProductPersonalizationManager.tsx` é duplicata do refactor |
| "Tela de técnicas salva em `tecnica_gravacao` e lista de outra tabela" (P1) | **Sem efeito — cluster morto** | `src/hooks/tecnicas/useTecnicasList.ts` e `useTecnicaMutations.ts` só são exportados pelo barrel `src/hooks/tecnicas/index.ts`, que não tem importador em `src`. A tela viva é `personalization-manager`, que usa `personalization_techniques` nas duas pontas |
| `QuoteTemplatePicker` (legado) pendente | **Superado** | `QuoteTemplateSelector.tsx` (resgate do legado) está montado em `QuoteBuilderPage.tsx:714` via slot `usarTemplate` de `QuoteBuilderNotesCard`; aplicação em `src/lib/quotes/applyTemplateToQuote.ts` |
| FT-108 rótulo "Custo adicional por unidade" | **FEITO** | `PersonalizationConfig.tsx:1110-1126` mostra "+ R$ X / unidade" e separa `Setup` (`:697-702`) |
