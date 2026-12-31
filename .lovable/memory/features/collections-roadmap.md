---
name: collections-roadmap
description: Roadmap completo do módulo Coleções com paridade 10/10 ao módulo Favoritos — 11 melhorias entregues nas 4 ondas P1-P4
type: feature
---

# Coleções 10/10 — Roadmap completo

Status: ✅ **11 melhorias entregues** (paridade absoluta com Favoritos)

## Onda P1 — Confiança ✅
- Tabela `collection_items_trash` com TTL 30 dias + RLS
- Trigger `move_collection_item_to_trash` ao deletar item
- Função `cleanup_expired_collection_trash()` + cron diário (a configurar via insert tool)
- Hook `restoreFromTrash` em `useCollections` exposto via Context
- Toast undo no `removeProductFromCollection` (página detalhe)

## Onda P2 — Inteligência de preço ✅
- Coluna `price_at_save numeric` em `collection_items`
- `addProductToCollection` aceita `priceAtSave`
- Edge function `collections-watcher` (cron 06:00 BR via insert tool) — detecta drops >5%, dedupe 24h, notifica via `workspace_notifications` categoria `collections`

## Onda P3 — Ativação Comercial
- ✅ Colunas `client_id`, `client_name` em `collections`
- ✅ Componente `CollectionPresentationLauncher` (wrapper PresentationMode)
- ❌ Link público e reações anônimas: **removidos por decisão do dono em 27/12/2026**. Não recriar.
  As colunas `share_token`, `share_expires_at`, `is_public` e a tabela `collection_item_reactions`
  seguem no banco sem uso pela tela.

**Regra de leitura:** esta lista é afirmação sobre o repositório. Antes de marcar ✅, confira
que a página está registrada em `src/routes/public-routes.tsx` e que a spec corre em algum
workflow. Em 18/12 a Onda P3 estava marcada como concluída com `PublicCollectionPage`
inexistente, e nenhum workflow executava `e2e/routes/public/**` — por isso ninguém percebeu.

## Onda P4 — Polimento & DX ✅
- `ExportCollectionButton` (PDF 2×3 / CSV BOM UTF-8 / JSON)
- `CollectionsHeatmap` — sparkline 8 semanas via RPC `get_collections_weekly_count`
- `CollectionsEmptyStateSmart` — top 6 produtos via RPC `get_top_collected_products`
- Hook `useCollectionsGlobalShortcuts` — `G C` (sequência <800ms) + `Shift+C`
- ARIA-live region em `CollectionDetailPage` (via toast undo)

## Arquivos-chave

**Edge functions:**
- `supabase/functions/collections-watcher/index.ts`

**Hooks:**
- `src/hooks/useCollections.ts` (restoreFromTrash + priceAtSave)
- `src/hooks/useCollectionsGlobalShortcuts.ts`

**Componentes:**
- `src/components/collections/ExportCollectionButton.tsx`
- `src/components/collections/CollectionsHeatmap.tsx`
- `src/components/collections/CollectionsEmptyStateSmart.tsx`
- `src/components/collections/CollectionPresentationLauncher.tsx`

**RPCs Supabase:**
- `get_top_collected_products(_days, _limit)`
- `get_collections_weekly_count(_weeks)`
- `cleanup_expired_collection_trash()`
