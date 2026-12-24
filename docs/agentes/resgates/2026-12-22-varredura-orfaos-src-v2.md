# Varredura de órfãos em `src/` — 2026-12-22 (delta da #5534)

Repetição da varredura do padrão `cadastros-nav-items` (#5166), pedida como missão nova. Base: `main` em `03236c9`
(a varredura anterior, #5534/#9c8bfde, foi feita em `1adb04d8d`, 103 commits atrás).

## Método

- Ferramenta: `npx knip` (grafo de imports real do bundler, resolve alias `@/`, barrels, lazy/`import()`), em vez do
  AST manual da #5534 — escolha deliberada para ter uma segunda fonte independente e cruzar os dois métodos.
- Entrada: `src/main.tsx` (via `index.html`), mesma definição de órfão da #5534.
- Rotas: comparei `path="…"` de `src/routes/*.tsx` contra os 103 commits de diff — nenhuma rota nova foi
  registrada desde a #5534, então a lista de "rotas sem link" daquele relatório continua válida e completa.
- Classificação de uma amostra de 112 arquivos (o universo de órfãos capturado antes da atualização da branch)
  rodada por 8 subagentes em paralelo, cada um confirmando com grep de importador real e `git log`. 9 das 13
  classificações "A" (feature perdida) que esses agentes devolveram não resistiram à verificação manual — ver
  seção "Correções".

## Números

| métrica | 2026-12-17 (#5534) | 2026-12-22 (este) |
|---|---|---|
| órfãos em `src/` | 180 | 96 |
| já catalogados no relatório anterior | — | 94 |
| novos desde a #5534 | — | 2 |
| categoria A (feature perdida) confirmada | 0 arquivos (2 rotas) | 0 arquivos (mesmas 2 rotas, agora em PR aberta) |

A queda de 180 → 96 reflete os PRs já mergeados desde a #5534: #5526, #5536, #5538 e #5605 (2 arquivos:
`route-matrix-types.ts`, `route-matrix.public.ts`). Os 49 arquivos da #5541 (aberta) e os 4 da #5535 (aberta,
porém — ver "Observação" abaixo — já sem efeito) ainda não saíram do total porque essas PRs não mergearam.

## Os 2 órfãos novos (fora da #5534)

| arquivo | cat | evidência |
|---|---|---|
| `src/hooks/__tests__/index.ts` | C | Barrel `export type *` de 8 arquivos `.test.ts`. `grep -rn "hooks/__tests__'" src` fora do próprio arquivo → nenhum resultado. Sem propósito: nada importa tipos de testes via barrel. |
| `src/pages/magazine/blue-premium.css` | D | Cabeçalho do próprio arquivo documenta que é tema desativado: "Ativado por `useBluePremiumTheme()`… apenas enquanto uma rota do módulo está montada". `useBluePremiumTheme.ts` hoje é no-op de propósito ("desativado… Hook mantido como no-op para compatibilidade… Para reativar no futuro, restaure a implementação original… e importava ../blue-premium.css"). Intencional, documentado, decisão de reativação é do dono. |

(Os outros 2 candidatos que a varredura havia achado como "novos" numa checagem preliminar — `src/pages/quotes/QuoteApprovalPage.tsx` e `src/hooks/quotes/useQuoteApprovalPublic.ts`, ambos duplicatas do portal público já vivo em `src/pages/public/QuoteApprovalPage.tsx` — foram descobertos contra uma árvore de trabalho que ainda não tinha puxado os 103 commits de `main`; já não existem na árvore atual.)

## Os 94 órfãos já conhecidos

Mesma lista e evidência da #5534 (`docs/agentes/resgates/2026-12-17-varredura-orfaos-src.md`), menos os 86 já
resolvidos. Destino atual de cada grupo:

- **49 arquivos classe C/B-substituído** → PR aberta #5541 (`chore(audit): apaga 49 módulos órfãos sem
  consumidor`). CI verde (exceto P0 Playwright, que falha hoje também na `main`, ver Observação). `mergeable:
  true, state: behind` — só precisa atualizar com a `main` e mergear.
- **~41 arquivos classe B (duplicata de extração mais antiga, maio/2026)** → sem PR; o próprio relatório da
  #5534 já registrou que o dono tratou esse grupo como refactor (desduplicação), não feature, e o deixou fora
  do escopo aprovado. Nenhuma ação pendente minha aqui — mudar isso sem pedido novo seria escopo que ninguém
  autorizou.
- **4 arquivos (`mockData.ts` D, `security-audit.ts` C-canário, `MetricUtils.ts` C, `priceTable.repository.ts`
  C)** → mantidos de propósito, documentado na #5534 e no corpo da #5541.

## Correções à classificação da #5534

A varredura paralela (8 subagentes) devolveu 13 arquivos como categoria A ("feature perdida"). Verifiquei cada
um manualmente; **nenhum resistiu como A confirmado**:

- **6 já estão na lista de deleção aprovada da #5541** (`LayoutComponents.tsx`, `loading/LoadingOverlay.tsx`,
  `personalization/ThemeCustomization.tsx`, `ui/LoadingButton.tsx`, `lib/supabase/rest-client.ts`,
  `lib/theme-presets-css-vars-patch.ts`) — o dono já decidiu apagar, não ligar.
- **2 têm irmão vivo que a busca por nome literal do agente não achou** (falso positivo confirmado por mim):
  - `components/filters/SavedFilters.tsx`: o irmão vivo é `PresetsBar` (`src/components/filters/PresetsBar.tsx`),
    usado em `src/pages/products/FiltersPage.tsx:487` — mesma função ("salvar combinação de filtros"), nome
    diferente. Mantém B, como a #5534 já dizia.
  - `components/categories/CategorySidebarPanel.tsx`: o irmão vivo é `ExternalCategoryFilter`
    (`src/components/filters/ExternalCategoryFilter.tsx`), árvore de categorias com busca/expand, usada em
    `FilterPanel.tsx:88`. Mantém B.
  - `components/products/KitVisualComposition.tsx`: variante mais simples (grade só de imagem+nome) do que o
    `KitComposition.tsx` vivo (usa os mesmos `OptimizedImage`/`getCdnUrl`/`getProxiedImageUrl`), que já é
    montado em `ProductDetailHero.tsx:10`. Mantém B — mesma função, densidade de UI diferente.
- **1 é um alerta de dado, não de feature**: `components/effects/MiniConfetti.tsx` é consumido só por
  `SuccessCelebration.tsx` e pelo barrel `effects/index.ts` — e **esses dois estão na lista de deleção da
  #5541, mas `MiniConfetti.tsx` não está**. Se a #5541 mergear como está, este arquivo fica duplamente órfão
  (perde seu único consumidor). Não é meu escopo corrigir uma PR que não criei — fica registrado para quem
  revisar a #5541 antes do merge.
- **1 é uma correção de dado no próprio relatório da #5534**: a linha de `components/layout/PageHeader.tsx`
  na #5534 cita como evidência "`PersistentBreadcrumbs` em `layout/MainLayout.tsx:44-45`" — que é a evidência
  de `components/navigation/Breadcrumbs.tsx` (linha vizinha na mesma tabela), não de `PageHeader.tsx`. Isso
  parece um erro de cópia entre linhas adjacentes na #5534, não uma reclassificação real: `PageHeader.tsx`
  (título + breadcrumbs + ações, usado por nenhuma página) importa de `@/components/navigation/Breadcrumbs`,
  que por sua vez também é order (B, substituído por `PersistentBreadcrumbs`) — ou seja, `PageHeader.tsx` é
  parte da mesma camada de primitivos de layout abandonada que `LayoutComponents.tsx`/`PanelComponents.tsx`
  (já na lista de deleção da #5541), não um componente isolado fácil de ligar. Religá-lo exigiria primeiro
  decidir o que fazer com `Breadcrumbs.tsx` também órfão — é decisão de design system, não um religamento de
  uma linha. Fica registrado como correção de dado, não como item A acionável.
- **2 ficaram sem confirmação suficiente** (baixa/média confiança, sem call-site real localizado):
  `components/personalization/TechniqueSLACard.tsx` e `components/mockup/TemplatePreview.tsx`. **NÃO
  VERIFICADO** — nenhuma ação tomada; destino precisa de decisão humana sobre qual tela deveria montá-los, se
  alguma.

## Observação sobre a #5535

`src/pages/quotes/QuoteViewPage.tsx` já importa e usa os 4 módulos que a #5535 propunha ligar (`statusConfig`,
`useFreightPlanView`, `QuoteViewLoadingState`, `QuotePdfPreviewTrigger`) — isso foi mergeado pela #5574
(`e2d6303`, 2026-12-18), depois que a #5535 foi aberta. A #5535 parece redundante; `mergeable: true`, mas seu
diff provavelmente não muda mais nada. Fica para o dono decidir fechar ou conferir.

## Observação sobre CI

As 3 PRs abertas relevantes (#5535, #5541, #5604) falham no mesmo check — "P0 — Playwright (fluxos críticos)"
e "Fluxos críticos (chromium-public)". A `main` atual (`03236c9`) também mostra `linter: failure` e
`Supabase Preview: failure` nos commits recentes, então não parece causado por nenhuma dessas 3 PRs
especificamente — mas não rodei a suíte local para confirmar isolamento; fica como NÃO VERIFICADO.

## Re-scan final

`npx knip` rodado de novo após toda a análise acima (nenhum arquivo foi tocado nesta sessão): mesmos 96
órfãos, 0 novos em A. Nenhum item A ficou pendurado porque nenhum item A foi criado ou ligado nesta sessão —
não havia nenhum item A novo e seguro para ligar sem duplicar as PRs #5541/#5604/#5535 já abertas ou
contrariar a decisão já aprovada do dono na #5541.

## Não verificado

- `TechniqueSLACard.tsx` e `TemplatePreview.tsx`: sem call-site identificado com evidência direta.
- Isolamento da falha do Playwright P0 nas 3 PRs abertas vs. a `main`.
- Teto de 1216 arquivos de teste e 7672 arquivos do graphify não foram re-auditados; o grafo do graphify
  (`graphify-out/graph.json`) está desatualizado (commit `b1be1b41`, `HEAD` atual `03236c9`) — usei `knip`
  como fonte primária nesta rodada em vez de atualizá-lo.
