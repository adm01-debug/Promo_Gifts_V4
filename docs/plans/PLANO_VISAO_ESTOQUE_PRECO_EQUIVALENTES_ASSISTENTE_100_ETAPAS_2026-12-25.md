# Plano de Implementação — Visão Comercial em 100 Etapas

**Estoque na hora do orçamento · Histórico de preço e estoque · Produto equivalente entre fornecedores · Assistente do vendedor**

> **Autor:** Claude (sessão de integração do n8n) · solicitado por Joaquim (PO)
> **Data:** 2026-12-25 · **Status:** PLANO — **nada foi executado; nenhuma migration, edge function ou tela foi criada**
> **Repo:** `adm01-debug/Promo_Gifts_V4` · **Banco canônico (SSOT):** Supabase `doufsxqlfjyuvxuezpln` (PG17)
> **Base lida:** `origin/main` em `06ac42051d` (25/12/2026) — `AGENTS.md`, `src/integrations/supabase/types.ts`, rotas, hooks, componentes e edge functions citados abaixo.
> **Execução:** cabe ao agente dono deste repositório. Este documento não autoriza migration, DDL, deploy nem mudança de workflow (regra "Prompt/plano/TODO não autoriza" do `AGENTS.md`).

---

## 0. Como ler este plano

- **Para o dono (não dev):** leia as seções 1, 2, 3 e 13. O resto é para quem executa.
- **Para o agente executor:** cada etapa tem entrega, arquivo(s) e critério de pronto. Uma etapa = uma branch/PR, salvo quando indicado "junto com".
- **Evidência e limites:** tudo o que está marcado **[VERIFICADO]** foi lido no código em `06ac42051d`. O que está **[NÃO VERIFICADO]** depende do banco vivo: nesta sessão o conector de leitura do Supabase não tinha acesso ao projeto, então contagens de linhas, políticas RLS em vigor, nomes de funções SQL e agendamentos **não foram conferidos**. A Etapa 1 existe para fechar isso antes de qualquer código.
- **Código neste documento é esboço:** nomes de colunas vêm de `types.ts` **[VERIFICADO]**; nomes de funções SQL novas, políticas e índices são proposta e devem ser validados contra `docs/contexto/supabase/` (branch `contexto`) antes de virar migration.

---

## 1. O que o vendedor ganha (resultado de negócio)

| # | Hoje | Depois |
|---|---|---|
| 1 | O estoque do orçamento é o da última rodada de coleta; pode ter horas. | Ao abrir ou fechar o orçamento, o sistema confirma o estoque e mostra a hora, a fonte e a próxima chegada. |
| 2 | Só dá para ver "era R$ X há 30 dias" na tela de comparar. | Qualquer produto mostra a curva de preço e de estoque, alerta de subida e risco de faltar. |
| 3 | Faltou no fornecedor, o vendedor procura outro à mão. | O sistema sugere o equivalente em outro fornecedor, com diferença de preço, prazo e nota de confiabilidade. |
| 4 | O assistente pontua brindes para o cliente, sem conversa. | O vendedor pergunta "tenho 5 mil canetas azuis para sexta?" e recebe estoque, chegada e alternativa, com a origem de cada número. |

**Metas mensuráveis (definidas na Etapa 2 com a linha de base):**

- Orçamentos fechados com estoque conferido nos últimos 15 minutos: de 0% para ≥ 90% (fornecedores com consulta ao vivo).
- Orçamentos perdidos ou refeitos por falta de estoque: redução de 50% em 90 dias.
- Itens sem estoque que recebem sugestão de equivalente aceita: ≥ 25%.
- Perguntas ao assistente respondidas com número e fonte (sem "não sei"): ≥ 80%.

---

## 2. O que já existe e será reaproveitado [VERIFICADO em `06ac42051d`]

| Peça | Onde | Uso neste plano |
|---|---|---|
| Estoque por variante e fornecedor | `variant_supplier_sources` (`quantity`, `stock_main_warehouse`, `stock_other_warehouses`, `supplier_availability_status`, `last_synced_at`, `next_date_1..6`, `next_quantity_1..6`, `lead_time_days`, `is_preferred`) | Fonte do estoque "da última rodada" e das chegadas |
| Chegadas na variante | `product_variants` (`next_entry_date`, `next_entry_quantity`, `next_date_1..6`, `next_quantity_1..6`, `stock_quantity`) | Exibição de "chegam N em DD/MM" |
| Fotos de estoque | `stock_snapshots` (delta por captura, `sync_source`) e `stock_daily_summary` (abertura, fechamento, mínimo, máximo, reposição) | Curva de estoque e previsão de ruptura |
| Histórico de preço | `price_history` (por `variant_id`, `old_values`/`new_values` em JSON, `changed_at`, `source`) e visão `v_price_history_safe` (sem valores) | Curva de preço |
| Leitura de preço antigo | `src/components/compare/HistoricalPriceOverlay.tsx`, `PriceSparkline.tsx`; edge `comparison-price-watcher` (queda > 5% em 7 dias) | Base da tela de histórico e dos alertas |
| Grupos de similares | `product_similarity_groups` (`category_id`, `material_family`, `capacity_band`, `match_criteria`) e `product_similarity_group_members` (`is_reference_product`, `similarity_score`, `supplier_id`, `match_source`); `product_relationships` (`relationship_type`); rota `/admin/grupos-similares` | Base do "equivalente entre fornecedores" |
| Outros fornecedores na comparação | `OtherSuppliersRow.tsx`, `SimilarProductsRail.tsx`, `SupplierComparisonModal.tsx`, hook `useSupplierComparison` | Padrão visual e de dados a estender |
| Nota do fornecedor | visão materializada `mv_supplier_reliability` (`overall_score`, `band`, `overall_pontuality`, `score_30d`, `score_90d`); rota `/admin/promessas-fornecedor`; `products.xbz_stock_reliability_*` | Peso na escolha do equivalente e aviso no orçamento |
| Ruptura e giro | hooks em `src/hooks/stock/` (`useRupturaForecast`, `useStockVelocity`, `useRuptureConfidence`, `useRestockForecast`) e rota `/admin/plano-compra-ruptura` | Risco de faltar no item do orçamento |
| Preço defasado no orçamento | `quote_items.price_confirmed_at`, `price_updated_at`, `price_freshness_threshold_days`; `src/hooks/quotes/stale-price-guard.ts` | Mesmo padrão para "estoque defasado" |
| Construtor de orçamento | `src/hooks/quotes/useQuoteBuilderState.ts`, `useQuoteItems.ts`, `src/components/quotes/QuoteItemsTable.tsx`, `QuoteItemEditorSheet.tsx`, `QuoteBuilderProductSearch.tsx` | Onde entram selo, conferência e troca |
| Assistente (fase banco) | `src/hooks/assistant/useSalesAssistantCandidates.ts` (RPC de candidatos, sem IA), `src/components/assistant/SalesAssistantCard.tsx` | Motor de candidatos do assistente |
| Conversa com especialista | edge `expert-chat`; tabelas `expert_conversations`, `expert_messages`; `src/components/expert/ExpertChatDialog.tsx` | Casca de conversa a reaproveitar |
| Infra de IA | `_shared/ai-usage.ts` (`callAiWithTracking`, cota), `ai_function_routing`, `system_kill_switches` (`switch_name`, `enabled`, `rollout_percentage`), `_shared/kill_switch.ts`, `_shared/rate-limiter.ts`, `_shared/external-fetch.ts` (disjuntor) | Roteamento, cota, desligamento e proteção |
| Limite por fornecedor | `suppliers.api_rate_limit_per_hour`, `api_requests_current_hour`, `api_requests_reset_at`, `sync_enabled` | Orçamento de chamadas ao vivo |

**Fatos de operação que mudam o desenho** (medidos nas sessões de 22 a 25/12 no n8n; conferir de novo na Etapa 1):

1. A XBZ tem duas APIs: a oficial, com limite diário, e a "Ruiz" (portal), sem limite conhecido, decidida pelo dono como a fonte mais confiável. A quantidade real vem no campo `qtdDisponivelExibicao`. A consulta ao vivo só é viável na Ruiz.
2. O acesso Ruiz depende do login de uma pessoa no portal. Se a senha mudar, a coleta para. É o maior risco da frente 1.
3. A Spot tem limite baixo de consultas por dia; Asia e Só Marcas dependem de rodada. Para elas, "ao vivo" significa "última rodada com a idade à mostra".
4. Decisão do dono: fluxo do n8n grava **sempre no bronze**. A consulta ao vivo feita pelo sistema segue a mesma regra de fundo: a resposta crua vai ao bronze e a promoção para o ouro continua com o pipeline.
5. Cerca de 1.105 produtos aparecem como zero quando o fornecedor informa "sob consulta". Isso é situação, não quantidade.
6. Em 15/11 a chave de IA do sistema estava inválida (401 em 41 de 41 chamadas), segundo o cabeçalho de `useSalesAssistantCandidates.ts`. A frente 4 depende de isso estar resolvido.
7. Informação restrita (decisão do dono, 16/12): preço de custo e credencial de fornecedor não chegam a usuário comum; acesso por coluna, nunca `GRANT SELECT` na tabela inteira.

---

## 3. Regras de negócio (valem para todas as etapas)

| Código | Regra |
|---|---|
| RN-01 | Todo número de estoque mostrado ao vendedor carrega **fonte e hora**. Sem hora, não mostra número. |
| RN-02 | "Sob consulta" é **situação**, nunca zero. Aparece como selo próprio e não dispara alerta de falta. |
| RN-03 | Consulta ao vivo só para fornecedor marcado como apto (`live_stock_enabled`). Hoje: XBZ via Ruiz. Os demais mostram a última rodada e a idade. |
| RN-04 | A idade máxima aceita sem aviso é configurável por fornecedor (padrão proposto: 60 min com consulta ao vivo, 24 h sem). Passou disso, o selo fica "desatualizado". |
| RN-05 | Consulta ao vivo **nunca escreve em prata ou ouro**. Grava a resposta crua no bronze e um registro de conferência ligado ao item do orçamento. |
| RN-06 | Falta de estoque no fechamento gera **aviso com confirmação**, não bloqueio. Bloqueio só se o dono decidir (seção 13). |
| RN-07 | Preço de **custo** não aparece em histórico, comparação nem resposta do assistente para vendedor comum. O que aparece é preço de venda e variação percentual. |
| RN-08 | Equivalente só é sugerido se o grupo for verificado por pessoa **ou** tiver nota de similaridade acima do limite. O sistema **nunca troca sozinho**: o vendedor confirma e a troca fica registrada. |
| RN-09 | Na troca por equivalente, gravação e personalização são revalidadas; o que não couber no novo produto é apontado antes de confirmar. |
| RN-10 | O assistente **não inventa número**. Todo número vem de uma ferramenta (consulta ao banco) e é citado com fonte e hora. Sem dado, responde que não sabe. |
| RN-11 | O assistente **não faz pedido** ao fornecedor, não altera preço e não concede desconto. Só lê, sugere e, com confirmação, adiciona item ao rascunho do orçamento. |
| RN-12 | Cada frente tem chave de desligamento própria em `system_kill_switches` e liberação gradual por `rollout_percentage`. |
| RN-13 | Nenhuma tela usa `select *` em tabela com custo ou credencial. Leitura por função com colunas liberadas. |
| RN-14 | Endereços de pedido do fornecedor (enviar ou cancelar pedido) estão fora do escopo e não podem ser chamados por nada deste plano. |

---

## 4. Arquitetura alvo

```
Vendedor (React)
  ├─ Orçamento ── useQuoteStockStatus ──► RPC fn_quote_stock_status ──► variant_supplier_sources + quote_item_stock_checks
  │                └─ useLiveStockCheck ─► edge stock-live-check ──► API do fornecedor (Ruiz)
  │                                              ├─► bronze (resposta crua, mesma função de carga do n8n)
  │                                              └─► quote_item_stock_checks (conferência do item)
  ├─ Produto ──── usePriceTimeline ─────► RPC fn_price_timeline (sem custo)
  │               useStockTimeline ─────► RPC fn_stock_timeline (stock_daily_summary)
  ├─ Equivalente ─ useEquivalents ──────► RPC fn_product_equivalents (grupos + estoque + nota do fornecedor)
  └─ Assistente ── useSalesAssistantChat ► edge sales-assistant ──► modelo (ai_function_routing)
                                              └─ ferramentas = as mesmas RPCs acima (só leitura)

Lote (banco)
  price_history ──► price_daily_summary (novo)      stock_snapshots ──► stock_daily_summary (existe)
  alertas: price_change_alerts (novo) ──► workspace_notifications (existe, usado por comparison-price-watcher)
```

Princípios:

1. **O banco decide, a tela mostra.** Regra de negócio vive em função SQL testável, não no componente.
2. **Uma função, vários consumidores.** A tela e o assistente chamam as mesmas RPCs; não há segunda fonte de verdade.
3. **Tudo com desligamento.** Cada edge nova começa por `assertSwitchEnabled`.
4. **Nada de segredo novo no banco.** Credencial do fornecedor fica em segredo de edge; o que hoje está em `suppliers.api_credentials` não é lido pela tela.
5. **Migration só pela esteira.** Toda DDL nasce em `supabase/migrations/` e vai a produção pelo workflow `db-apply-migration.yml`, com PR aberta chamando o dono (Git 7 do `AGENTS.md`).

---

## 5. Bloco A — Fundação e medição (Etapas 1 a 10)

| # | Etapa | Entrega | Pronto quando |
|---|---|---|---|
| 1 | **Fotografia do banco real.** Ler `git show origin/contexto:docs/contexto/supabase/README.md` e medir: linhas e intervalo de datas de `price_history`, `stock_snapshots`, `stock_daily_summary`; membros por grupo em `product_similarity_groups`; distribuição de `supplier_availability_status`; idade de `last_synced_at` por fornecedor; políticas RLS e grants das tabelas da seção 2. | `docs/plans/evidencias/visao-2026/01-banco.md` | Cada [NÃO VERIFICADO] deste plano vira número ou é corrigido |
| 2 | **Linha de base de negócio.** Orçamentos dos últimos 90 dias: quantos itens tinham estoque menor que a quantidade pedida no fechamento; quantos foram cancelados ou refeitos; tempo entre última coleta e fechamento. | `02-linha-de-base.md` com as 4 metas da seção 1 em número | Metas aprovadas pelo dono |
| 3 | **Mapa das fontes de estoque.** Por fornecedor: API, limite por hora, campo de quantidade, campo de chegada, como chega ao bronze (função de carga, fluxo do n8n ou agendamento do banco). Confirmar o nome da função de carga do bronze da XBZ. | `03-fontes.md` | Tabela fechada para XBZ, Spot, Asia, Só Marcas, 88 Brindes |
| 4 | **Decisões do dono** da seção 13 respondidas e registradas. | `04-decisoes.md` | Todas com resposta ou "padrão do plano aceito" |
| 5 | **Chaves de desligamento.** Migration que insere em `system_kill_switches`: `live_stock_check`, `price_timeline`, `product_equivalents`, `sales_assistant_chat`, todas `enabled=false`, `rollout_percentage=0`. | Migration + teste de contrato no padrão de `ai-recommendations/kill_switch_contract_test.ts` | Chaves existem e as edges novas recusam quando desligadas |
| 6 | **Colunas de configuração no fornecedor.** `suppliers.live_stock_enabled boolean default false`, `live_stock_max_age_minutes int`, `stock_max_age_minutes int default 1440`. | Migration | `types.ts` regenerado; Gate 0 e Gate 1.1 verdes |
| 7 | **Papéis e permissões.** Definir quem vê o quê: vendedor (estoque, preço de venda, equivalentes, assistente), gestor (o mesmo, mais custo e margem), admin (configuração). Mapear em `/admin/role-permissoes`. | Matriz em `05-permissoes.md` | Revisada contra a regra de informação restrita |
| 8 | **Contrato de telemetria.** Eventos: `stock_check.requested/succeeded/failed/stale`, `equivalent.suggested/accepted/rejected`, `price_timeline.viewed`, `assistant.question/tool_call/answer/feedback`. Um único módulo `src/lib/telemetry/visao-events.ts` com tipos. | Arquivo de tipos + teste | Nenhum evento é enviado fora do módulo |
| 9 | **Textos e tokens de interface.** Selos, cores e textos em `src/constants/stock-status.ts`, usando os tokens de `docs/DESIGN_TOKENS.md` e o `StockBadge.tsx` existente. | Constantes + história visual em `/__visual` | Aprovado no modo claro e escuro |
| 10 | **Plano de testes.** Lista dos testes por etapa (unidade, contrato de RPC, RTL, E2E) e dados de teste sem tocar produção. | `06-testes.md` | Cada etapa de código aponta para um teste desta lista |

---

## 6. Bloco B — Estoque na hora do orçamento (Etapas 11 a 35)

### 6.1 Banco

| # | Etapa | Entrega | Pronto quando |
|---|---|---|---|
| 11 | Tabela `quote_item_stock_checks` (conferência por item). | Migration (esboço abaixo) | RLS: vendedor lê as dos próprios orçamentos; escrita só por função |
| 12 | Função `fn_stock_status_for_variant(p_variant_id, p_quantity)` que devolve situação, quantidade, idade, fonte e chegadas. | Migration + teste pgTAP ou SQL de contrato | Cobre as 6 situações da RN (seção 6.4) |
| 13 | Função `fn_quote_stock_status(p_quote_id)` que aplica a 12 a todos os itens e junta a última conferência. | Migration | Uma chamada por orçamento, sem N+1 |
| 14 | Função `fn_record_stock_check(...)` (security definer, `search_path` fixo) usada só pela edge. | Migration | `authenticated` não tem `EXECUTE`; só `service_role` |
| 15 | Índices: `quote_item_stock_checks (quote_item_id, checked_at desc)`; conferir índice em `variant_supplier_sources (variant_id, is_active)`. | Migration | `EXPLAIN` da 13 sem varredura completa |
| 16 | Agendamento de limpeza: conferências com mais de 180 dias vão para arquivo, no padrão de `f4e_purge_stock_snapshots_arquiva_em_vez_de_apagar`. | Migration de `cron.job` | Respeita a pausa de expurgo em vigor (`pausa_rotinas_de_expurgo`) |

```sql
-- Esboço da Etapa 11 — validar nomes e políticas contra o banco real antes da migration.
create table public.quote_item_stock_checks (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null,
  quote_id          uuid not null references public.quotes(id) on delete cascade,
  quote_item_id     uuid not null references public.quote_items(id) on delete cascade,
  product_variant_id uuid,
  supplier_id       uuid references public.suppliers(id),
  requested_quantity integer not null check (requested_quantity > 0),
  status            text not null check (status in
                      ('disponivel','parcial','indisponivel','sob_consulta','desatualizado','erro')),
  available_quantity integer,                 -- nulo quando sob_consulta ou erro
  next_arrival_date  date,
  next_arrival_quantity integer,
  source            text not null check (source in ('ao_vivo','ultima_rodada')),
  source_synced_at  timestamptz,              -- hora do dado na origem
  checked_at        timestamptz not null default now(),
  checked_by        uuid,
  latency_ms        integer,
  error_code        text
);
alter table public.quote_item_stock_checks enable row level security;

create policy quote_item_stock_checks_select on public.quote_item_stock_checks
  for select to authenticated
  using (exists (select 1 from public.quotes q
                 where q.id = quote_id
                   and (q.seller_id = auth.uid() or q.created_by = auth.uid()
                        or public.has_role(auth.uid(), 'admin'))));   -- conferir função de papel real
-- Sem política de insert/update/delete para authenticated: escrita só por fn_record_stock_check.
```

```sql
-- Esboço da Etapa 12 — regra de situação num lugar só.
create or replace function public.fn_stock_status_for_variant(p_variant_id uuid, p_quantity integer)
returns table (status text, available_quantity integer, source_synced_at timestamptz,
               age_minutes integer, supplier_id uuid, live_enabled boolean,
               next_arrival_date date, next_arrival_quantity integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select
    case
      when vss.supplier_availability_status ilike '%consulta%' then 'sob_consulta'
      when vss.last_synced_at is null
        or vss.last_synced_at < now() - make_interval(mins => coalesce(s.stock_max_age_minutes, 1440))
        then 'desatualizado'
      when coalesce(vss.quantity, 0) >= p_quantity then 'disponivel'
      when coalesce(vss.quantity, 0) > 0 then 'parcial'
      else 'indisponivel'
    end,
    case when vss.supplier_availability_status ilike '%consulta%' then null else vss.quantity end,
    vss.last_synced_at,
    (extract(epoch from now() - vss.last_synced_at) / 60)::int,
    vss.supplier_id,
    coalesce(s.live_stock_enabled, false),
    vss.next_date_1, vss.next_quantity_1
  from public.variant_supplier_sources vss
  join public.suppliers s on s.id = vss.supplier_id
  where vss.variant_id = p_variant_id and vss.is_active
  order by vss.is_preferred desc nulls last, vss.priority nulls last
  limit 1;
$$;
revoke all on function public.fn_stock_status_for_variant(uuid, integer) from public, anon;
grant execute on function public.fn_stock_status_for_variant(uuid, integer) to authenticated;
```

> O valor exato de `supplier_availability_status` para "sob consulta" é **[NÃO VERIFICADO]**; a Etapa 1 lista os valores reais e a comparação vira igualdade, não `ilike`.

### 6.2 Edge function `stock-live-check`

| # | Etapa | Entrega | Pronto quando |
|---|---|---|---|
| 17 | Esqueleto da edge com autenticação, chave de desligamento, limite por usuário e validação Zod. | `supabase/functions/stock-live-check/index.ts` | Recusa sem JWT (401), desligada (503), payload inválido (400) |
| 18 | Adaptador por fornecedor em `supabase/functions/_shared/stock-adapters/` com interface única; primeiro adaptador: XBZ Ruiz. | `types.ts`, `xbz-ruiz.ts`, teste com resposta gravada | Devolve quantidade real, chegadas e situação a partir da resposta gravada |
| 19 | Segredos da edge (`XBZ_RUIZ_*`) documentados em `docs/ci/SEGREDOS.md`; nada em código nem em migration. | PR de documentação + pedido ao dono | Dono criou os segredos no painel |
| 20 | Disjuntor e tempo limite: `fetchWithBreaker`, limite de 4 s por fornecedor, 1 nova tentativa só em erro de rede. | Código + teste | Fornecedor fora do ar devolve `desatualizado` com a última rodada, nunca erro para o vendedor |
| 21 | Orçamento de chamadas: contador por fornecedor e hora, respeitando `suppliers.api_rate_limit_per_hour`; cache de 5 min por variante para não repetir consulta. | Código + teste | 100 itens iguais em 5 min geram 1 chamada ao fornecedor |
| 22 | Escrita dupla: resposta crua no bronze pela função de carga existente (nome fechado na Etapa 3) e conferência por `fn_record_stock_check`. | Código + teste de contrato | RN-05 comprovada: nenhuma escrita em prata ou ouro |
| 23 | Consulta em lote: até 50 itens por chamada, agrupados por fornecedor, em paralelo limitado (5). | Código + teste | Orçamento de 30 itens confere em menos de 6 s no p95 |
| 24 | Registro estruturado e métricas: `createStructuredLogger`, latência, taxa de erro e de cache por fornecedor. | Código | Painel da Etapa 95 lê esses campos |
| 25 | Deploy pela esteira `deploy-edge-functions.yml`. | PR | Função no ar, desligada pela chave |

```ts
// Esboço da Etapa 17 — supabase/functions/stock-live-check/index.ts
import { z } from "npm:zod@3.23.8";
import { getCorsHeaders } from "../_shared/cors.ts";
import { authenticateRequest, authErrorResponse } from "../_shared/auth.ts";
import { assertSwitchEnabled } from "../_shared/kill_switch.ts";
import { applyRateLimit, rateLimiters } from "../_shared/rate-limiter.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { resolveAdapter } from "../_shared/stock-adapters/index.ts";

const Body = z.object({
  quote_id: z.string().uuid(),
  items: z.array(z.object({
    quote_item_id: z.string().uuid(),
    product_variant_id: z.string().uuid(),
    quantity: z.number().int().positive(),
  })).min(1).max(50),
});

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const log = createStructuredLogger("stock-live-check");
  try {
    const { userId } = await authenticateRequest(req);
    await assertSwitchEnabled("live_stock_check");            // RN-12
    const limited = await applyRateLimit(req, rateLimiters.standard, userId);
    if (limited) return limited;

    const body = Body.parse(await req.json());
    // 1) situação da última rodada (RPC fn_quote_stock_status) para todos os itens
    // 2) para itens de fornecedor com live_enabled e cache vencido: adapter.check(...)
    // 3) bronze + fn_record_stock_check (RN-05)
    // 4) resposta: uma linha por item, sempre com source e source_synced_at (RN-01)
    const results = await checkItems(body, userId, log);
    return Response.json({ results }, { headers: cors });
  } catch (err) {
    return authErrorResponse(err, cors) ?? safeFailure(err, cors, log);
  }
});
```

```ts
// Esboço da Etapa 18 — supabase/functions/_shared/stock-adapters/types.ts
export interface LiveStockResult {
  availableQuantity: number | null;           // null = sob consulta
  status: "disponivel" | "indisponivel" | "sob_consulta";
  arrivals: { date: string; quantity: number }[];
  raw: unknown;                               // vai inteiro para o bronze
  fetchedAt: string;
}
export interface StockAdapter {
  supplierCode: string;
  check(supplierSku: string, signal: AbortSignal): Promise<LiveStockResult>;
}
```

### 6.3 Interface

| # | Etapa | Entrega | Pronto quando |
|---|---|---|---|
| 26 | Hook `useQuoteStockStatus(quoteId)` (React Query, `staleTime` 60 s) lendo `fn_quote_stock_status`. | `src/hooks/quotes/useQuoteStockStatus.ts` + teste | Tipado a partir de `types.ts`, sem `any` |
| 27 | Hook `useLiveStockCheck()` (mutation) chamando a edge e invalidando o 26. | `src/hooks/quotes/useLiveStockCheck.ts` + teste | Trata 503 (desligado) sem toast de erro |
| 28 | Componente `QuoteItemStockBadge` com as 6 situações, hora e fonte no tooltip. | `src/components/quotes/QuoteItemStockBadge.tsx` + RTL + história visual | Acessível: texto além da cor, `aria-label` com a situação |
| 29 | Coluna "Estoque" em `QuoteItemsTable.tsx` e na lista móvel, com chegada ("chegam 30.000 em 08/02") quando faltar. | Alteração mínima nos dois componentes | Sem quebra dos testes de layout existentes do construtor |
| 30 | Conferência automática: ao adicionar item, ao mudar quantidade (com espera de 800 ms) e ao abrir orçamento em rascunho com conferência vencida. | `useQuoteBuilderState` chama o 27 | No máximo 1 chamada por alteração; nada dispara em orçamento enviado |
| 31 | Botão "Conferir estoque agora" no resumo do orçamento, com a hora da última conferência. | `QuoteBuilderSummaryColumn.tsx` | Mostra progresso por item e resultado em até 6 s |
| 32 | Guarda de fechamento: `blockIfStockUnconfirmed`, espelhando `stale-price-guard.ts`. Aviso com lista dos itens e três saídas: confirmar assim mesmo, ver equivalentes (Bloco D), ajustar quantidade. | `src/hooks/quotes/stale-stock-guard.ts` + diálogo | RN-06: aviso, não bloqueio; escolha registrada |
| 33 | Detalhe do item (`QuoteItemDetailSheet.tsx`): estoque por depósito, próximas chegadas (até 6), nota do fornecedor. | Seção nova no sheet | Lê só colunas liberadas (RN-13) |
| 34 | PDF e link público: **não** mostram estoque nem fornecedor. Teste de contrato garantindo. | Teste em `src/components/pdf` e no portal público | Falha se algum campo de estoque vazar |
| 35 | E2E do fluxo: criar orçamento, conferir, ver aviso, fechar. | `e2e/quotes-stock-check.spec.ts` | Verde na esteira; com a chave desligada, o orçamento funciona como hoje |

```tsx
// Esboço da Etapa 28 — src/components/quotes/QuoteItemStockBadge.tsx
const LABEL: Record<StockStatus, string> = {
  disponivel: "Em estoque", parcial: "Estoque parcial", indisponivel: "Sem estoque",
  sob_consulta: "Sob consulta", desatualizado: "Estoque desatualizado", erro: "Não foi possível conferir",
};
export function QuoteItemStockBadge({ check }: { check: QuoteItemStockView }) {
  const when = check.sourceSyncedAt ? formatRelative(check.sourceSyncedAt) : "sem horário";
  const origin = check.source === "ao_vivo" ? "consultado agora no fornecedor" : "última coleta";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant={VARIANT[check.status]} aria-label={`${LABEL[check.status]}, ${origin}, ${when}`}>
          {LABEL[check.status]}
          {check.status === "parcial" && ` · ${formatInt(check.availableQuantity)}`}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <p>{origin} · {when}</p>
        {check.nextArrivalDate && (
          <p>Chegam {formatInt(check.nextArrivalQuantity)} em {formatDate(check.nextArrivalDate)}</p>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
```

### 6.4 Situações do estoque (tabela de decisão)

| Situação | Condição | Texto | Cor | Fechamento |
|---|---|---|---|---|
| `disponivel` | quantidade ≥ pedida e dado dentro da idade | Em estoque | verde | livre |
| `parcial` | 0 < quantidade < pedida | Estoque parcial · N | âmbar | aviso |
| `indisponivel` | quantidade = 0 | Sem estoque | vermelho | aviso + equivalentes |
| `sob_consulta` | fornecedor informa consulta | Sob consulta | azul | aviso leve |
| `desatualizado` | dado mais velho que o limite | Estoque desatualizado | cinza | aviso + "conferir agora" |
| `erro` | consulta ao vivo falhou e não há rodada válida | Não foi possível conferir | cinza | aviso |
