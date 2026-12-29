# Os 48 arquivos apagados na #5541 — garimpo e veredito

Tarefa: adm01-debug/Promo_Ecossistema#208.
Ponto de volta: tag `arquivo/2026-12-26/antes-da-pr-5541`.
Merge da #5541: `7c08dab62167f4484206d4f3f619c0786b341a3c`.

Legenda: **C** = fazia algo que hoje nao existe e voltou ao caminho original nesta PR;
**A** = outro arquivo vivo faz tudo o que ele fazia (com o arquivo:linha);
**B** = copia/reexporte de algo que continua no repositorio; **D** = nao deve voltar.

| # | Arquivo | Classe | Evidência / onde deveria estar |
|---|---|---|---|
| 1 | `src/components/BridgeStatusBanner.tsx` | D | Banner de falha da ponte external-db, aposentada em 2026-05-30: o event bus virou no-op (`src/lib/external-db/bridge-status-events.ts:51-58`) e o arquivo registra a remocao dos consumidores em `bridge-status-events.ts:9`. Nao ha o que exibir. |
| 2 | `src/components/admin/products/kit-components/index.ts` | A | Barrel: `ProductKitComponentsSection` continua em `src/components/admin/products/kit-components/ProductKitComponentsSection.tsx`. |
| 3 | `src/components/audit/index.ts` | A | `AuditHistory` continua em `src/components/audit/AuditHistory.tsx`. |
| 4 | `src/components/categories/index.ts` | A | `CategoryTreeNavigation` e `CategorySidebarPanel` continuam em `src/components/categories/`. |
| 5 | `src/components/common/GlassElements.tsx` | D | `GlassCard`/vidro decorativo; o design system vivo tem os cartoes em `src/components/ui/card.tsx`. Nada importa GlassElements. |
| 6 | `src/components/common/LoadingOverlay.tsx` | B | Substituto vivo: `src/components/loading/LoadingOverlay.tsx:25` (o do `common/` nao tinha acessibilidade — `LiveRegion`). |
| 7 | `src/components/common/UrgencyBadge.tsx` | D | Selo de urgencia de e-commerce ("ultimas unidades", "promocao relampago"); o sistema B2B nao usa nenhum. |
| 8 | `src/components/dashboard/index.ts` | A | `DraggableDashboard`, `WidgetPicker`, `useDashboardWidgets` continuam em `src/components/dashboard/DraggableDashboard.tsx`. |
| 9 | `src/components/effects/SuccessCelebration.tsx` | C | Celebracao de sucesso (confete) usada em fluxos de fechamento de pedido; **nao tem consumidor vivo** porque o barrel `effects/index.ts` foi apagado junto. Voltou com `MiniConfetti` (`src/components/effects/MiniConfetti.tsx`), que existia e estava orfao. Liga-lo na confirmacao de pedido/orcamento (passo 3). |
| 10 | `src/components/effects/index.ts` | C | Barrel que exporta `MiniConfetti`, `SuccessCelebration`, `PageTransition`, `StarBackground` — todos vivos. Era a unica porta de entrada deles. |
| 11 | `src/components/filters/index.ts` | A | `SavedFilters`, `useSavedFilters`, `FilterChip`, `ActiveFiltersBar` continuam em `src/components/filters/SavedFilters.tsx` (linhas 25, 47, 168, 377, 384, 413). |
| 12 | `src/components/freight-plan/index.ts` | A | `FreightPlanPanel`, `MixModeSelector`, `FreightMissingActions` continuam em `src/components/freight-plan/` (vivos e usados, ex.: `QuoteProductionLeadTimeSection.tsx:13`). |
| 13 | `src/components/layout/LayoutComponents.tsx` | C | `Container`, `Section`, `Grid`, `Stack`, `Divider`, `Spacer`, `AnimatedContainer`: grade de layout que **nao existe em nenhum outro lugar**. Voltou; sem consumidor (as telas usam Tailwind direto) — item da lista de ligacao. |
| 14 | `src/components/layout/PanelComponents.tsx` | C | `SidePanel` (painel lateral com Esc/foco/overlay) e os demais paineis; alternativa viva e `@/components/ui/sheet` (nao tem a mesma API). Voltou ao caminho original. |
| 15 | `src/components/layout/index.ts` | C | Barrel do layout (reexporta 13, 14 e `SkeletonLoaders`, `TopNavBar`); era o unico import `@/components/layout`. |
| 16 | `src/components/loading/LoadingOverlay.tsx` | C | Overlay com `LiveRegion` e variantes `fullscreen/container/inline`; o barrel `loading/index.ts` reexporta `Spinner`, `LoadingDots`, `ProgressLoader` **que so existem aqui**. Voltou — sem ele o barrel nao compila. |
| 17 | `src/components/loading/index.ts` | C | Barrel de skeletons + loading; era o import publico de `ModernSkeletons` e `SkeletonMonitor` (ambos vivos e usados direto por `MockupHistoryPanel.tsx:46`, `ProductGrid.tsx:10`). |
| 18 | `src/components/mobile/index.ts` | A | `SmartMobileNav` continua em `src/components/mobile/SmartMobileNav.tsx`. |
| 19 | `src/components/onboarding/index.ts` | A | `OnboardingTour` e `RestartTourButton` continuam em `src/components/onboarding/`. |
| 20 | `src/components/personalization/ThemeCustomization.tsx` | C | Controles de tema do simulador (raio da borda, sombra, contraste). Nao ha equivalente vivo; o estado do tema vive em `src/lib/theme-presets.ts`. Voltou; ligar na tela do simulador (passo 2). |
| 21 | `src/components/personalization/index.ts` | A | `TechniqueSLACard` e `TechniqueSelector` continuam em `src/components/personalization/`. |
| 22 | `src/components/pricing/index.ts` | A | `QuantityPriceCalculator` e `ProductPriceSimulator` continuam em `src/components/pricing/`. |
| 23 | `src/components/pricing/simulator/upsell/index.ts` | A | `UpsellPlusPlus` e `upsell-engine` continuam na mesma pasta. |
| 24 | `src/components/products/customization/index.ts` | A | `LocationPanel`, `TechniqueCard`, `ConfigurationPanelV6` continuam em `src/components/products/customization/`. |
| 25 | `src/components/products/index.ts` | A | `KitComposition`, `ShareActions`, `RelatedProducts` continuam em `src/components/products/`. |
| 26 | `src/components/ramo-atividade/index.ts` | A | `RamoAtividadeBadge` etc. continuam em `src/components/ramo-atividade/` (usados por `RamosFilter.tsx:5`). |
| 27 | `src/components/ui/LabeledField.tsx` | C | Campo rotulado com `useId` (corrige aviso de acessibilidade "no label associated"). Nao ha equivalente vivo. Voltou — usar nos formularios novos (passo 3). |
| 28 | `src/components/ui/LoadingButton.tsx` | C | Botao com estado de carregando/sucesso e `IconButton`; nao ha equivalente vivo. Voltou. |
| 29 | `src/components/ui/index.ts` | A | `FocusTrap`, `useFocusTrap`, `AccessibleModal` continuam em `src/components/ui/FocusTrap.tsx`. |
| 30 | `src/hooks/bi/index.ts` | A | Barrel de `@/hooks/bi/*` (todos os hooks continuam na pasta). |
| 31 | `src/hooks/common/__tests__/useOrgData.test.ts` | D | Testava o hook apagado (abaixo). Sem o hook nao compila. |
| 32 | `src/hooks/common/useOrgData.ts` | C | CRUD generico com escopo de organizacao (RLS); a #5541 diz "substituido", mas nao achei nenhum substituto que injete `organization_id` automaticamente. Voltou **apenas como base do passo de religacao** — ver lista abaixo: sem consumidor, nao entrou nesta PR. |
| 33 | `src/hooks/dev/index.ts` | D | Arquivo com uma unica linha de comentario e nenhum export. |
| 34 | `src/hooks/gravacao/index.ts` | A | Barrel de `@/hooks/gravacao/useTecnicasGravacao` (vivo). |
| 35 | `src/hooks/mockup/mockupToasts.ts` | B | Substituido pela geracao de mockup atual (`src/hooks/mockup/mockupGenerationService.ts`). |
| 36 | `src/hooks/products/novelty-core.ts` | B | Substituido por `src/hooks/products/useNovelties.helpers.ts:1-30` (mesmo cabecalho, mesmas constantes `NOVELTY_DISPLAY_WINDOW_DAYS`, `NOVELTY_FRESH_DAYS`, `NOVELTY_EXPIRING_SOON_DAYS`, `NOVELTY_SELECT`, `fromTable`, `MS_PER_DAY`, `enrichNovelties`). |
| 37 | `src/hooks/products/useProductPackagingSummary.ts` | D | A #5541 tirou o bloco de teste dele; a tela de embalagens hoje le a RPC por `IncludedPackagingsSection` (`src/components/products/__tests__/PackagingModal.summary.test.tsx:6`). |
| 38 | `src/hooks/simulator/index.ts` | A | Barrel de `@/hooks/simulator/*` (hooks vivos na pasta). |
| 39 | `src/hooks/useBridgeStatusBanner.ts` | D | Logica do banner (1); depende de `onBridgeStatus`, que hoje e um no-op (`bridge-status-events.ts:51`). Sem funcao real. |
| 40 | `src/hooks/voice/index.ts` | A | Barrel de `@/hooks/voice/useVoiceHistory` (vivo). |
| 41 | `src/lib/design-policy.ts` | D | Politica em texto (versao 1.0.0) do "sem brilho laranja"; a regra e aplicada pelo CSS (`src/styles/design-polish.css:58`) e pelo teste `SidebarMobileRegression.test.ts:54`, que so citam o nome. |
| 42 | `src/lib/personalization/repositories/index.ts` | A | Barrel; `priceTable.repository.ts` continua na pasta (a #5541 manteve de proposito). |
| 43 | `src/lib/personalization/selectors.ts` | C | Selecao/filtro puro de tabela de preco, faixa de quantidade e opcao de cor/tamanho (`src/lib/personalization/types.ts` continua vivo). Nao ha equivalente. Voltou **sem consumidor** — a mesma funcao hoje esta embutida nos servicos; religar nos calculos de preco (passo 2). |
| 44 | `src/lib/personalization/services/index.ts` | A | Barrel; `pricing.service.ts` continua na pasta. |
| 45 | `src/lib/supabase/rest-client.ts` | D | Retry de HEAD 401/403 do REST; o cliente atual (`src/integrations/supabase/client.ts`) nao faz HEAD. |
| 46 | `src/lib/theme-presets-css-vars-patch.ts` | D | Documento/sentinela de um patch de 2026-05 ja aplicado em `src/lib/theme-presets.ts`; nenhum consumidor. |
| 47 | `src/pages/magazine/templates-gallery/index.ts` | A | Barrel; a pagina continua em `src/pages/magazine/templates-gallery/MagazineTemplatesGalleryPage.tsx` (carregada por `src/routes/lazy-pages.ts:270`). |
| 48 | `src/types/index.ts` | A | Barrel central de tipos (`./domain`, `./product`, `./quote`, ... todos vivos; `./infrastructure` e pasta com `index.ts`). |

## O que voltou nesta PR (classe C)

Voltaram ao caminho original, identicos ao conteudo da tag: 9, 10, 13, 14, 15, 16, 17, 20, 27, 28, 43.

## Ordem de valor para a operacao (o que falta para ligar cada um)

1. **Seletores de personalizacao (`selectors.ts`)** — a escolha de tabela de preco/faixa de quantidade esta replicada dentro dos servicos; qualquer correcao precisa ser feita em dois lugares. Falta: os servicos de `src/lib/personalization/services/` passarem a chamar os seletores.
2. **`SuccessCelebration`** — o fechamento de pedido termina sem confirmacao visual; `MiniConfetti` ja existe. Falta: disparar na tela de confirmacao (orcamento/pedido criado).
3. **`ThemeCustomization`** — o vendedor nao consegue ajustar o tema do simulador; o dado (`applyThemePreset`) ja funciona. Falta: montar o componente ao lado das opcoes do simulador.
4. **`Container`/`SidePanel` (`LayoutComponents`, `PanelComponents`)** — telas novas repetem Tailwind na mao e alguns paineis laterais usam `sheet` com API diferente. Falta: adotar nos paineis que ainda nao tem componente.
5. **`LabeledField` / `LoadingButton`** — acessibilidade e estado de envio dos formularios novos; nao mudam tela existente por si so.

## Nao voltaram (e por que)

- **32 `useOrgData`**: a propria #5541 o declarou substituido, mas nao localizei o substituto que injeta `organization_id`. Nao volta ate se achar o equivalente (ou ate se decidir migrar os hooks de dados para escopo de organizacao).
- Classe D (1, 5, 7, 31, 33, 37, 39, 41, 45, 46): substituto vivo, infra aposentada ou nenhuma funcao real.
