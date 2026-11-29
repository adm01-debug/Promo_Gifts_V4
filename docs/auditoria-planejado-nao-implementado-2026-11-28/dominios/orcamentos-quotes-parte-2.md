# Orçamentos — parte 2 de 2

[Voltar ao índice](../README.md) · Código auditado: `main` em `79c569792`.

Partes: [1](orcamentos-quotes.md) · [2](orcamentos-quotes-parte-2.md)

| # | Item planejado | Status | Sev | O que existe hoje (evidência) | O que falta | Origens | Verificado em |
|---|---|---|---|---|---|---|---|
| 251 | Simulador legacy (18 componentes) | Abandonado | P3 | rg -l DecisionMatrixChart/MarginThermometer src -> 0 | Nada; limpar doc. | estado-12-14:N14 (docs/estado/12_PLANEJADO_E_SUGERIDO.md:60) | main 2026-11-28 |

## Superados ou decididos como não fazer (27)

| # | Item | Decisão que superou | Origens |
|---|---|---|---|
| 1 | Modulo de Pedidos (Orders) | src/services/orderService.ts:1-10 cita decisao Caminho C (PR #99, pedidos via sistema externo); rg -lw orderService src -> so o proprio arquivo; nenhuma rota /pedidos | estado-12-14:N01 (docs/estado/12_PLANEJADO_E_SUGERIDO.md:47) |
| 2 | Migration 20261115013000 nao aplicada/registrada | MCP: 20261115013000 ausente do ledger; superada por 20261119051500 (SYNC_LOG:1640 aplicada); get_quote_token_public existe. | w2-drift-edges-migrations:MIG-20261115013000 (supabase/migrations/20261115013000_fix_get_quote_token_public_respeita_expiracao.sql) |
| 3 | RPCs orfas - Simulador de gravacao versionado (v1..v11 coexistindo) (8): fn_simular_combo_gravacao, fn_simular_combo_gravacao_kit_v1, fn_simular_combo_gravacao_v10, fn_simular_combo_gravacao_v11, fn_recomendar_tecnica, f… | MCP: 5 funcoes public fn_simular_combo% existem; rg fn_simular_combo src api supabase/functions scripts .github (sem types.ts) -> 0 chamadores. | w2-db-tabelas-funcoes:C13 (varredura funcoes public (snapshot.json db.functions callers cron/db/triggers/views vazios…) |
| 4 | Aprovacao publica de orcamento (link/QR/sem login) | src/routes/public-routes.tsx:49-80 sem rota publica de orcamento; ls supabase/functions / grep approv -> 0 | estado-12-14:N02 (docs/estado/12_PLANEJADO_E_SUGERIDO.md:48) |
| 5 | Aprovacao publica: Botao Aprovar/Rejeitar publico | main 79c569792: rg -i approve src/routes -> so um mock em teste; sem botao publico. | roadmap:RM-41 (docs/05_ROADMAP_PROXIMOS_PASSOS.md:254) |
| 6 | Aprovacao publica: Comentarios do cliente | main 79c569792: sem rota publica; quote_comments reativado (cfd7f833b) e interno (QuoteCommentsSection em QuoteViewPage, autenticado), nao comentario publico do cliente. | roadmap:RM-42 (docs/05_ROADMAP_PROXIMOS_PASSOS.md:255) |
| 7 | Aprovacao publica: Gerar link publico de aprovacao | main 79c569792: sem rota publica de aprovacao (public-routes.tsx:58 so /revista-publica/:token). | roadmap:RM-37 (docs/05_ROADMAP_PROXIMOS_PASSOS.md:250) |
| 8 | Aprovacao publica: Pagina publica sem login | main 79c569792: sem rota publica de aprovacao/proposta (public-routes.tsx:58 so /revista-publica/:token). | roadmap:RM-38 (docs/05_ROADMAP_PROXIMOS_PASSOS.md:251) |
| 9 | Aprovacao publica: Preview publico do quote | main 79c569792: sem /proposta/:token em src/routes (public-routes.tsx:58 so /revista-publica/:token). | roadmap:RM-40 (docs/05_ROADMAP_PROXIMOS_PASSOS.md:253) |
| 10 | Aprovacao publica: QR Code do link | main 79c569792: sem rota/link publico de aprovacao em src/routes; decisao PO mantida (ONDA-9). | roadmap:RM-39 (docs/05_ROADMAP_PROXIMOS_PASSOS.md:252) |
| 11 | Aprovação pública de orçamento | Sem rota de aprovacao (rotas.json grep aprovar = 0); functions.md:1305 submit_quote_response grant anon e :1046 get_quote_token_public seguem no banco. | backlog-func-1:FT-022 (A01-RP-001) (docs/estado/backlog/funcionalidades.md:59) |
| 12 | Ciclo de vida do orcamento no manual (submitted/reviewing, approved gera pedido automatico) diverge do implementado | src/lib/quote-status-config.ts:120-126 maquina de 10 estados, approved:['converted'] manual; 'submitted'/'reviewing' -> 0 em src. | w2-regras-contexto:W2RC-10 (manual/regras.md:54-70 (§4 Orcamento)) |
| 13 | DraggableQuoteItems | rg -lw DraggableQuoteItems src -> 0; src/components/quotes/QuoteItemsList.tsx:4-5 drag-and-drop removido | func-a:FUNCA-48 (docs/FUNCIONALIDADES_E_FERRAMENTAS.md:369) |
| 14 | Follow-up de orcamento no FE | scripts/check-no-followup-frontend.mjs presente; supabase/functions/quote-followup-reminders presente; MCP cron.job quote-followup-reminders active=true | backlog-func-3:FT-404 (docs/estado/backlog/funcionalidades.md:666) |
| 15 | Follow-up de orçamento no front | scripts/check-no-followup-frontend.mjs:4-9 mantem o expurgo; cron 258 ativo (cron.md:98). | backlog-func-1:FT-027 (A01-RP-006 / CD-022) (docs/estado/backlog/funcionalidades.md:64) |
| 16 | Hook useAutoSave | rg -lw useAutoSave src -> 0; useAutoSaveQuote consumido em src/hooks/quotes/useQuoteBuilderState.ts:9,269 | func-a:FUNCA-44 (docs/FUNCIONALIDADES_E_FERRAMENTAS.md:362) |
| 17 | Quote workflow: cliente aprova no sistema | main 79c569792: sem rota /approve em src/routes; decisao PO em docs/hardening/ONDA-9-DROP-PUBLIC-TOKEN-TABLES.md. | roadmap:RM-25 (docs/05_ROADMAP_PROXIMOS_PASSOS.md:176) |
| 18 | Quote workflow: enviar link de aprovacao | main 79c569792: rg -i 'approve/aprovar' src/routes -> so teste (quote-templates-route.integration.test.tsx:48); docs/hardening/ONDA-9-DROP-PUBLIC-TOKEN-TABLES.md presente (decisao PO). | roadmap:RM-24 (docs/05_ROADMAP_PROXIMOS_PASSOS.md:175) |
| 19 | QuoteBuilderPage com useForm + zodResolver(quoteSchema) | rg zodResolver/useForm src/pages/quotes/QuoteBuilderPage.tsx -> 0; validateQuoteForm em useQuoteBuilderState.ts:23,668 e helpers.ts:198 | feat-docs-b:FORM-01 (docs/FORM_VALIDATION.md:4) |
| 20 | QuoteClientSelector | rg -lw QuoteClientSelector src -> 0; CompanyContactSelector em src/pages/quotes/QuoteBuilderPage.tsx:42,307 | func-a:FUNCA-46 (docs/FUNCIONALIDADES_E_FERRAMENTAS.md:364) |
| 21 | QuotePersonalizationSelector | rg -lw QuotePersonalizationSelector src -> 0; QuoteProductCustomization em src/components/quotes/QuoteItemEditorSheet.tsx:18,150, sheet importado em QuoteBuilderPage.tsx:41 | func-a:FUNCA-47 (docs/FUNCIONALIDADES_E_FERRAMENTAS.md:368) |
| 22 | QuoteProductSelector | rg -lw QuoteProductSelector src -> 0; QuoteBuilderProductSearch em src/pages/quotes/QuoteBuilderPage.tsx:50,767 | func-a:FUNCA-45 (docs/FUNCIONALIDADES_E_FERRAMENTAS.md:363) |
| 23 | QuoteProposalPreview | src/pages/quotes/QuoteViewPage.tsx:62,223 PdfGenerationDialog e botao Preview :235 | func-a:FUNCA-60 (docs/FUNCIONALIDADES_E_FERRAMENTAS.md:421) |
| 24 | QuoteSummary | rg -lw QuoteSummary src -> 0; QuoteBuilderSummaryColumn em src/pages/quotes/QuoteBuilderPage.tsx:46,722 | func-a:FUNCA-49 (docs/FUNCIONALIDADES_E_FERRAMENTAS.md:372) |
| 25 | QuoteWhatsAppShare | src/pages/quotes/quote-view/QuoteActionHandlers.ts:48 buildWhatsAppUrl(quote, approvalLink) | func-a:FUNCA-54 (docs/FUNCIONALIDADES_E_FERRAMENTAS.md:380) |
| 26 | Status 'approved/rejected/pending_approval' (Fase B) | src/lib/quote-status-config.ts:120-126 QUOTE_VALID_TRANSITIONS com approved:['converted']; rg "'submitted'/'reviewing'" src (sem testes/types) -> 0. | w2-docs-restantes:W2D-012 (docs/AUDITORIA_2026-05-07.md:343,391 (F1-6.13)) |
| 27 | internalNotes no construtor de orcamento | main 79c569792: src/hooks/quotes/useQuotes.ts:329 '// internal_notes removido: campo descontinuado na UI'. | reports-sessoes:RS-49 (docs/agentes/resgates/2026-11-18-correcao-do-inventario.md:160-166) |
