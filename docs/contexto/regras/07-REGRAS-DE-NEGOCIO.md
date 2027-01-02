# 07 · REGRAS DE NEGÓCIO

> Gerado automaticamente por AI Context Sync v1.3.2 · commit `189bdba4a8` · branch `main` · 2027-01-02 13:32 UTC
> Não edite à mão — regras humanas vão em `manual/`.

## A. Regras escritas por humanos (`manual/` — prioridade máxima, nunca sobrescrito)

### regras.md

# Regras de negócio — Promo Brindes (Promo Gifts V4)

> **Fonte de verdade manual.** Regras que o código não torna óbvias ou que não aparecem
> automaticamente no snapshot do banco. Atualizar neste arquivo quando uma decisão de
> negócio mudar. Versionado em `main`; entra em `07-REGRAS-DE-NEGOCIO.md` via contexto.yml.
>
> Atualizado em: 2026-11-04 (E071/E131 — criação inicial baseada em SCHEMA_REFERENCE,
> REGRA #2, análise de 500 commits e agents de auditoria; E2E PostgREST cold-start — 2026-11-05)

---

## 1. O que o sistema faz e para quem

O Promo Gifts V4 é um catálogo B2B de brindes corporativos gerenciado pela Promo Brindes
(São Paulo/SP). Compradores corporativos (empresas clientes) pesquisam produtos no catálogo,
configuram brindes personalizados (personalização gráfica, embalagem, quantidade mínima) e
solicitam orçamentos. Vendedores/gestores da Promo Brindes recebem os pedidos, negociam
condições, aprovam e encaminham para produção. Fornecedores (suppliers) alimentam o catálogo
via ingestão automática de dados brutos (Asia Ingestion, pipeline Bronze → Silver → Gold).

---

## 2. Atores / perfis e o que cada um pode fazer

| Perfil | Pode | Não pode |
|---|---|---|
| **authenticated** (usuário logado genérico) | SELECT em tabelas com RLS habilitado; invocar funções SECURITY DEFINER permitidas | Acesso direto a tabelas sem RLS; executar SECURITY DEFINER não autorizadas |
| **buyer** (comprador corporativo) | Pesquisar catálogo; criar e editar orçamentos próprios; visualizar status do pedido | Ver orçamentos de outros compradores; alterar preços; aprovar pedidos |
| **seller** (vendedor Promo Brindes) | Visualizar todos os orçamentos; responder com proposta; alterar status do orçamento; configurar promoções | Excluir registros históricos; alterar configuração de banco; acessar dados de outros fornecedores |
| **admin** | Gerenciar usuários, categorias, fornecedores e configurações; visualizar todos os dados; executar workflows de migration | Deploy direto sem PR; acesso ao banco sem auditoria |
| **service_role** (backend/edge functions) | Acesso irrestrito via SECURITY DEFINER; operador de cron jobs e webhooks | Não expor para frontend; não usar em edge functions sem credencial isolada |

---

## 3. Entidades principais e o que significam (glossário do negócio)

| Termo | Significa | Tabela/arquivo |
|---|---|---|
| **Product** | Item do catálogo com preço, descrição e categoria; unidade de venda para o comprador | `products` (schema public) |
| **ProductVariant** | Variação de um produto (cor, tamanho, material); cada variante tem precó e estoque próprios | `product_variants` |
| **Supplier** | Fornecedor do produto; pode ter vários produtos no catálogo | `suppliers` |
| **SupplierProductRaw** | Dado bruto do fornecedor antes da normalização (camada Bronze); ingerido via `asia-ingestion` | `supplier_products_raw` |
| **SupplierProductRawHistory** | Histórico particionado de `supplier_products_raw`; retido para auditoria de preço e disponibilidade | `supplier_products_raw_history` (particionada por mês) |
| **Quote** (orçamento) | Solicitação de preço criada pelo comprador para um ou mais produtos; passa por aprovação do vendedor | ver ciclo de vida §4 |
| **Magazine** | Catálogo visual gerado pelo vendedor com seleção de produtos para um cliente específico | `magazines`, `magazine_items`, `magazine_templates` |
| **PersonalizationTechnique** | Técnica de personalização gráfica (serigrafia, bordado, laser, etc.) aplicável ao produto | `personalization_techniques` |
| **CRM** | Sistema externo Bitrix24; integrado via edge function `crm-db-bridge` e `bitrix-sync` | `src/lib/crm-db.ts`, banco externo `pgxfvjmuubtbowutlide` |
| **PromoChampions** | Programa de fidelidade/desempenho para vendedores top; notificações via `quote-sync-promo-champions` | `quote-sync-promo-champions` edge function |

---

## 4. Ciclo de vida / estados e transições permitidas

### Orçamento (Quote)

```
rascunho (draft) → enviado (submitted) → em_análise (reviewing)
                                              ↓                ↓
                                        aprovado (approved)  recusado (rejected)
                                              ↓
                                         pedido (order)
```

- **draft**: criado pelo comprador; editável; não visível para o vendedor.
- **submitted**: comprador enviou; imutável para o comprador; gatilha notificação para vendedor.
- **reviewing**: vendedor abriu para análise; pode solicitar informações adicionais.
- **approved**: vendedor confirmou preço e prazo; gera pedido automaticamente.
- **rejected**: vendedor recusou; comprador pode criar novo orçamento.
- **Cancelamento**: possível apenas em `draft` ou `submitted` pelo próprio comprador ou pelo admin.
- **Gate 1.5** (`check-no-draft-save.mjs`): sem botão "Salvar Alterações" em fluxo de rascunho — rascunho é auto-salvo.

### Produto (Product)

- **ativo**: visível no catálogo; `sale_price` em uso.
- **inativo**: não aparece em buscas; mantido para histórico de pedidos.
- **rascunho**: em configuração pelo admin; invisível para compradores.

### Ingestão de dados (pipeline Bronze → Silver → Gold)

```
Fornecedor Asia → supplier_products_raw (Bronze) → normalização (Silver) → products/product_variants (Gold)
```

- Bronze: dado bruto, sem validação. Histórico em `supplier_products_raw_history` (particionado por mês).
- **ALERTA CRÍTICO**: `supplier_products_raw_history` não tem partições criadas além de dez/2026 —
  pipeline **para em 2027-01-01** se as partições de 2027 não forem criadas antes de 2026-12-15.
  Ver item E016 do plano de melhorias. **Requer aprovação do PO (DDL em produção)**.

---

## 5. Regras de cálculo

### Preços (interface `Product` — REGRA #2 do CLAUDE.md)

- **`price`** (obrigatório): preço original/tabela do produto.
- **`sale_price`** (opcional): preço de venda com desconto. Quando presente, é o preço exibido ao comprador.
- Se `sale_price` estiver ausente, exibir `price`.
- Renomear `price` ou `sale_price` exige atualizar todos os consumidores — Gate 1.1 bloqueia remoção.
- Preços em BRL (Real), sem casas decimais exibidas (arredondamento padrão bancoário).

### Desconto máximo

- Desconto máximo sem aprovação de supervisor: **15%** sobre `price`.
- Desconto entre 15% e 30%: requer aprovação do gerente de vendas (registro no CRM/Bitrix24).
- Desconto acima de 30%: requer aprovação do PO (Joaquim). DDL-class decision.
- `sale_price < price * 0.70` → sistema deve bloquear e exigir aprovação explícita.

### Frete e prazo

- Frete calculado pela edge function `freight-calculator` (se existir) ou informado manualmente pelo vendedor.
- Prazo de entrega: mínimo 15 dias úteis para brindes com personalização gráfica; mínimo 7 dias para
  produtos de prateleira sem personalização.

### Quantidade mínima de pedido (MOQ)

- MOQ padrão: definido por produto em `product_variants.min_quantity` (ou campo equivalente).
- MOQ abaixo do mínimo do fornecedor: não possível; sistema deve exibir erro antes do envio do orçamento.

---

## 6. Prazos, limites e quotas

| Regra | Valor | Fonte |
|---|---|---|
| Orçamento expira sem resposta do vendedor | 30 dias (a partir de `submitted`) | Decisão de produto |
| Rascunho expira sem submissão | 90 dias | Decisão de produto |
| Partições de `supplier_products_raw_history` para 2027 | Criar antes de 2026-12-15 | E016 — pipeline para em 2027-01-01 |
| Rotacão de `PGPASSWORD` e segredos service_role | A cada 6 meses | SEGREDOS.md |
| Link público de magazine | não existe (regra 9) | Decisão do dono, 27/12/2026 |
| Rate limit E2E cleanup | Configurado via `E2E_CLEANUP_RATE_LIMIT_MAX` e `E2E_CLEANUP_RATE_LIMIT_WINDOW_SECONDS` | edge `e2e-cleanup` |
| SCHEMA_REFERENCE revalidação | Máximo 30 dias entre regerações | Auditoria (atualmente com 49 dias — E015) |

---

## 7. Integrações: o que entra, o que sai, o que acontece se falhar

| Sistema | Direção | O que flui | Falha |
|---|---|---|---|
| **Bitrix24 / CRM** | Bi-direcional | Contatos, empresas, negócios; orçamentos aprovados sincronizados | `bitrix-sync` falha silenciosa; próximo cron tenta novamente |
| **Asia Ingestion** | Entrada (Bronze) | Produtos brutos de fornecedores asiáticos via `ASIA_BASE_URL` | Falha registrada em cron log; pipeline Bronze pausa; Gold não atualiza |
| **Supabase CRM externo** (`pgxfvjmuubtbowutlide`) | Saída (read-only) | Dados de clientes para o app via `crm-db-bridge` | Edge retorna 500; front exibe erro de carregamento do CRM |
| **Turnstile (Cloudflare)** | Entrada | Verificação de bot em `check-login` | Login bloqueado se Turnstile indisponível (fail-closed) |
| **N8N** | Saída | Webhook `N8N_QUOTE_WEBHOOK_URL` para automações de orçamento | Edge `quote-sync` falha silenciosa; N8N não recebe evento |
| **Vercel** | Deploy | Build do front a cada push em `main` | Deploy falha; produção continua servindo versão anterior |
| **GitHub Actions / Supabase Edge** | Deploy | Edge functions a cada push em `main` que toca `supabase/functions/` | Sem rollback automático; `deploy-edge-functions.yml` com `source_ref` para rollback manual |
| **PostgREST (Supabase)** | Interna | Consultas REST do front e dos testes E2E via PostgREST | Cold-start no CI ultrapassa 150s; testes E2E que chamam PostgREST devem usar `waitForFunction` com timeout ≥ 240s (PR #3072, 2026-11-05) |

---

## 8. Exceções comerciais e decisões já tomadas (o que NÃO mudar e por quê)

1. **`price` e `sale_price` em `Product`** — campos críticos da interface; Gate 1.1 bloqueia remoção.
   Renomear exige PR com atualização de todos os usos. Histórico: Lovable já reverteu `price→sale_price`
   silenciosamente causando erro em produção.

2. **ID do banco oficial: `doufsxqlfjyuvxuezpln`** — Gate 0 bloqueia qualquer uso de `pqpdolkaeqlyzpdpbizo`
   (banco legado). Não alterar `CURRENT_PROJECT_ID` em `src/integrations/supabase/client.ts`.

3. **Projeto Vercel `prj_9UfugNYCuboH2R0XB04Jv8PpjDpZ`** — âncora em `.vercel/project.json`. Criar
   novo projeto Vercel cria deploy duplo (incidente 2026-09-15). Não deletar nem sobrescrever.

4. **Tabelas obrigatórias em `types.ts`**: `personalization_techniques`, `products`, `product_variants`,
   `suppliers`, `supplier_products_raw`, `magazines`, `magazine_items`, `magazine_templates`.
   Regen de types sem essas tabelas já causou erros em produção (Gate 1.2 bloqueia).

5. **contexto.yml não usa `SUPABASE_ACCESS_TOKEN` nem `SUPABASE_SERVICE_ROLE_KEY`** — Gate E89.
   O cron de 10 min colidiria com crons privilegiados. Acesso ao banco feito via PG* com sessão
   read-only e URI vazia (`SUPABASE_DB_URL=\'postgresql://\'`).

6. **DDL fora do fluxo de migration proibido** — REGRA #8 do CLAUDE.md. O incidente de 2026-10-13
   (8 `cron.alter_job` via MCP) causou drift silencioso que não foi detectado pelo detector semanal.
   Toda DDL nasce como arquivo em `supabase/migrations/` com header `-- Rollback:`.

7. **Merge em `main` = deploy em produção** — Vercel e Supabase Edge deploiam automaticamente.
   Não mergear sem CI verde (todos os 5 required checks).

8. **Lovable (`gpt-engineer-app[bot]`) commita direto em `main`** — após cada commit do bot,
   rodar `validate-supabase-config.mjs` (Gate 0) e `check-product-type-fields.mjs` (Gate 1.1).

9. **Material ao cliente não sai do Gifts por link público; sai por Promo Champions e Zapp**
   (decisão do dono, 27/12/2026). Por isso não existem página de aprovação de orçamento, página de kit
   por token nem atalho de contato comercial no montador. A mesma regra vale para revista, coleção,
   favoritos e comparação: não há link público nem link por cliente. A revista é "Finalizada" e vai
   ao cliente em PDF. Endereço antigo mostra só o aviso. Não recriar.

---

## 9. Dúvidas em aberto

| Dúvida | Impacto | Prioridade |
|---|---|---|
| Qual o prazo exato de expiração de orçamento e magazine? | Exibir contagem regressiva correta na UI | Média |
| Existe comissão por venda para o vendedor? Como é calculada? | Implementar dashboard de comissões se existir | Alta |
| Quais são os critérios de qualificação para PromoChampions? | Regras do programa de fidelidade de vendedores | Alta |
| Schemas `analytics`, `supplier_stricker`, `cf_recon`, `prod_audit`, `classification_audit` sem migration de criação — são oficiais? | Risco de drift silencioso se não documentados | Alta |
| Migration `20260716000055_dynamic_explicit_deny_rls_no_policy_tables.sql` não está no ledger (E046) | Drift entre ledger e schema real | Alta — [REQUER-PO] |
| `VERCEL_TOKEN` documentado em SEGREDOS.md mas não configurado como GitHub Secret — `deploy-vercel.yml` existe? | Se existir, deploy Vercel manual está quebrado | Alta |

## B. Quem pode ver/alterar o quê (RLS — conforme migrations do repo; schema real em `06`)

| Tabela | Política | Comando | Roles | Modo | USING | WITH CHECK |
|---|---|---|---|---|---|---|
| `quotes_inbound` | quotes_inbound_service_all | ALL | service_role | permissive | `true` | `true` |
| `quotes_inbound` | quotes_inbound_authenticated_read | SELECT | authenticated | permissive | `true` |  |
| `webhook_inbound_dedupe` | webhook_inbound_dedupe_service_all | ALL | service_role | permissive | `true` | `true` |
| `webhook_inbound_log` | webhook_inbound_log_service_all | ALL | service_role | permissive | `true` | `true` |
| `webhook_inbound_log` | webhook_inbound_log_authenticated_read | SELECT | authenticated | permissive | `true` |  |
| `magazine_reader_state` | public_read_own_state | SELECT | anon, authenticated | permissive | `true` |  |
| `magazine_reader_state` | public_upsert_own_state | INSERT | anon, authenticated | permissive |  | `magazine_token IS NOT NULL AND viewer_fingerprint IS NOT NULL AND cardinality(bookmarks) <= 500 AND last_page_index >= 0 AND last_page_index < 10000` |
| `magazine_reader_state` | public_update_own_state | UPDATE | anon, authenticated | permissive | `true` | `cardinality(bookmarks) <= 500 AND last_page_index >= 0 AND last_page_index < 10000` |
| `magazine_items` | magazine_items_via_magazine | ALL | authenticated | permissive | `EXISTS ( SELECT 1 FROM public.magazines m WHERE m.id = magazine_items.magazine_id AND ( m.owner_id = auth.uid() OR ( m.organization_id IS NOT NULL AND EXISTS ( SELECT 1 FROM public.organization_members om WHERE om.organization_id = m.organization_id AND om.user_id = auth.uid() ) ) ) )` | `EXISTS ( SELECT 1 FROM public.magazines m WHERE m.id = magazine_items.magazine_id AND m.owner_id = auth.uid() )` |
| `magazine_templates` | magazine_templates_owner_all | ALL | authenticated | permissive | `owner_id = auth.uid()` | `owner_id = auth.uid()` |
| `magazine_templates` | magazine_templates_org_read | SELECT | authenticated | permissive | `shared_in_org = true AND organization_id IS NOT NULL AND EXISTS ( SELECT 1 FROM public.organization_members om WHERE om.organization_id = public.magazine_templates.organization_id AND om.user_id = auth.uid() )` |  |
| `rls_denial_log` | Admins can delete old logs | DELETE | authenticated | permissive | `public.is_admin_strict(auth.uid())` |  |
| `kit_templates` | Admins can delete templates | DELETE | authenticated | permissive | `public.is_admin(auth.uid())` |  |
| `kit_templates` | Admins can insert templates | INSERT | authenticated | permissive |  | `public.is_admin(auth.uid())` |
| `permissions` | Admins can manage permissions | ALL | authenticated | permissive | `public.is_admin(auth.uid())` | `public.is_admin(auth.uid())` |
| `ai_usage_quotas` | Admins can manage quotas | ALL | authenticated | permissive | `public.is_admin(auth.uid())` | `public.is_admin(auth.uid())` |
| `role_permissions` | Admins can manage role_permissions | ALL | authenticated | permissive | `public.is_admin(auth.uid())` | `public.is_admin(auth.uid())` |
| `video_variant_links` | Admins can manage video variant links | ALL | authenticated | permissive | `public.is_admin(auth.uid())` | `public.is_admin(auth.uid())` |
| `custom_kits` | Admins can read all kits | SELECT | authenticated | permissive | `public.is_admin(auth.uid())` |  |
| `login_attempts` | Admins can read all login attempts | SELECT | authenticated | permissive | `public.is_admin(auth.uid())` |  |
| `kit_templates` | Admins can update templates | UPDATE | authenticated | permissive | `public.is_admin(auth.uid())` | `public.is_admin(auth.uid())` |
| `ai_usage_logs` | Admins can view all AI usage logs | SELECT | authenticated | permissive | `public.is_admin(auth.uid())` |  |
| `voice_command_logs` | Admins can view all voice logs | SELECT | authenticated | permissive | `public.is_manager_or_admin()` |  |
| `inbound_webhook_events` | Admins delete inbound_webhook_events | DELETE | public | permissive | `public.is_admin(auth.uid())` |  |
| `access_security_settings` | Admins e Devs podem atualizar configurações de segurança | UPDATE | authenticated | permissive | `(public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'dev'::public.app_role))` | `(public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'dev'::public.app_role))` |
| `access_security_settings` | Admins e Devs podem visualizar configurações de segurança | SELECT | authenticated | permissive | `(public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'dev'::public.app_role))` |  |
| `audit_logs` | Admins e Devs podem visualizar logs de auditoria | SELECT | authenticated | permissive | `(public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'dev'::public.app_role))` |  |
| `conversation_audit_logs` | Admins e Managers podem ver todos os logs de conversa | SELECT | authenticated | permissive | `(public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))` |  |
| `secret_rotation_log` | Admins insert secret_rotation_log | INSERT | public | permissive |  | `(public.is_admin(auth.uid()) AND (rotated_by = auth.uid()))` |
| `inbound_webhook_endpoints` | Admins manage inbound_webhook_endpoints | ALL | public | permissive | `public.is_admin(auth.uid())` | `public.is_admin(auth.uid())` |
| `favorite_items` | Admins read all favorite items | SELECT | authenticated | permissive | `public.is_admin(auth.uid())` |  |
| `favorite_lists` | Admins read all favorite lists | SELECT | authenticated | permissive | `public.is_admin(auth.uid())` |  |
| `inbound_webhook_events` | Admins read inbound_webhook_events | SELECT | public | permissive | `public.is_admin(auth.uid())` |  |
| `rls_denial_log` | Admins read rls denials | SELECT | authenticated | permissive | `public.is_supervisor_or_above(auth.uid())` |  |
| `public_token_failures` | Admins read token failures | SELECT | authenticated | permissive | `public.is_admin(auth.uid())` |  |
| `ownership_repair_logs` | Admins/devs read repair logs | SELECT | authenticated | permissive | `(public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'dev'::public.app_role))` |  |
| `category_icons` | Anyone can read category icons | SELECT | public | permissive | `true` |  |
| `query_telemetry` | Authenticated users can insert own telemetry | INSERT | authenticated | permissive |  | `(user_id = auth.uid())` |
| `search_analytics` | Authenticated users can log searches | INSERT | authenticated | permissive |  | `(auth.uid() IS NOT NULL)` |
| `component_media` | Authenticated users can read component media | SELECT | authenticated | permissive | `true` |  |
| `product_components` | Authenticated users can read components | SELECT | authenticated | permissive | `true` |  |
| `product_groups` | Authenticated users can read groups | SELECT | authenticated | permissive | `true` |  |
| `product_group_members` | Authenticated users can read members | SELECT | authenticated | permissive | `true` |  |
| `permissions` | Authenticated users can read permissions | SELECT | authenticated | permissive | `true` |  |
| `ai_usage_quotas` | Authenticated users can read quotas | SELECT | authenticated | permissive | `true` |  |
| `role_permissions` | Authenticated users can read role_permissions | SELECT | authenticated | permissive | `true` |  |
| `video_variant_links` | Authenticated users can read video variant links | SELECT | authenticated | permissive | `true` |  |
| `kit_templates` | Authenticated users can view active templates | SELECT | authenticated | permissive | `((is_active = true) OR public.is_admin(auth.uid()))` |  |
| `product_component_locations` | Authenticated view component locations | SELECT | authenticated | permissive | `true` |  |
| `rls_denial_log` | Block direct insert | INSERT | authenticated | permissive |  | `false` |
| `rls_denial_log` | Block direct update | UPDATE | authenticated | permissive | `false` |  |
| `query_telemetry` | Devs can delete telemetry | DELETE | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `ip_access_control` | Devs can manage ip_access_control | ALL | authenticated | permissive | `public.is_dev(auth.uid())` | `public.is_dev(auth.uid())` |
| `admin_audit_log_old` | Devs can read audit logs | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `bot_detection_log` | Devs can read bot log | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `request_rate_limits` | Devs can read rate limits | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `query_telemetry` | Devs can read telemetry | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `step_up_audit_log` | Devs can view all audit logs | SELECT | public | permissive | `public.is_dev(auth.uid())` |  |
| `connection_test_history` | Devs delete connection_test_history | DELETE | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `external_connections` | Devs manage external_connections | ALL | authenticated | permissive | `public.is_dev(auth.uid())` | `public.is_dev(auth.uid())` |
| `optimization_queue` | Devs manage optimization queue | ALL | authenticated | permissive | `public.is_dev(auth.uid())` | `public.is_dev(auth.uid())` |
| `connection_test_history` | Devs read connection_test_history | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `hardening_health_snapshots` | Devs read hardening snapshots | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `mcp_api_keys` | Devs read mcp_api_keys | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `mcp_full_grantors` | Devs read mcp_full_grantors | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `secret_rotation_log` | Devs read secret_rotation_log | SELECT | authenticated | permissive | `public.is_dev(auth.uid())` |  |
| `conversation_event_history` | Inserção de eventos permitida para o dono da conversa | INSERT | authenticated | permissive |  | `(EXISTS ( SELECT 1 FROM public.conversation_audit_logs WHERE ((conversation_audit_logs.id = conversation_event_history.conversation_id) AND (conversation_audit_logs.user_id = auth.uid()))))` |
| `search_analytics` | Managers and admins can read search analytics | SELECT | authenticated | permissive | `public.is_manager_or_admin()` |  |
| `quote_comments` | Managers can read all comments | SELECT | authenticated | permissive | `public.is_manager_or_admin()` |  |
| `organization_members` | Members can view org members | SELECT | authenticated | permissive | `(organization_id IN ( SELECT public.get_user_org_ids(auth.uid()) AS get_user_org_ids))` |  |
| `mcp_api_keys` | No direct delete via JWT | DELETE | authenticated | permissive | `false` |  |
| `mcp_api_keys` | No direct insert via JWT | INSERT | authenticated | permissive |  | `false` |
| `mcp_api_keys` | No direct update via JWT | UPDATE | authenticated | permissive | `false` | `false` |
| `organization_members` | Org owners can delete members | DELETE | authenticated | permissive | `(public.has_org_role(auth.uid(), organization_id, 'owner'::public.org_role) OR (user_id = auth.uid()))` |  |
| `organization_members` | Org owners can insert members any role | INSERT | authenticated | permissive |  | `public.has_org_role(auth.uid(), organization_id, 'owner'::public.org_role)` |
| `organization_members` | Org owners can update members | UPDATE | authenticated | permissive | `public.has_org_role(auth.uid(), organization_id, 'owner'::public.org_role)` | `public.has_org_role(auth.uid(), organization_id, 'owner'::public.org_role)` |
| `organizations` | Owners can update their organization | UPDATE | authenticated | permissive | `public.has_org_role(auth.uid(), id, 'owner'::public.org_role)` | `public.has_org_role(auth.uid(), id, 'owner'::public.org_role)` |
| `favorite_items` | Public can read items of shared lists | SELECT | authenticated, anon | permissive | `(EXISTS ( SELECT 1 FROM public.favorite_lists l WHERE ((l.id = favorite_items.list_id) AND (l.shared_token IS NOT NULL) AND ((l.shared_expires_at IS NULL) OR (l.shared_expires_at > now())))))` |  |
| `favorite_lists` | Public can read shared lists by token | SELECT | authenticated, anon | permissive | `((shared_token IS NOT NULL) AND ((shared_expires_at IS NULL) OR (shared_expires_at > now())))` |  |
| `collection_items` | Public can view items of public collections | SELECT | public | permissive | `(EXISTS ( SELECT 1 FROM public.collections c WHERE ((c.id = collection_items.collection_id) AND (c.is_public = true) AND (c.share_token IS NOT NULL) AND ((c.share_expires_at IS NULL) OR (c.share_expires_at > now())))))` |  |
| `kit_share_tokens` | Sellers can manage own kit share tokens | ALL | authenticated | permissive | `(seller_id = auth.uid())` | `(seller_id = auth.uid())` |
| `quote_comments` | Sellers can read comments on own quotes | SELECT | authenticated | permissive | `(EXISTS ( SELECT 1 FROM public.quotes q WHERE (((q.id)::text = quote_comments.quote_id) AND (q.seller_id = auth.uid()))))` |  |
| `seller_discount_limits` | Sellers can read own discount limit | SELECT | authenticated | permissive | `(user_id = auth.uid())` |  |
| `request_rate_limits` | Service role can manage rate limits | ALL | service_role | permissive | `true` | `true` |
| `ai_usage_logs` | Service role can update AI usage logs | UPDATE | service_role | permissive | `true` | `true` |
| `ip_access_control` | Service role full access ip_access_control | ALL | service_role | permissive | `true` | `true` |
| `collection_item_reactions` | Service role inserts reactions | INSERT | public | permissive |  | `false` |
| `admin_audit_log_old` | Supervisors can insert audit entries | INSERT | authenticated | permissive |  | `public.is_supervisor_or_above(auth.uid())` |
| `seller_discount_limits` | Supervisors can manage all discount limits | ALL | authenticated | permissive | `public.can_approve_discount(auth.uid())` | `public.can_approve_discount(auth.uid())` |
| `user_token_revocations` | Supervisors can manage revocations | ALL | authenticated | permissive | `public.is_supervisor_or_above(auth.uid())` |  |
| `magic_up_comments` | Users can create comments on own Magic Up generations | INSERT | authenticated | permissive |  | `((auth.uid() = user_id) AND (EXISTS ( SELECT 1 FROM public.magic_up_generations g WHERE ((g.id = magic_up_comments.generation_id) AND (g.user_id = auth.uid())))))` |
| `magic_up_brand_kits` | Users can create own Magic Up brand kits | INSERT | authenticated | permissive |  | `(auth.uid() = user_id)` |
| `magic_up_campaigns` | Users can create own Magic Up campaigns | INSERT | authenticated | permissive |  | `(auth.uid() = user_id)` |
| `magic_up_public_shares` | Users can create own Magic Up public shares | INSERT | authenticated | permissive |  | `(auth.uid() = user_id)` |
| `scheduled_reports` | Users can create own scheduled reports | INSERT | authenticated | permissive |  | `(auth.uid() = user_id)` |
| `magic_up_reactions` | Users can create reactions on own Magic Up generations | INSERT | authenticated | permissive |  | `((auth.uid() = user_id) AND (EXISTS ( SELECT 1 FROM public.magic_up_generations g WHERE ((g.id = magic_up_reactions.generation_id) AND (g.user_id = auth.uid())))))` |
| `magic_up_comments` | Users can delete comments on own Magic Up generations | DELETE | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `magic_up_brand_kits` | Users can delete own Magic Up brand kits | DELETE | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `magic_up_campaigns` | Users can delete own Magic Up campaigns | DELETE | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `magic_up_public_shares` | Users can delete own Magic Up public shares | DELETE | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `simulator_wizard_drafts` | Users can delete own drafts | DELETE | authenticated | permissive | `(user_id = auth.uid())` |  |
| `saved_filters` | Users can delete own filters | DELETE | authenticated | permissive | `(user_id = auth.uid())` |  |
| `user_onboarding` | Users can delete own onboarding | DELETE | authenticated | permissive | `(user_id = auth.uid())` |  |
| `scheduled_reports` | Users can delete own scheduled reports | DELETE | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `magic_up_reactions` | Users can delete reactions on own Magic Up generations | DELETE | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `simulator_wizard_drafts` | Users can insert own drafts | INSERT | authenticated | permissive |  | `(user_id = auth.uid())` |
| `saved_filters` | Users can insert own filters | INSERT | authenticated | permissive |  | `(user_id = auth.uid())` |
| `profiles` | Users can insert own profile | INSERT | authenticated | permissive |  | `(user_id = auth.uid())` |
| `voice_command_logs` | Users can insert own voice logs | INSERT | authenticated | permissive |  | `(auth.uid() = user_id)` |
| `custom_kits` | Users can manage own kits | ALL | authenticated | permissive | `((user_id = auth.uid()) OR public.is_admin(auth.uid()))` | `((user_id = auth.uid()) OR public.is_admin(auth.uid()))` |
| `generated_mockups` | Users can manage own mockups | ALL | authenticated | permissive | `(seller_id = auth.uid())` | `(seller_id = auth.uid())` |
| `follow_up_reminders` | Users can manage own reminders | ALL | authenticated | permissive | `(seller_id = auth.uid())` | `(seller_id = auth.uid())` |
| `cart_templates` | Users can manage own templates | ALL | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `favorites` | Users can manage their own favorites | ALL | public | permissive | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |
| `magic_up_comments` | Users can update comments on own Magic Up generations | UPDATE | authenticated | permissive | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |
| `magic_up_brand_kits` | Users can update own Magic Up brand kits | UPDATE | authenticated | permissive | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |
| `magic_up_campaigns` | Users can update own Magic Up campaigns | UPDATE | authenticated | permissive | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |
| `magic_up_public_shares` | Users can update own Magic Up public shares | UPDATE | authenticated | permissive | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |
| `quote_comments` | Users can update own comments | UPDATE | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `simulator_wizard_drafts` | Users can update own drafts | UPDATE | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `saved_filters` | Users can update own filters | UPDATE | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `scheduled_reports` | Users can update own scheduled reports | UPDATE | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `magic_up_reactions` | Users can update reactions on own Magic Up generations | UPDATE | authenticated | permissive | `(auth.uid() = user_id)` | `(auth.uid() = user_id)` |
| `magic_up_comments` | Users can view comments on own Magic Up generations | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `ai_usage_logs` | Users can view own AI usage logs | SELECT | authenticated | permissive | `(user_id = auth.uid())` |  |
| `magic_up_brand_kits` | Users can view own Magic Up brand kits | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `magic_up_campaigns` | Users can view own Magic Up campaigns | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `magic_up_public_shares` | Users can view own Magic Up public shares | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `simulator_wizard_drafts` | Users can view own drafts | SELECT | authenticated | permissive | `(user_id = auth.uid())` |  |
| `saved_filters` | Users can view own filters | SELECT | authenticated | permissive | `(user_id = auth.uid())` |  |
| `user_token_revocations` | Users can view own revocation | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `scheduled_reports` | Users can view own scheduled reports | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `voice_command_logs` | Users can view own voice logs | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `magic_up_reactions` | Users can view reactions on own Magic Up generations | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `mockup_templates` | Users delete own mockup templates | DELETE | public | permissive | `(auth.uid() = user_id)` |  |
| `mockup_templates` | Users insert own mockup templates | INSERT | public | permissive |  | `(auth.uid() = user_id)` |
| `favorite_items` | Users manage own favorite items | ALL | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `favorite_lists` | Users manage own favorite lists | ALL | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `favorite_items_trash` | Users manage own trash | ALL | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `mockup_templates` | Users update own mockup templates | UPDATE | public | permissive | `(auth.uid() = user_id)` |  |
| `mockup_templates` | Users view own mockup templates | SELECT | public | permissive | `(auth.uid() = user_id)` |  |
| `conversation_audit_logs` | Usuários podem criar seus próprios logs de conversa | INSERT | authenticated | permissive |  | `(auth.uid() = user_id)` |
| `conversation_audit_logs` | Usuários podem ver seus próprios logs de conversa | SELECT | authenticated | permissive | `(auth.uid() = user_id)` |  |
| `admin_audit_log_old` | admin_audit_log_select_policy | SELECT | authenticated | permissive | `public.is_supervisor_or_above(auth.uid())` |  |
| `discount_approval_requests` | dar_delete_scope | DELETE | authenticated | permissive | `public.can_view_all_sales()` |  |
| `discount_approval_requests` | dar_select_scope | SELECT | authenticated | permissive | `(public.can_view_all_sales() OR public.has_role(auth.uid(), 'supervisor'::public.app_role) OR (seller_id = auth.uid()))` |  |
| `discount_approval_requests` | dar_update_scope | UPDATE | authenticated | permissive | `(public.can_view_all_sales() OR public.has_role(auth.uid(), 'supervisor'::public.app_role))` | `(public.can_view_all_sales() OR public.has_role(auth.uid(), 'supervisor'::public.app_role))` |
| `order_item_personalizations` | order_item_p_select_scope | SELECT | public | permissive | `(EXISTS ( SELECT 1 FROM (public.order_items oi JOIN public.orders o ON ((o.id = oi.order_id))) WHERE ((oi.id = order_item_personalizations.order_item_id) AND ((o.seller_id = auth.uid()) OR public.can_view_all_sales()))))` |  |
| `orders` | orders_delete_scope | DELETE | authenticated | permissive | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |  |
| `orders` | orders_insert_scope | INSERT | authenticated | permissive |  | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |
| `orders` | orders_manage_v10 | ALL | authenticated | permissive | `(seller_id = auth.uid())` | `(seller_id = auth.uid())` |
| `orders` | orders_select_scope | SELECT | authenticated | permissive | `(public.can_view_all_sales() OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT public.get_user_org_ids(auth.uid()) AS get_user_org_ids)))) OR (seller_id = auth.uid()))` |  |
| `orders` | orders_update_scope | UPDATE | authenticated | permissive | `(public.can_view_all_sales() OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT public.get_user_org_ids(auth.uid()) AS get_user_org_ids)))) OR (seller_id = auth.uid()))` | `(public.can_view_all_sales() OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT public.get_user_org_ids(auth.uid()) AS get_user_org_ids)))) OR (seller_id = auth.uid()))` |
| `quote_approval_tokens` | qatokens_delete_scope | DELETE | authenticated | permissive | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |  |
| `quote_approval_tokens` | qatokens_insert_scope | INSERT | authenticated | permissive |  | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |
| `quote_approval_tokens` | qatokens_select_scope | SELECT | authenticated | permissive | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |  |
| `quote_approval_tokens` | qatokens_update_scope | UPDATE | authenticated | permissive | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |
| `quote_comments` | qcomments_insert_scope | INSERT | authenticated | permissive |  | `((user_id = auth.uid()) AND (public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM public.quotes q WHERE (((q.id)::text = quote_comments.quote_id) AND ((q.seller_id = auth.uid()) OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((q.organization_id IS NULL) OR (q.organization_id IN …` |
| `quote_templates` | qtemplates_delete_scope | DELETE | authenticated | permissive | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |  |
| `quote_templates` | qtemplates_insert_scope | INSERT | authenticated | permissive |  | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |
| `quote_templates` | qtemplates_select_scope | SELECT | authenticated | permissive | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |  |
| `quote_templates` | qtemplates_update_scope | UPDATE | authenticated | permissive | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |
| `quote_item_personalizations` | quote_item_personalizations_delete_scope | DELETE | public | permissive | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM (public.quote_items qi JOIN public.quotes q ON ((q.id = qi.quote_id))) WHERE ((qi.id = quote_item_personalizations.quote_item_id) AND (q.seller_id = auth.uid())))))` |  |
| `quote_item_personalizations` | quote_item_personalizations_insert_scope | INSERT | public | permissive |  | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM (public.quote_items qi JOIN public.quotes q ON ((q.id = qi.quote_id))) WHERE ((qi.id = quote_item_personalizations.quote_item_id) AND (q.seller_id = auth.uid())))))` |
| `quote_item_personalizations` | quote_item_personalizations_select_scope | SELECT | public | permissive | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM (public.quote_items qi JOIN public.quotes q ON ((q.id = qi.quote_id))) WHERE ((qi.id = quote_item_personalizations.quote_item_id) AND ((q.seller_id = auth.uid()) OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((q.organizatio …` |  |
| `quote_item_personalizations` | quote_item_personalizations_update_scope | UPDATE | public | permissive | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM (public.quote_items qi JOIN public.quotes q ON ((q.id = qi.quote_id))) WHERE ((qi.id = quote_item_personalizations.quote_item_id) AND ((q.seller_id = auth.uid()) OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((q.organizatio …` | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM (public.quote_items qi JOIN public.quotes q ON ((q.id = qi.quote_id))) WHERE ((qi.id = quote_item_personalizations.quote_item_id) AND ((q.seller_id = auth.uid()) OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((q.organizatio …` |
| `quote_items` | quote_items_delete_scope | DELETE | public | permissive | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM public.quotes q WHERE ((q.id = quote_items.quote_id) AND (q.seller_id = auth.uid())))))` |  |
| `quote_items` | quote_items_insert_scope | INSERT | public | permissive |  | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM public.quotes q WHERE ((q.id = quote_items.quote_id) AND (q.seller_id = auth.uid())))))` |
| `quote_items` | quote_items_select_scope | SELECT | public | permissive | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM public.quotes q WHERE ((q.id = quote_items.quote_id) AND ((q.seller_id = auth.uid()) OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((q.organization_id IS NULL) OR (q.organization_id IN ( SELECT public.get_user_org_ids(auth. …` |  |
| `quote_items` | quote_items_update_scope | UPDATE | public | permissive | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM public.quotes q WHERE ((q.id = quote_items.quote_id) AND ((q.seller_id = auth.uid()) OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((q.organization_id IS NULL) OR (q.organization_id IN ( SELECT public.get_user_org_ids(auth. …` | `(public.can_view_all_sales() OR (EXISTS ( SELECT 1 FROM public.quotes q WHERE ((q.id = quote_items.quote_id) AND ((q.seller_id = auth.uid()) OR (public.has_role(auth.uid(), 'supervisor'::public.app_role) AND ((q.organization_id IS NULL) OR (q.organization_id IN ( SELECT public.get_user_org_ids(auth. …` |
| `quotes` | quotes_delete_scope | DELETE | authenticated | permissive | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |  |
| `quotes` | quotes_insert_scope | INSERT | authenticated | permissive |  | `(public.can_view_all_sales() OR (seller_id = auth.uid()))` |
| `quotes` | coordenador_le | SELECT | authenticated | permissive | `(select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.user_is_org_member(organization_id)` |  |
| `quote_items` | coordenador_le | SELECT | authenticated | permissive | `(select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(quote_id)` |  |
| `quote_versions` | coordenador_le | SELECT | authenticated | permissive | `(select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(quote_id)` |  |
| `quote_history` | coordenador_le | SELECT | authenticated | permissive | `(select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(quote_id)` |  |
| `discount_approval_requests` | coordenador_le | SELECT | authenticated | permissive | `(select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and public.coordenador_ve_orcamento(quote_id)` |  |
| `quote_item_personalizations` | coordenador_le | SELECT | authenticated | permissive | `(select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and exists ( select 1 from public.quote_items i where i.id = quote_item_id and public.coordenador_ve_orcamento(i.quote_id))` |  |
| `discount_approval_audit` | coordenador_le | SELECT | authenticated | permissive | `(select public.has_role(auth.uid(), 'coordenador'::public.app_role)) and exists ( select 1 from public.discount_approval_requests r where r.id = request_id and public.coordenador_ve_orcamento(r.quote_id))` |  |
| `engraving_supply_settings` | engraving_supply_settings_ler | SELECT | authenticated | permissive | `public.is_admin((select auth.uid()))` |  |
| `engraving_supply_settings` | engraving_supply_settings_alterar | UPDATE | authenticated | permissive | `public.is_admin((select auth.uid()))` | `public.is_admin((select auth.uid()))` |
| `engraving_supply_rules` | engraving_supply_rules_ler | SELECT | authenticated | permissive | `public.is_admin((select auth.uid()))` |  |
| `engraving_supply_rules` | engraving_supply_rules_criar | INSERT | authenticated | permissive |  | `public.is_admin((select auth.uid()))` |
| `engraving_supply_rules` | engraving_supply_rules_alterar | UPDATE | authenticated | permissive | `public.is_admin((select auth.uid()))` | `public.is_admin((select auth.uid()))` |
| `engraving_supply_rules_history` | engraving_supply_rules_history_ler | SELECT | authenticated | permissive | `public.is_admin((select auth.uid()))` |  |
| `discount_approval_requests` | dar_insert_scope | INSERT | authenticated | permissive |  | `seller_id = (select auth.uid())` |
| `sourced_item_settings` | sourced_item_settings_ler | SELECT | authenticated | permissive | `public.is_supervisor_or_above((select auth.uid()))` |  |
| `sourced_item_settings` | sourced_item_settings_alterar | UPDATE | authenticated | permissive | `public.is_admin((select auth.uid()))` | `public.is_admin((select auth.uid()))` |
| `sourced_item_cost_sellers` | sourced_item_cost_sellers_ler | SELECT | authenticated | permissive | `user_id = (select auth.uid()) or public.is_admin((select auth.uid()))` |  |
| `sourced_item_cost_sellers` | sourced_item_cost_sellers_criar | INSERT | authenticated | permissive |  | `public.is_admin((select auth.uid()))` |
| `sourced_item_cost_sellers` | sourced_item_cost_sellers_alterar | UPDATE | authenticated | permissive | `public.is_admin((select auth.uid()))` | `public.is_admin((select auth.uid()))` |
| `sourced_items` | sourced_items_ler | SELECT | authenticated | permissive | `public.user_is_org_member(organization_id)` |  |
| `sourced_item_costs` | sourced_item_costs_ler | SELECT | authenticated | permissive | `public.is_supervisor_or_above((select auth.uid())) or (source = 'vendedor' and informed_by = (select auth.uid()) and (select public.fn_pode_informar_custo()))` |  |
| `sourced_item_requests` | sourced_item_requests_ler | SELECT | authenticated | permissive | `exists (select 1 from public.quotes q where q.id = quote_id)` |  |
| `quote_item_decisions` | quote_item_decisions_ler | SELECT | authenticated | permissive | `public.is_supervisor_or_above((select auth.uid()))` |  |
| `storage.objects` | cotacoes_de_item_ler | SELECT | authenticated | permissive | `bucket_id = 'cotacoes-de-item' and (split_part(name, '/', 1) = (select auth.uid())::text or public.is_supervisor_or_above((select auth.uid())))` |  |
| `archive.collection_item_reactions` | Public can view reactions for public collections | SELECT | public | permissive | `((EXISTS ( SELECT 1 FROM "public"."collections" "c" WHERE (("c"."id" = "collection_item_reactions"."collection_id") AND ("c"."is_public" = true) AND ("c"."share_token" IS NOT NULL) AND (("c"."share_expires_at" IS NULL) OR ("c"."share_expires_at" > "now"()))))) OR (EXISTS ( SELECT 1 FROM "public"."co …` |  |
| `archive.collection_item_reactions` | Service role inserts reactions | INSERT | public | permissive |  | `false` |
| `archive.comparison_reactions` | anyone_read_comparison_reactions | SELECT | public | permissive | `(EXISTS ( SELECT 1 FROM "public"."user_comparisons" "uc" WHERE (("uc"."id" = "comparison_reactions"."comparison_id") AND ("uc"."is_public" = true) AND (("uc"."share_expires_at" IS NULL) OR ("uc"."share_expires_at" > "now"())))))` |  |
| `archive.category_relationships` | category_relationships_select_org | SELECT | public | permissive | `"public"."user_belongs_to_org"("organization_id")` |  |
| `archive.comparison_reactions` | no_direct_insert_reactions | INSERT | public | permissive |  | `false` |
| `archive.order_item_personalizations` | order_item_p_select_scope | SELECT | public | permissive | `(EXISTS ( SELECT 1 FROM ("public"."order_items" "oi" JOIN "public"."orders" "o" ON (("o"."id" = "oi"."order_id"))) WHERE (("oi"."id" = "order_item_personalizations"."order_item_id") AND (("o"."seller_id" = ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid")) OR "public"."can_view_all_sales"()))))` |  |
| `archive.user_filter_presets` | user_filter_presets_delete | DELETE | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `archive.user_filter_presets` | user_filter_presets_insert | INSERT | public | permissive |  | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |
| `archive.user_filter_presets` | user_filter_presets_select | SELECT | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `archive.user_filter_presets` | user_filter_presets_update | UPDATE | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |
| `frontend_telemetry` | Admins can read telemetry | SELECT | public | permissive | `"public"."is_admin"("auth"."uid"())` |  |
| `webhook_deliveries` | Admins delete webhook_deliveries | DELETE | public | permissive | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `mockup_prompt_history` | Admins insert prompt history | INSERT | public | permissive |  | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `outbound_webhooks` | Admins manage outbound_webhooks | ALL | public | permissive | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `mockup_prompt_configs` | Admins manage prompt configs | ALL | public | permissive | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `webhook_deliveries` | Admins read webhook_deliveries | SELECT | public | permissive | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `mockup_prompt_history` | Admins view prompt history | SELECT | public | permissive | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `commemorative_dates` | Anyone can view active commemorative dates | SELECT | public | permissive | `("is_active" = true)` |  |
| `variant_commemorative_dates` | Anyone can view variant commemorative dates | SELECT | public | permissive | `true` |  |
| `mcp_key_auto_revocations` | Devs can view auto-revocations | SELECT | public | permissive | `"public"."is_dev"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `system_error_logs` | Users can insert their own error logs | INSERT | public | permissive |  | `(("auth"."uid"() = "user_id") OR ("user_id" IS NULL))` |
| `quote_drafts` | Users can manage own drafts | ALL | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `user_known_devices` | Users can manage their own devices | ALL | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `user_search_history` | Users can manage their own search history | ALL | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |
| `geo_allowed_countries` | Users can view allowed countries | SELECT | public | permissive | `true` |  |
| `step_up_audit_log` | Users can view own audit logs | SELECT | public | permissive | `("public"."is_dev"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid")) OR (( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id"))` |  |
| `step_up_challenges` | Users can view own challenges | SELECT | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `step_up_tokens` | Users can view own tokens | SELECT | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `system_error_logs` | Users can view their own error logs | SELECT | public | permissive | `("auth"."uid"() = "user_id")` |  |
| `collection_items_trash` | Users delete own collection trash | DELETE | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `collection_items_trash` | Users insert own collection trash | INSERT | public | permissive |  | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |
| `user_preferences` | Users insert own preferences | INSERT | public | permissive |  | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |
| `user_preferences` | Users update own preferences | UPDATE | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |
| `collection_items_trash` | Users view own collection trash | SELECT | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `user_preferences` | Users view own preferences | SELECT | public | permissive | `(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") = "user_id")` |  |
| `ai_function_routing` | ai_function_routing_dev_all | ALL | public | permissive | `"public"."is_dev"()` | `"public"."is_dev"()` |
| `ai_models` | ai_models_dev_all | ALL | public | permissive | `"public"."is_dev"()` | `"public"."is_dev"()` |
| `ai_providers` | ai_providers_dev_all | ALL | public | permissive | `"public"."is_dev"()` | `"public"."is_dev"()` |
| `ai_routing_decisions` | ai_routing_decisions_dev_read | SELECT | public | permissive | `("public"."is_dev"() OR "public"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'supervisor'::"public"."app_role") OR "public"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'admin'::"public"."app_role"))` |  |
| `ai_usage_logs` | ai_usage_logs_user_own | SELECT | public | permissive | `("public"."is_dev"() OR "public"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'admin'::"public"."app_role") OR "public"."has_role"(( SELECT "auth"."uid"() AS "uid"), 'supervisor'::"public"."app_role") OR ("user_id" = ( SELECT "auth"."uid"() AS "uid")))` |  |
| `categories` | categories_delete | DELETE | public | permissive | `("organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner'::"public"."org_role", 'admin'::"public"."org_role"])))))` |  |
| `categories` | categories_insert | INSERT | public | permissive |  | `("organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner'::"public"."org_role", 'admin'::"public"."org_role"])))))` |
| `categories` | categories_update | UPDATE | public | permissive | `("organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner'::"public"."org_role", 'admin'::"public"."org_role"])))))` | `("organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner'::"public"."org_role", 'admin'::"public"."org_role"])))))` |
| `category_attributes` | category_attributes_follows_category | ALL | public | permissive | `("category_id" IN ( SELECT "categories"."id" FROM "public"."categories" WHERE ("categories"."organization_id" IN ( SELECT "user_organizations"."organization_id" FROM "public"."user_organizations" WHERE ("user_organizations"."user_id" = ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))))))` |  |
| `commemorative_date_colors` | cdc_admin_delete | DELETE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `commemorative_date_colors` | cdc_admin_insert | INSERT | public | permissive |  | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `commemorative_date_colors` | cdc_admin_update | UPDATE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `commemorative_date_colors` | cdc_select | SELECT | public | permissive | `true` |  |
| `commemorative_date_exclusions` | cde_admin_delete | DELETE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `commemorative_date_exclusions` | cde_admin_insert | INSERT | public | permissive |  | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `commemorative_date_exclusions` | cde_admin_update | UPDATE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `commemorative_date_exclusions` | cde_select | SELECT | public | permissive | `true` |  |
| `color_equivalences` | color_equivalences_select_org | SELECT | public | permissive | `"public"."user_belongs_to_org"("organization_id")` |  |
| `color_groups` | color_groups_delete_own_org | DELETE | public | permissive | `"public"."user_belongs_to_org"("organization_id")` |  |
| `color_groups` | color_groups_insert_own_org | INSERT | public | permissive |  | `"public"."user_belongs_to_org"("organization_id")` |
| `color_groups` | color_groups_update_own_org | UPDATE | public | permissive | `"public"."user_belongs_to_org"("organization_id")` | `"public"."user_belongs_to_org"("organization_id")` |
| `color_nuances` | color_nuances_own_org | ALL | public | permissive | `"public"."user_belongs_to_org"("organization_id")` | `"public"."user_belongs_to_org"("organization_id")` |
| `color_variations` | color_variations_own_org | ALL | public | permissive | `"public"."user_belongs_to_org"("organization_id")` | `"public"."user_belongs_to_org"("organization_id")` |
| `commemorative_dates` | commemorative_dates_admin_delete | DELETE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `commemorative_dates` | commemorative_dates_admin_insert | INSERT | public | permissive |  | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `commemorative_dates` | commemorative_dates_admin_update | UPDATE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `material_groups` | material_groups_delete_own_org | DELETE | public | permissive | `"public"."user_belongs_to_org"("organization_id")` |  |
| `material_groups` | material_groups_insert_own_org | INSERT | public | permissive |  | `"public"."user_belongs_to_org"("organization_id")` |
| `material_groups` | material_groups_select_own_org | SELECT | public | permissive | `"public"."user_belongs_to_org"("organization_id")` |  |
| `material_groups` | material_groups_update_own_org | UPDATE | public | permissive | `"public"."user_belongs_to_org"("organization_id")` | `"public"."user_belongs_to_org"("organization_id")` |
| `mockup_credits` | mc_admin_delete | DELETE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `mockup_credits` | mc_admin_insert | INSERT | public | permissive |  | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `mockup_credits` | mc_admin_update | UPDATE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `mcp_full_grantors` | mcp_full_grantors_admin_delete | DELETE | public | permissive | `"public"."is_admin_strict"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `mcp_full_grantors` | mcp_full_grantors_admin_update | UPDATE | public | permissive | `"public"."is_admin_strict"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin_strict"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `mcp_full_grantors` | mcp_full_grantors_admin_write | INSERT | public | permissive |  | `"public"."is_admin_strict"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `mockup_templates` | mt_admin_delete | DELETE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `mockup_templates` | mt_admin_insert | INSERT | public | permissive |  | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `mockup_templates` | mt_admin_update | UPDATE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `notification_templates` | notification_templates_delete | DELETE | public | permissive | `false` |  |
| `notification_templates` | notification_templates_insert | INSERT | public | permissive |  | `false` |
| `notification_templates` | notification_templates_update | UPDATE | public | permissive | `false` |  |
| `order_items` | order_items_delete | DELETE | public | permissive | `(EXISTS ( SELECT 1 FROM "public"."orders" "o" WHERE (("o"."id" = "order_items"."order_id") AND "public"."is_org_owner_or_admin"("o"."organization_id"))))` |  |
| `organization_members` | org_members_admin_delete | DELETE | public | permissive | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `organization_members` | org_members_admin_update | UPDATE | public | permissive | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_admin"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `organizations` | org_select_members | SELECT | public | permissive | `(EXISTS ( SELECT 1 FROM "public"."user_organizations" "uo" WHERE (("uo"."organization_id" = "organizations"."id") AND ("uo"."user_id" = ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid")))))` |  |
| `ownership_audit_reports` | ownership_audit_reports_admin_delete | DELETE | public | permissive | `("public"."has_role"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"), 'admin'::"public"."app_role") OR "public"."has_role"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"), 'dev'::"public"."app_role"))` |  |
| `ownership_audit_reports` | ownership_audit_reports_admin_insert | INSERT | public | permissive |  | `("public"."has_role"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"), 'admin'::"public"."app_role") OR "public"."has_role"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"), 'dev'::"public"."app_role"))` |
| `permissions` | permissions_dev_delete | DELETE | public | permissive | `"public"."is_dev"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| `permissions` | permissions_dev_insert | INSERT | public | permissive |  | `"public"."is_dev"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `permissions` | permissions_dev_update | UPDATE | public | permissive | `"public"."is_dev"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` | `"public"."is_dev"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |
| `product_category_assignments` | product_category_assignments_select_org | SELECT | public | permissive | `(EXISTS ( SELECT 1 FROM "public"."products" "p" WHERE (("p"."id" = "product_category_assignments"."product_id") AND ("p"."organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE ("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")))))))` |  |
| `product_customization_prices` | product_customization_prices_read_all | SELECT | public | permissive | `true` |  |
| `product_faqs` | product_faqs_public_read | SELECT | public | permissive | `("is_active" = true)` |  |
| `product_images` | product_images_delete | DELETE | public | permissive | `(EXISTS ( SELECT 1 FROM "public"."products" "p" WHERE (("p"."id" = "product_images"."product_id") AND ("p"."organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner'::" …` |  |
| `product_included_packagings` | product_included_packagings_public_read | SELECT | public | permissive | `true` |  |
| `product_kit_components` | product_kit_components_delete | DELETE | public | permissive | `(EXISTS ( SELECT 1 FROM "public"."products" "p" WHERE (("p"."id" = "product_kit_components"."kit_product_id") AND "public"."is_org_owner_or_admin"("p"."organization_id"))))` |  |
| `product_packaging_compatibility` | product_packaging_compatibility_public_read | SELECT | public | permissive | `true` |  |
| `product_packaging` | product_packaging_read_all | SELECT | public | permissive | `true` |  |
| `product_print_positions` | product_print_positions_read_all | SELECT | public | permissive | `true` |  |
| `product_relationships` | product_relationships_public_read | SELECT | public | permissive | `true` |  |
| `product_variants` | product_variants_delete | DELETE | public | permissive | `(EXISTS ( SELECT 1 FROM "public"."products" "p" WHERE (("p"."id" = "product_variants"."product_id") AND ("p"."organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner': …` |  |
| `product_videos` | product_videos_delete | DELETE | public | permissive | `(EXISTS ( SELECT 1 FROM "public"."products" "p" WHERE (("p"."id" = "product_videos"."product_id") AND "public"."is_org_owner_or_admin"("p"."organization_id"))))` |  |
| `product_videos` | product_videos_select | SELECT | public | permissive | `(("is_active" = true) OR (( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") IS NOT NULL))` |  |
| `products` | products_insert | INSERT | public | permissive |  | `("organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner'::"public"."org_role", 'admin'::"public"."org_role"])))))` |
| `products` | products_update | UPDATE | public | permissive | `("organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner'::"public"."org_role", 'admin'::"public"."org_role"])))))` | `("organization_id" IN ( SELECT "uo"."organization_id" FROM "public"."user_organizations" "uo" WHERE (("uo"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("uo"."role" = ANY (ARRAY['owner'::"public"."org_role", 'admin'::"public"."org_role"])))))` |
| `product_similarity_groups` | psg_public_read | SELECT | public | permissive | `true` |  |
| `product_similarity_group_members` | psgm_public_read | SELECT | public | permissive | `true` |  |
| `personalization_techniques` | pt_admin_delete | DELETE | public | permissive | `"public"."is_admin_or_above"(( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid"))` |  |
| … +737 linhas — lista completa em `context.json` | | | | | | |

## C. Restrições de dados (obrigatório / único / default / CHECK / FK / calculada)

| Tabela | Coluna | Regra |
|---|---|---|
| `optimization_queue` | `id` | PK; default gen_random_uuid() |
| `optimization_queue` | `title` | obrigatório |
| `optimization_queue` | `category` | default 'performance' |
| `optimization_queue` | `priority` | default 100 |
| `optimization_queue` | `status` | default 'pending' |
| `optimization_queue` | `created_at` | default now() |
| `optimization_queue` | `updated_at` | default now() |
| `optimization_queue` | `(tabela)` | CONSTRAINT optimization_queue_status_check CHECK (status IN ('pending','running','done','failed','skipped','blocked')) |
| `quotes` | `id` | PK; default gen_random_uuid() |
| `quotes` | `quote_number` | default '' |
| `quotes` | `client_name` | default '' |
| `quotes` | `organization_id` | obrigatório |
| `quotes` | `status` | default 'draft' |
| `quotes` | `subtotal` | default 0 |
| `quotes` | `discount_percent` | default 0 |
| `quotes` | `discount_amount` | default 0 |
| `quotes` | `total` | default 0 |
| `quotes` | `negotiation_markup_percent` | default 0 |
| `quotes` | `real_discount_percent` | default 0 |
| `quotes` | `shipping_cost` | default 0 |
| `product_variants` | `id` | PK; default gen_random_uuid() |
| `product_variants` | `product_id` | obrigatório; FK → products.id ON DELETE CASCADE |
| `product_variants` | `sku` | obrigatório; único |
| `product_variants` | `name` | obrigatório |
| `product_variants` | `attributes` | obrigatório |
| `product_variants` | `price_adjustment` | default 0 |
| `product_variants` | `stock_quantity` | default 0 |
| `product_variants` | `images` | default '[]' |
| `product_variants` | `is_active` | default true |
| `product_variants` | `created_at` | default NOW() |
| `product_variants` | `updated_at` | default NOW() |
| `product_variants` | `(tabela)` | constraint chk_pv_stock_quantity_nonneg CHECK (stock_quantity >= 0), ADD CONSTRAINT chk_pv_next_quantities_nonneg CHECK ( next_quantity_1 >= 0 AND next_quantity_2 >= 0 AND next_quantity_3 >= 0 AND next_quantity_4 >= 0 AND next_quantity_5 >= 0 AND next_quantity_6 >= 0) |
| `product_variants` | `(tabela)` | constraint chk_pv_capacity_ml_positive CHECK (capacity_ml > 0) |
| `product_variants` | `(tabela)` | constraint product_variants_promo_code_formato CHECK (promo_code IS NULL OR promo_code ~ '^[A-Z]{2,4}-[0-9]{4,6}-[A-Z]{3}(-[A-Z0-9]{1,5})?$'), ADD CONSTRAINT product_variants_promo_code_livro_fkey FOREIGN KEY (promo_code, id) REFERENCES public.product_code_registry (code, variant_id) |
| `archive._cleanup_manifest` | `id` | PK |
| `archive._cleanup_manifest` | `moved_at` | default now() |
| `archive._cleanup_manifest` | `object_type` | obrigatório |
| `archive._cleanup_manifest` | `object_name` | obrigatório |
| `archive._cleanup_manifest` | `from_schema` | default 'public' |
| `archive._cleanup_manifest` | `to_schema` | default 'archive' |
| `archive.attribute_equivalences` | `id` | default "gen_random_uuid"() |
| `archive.attribute_equivalences` | `supplier_id` | obrigatório; FK → suppliers.id |
| `archive.attribute_equivalences` | `source` | obrigatório |
| `archive.attribute_equivalences` | `supplier_attr_key` | obrigatório |
| `archive.attribute_equivalences` | `supplier_attr_value` | obrigatório |
| `archive.attribute_equivalences` | `promo_attr_key` | obrigatório |
| `archive.attribute_equivalences` | `promo_attr_value` | obrigatório |
| `archive.attribute_equivalences` | `promo_attr_type` | default 'text'::"text" |
| `archive.attribute_equivalences` | `confidence` | default 1.00 |
| `archive.attribute_equivalences` | `match_quality` | default 'manual'::"text" |
| `archive.attribute_equivalences` | `verified` | default false |
| `archive.attribute_equivalences` | `verified_by` | FK → users.id ON DELETE SET NULL |
| `archive.attribute_equivalences` | `is_active` | default true |
| `archive.attribute_equivalences` | `created_at` | default "now"() |
| `archive.attribute_equivalences` | `updated_at` | default "now"() |
| `archive.attribute_equivalences` | `(tabela)` | CONSTRAINT "attribute_equivalences_confidence_check" CHECK ((("confidence" >= (0)::numeric) AND ("confidence" <= (1)::numeric))) |
| `archive.attribute_equivalences` | `(tabela)` | CONSTRAINT "attribute_equivalences_match_quality_check" CHECK (("match_quality" = ANY (ARRAY['exact'::"text", 'partial'::"text", 'manual'::"text", 'ai_suggested'::"text"]))) |
| `archive.attribute_equivalences` | `(tabela)` | constraint attribute_equivalences_pkey PRIMARY KEY ("id") |
| `archive.attribute_equivalences` | `(tabela)` | constraint attribute_equivalences_supplier_id_supplier_attr_key_suppli_key UNIQUE ("supplier_id", "supplier_attr_key", "supplier_attr_value", "promo_attr_key") |
| `archive.attribute_equivalences` | `(tabela)` | constraint attribute_equivalences_supplier_id_fkey FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") |
| `archive.attribute_equivalences` | `(tabela)` | constraint attribute_equivalences_verified_by_fkey FOREIGN KEY ("verified_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL |
| `archive.category_relationships` | `id` | default "extensions"."uuid_generate_v4"() |
| `archive.category_relationships` | `organization_id` | obrigatório |
| `archive.category_relationships` | `parent_id` | obrigatório |
| `archive.category_relationships` | `child_id` | obrigatório |
| `archive.category_relationships` | `parent_bitrix_id` | obrigatório |
| `archive.category_relationships` | `child_bitrix_id` | obrigatório |
| `archive.category_relationships` | `parent_name` | obrigatório |
| `archive.category_relationships` | `child_name` | obrigatório |
| `archive.category_relationships` | `depth` | obrigatório |
| `archive.category_relationships` | `created_at` | default "now"() |
| `archive.category_relationships` | `(tabela)` | CONSTRAINT "category_relationships_depth_check" CHECK (("depth" >= 1)) |
| `archive.category_relationships` | `(tabela)` | constraint category_relationships_parent_id_child_id_depth_key UNIQUE ("parent_id", "child_id", "depth") |
| `archive.category_relationships` | `(tabela)` | constraint category_relationships_pkey PRIMARY KEY ("id") |
| `archive.collection_item_reactions` | `id` | default "gen_random_uuid"() |
| `archive.collection_item_reactions` | `collection_id` | obrigatório |
| `archive.collection_item_reactions` | `item_id` | obrigatório |
| `archive.collection_item_reactions` | `anon_id` | obrigatório |
| `archive.collection_item_reactions` | `emoji` | obrigatório |
| `archive.collection_item_reactions` | `created_at` | default "now"() |
| `archive.collection_item_reactions` | `(tabela)` | constraint collection_item_reactions_pkey PRIMARY KEY ("id") |
| `archive.comparison_reactions` | `id` | default "gen_random_uuid"() |
| `archive.comparison_reactions` | `comparison_id` | obrigatório |
| `archive.comparison_reactions` | `item_index` | default 0 |
| `archive.comparison_reactions` | `emoji` | obrigatório |
| `archive.comparison_reactions` | `anon_id` | obrigatório |
| `archive.comparison_reactions` | `created_at` | default "now"() |
| `archive.comparison_reactions` | `(tabela)` | constraint comparison_reactions_pkey PRIMARY KEY ("id") |
| `archive.conversation_delivery_status` | `id` | default "gen_random_uuid"() |
| `archive.conversation_delivery_status` | `event_id` | obrigatório |
| `archive.conversation_delivery_status` | `status` | default 'sent'::"text" |
| `archive.conversation_delivery_status` | `updated_at` | default "now"() |
| `archive.conversation_delivery_status` | `(tabela)` | constraint conversation_delivery_status_pkey PRIMARY KEY ("id") |
| `archive.favorite_item_reactions` | `id` | default "gen_random_uuid"() |
| `archive.favorite_item_reactions` | `item_id` | obrigatório; FK → favorite_items.id ON DELETE CASCADE |
| `archive.favorite_item_reactions` | `list_id` | obrigatório; FK → favorite_lists.id ON DELETE CASCADE |
| `archive.favorite_item_reactions` | `anon_id` | obrigatório |
| `archive.favorite_item_reactions` | `emoji` | obrigatório |
| `archive.favorite_item_reactions` | `created_at` | default "now"() |
| `archive.favorite_item_reactions` | `(tabela)` | CONSTRAINT "favorite_item_reactions_emoji_check" CHECK (("emoji" = ANY (ARRAY['👍'::"text", '❤️'::"text", '🔥'::"text", '💡'::"text"]))) |
| `archive.favorite_item_reactions` | `(tabela)` | constraint favorite_item_reactions_item_id_anon_id_emoji_key UNIQUE ("item_id", "anon_id", "emoji") |
| `archive.favorite_item_reactions` | `(tabela)` | constraint favorite_item_reactions_pkey PRIMARY KEY ("id") |
| `archive.favorite_item_reactions` | `(tabela)` | constraint favorite_item_reactions_item_id_fkey FOREIGN KEY ("item_id") REFERENCES "public"."favorite_items"("id") ON DELETE CASCADE |
| `archive.favorite_item_reactions` | `(tabela)` | constraint favorite_item_reactions_list_id_fkey FOREIGN KEY ("list_id") REFERENCES "public"."favorite_lists"("id") ON DELETE CASCADE |
| `archive.magic_up_comments` | `id` | default "gen_random_uuid"() |
| `archive.magic_up_comments` | `user_id` | obrigatório |
| `archive.magic_up_comments` | `generation_id` | obrigatório |
| `archive.magic_up_comments` | `author_name` | default 'Cliente'::"text" |
| `archive.magic_up_comments` | `comment` | obrigatório |
| `archive.magic_up_comments` | `is_public` | default true |
| `archive.magic_up_comments` | `created_at` | default "now"() |
| `archive.magic_up_comments` | `(tabela)` | constraint magic_up_comments_pkey PRIMARY KEY ("id") |
| `archive.magic_up_public_shares` | `id` | default "gen_random_uuid"() |
| `archive.magic_up_public_shares` | `user_id` | obrigatório |
| `archive.magic_up_public_shares` | `share_token` | default "encode"("extensions"."gen_random_bytes"(24) |
| `archive.magic_up_public_shares` | `allow_download` | default true |
| `archive.magic_up_public_shares` | `allow_comments` | default true |
| `archive.magic_up_public_shares` | `status` | default 'active'::"text" |
| `archive.magic_up_public_shares` | `metadata` | default '{}'::"jsonb" |
| `archive.magic_up_public_shares` | `created_at` | default "now"() |
| `archive.magic_up_public_shares` | `updated_at` | default "now"() |
| `archive.magic_up_public_shares` | `(tabela)` | CONSTRAINT "magic_up_public_shares_target_check" CHECK ((("generation_id" IS NOT NULL) OR ("campaign_id" IS NOT NULL))) |
| `archive.magic_up_public_shares` | `(tabela)` | constraint magic_up_public_shares_pkey PRIMARY KEY ("id") |
| `archive.order_item_personalizations` | `id` | default "gen_random_uuid"() |
| `archive.order_item_personalizations` | `order_item_id` | obrigatório |
| `archive.order_item_personalizations` | `price_adjustment` | default 0 |
| `archive.order_item_personalizations` | `created_at` | default "now"() |
| `archive.order_item_personalizations` | `updated_at` | default "now"() |
| `archive.order_item_personalizations` | `(tabela)` | constraint order_item_personalizations_pkey PRIMARY KEY ("id") |
| `archive.product_search_logs` | `id` | default "gen_random_uuid"() |
| `archive.product_search_logs` | `query` | obrigatório |
| `archive.product_search_logs` | `filters` | default '{}'::"jsonb" |
| `archive.product_search_logs` | `results_count` | default 0 |
| `archive.product_search_logs` | `created_at` | default "now"() |
| `archive.product_search_logs` | `(tabela)` | constraint product_search_logs_pkey PRIMARY KEY ("id") |
| `archive.push_subscriptions` | `id` | default "gen_random_uuid"() |
| `archive.push_subscriptions` | `user_id` | obrigatório |
| `archive.push_subscriptions` | `endpoint` | obrigatório |
| `archive.push_subscriptions` | `keys` | obrigatório |
| `archive.push_subscriptions` | `is_active` | default true |
| `archive.push_subscriptions` | `created_at` | default "now"() |
| `archive.push_subscriptions` | `updated_at` | default "now"() |
| `archive.push_subscriptions` | `(tabela)` | constraint push_subscriptions_pkey PRIMARY KEY ("id") |
| `archive.search_queries` | `id` | default "gen_random_uuid"() |
| `archive.search_queries` | `query` | obrigatório |
| `archive.search_queries` | `clicked_product_id` | FK → products.id ON DELETE SET NULL |
| `archive.search_queries` | `created_at` | default "now"() |
| `archive.search_queries` | `(tabela)` | constraint search_queries_pkey PRIMARY KEY ("id") |
| `archive.search_queries` | `(tabela)` | constraint search_queries_clicked_product_id_fkey FOREIGN KEY ("clicked_product_id") REFERENCES "public"."products"("id") ON DELETE SET NULL |
| `archive.seo_audit_log` | `id` | default "gen_random_uuid"() |
| `archive.seo_audit_log` | `entity_type` | obrigatório |
| `archive.seo_audit_log` | `entity_id` | obrigatório |
| `archive.seo_audit_log` | `seo_score` | obrigatório |
| `archive.seo_audit_log` | `issues` | default '[]'::"jsonb" |
| `archive.seo_audit_log` | `warnings` | default '[]'::"jsonb" |
| `archive.seo_audit_log` | `passed_checks` | default '[]'::"jsonb" |
| `archive.seo_audit_log` | `suggestions` | default '[]'::"jsonb" |
| `archive.seo_audit_log` | `audited_at` | default "now"() |
| `archive.seo_audit_log` | `audit_trigger` | default 'manual'::"text" |
| `archive.seo_audit_log` | `(tabela)` | CONSTRAINT "seo_audit_log_audit_trigger_check" CHECK (("audit_trigger" = ANY (ARRAY['manual'::"text", 'insert'::"text", 'update'::"text", 'scheduled'::"text"]))) |
| `archive.seo_audit_log` | `(tabela)` | CONSTRAINT "seo_audit_log_entity_type_check" CHECK (("entity_type" = ANY (ARRAY['product'::"text", 'category'::"text", 'article'::"text", 'page'::"text"]))) |
| `archive.seo_audit_log` | `(tabela)` | constraint seo_audit_log_pkey PRIMARY KEY ("id") |
| `archive.sm_worker_partitions` | `id` | default "nextval"('"archive"."sm_worker_partitions_id_seq"'::"regclass") |
| `archive.sm_worker_partitions` | `worker_id` | obrigatório |
| `archive.sm_worker_partitions` | `total_skus` | default 0 |
| `archive.sm_worker_partitions` | `total_images` | default 0 |
| `archive.sm_worker_partitions` | `total_uploaded` | default 0 |
| `archive.sm_worker_partitions` | `total_errors` | default 0 |
| `archive.sm_worker_partitions` | `status` | default 'pending'::"text" |
| `archive.sm_worker_partitions` | `invocation_count` | default 0 |
| `archive.sm_worker_partitions` | `created_at` | default "now"() |
| `archive.sm_worker_partitions` | `(tabela)` | constraint sm_worker_partitions_pkey PRIMARY KEY ("id") |
| `archive.sm_worker_partitions` | `(tabela)` | constraint sm_worker_partitions_worker_id_key UNIQUE ("worker_id") |
| `archive.supplier_field_priority` | `id` | default "gen_random_uuid"() |
| `archive.supplier_field_priority` | `target_table` | obrigatório |
| `archive.supplier_field_priority` | `target_field` | obrigatório |
| `archive.supplier_field_priority` | `supplier_id` | obrigatório; FK → suppliers.id |
| `archive.supplier_field_priority` | `priority` | obrigatório |
| `archive.supplier_field_priority` | `is_active` | default true |
| `archive.supplier_field_priority` | `created_at` | default "now"() |
| `archive.supplier_field_priority` | `(tabela)` | constraint supplier_field_priority_pkey PRIMARY KEY ("id") |
| `archive.supplier_field_priority` | `(tabela)` | constraint uq_field_priority UNIQUE ("target_table", "target_field", "supplier_id") |
| `archive.supplier_field_priority` | `(tabela)` | constraint supplier_field_priority_supplier_id_fkey FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") |
| `archive.system_changelog` | `id` | default "gen_random_uuid"() |
| `archive.system_changelog` | `executed_at` | default "now"() |
| `archive.system_changelog` | `step_number` | obrigatório |
| `archive.system_changelog` | `category` | obrigatório |
| `archive.system_changelog` | `title` | obrigatório |
| `archive.system_changelog` | `executed_by` | default 'ai_audit_2026_04_23'::"text" |
| `archive.system_changelog` | `metadata` | default '{}'::"jsonb" |
| `archive.system_changelog` | `(tabela)` | constraint system_changelog_pkey PRIMARY KEY ("id") |
| `archive.user_allowed_ips` | `id` | default "gen_random_uuid"() |
| `archive.user_allowed_ips` | `user_id` | obrigatório; FK → users.id ON DELETE CASCADE |
| `archive.user_allowed_ips` | `ip_address` | obrigatório |
| `archive.user_allowed_ips` | `is_active` | default true |
| `archive.user_allowed_ips` | `created_by` | FK → users.id ON DELETE SET NULL |
| `archive.user_allowed_ips` | `created_at` | default "now"() |
| `archive.user_allowed_ips` | `(tabela)` | constraint user_allowed_ips_pkey PRIMARY KEY ("id") |
| `archive.user_allowed_ips` | `(tabela)` | constraint user_allowed_ips_user_ip_unique UNIQUE ("user_id", "ip_address") |
| `archive.user_allowed_ips` | `(tabela)` | constraint user_allowed_ips_created_by_fkey FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL |
| `archive.user_allowed_ips` | `(tabela)` | constraint user_allowed_ips_user_id_fkey FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE |
| `archive.user_filter_presets` | `id` | default "gen_random_uuid"() |
| `archive.user_filter_presets` | `user_id` | obrigatório |
| `archive.user_filter_presets` | `preset_name` | obrigatório |
| `archive.user_filter_presets` | `filters` | obrigatório |
| `archive.user_filter_presets` | `is_global` | default false |
| `archive.user_filter_presets` | `usage_count` | default 0 |
| `archive.user_filter_presets` | `created_at` | default "now"() |
| `archive.user_filter_presets` | `updated_at` | default "now"() |
| `archive.user_filter_presets` | `(tabela)` | constraint user_filter_presets_pkey PRIMARY KEY ("id") |
| `cf_recon.action_log` | `id` | PK |
| `cf_recon.action_log` | `acted_at` | default now() |
| `cf_recon.action_log` | `actor` | default 'claude' |
| `cf_recon.action_log` | `action` | obrigatório |
| `cf_recon.action_log` | `reversible` | default true |
| `cf_recon.cf_ghost_check_queue` | `image_id` | PK |
| `cf_recon.cf_ghost_check_queue` | `status` | default 'pending'; CHECK status IN ('pending','checked_alive','checked_dead','error') |
| `cf_recon.cf_ghost_check_queue` | `attempts` | default 0 |
| `cf_recon.cf_ghost_check_queue` | `enqueued_at` | default now() |
| `cf_recon.cf_ghost_check_queue` | `(tabela)` | checked_at timestamptz |
| `cf_recon.cf_ghost_check_queue` | `(tabela)` | constraint cf_ghost_check_queue_status_check CHECK (status = ANY (ARRAY[ 'pending'::text, 'checked_alive'::text, 'checked_dead'::text, 'error'::text, 'false_positive'::text ])) |
| `cf_recon.cf_image` | `image_id` | PK |
| `cf_recon.cf_image` | `first_seen_at` | default now() |
| `cf_recon.cf_image` | `last_seen_at` | default now() |
| `cf_recon.crawl_run` | `id` | PK; default gen_random_uuid() |
| `cf_recon.crawl_run` | `started_at` | default now() |
| `cf_recon.crawl_run` | `pages_scanned` | default 0 |
| `cf_recon.crawl_run` | `images_seen` | default 0 |
| `cf_recon.crawl_run` | `status` | default 'running'; CHECK status in ('running','completed','failed','partial') |
| `cf_recon.metric_snapshot` | `id` | PK |
| `cf_recon.metric_snapshot` | `taken_at` | default now() |
| `cf_recon.metric_snapshot` | `metrics` | obrigatório |
| `cf_recon.remediation` | `id` | PK |
| `cf_recon.remediation` | `created_at` | default now() |
| `cf_recon.remediation` | `kind` | obrigatório |
| `cf_recon.remediation` | `status` | default 'open'; CHECK status in ('open','in_progress','done','wontfix') |
| `classification_audit.category_suggestions` | `id` | default "nextval"('"classification_audit"."category_suggestions_id_seq"'::"regclass") |
| `classification_audit.category_suggestions` | `product_id` | obrigatório |
| `classification_audit.category_suggestions` | `category_id` | obrigatório |
| `classification_audit.category_suggestions` | `score` | obrigatório |
| `classification_audit.category_suggestions` | `matches` | obrigatório |
| `classification_audit.category_suggestions` | `already_assigned` | obrigatório |
| `classification_audit.category_suggestions` | `is_primary_now` | obrigatório |
| `classification_audit.category_suggestions` | `category_level` | obrigatório |
| `classification_audit.category_suggestions` | `computed_at` | default "now"() |
| `classification_audit.category_suggestions` | `(tabela)` | constraint category_suggestions_pkey PRIMARY KEY ("id") |
| `classification_audit.category_suggestions` | `(tabela)` | constraint category_suggestions_product_id_category_id_key UNIQUE ("product_id", "category_id") |
| `prod_audit.category_keywords` | `category_id` | obrigatório |
| `prod_audit.category_keywords` | `is_client_segment` | default false |
| `prod_audit.category_keywords` | `is_material_segment` | default false |
| `prod_audit.category_keywords` | `is_eco_segment` | default false |
| `prod_audit.category_keywords` | `is_kit_segment` | default false |
| `prod_audit.category_keywords` | `refreshed_at` | default "now"() |
| `prod_audit.category_keywords` | `(tabela)` | constraint category_keywords_pkey PRIMARY KEY ("category_id") |
| `prod_audit.category_suggestions` | `id` | default "nextval"('"prod_audit"."category_suggestions_id_seq"'::"regclass") |
| `prod_audit.category_suggestions` | `product_id` | obrigatório |
| `prod_audit.category_suggestions` | `rule_name` | obrigatório |
| `prod_audit.category_suggestions` | `created_at` | default "now"() |
| `prod_audit.category_suggestions` | `reviewed` | default false |
| `prod_audit.category_suggestions` | `(tabela)` | constraint category_suggestions_pkey PRIMARY KEY ("id") |
| `prod_audit.category_suggestions` | `(tabela)` | constraint category_suggestions_product_id_suggested_category_id_rule__key UNIQUE ("product_id", "suggested_category_id", "rule_name") |
| `prod_audit.classification_rules` | `id` | default "nextval"('"prod_audit"."classification_rules_id_seq"'::"regclass") |
| `prod_audit.classification_rules` | `active` | default true |
| `prod_audit.classification_rules` | `created_at` | default "now"() |
| `prod_audit.classification_rules` | `(tabela)` | CONSTRAINT "classification_rules_confidence_check" CHECK (("confidence" = ANY (ARRAY['high'::"text", 'medium'::"text"]))) |
| `prod_audit.classification_rules` | `(tabela)` | constraint classification_rules_pkey PRIMARY KEY ("id") |
| `prod_audit.classification_rules` | `(tabela)` | constraint classification_rules_rule_name_key UNIQUE ("rule_name") |
| `prod_audit.product_features` | `product_id` | obrigatório |
| `prod_audit.product_features` | `has_eco_keyword` | default false |
| `prod_audit.product_features` | `has_kit_keyword` | default false |
| `prod_audit.product_features` | `has_thermal_flag` | default false |
| `prod_audit.product_features` | `has_textil_flag` | default false |
| `prod_audit.product_features` | `refreshed_at` | default "now"() |
| `prod_audit.product_features` | `(tabela)` | constraint product_features_pkey PRIMARY KEY ("product_id") |
| `prod_audit.test_results` | `id` | default "nextval"('"prod_audit"."test_results_id_seq"'::"regclass") |
| `prod_audit.test_results` | `batch` | obrigatório |
| `prod_audit.test_results` | `test_name` | obrigatório |
| `prod_audit.test_results` | `category` | obrigatório |
| `prod_audit.test_results` | `severity` | obrigatório |
| `prod_audit.test_results` | `result` | obrigatório |
| `prod_audit.test_results` | `details` | default '{}'::"jsonb" |
| `prod_audit.test_results` | `executed_at` | default "now"() |
| `prod_audit.test_results` | `(tabela)` | CONSTRAINT "test_results_result_check" CHECK (("result" = ANY (ARRAY['pass'::"text", 'fail'::"text", 'warning'::"text", 'skip'::"text"]))) |
| `prod_audit.test_results` | `(tabela)` | CONSTRAINT "test_results_severity_check" CHECK (("severity" = ANY (ARRAY['critical'::"text", 'high'::"text", 'medium'::"text", 'low'::"text", 'info'::"text"]))) |
| `prod_audit.test_results` | `(tabela)` | constraint test_results_pkey PRIMARY KEY ("id") |
| `_bkp_f24_backfill_prata_20261211` | `id` | PK |
| `_bkp_f24_backfill_prata_20261211` | `lote` | obrigatório |
| `_bkp_f24_backfill_prata_20261211` | `tabela` | obrigatório; CHECK tabela IN ('produtos_padronizacao', 'produtos_padronizacao_variantes') |
| `_bkp_f24_backfill_prata_20261211` | `linha_id` | obrigatório |
| `_bkp_f24_backfill_prata_20261211` | `campo` | obrigatório |
| `_bkp_f24_backfill_prata_20261211` | `valor_depois` | obrigatório |
| `_bkp_f24_backfill_prata_20261211` | `saved_at` | default now() |
| `_bkp_f3c_locked_fields` | `id` | PK |
| `_bkp_f3c_locked_fields` | `product_id` | obrigatório |
| `_bkp_f3c_locked_fields` | `locked_fields_antes` | obrigatório |
| `_bkp_f3c_locked_fields` | `locked_fields_depois` | obrigatório |
| `_bkp_f3c_locked_fields` | `executado_em` | obrigatório |
| `_bkp_f3c_locked_fields` | `acao` | default 'recalculo'; CHECK acao IN ('recalculo', 'desfaz') |
| `_bkp_f4a_pca_criadas_20261209190000` | `id` | PK |
| `_bkp_f4a_pca_criadas_20261209190000` | `product_id` | obrigatório |
| … +4498 linhas — lista completa em `context.json` | | |

## D. Automações no banco (triggers e funções — regras que rodam sozinhas)

| Trigger | Quando | Tabela | Executa | Condição |
|---|---|---|---|---|
| quotes_inbound_updated_at | BEFORE UPDATE | `quotes_inbound` | `set_updated_at` |  |
| magazine_reader_state_touch | BEFORE UPDATE | `magazine_reader_state` | `tg_magazine_reader_state_touch` |  |
| trg_magazine_public_token | BEFORE INSERT OR UPDATE OF STATUS | `magazines` | `fn_magazine_public_token` |  |
| collections_updated_at | BEFORE UPDATE | `collections` | `set_updated_at` |  |
| favorites_updated_at | BEFORE UPDATE | `favorites` | `set_updated_at` |  |
| tr_generate_order_number | BEFORE INSERT | `orders` | `generate_order_number_v5` |  |
| trg_owner__ai_insights_cache__user_id | BEFORE INSERT | `ai_insights_cache` | `enforce_user_id_owner` |  |
| trg_owner__art_file_attachments__user_id | BEFORE INSERT | `art_file_attachments` | `enforce_user_id_owner` |  |
| trg_owner__collections__user_id | BEFORE INSERT | `collections` | `enforce_user_id_owner` |  |
| trg_owner__custom_kits__user_id | BEFORE INSERT | `custom_kits` | `enforce_user_id_owner` |  |
| trg_owner__discount_approval_requests__seller_id | BEFORE INSERT | `discount_approval_requests` | `enforce_seller_id_owner` |  |
| trg_owner__favorite_items__user_id | BEFORE INSERT | `favorite_items` | `enforce_user_id_owner` |  |
| trg_owner__favorite_lists__user_id | BEFORE INSERT | `favorite_lists` | `enforce_user_id_owner` |  |
| trg_owner__generated_mockups__seller_id | BEFORE INSERT | `generated_mockups` | `enforce_seller_id_owner` |  |
| trg_owner__magic_up_brand_kits__user_id | BEFORE INSERT | `magic_up_brand_kits` | `enforce_user_id_owner` |  |
| trg_owner__magic_up_campaigns__user_id | BEFORE INSERT | `magic_up_campaigns` | `enforce_user_id_owner` |  |
| trg_owner__magic_up_comments__user_id | BEFORE INSERT | `magic_up_comments` | `enforce_user_id_owner` |  |
| trg_owner__magic_up_generations__user_id | BEFORE INSERT | `magic_up_generations` | `enforce_user_id_owner` |  |
| trg_owner__magic_up_public_shares__user_id | BEFORE INSERT | `magic_up_public_shares` | `enforce_user_id_owner` |  |
| trg_owner__magic_up_reactions__user_id | BEFORE INSERT | `magic_up_reactions` | `enforce_user_id_owner` |  |
| trg_owner__mockup_templates__user_id | BEFORE INSERT | `mockup_templates` | `enforce_user_id_owner` |  |
| trg_owner__orders__seller_id | BEFORE INSERT | `orders` | `enforce_seller_id_owner` |  |
| trg_owner__quote_comments__user_id | BEFORE INSERT | `quote_comments` | `enforce_user_id_owner` |  |
| trg_owner__quote_templates__seller_id | BEFORE INSERT | `quote_templates` | `enforce_seller_id_owner` |  |
| trg_owner__quotes__seller_id | BEFORE INSERT | `quotes` | `enforce_seller_id_owner` |  |
| trg_owner__saved_filters__user_id | BEFORE INSERT | `saved_filters` | `enforce_user_id_owner` |  |
| trigger_limit_recently_viewed_products | AFTER INSERT | `recently_viewed_products` | `limit_recently_viewed_products` |  |
| update_delivery_status_updated_at | BEFORE UPDATE | `conversation_delivery_status` | `update_updated_at_column` |  |
| trg_segundo_fator | BEFORE INSERT OR UPDATE | `engraving_supply_settings` | `fn_exige_segundo_fator` |  |
| trg_audit_engraving_supply_settings | AFTER INSERT OR UPDATE OR DELETE | `engraving_supply_settings` | `fn_audit_row_change` |  |
| trg_engraving_rule_confere | BEFORE INSERT OR UPDATE | `engraving_supply_rules` | `fn_engraving_rule_confere` |  |
| trg_engraving_rule_historico | AFTER INSERT OR UPDATE | `engraving_supply_rules` | `fn_engraving_rule_historico` |  |
| trg_segundo_fator | BEFORE INSERT OR UPDATE | `engraving_supply_rules` | `fn_exige_segundo_fator` |  |
| trg_quote_items_gravacao | BEFORE INSERT OR UPDATE | `quote_items` | `fn_quote_items_gravacao` |  |
| trg_segundo_fator | BEFORE UPDATE OF STATUS | `discount_approval_requests` | `fn_exige_segundo_fator` |  |
| set_magic_up_public_shares_updated_at | BEFORE UPDATE | `archive.magic_up_public_shares` | `set_magic_up_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `archive.push_subscriptions` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `archive.user_filter_presets` | `set_updated_at` |  |
| trg_aeq_updated_at | BEFORE UPDATE | `archive.attribute_equivalences` | `fn_set_updated_at_aeq` |  |
| update_delivery_status_updated_at | BEFORE UPDATE | `archive.conversation_delivery_status` | `update_updated_at_column` |  |
| ai_function_routing_updated_at | BEFORE UPDATE | `ai_function_routing` | `tg_ai_providers_set_updated_at` |  |
| ai_models_updated_at | BEFORE UPDATE | `ai_models` | `tg_ai_providers_set_updated_at` |  |
| ai_providers_updated_at | BEFORE UPDATE | `ai_providers` | `tg_ai_providers_set_updated_at` |  |
| handle_updated_at | BEFORE UPDATE | `attribute_definitions` | `moddatetime` |  |
| handle_updated_at | BEFORE UPDATE | `attribute_groups` | `moddatetime` |  |
| handle_updated_at | BEFORE UPDATE | `supplier_attribute_definitions` | `moddatetime` |  |
| limit_user_search_history | AFTER INSERT | `user_search_history` | `cleanup_user_search_history` |  |
| material_groups_updated_at | BEFORE UPDATE | `material_groups` | `update_updated_at_column` |  |
| order_items_recalc_total | AFTER INSERT OR DELETE OR UPDATE | `order_items` | `recalc_order_total` |  |
| product_materials_updated_at | BEFORE UPDATE | `product_materials` | `update_updated_at_column` |  |
| set_audit_fields_material_groups | BEFORE INSERT OR UPDATE | `material_groups` | `set_audit_user_fields` |  |
| set_audit_fields_product_materials | BEFORE INSERT OR UPDATE | `product_materials` | `set_audit_user_fields` |  |
| set_updated_at_product_videos | BEFORE UPDATE | `product_videos` | `trg_video_queue_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `auto_tag_rules` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `b2b_collections` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `categories` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `category_attributes` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `category_colors` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `category_variation_types` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `color_equivalences` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `color_groups` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `color_nuances` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `color_variations` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `commemorative_dates` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `custom_kits` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `included_packaging_print_areas` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `kit_component_print_areas` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `markup_configurations` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `ncm_codes` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `notification_preferences` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `notification_templates` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `order_items` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `orders` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `packaging_types` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `packagings` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `print_area_techniques` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `product_included_packagings` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `product_packaging_compatibility` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `product_packagings` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `product_properties` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `product_target_audiences` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `product_variants` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `products` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `profiles` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `property_definitions` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `quote_items` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `quote_templates` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `quotes` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `saved_filters` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `supplier_branches` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `supplier_colors` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `supplier_field_mappings` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `supplier_packagings` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `supplier_property_mappings` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `supplier_value_mappings` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `supplier_video_requirements` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `suppliers` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `tabela_preco_gravacao_oficial_faixa` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `tags` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `target_audiences` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `tecnicas_gravacao` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `variation_types` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `variation_values` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `video_types` | `set_updated_at` |  |
| set_updated_at_trigger | BEFORE UPDATE | `xbz_gallery_staging` | `set_updated_at` |  |
| set_updated_at_video_import_queue | BEFORE UPDATE | `video_import_queue` | `trg_video_queue_updated_at` |  |
| tg_integration_credentials_derive_biu | BEFORE INSERT OR UPDATE | `integration_credentials` | `tg_integration_credentials_derive` |  |
| trg_aa_block_product_deactivation | BEFORE INSERT OR UPDATE | `products` | `fn_block_unauthorized_product_deactivation` |  |
| trg_ai_usage_quotas_updated_at | BEFORE UPDATE | `ai_usage_quotas` | `fn_set_updated_at` |  |
| trg_audit_discount_approval_requests | AFTER INSERT OR DELETE OR UPDATE | `discount_approval_requests` | `fn_audit_row_change` |  |
| trg_audit_gravacao | AFTER INSERT OR DELETE OR UPDATE | `tabela_preco_gravacao_oficial` | `fn_audit_gravacao_changes` |  |
| trg_audit_gravacao_faixa | AFTER INSERT OR DELETE OR UPDATE | `tabela_preco_gravacao_oficial_faixa` | `fn_audit_gravacao_changes` |  |
| trg_audit_orders | AFTER INSERT OR DELETE OR UPDATE | `orders` | `fn_audit_row_change` |  |
| trg_audit_profiles | AFTER INSERT OR DELETE OR UPDATE | `profiles` | `fn_audit_row_change` |  |
| trg_audit_quotes | AFTER INSERT OR DELETE OR UPDATE | `quotes` | `fn_audit_row_change` |  |
| trg_audit_seller_carts | AFTER INSERT OR DELETE OR UPDATE | `seller_carts` | `fn_audit_row_change` |  |
| trg_audit_suppliers | AFTER INSERT OR DELETE OR UPDATE | `suppliers` | `fn_audit_row_change` |  |
| trg_auto_classify_image | BEFORE INSERT | `product_images` | `fn_auto_classify_product_image` |  |
| trg_auto_criar_equivalencia_spot | AFTER INSERT | `supplier_colors` | `fn_auto_criar_equivalencia_spot` |  |
| trg_auto_resolve_variant_color | BEFORE INSERT OR UPDATE | `product_variants` | `fn_auto_vincular_cor_variante` |  |
| trg_auto_same_supplier | BEFORE INSERT OR UPDATE | `product_packaging_compatibility` | `fn_auto_set_same_supplier` |  |
| trg_binding_colors_updated_at | BEFORE UPDATE | `binding_colors` | `fn_update_updated_at` |  |
| trg_binding_types_updated_at | BEFORE UPDATE | `binding_types` | `fn_update_updated_at` |  |
| trg_capture_stock_snapshot | AFTER UPDATE | `variant_supplier_sources` | `fn_capture_stock_snapshot` |  |
| trg_cat_acc_updated | BEFORE UPDATE | `category_accessory_categories` | `fn_update_cat_acc_timestamp` |  |
| trg_cat_comm_updated | BEFORE UPDATE | `category_commemorative_dates` | `fn_update_cat_comm_timestamp` |  |
| trg_cat_tgt_updated | BEFORE UPDATE | `category_target_audiences` | `fn_update_target_aud_timestamp` |  |
| trg_categories_seo_autofill | BEFORE INSERT OR UPDATE | `categories` | `trg_categories_seo_autofill` |  |
| trg_category_copywriting_updated | BEFORE UPDATE | `category_copywriting_config` | `fn_category_copywriting_updated` |  |
| trg_cep_updated_at | BEFORE UPDATE | `company_email_patterns` | `li_update_updated_at` |  |
| trg_classify_registry_updated_at | BEFORE UPDATE | `classify_functions_registry` | `update_classify_registry_updated_at` |  |
| trg_cover_finishes_updated_at | BEFORE UPDATE | `cover_finishes` | `fn_update_updated_at` |  |
| trg_cover_materials_updated_at | BEFORE UPDATE | `cover_materials` | `fn_update_updated_at` |  |
| trg_cover_types_updated_at | BEFORE UPDATE | `cover_types` | `fn_update_updated_at` |  |
| trg_custom_kits_sync_user_id | BEFORE INSERT OR UPDATE | `custom_kits` | `fn_custom_kits_sync_user_id` |  |
| trg_dar_enforce_seller_id | BEFORE INSERT | `discount_approval_requests` | `fn_dar_enforce_seller_id` |  |
| trg_dar_set_snapshot_hash | BEFORE INSERT | `discount_approval_requests` | `fn_dar_set_snapshot_hash` |  |
| trg_dar_updated_at | BEFORE UPDATE | `discount_approval_requests` | `fn_set_updated_at` |  |
| trg_derive_similarity_on_member_insert | AFTER INSERT | `product_similarity_group_members` | `fn_derive_similarity_pairs_on_insert` |  |
| trg_ec_updated_at | BEFORE UPDATE | `enriched_contacts` | `li_update_updated_at` |  |
| trg_fi_soft_delete | BEFORE DELETE | `favorite_items` | `fn_favorite_items_soft_delete` |  |
| trg_fi_updated_at | BEFORE UPDATE | `favorite_items` | `fn_set_updated_at` |  |
| trg_fl_updated_at | BEFORE UPDATE | `favorite_lists` | `fn_set_updated_at` |  |
| trg_gerar_nome_variante | BEFORE INSERT | `product_variants` | `gerar_nome_variante` |  |
| trg_gm_update_job_progress | AFTER INSERT | `generated_mockups` | `update_mockup_job_progress` |  |
| trg_gm_updated_at | BEFORE UPDATE | `generated_mockups` | `fn_set_updated_at` |  |
| trg_grant_default_role | AFTER INSERT | `profiles` | `fn_grant_default_role_on_profile` |  |
| trg_image_types_updated_at | BEFORE UPDATE | `image_types` | `update_timestamp_column` |  |
| trg_inbound_webhook_endpoints_updated_at | BEFORE UPDATE | `inbound_webhook_endpoints` | `fn_set_updated_at` |  |
| trg_integration_credentials_updated_at | BEFORE UPDATE | `integration_credentials` | `fn_set_updated_at` |  |
| trg_kcer_updated_at | BEFORE UPDATE | `kit_component_enrichment_raw` | `set_updated_at` |  |
| trg_kcpad_updated_at | BEFORE UPDATE | `kit_component_padronizacao` | `set_updated_at` |  |
| trg_kct_updated_at | BEFORE UPDATE | `kit_component_types` | `fn_update_timestamp` |  |
| trg_kit_component_inherit_personalization | BEFORE INSERT | `product_kit_components` | `fn_kit_component_inherit_personalization` |  |
| trg_magazine_templates_updated_at | BEFORE UPDATE | `magazine_templates` | `update_updated_at_column` |  |
| trg_mal_set_token | BEFORE INSERT | `mockup_approval_links` | `set_mockup_approval_token` |  |
| trg_mal_updated_at | BEFORE UPDATE | `mockup_approval_links` | `fn_set_updated_at` |  |
| trg_mc_updated_at | BEFORE UPDATE | `mockup_credits` | `fn_set_updated_at` |  |
| trg_mgj_increment_template_usage | AFTER INSERT | `mockup_generation_jobs` | `increment_mockup_template_usage` |  |
| trg_mgj_updated_at | BEFORE UPDATE | `mockup_generation_jobs` | `fn_set_updated_at` |  |
| trg_mt_updated_at | BEFORE UPDATE | `mockup_templates` | `fn_set_updated_at` |  |
| trg_notebook_features_updated_at | BEFORE UPDATE | `notebook_features` | `fn_update_updated_at` |  |
| trg_order_items_calc_subtotal | BEFORE INSERT OR UPDATE | `order_items` | `fn_order_items_calc_subtotal` |  |
| trg_orders_gen_number | BEFORE INSERT | `orders` | `generate_order_number_v5` |  |
| trg_orders_sync_seller | BEFORE INSERT OR UPDATE | `orders` | `fn_orders_sync_seller` |  |
| trg_orders_version | BEFORE UPDATE | `orders` | `increment_row_version` |  |
| trg_owner__cart_templates__user_id | BEFORE INSERT | `cart_templates` | `enforce_user_id_owner` |  |
| trg_owner__expert_conversations__seller_id | BEFORE INSERT | `expert_conversations` | `enforce_seller_id_owner` |  |
| trg_owner__follow_up_reminders__seller_id | BEFORE INSERT | `follow_up_reminders` | `enforce_seller_id_owner` |  |
| trg_owner__kit_share_tokens__seller_id | BEFORE INSERT | `kit_share_tokens` | `enforce_seller_id_owner` |  |
| trg_owner__mockup_drafts__user_id | BEFORE INSERT | `mockup_drafts` | `enforce_user_id_owner` |  |
| trg_owner__quote_approval_tokens__seller_id | BEFORE INSERT | `quote_approval_tokens` | `enforce_seller_id_owner` |  |
| trg_owner__saved_trends_views__user_id | BEFORE INSERT | `saved_trends_views` | `enforce_user_id_owner` |  |
| trg_owner__scheduled_reports__user_id | BEFORE INSERT | `scheduled_reports` | `enforce_user_id_owner` |  |
| trg_owner__seller_carts__seller_id | BEFORE INSERT | `seller_carts` | `enforce_seller_id_owner` |  |
| trg_paper_colors_updated_at | BEFORE UPDATE | `paper_colors` | `fn_update_updated_at` |  |
| trg_paper_formats_updated_at | BEFORE UPDATE | `paper_formats` | `fn_update_updated_at` |  |
| trg_paper_rulings_updated_at | BEFORE UPDATE | `paper_rulings` | `fn_update_updated_at` |  |
| trg_paper_weights_updated_at | BEFORE UPDATE | `paper_weights` | `fn_update_updated_at` |  |
| trg_pca_sync_products_count | AFTER INSERT OR DELETE OR UPDATE | `product_category_assignments` | `fn_trigger_sync_pca_products_count` |  |
| trg_pipeline_steps_updated_at | BEFORE UPDATE | `import_pipeline_steps` | `fn_pipeline_steps_updated_at` |  |
| trg_pkc_auto_enrich_status | BEFORE INSERT OR UPDATE | `product_kit_components` | `fn_pkc_auto_enrich_status` |  |
| trg_prod_comm_updated | BEFORE UPDATE | `product_commemorative_dates` | `fn_update_prod_comm_timestamp` |  |
| trg_prod_tgt_updated | BEFORE UPDATE | `product_target_audiences` | `fn_update_target_aud_timestamp` |  |
| trg_product_faqs_updated | BEFORE UPDATE | `product_faqs` | `trg_product_faqs_updated_at` |  |
| trg_product_images_seo_autofill | BEFORE INSERT OR UPDATE | `product_images` | `trg_product_images_seo_autofill` |  |
| trg_product_images_updated | BEFORE UPDATE | `product_images` | `fn_update_timestamp` |  |
| trg_product_status_sync_category_count | AFTER UPDATE | `products` | `fn_trigger_product_status_sync_category_count` |  |
| trg_product_views_delete | AFTER DELETE | `product_views` | `fn_sync_product_view_count` |  |
| trg_product_views_insert | AFTER INSERT | `product_views` | `fn_sync_product_view_count` |  |
| trg_pt_updated_at | BEFORE UPDATE | `personalization_techniques` | `fn_set_updated_at` |  |
| trg_qa_alert_activate_without_image | BEFORE UPDATE | `products` | `fn_qa_alert_on_activate_without_image` |  |
| trg_qip_parent_immutable | BEFORE INSERT OR DELETE OR UPDATE | `quote_item_personalizations` | `fn_quote_children_enforce_parent_immutability` |  |
| trg_qip_propagate | AFTER INSERT OR DELETE OR UPDATE | `quote_item_personalizations` | `fn_qip_propagate_to_quote_items` |  |
| trg_qip_updated_at | BEFORE UPDATE | `quote_item_personalizations` | `fn_set_updated_at` |  |
| trg_quote_items_parent_immutable | BEFORE INSERT OR DELETE OR UPDATE | `quote_items` | `fn_quote_children_enforce_parent_immutability` |  |
| trg_quotes_immutability | BEFORE UPDATE | `quotes` | `fn_quotes_enforce_immutability` |  |
| trg_quotes_sync_seller | BEFORE INSERT OR UPDATE | `quotes` | `fn_quotes_sync_seller` |  |
| trg_quotes_validate_discount | BEFORE INSERT OR UPDATE | `quotes` | `fn_quotes_validate_discount` |  |
| trg_reader_state_updated_at | BEFORE UPDATE | `magazine_reader_state` | `update_updated_at_column` |  |
| trg_reader_state_validate | BEFORE INSERT OR UPDATE | `magazine_reader_state` | `tg_reader_state_validate` |  |
| trg_remove_similarity_on_member_delete | AFTER DELETE | `product_similarity_group_members` | `fn_remove_similarity_pairs_on_delete` |  |
| trg_sdl_updated_at | BEFORE UPDATE | `seller_discount_limits` | `fn_set_updated_at` |  |
| trg_seller_cart_items_updated_at | BEFORE UPDATE | `seller_cart_items` | `update_updated_at_column` |  |
| trg_seller_carts_updated_at | BEFORE UPDATE | `seller_carts` | `update_updated_at_column` |  |
| trg_set_product_defaults | BEFORE INSERT OR UPDATE | `products` | `set_product_defaults_from_supplier` |  |
| trg_single_primary_video | BEFORE INSERT OR UPDATE | `product_videos` | `ensure_single_primary_video` | `("new"."is_primary" = true)` |
| trg_supplier_settings_updated_at | BEFORE UPDATE | `supplier_settings` | `update_supplier_settings_timestamp` |  |
| trg_sync_category_assignment | AFTER UPDATE | `products` | `fn_trg_sync_category_assignment` |  |
| trg_sync_dimensions_display | BEFORE INSERT OR UPDATE | `produtos_padronizacao` | `fn_sync_dimensions_display` |  |
| trg_sync_dimensions_display_gold | BEFORE INSERT OR UPDATE | `products` | `fn_sync_dimensions_display` |  |
| trg_sync_product_deactivation_to_similarity | AFTER UPDATE | `products` | `fn_sync_product_deactivation_to_similarity` |  |
| trg_sync_product_images | AFTER INSERT OR DELETE | `product_images` | `fn_sync_product_images_to_products` |  |
| trg_sync_product_images_update | AFTER UPDATE | `product_images` | `fn_sync_product_images_to_products` |  |
| trg_sync_product_status_fields | BEFORE UPDATE | `products` | `fn_trigger_sync_product_status_fields` |  |
| trg_tabela_preco_gravacao_updated_at | BEFORE UPDATE | `tabela_preco_gravacao_oficial` | `update_updated_at_column` |  |
| trg_target_aud_updated | BEFORE UPDATE | `target_audiences` | `fn_update_target_aud_timestamp` |  |
| trg_track_price_updated_products | BEFORE UPDATE | `products` | `fn_trigger_track_price_updated_products` |  |
| trg_track_price_updated_vss | BEFORE UPDATE | `variant_supplier_sources` | `fn_trigger_track_price_updated_vss` |  |
| trg_update_tag_usage_count | AFTER INSERT OR DELETE | `product_tags` | `trg_fn_update_tag_usage_count` |  |
| trg_user_orgs_owner_guard | BEFORE DELETE OR UPDATE | `user_organizations` | `prevent_removing_last_owner` |  |
| trg_user_orgs_updated_at | BEFORE UPDATE | `user_organizations` | `set_updated_at` |  |
| trg_validate_member_supplier | BEFORE INSERT OR UPDATE | `product_similarity_group_members` | `fn_validate_member_supplier` |  |
| trg_validate_packaging_type | BEFORE INSERT OR UPDATE | `product_packaging_compatibility` | `fn_validate_packaging_type_on_compat` |  |
| trg_validate_video_on_insert | AFTER INSERT | `product_videos` | `fn_validate_video_on_change` |  |
| trg_variant_automation | AFTER INSERT | `product_variants` | `fn_trigger_variant_automation` |  |
| trg_vss_updated_at | BEFORE UPDATE | `variant_supplier_sources` | `trg_fn_set_updated_at` |  |
| trigger_auto_increment_display_order | BEFORE INSERT | `product_kit_components` | `auto_increment_display_order` |  |
| trigger_limit_recently_viewed | AFTER INSERT OR UPDATE | `recently_viewed_products` | `limit_recently_viewed_items` |  |
| trigger_update_children_count | AFTER INSERT OR DELETE OR UPDATE | `categories` | `update_parent_children_count` |  |
| update_material_equivalences_updated_at | BEFORE UPDATE | `material_equivalences` | `update_updated_at_column` |  |
| update_material_types_updated_at | BEFORE UPDATE | `material_types` | `update_updated_at_column` |  |
| update_material_variations_updated_at | BEFORE UPDATE | `material_variations` | `update_updated_at_column` |  |
| update_product_kit_components_updated_at | BEFORE UPDATE | `product_kit_components` | `update_updated_at_column` |  |
| update_ramo_atividade_filho_updated_at | BEFORE UPDATE | `ramo_atividade_filho` | `update_updated_at_column` |  |
| update_ramo_atividade_updated_at | BEFORE UPDATE | `ramo_atividade` | `update_updated_at_column` |  |
| update_supplier_materials_updated_at | BEFORE UPDATE | `supplier_materials` | `update_updated_at_column` |  |
| update_user_search_history_updated_at | BEFORE UPDATE | `user_search_history` | `update_updated_at_column` |  |
| validate_percentages_before_insert | BEFORE INSERT | `product_materials` | `validate_material_percentages` |  |
| validate_percentages_before_update | BEFORE UPDATE | `product_materials` | `validate_material_percentages` |  |
| trg_customization_options_updated | BEFORE UPDATE | `supplier_stricker.customization_options` | `update_timestamp` |  |
| trg_customization_tables_updated | BEFORE UPDATE | `supplier_stricker.customization_tables` | `update_timestamp` |  |
| trg_optionals_updated | BEFORE UPDATE | `supplier_stricker.optionals` | `update_timestamp` |  |
| trg_products_updated | BEFORE UPDATE | `supplier_stricker.products` | `update_timestamp` |  |
| trg_stocks_updated | BEFORE UPDATE | `supplier_stricker.stocks` | `update_timestamp` |  |
| trigger_saved_filters_updated_at | BEFORE UPDATE | `saved_filters` | `update_saved_filters_updated_at` |  |
| trigger_single_default_filter | BEFORE INSERT OR UPDATE OF IS_DEFAULT | `saved_filters` | `ensure_single_default_filter` | `NEW.is_default = true` |
| trigger_create_credit_account | AFTER INSERT | `auth.users` | `create_mockup_credit_account` |  |
| on_auth_user_created | AFTER INSERT | `auth.users` | `handle_new_user` |  |
| update_profiles_updated_at | BEFORE UPDATE | `profiles` | `update_updated_at_column` |  |
| update_bitrix_clients_updated_at | BEFORE UPDATE | `bitrix_clients` | `update_updated_at_column` |  |
| update_quotes_updated_at | BEFORE UPDATE | `quotes` | `update_updated_at_column` |  |
| update_quote_items_updated_at | BEFORE UPDATE | `quote_items` | `update_updated_at_column` |  |
| update_personalization_techniques_updated_at | BEFORE UPDATE | `personalization_techniques` | `update_updated_at_column` |  |
| update_products_updated_at | BEFORE UPDATE | `products` | `update_updated_at_column` |  |
| update_product_components_updated_at | BEFORE UPDATE | `product_components` | `update_updated_at_column` |  |
| update_product_groups_updated_at | BEFORE UPDATE | `product_groups` | `update_updated_at_column` |  |
| update_personalization_simulations_updated_at | BEFORE UPDATE | `personalization_simulations` | `update_updated_at_column` |  |
| update_expert_conversations_updated_at | BEFORE UPDATE | `expert_conversations` | `update_updated_at_column` |  |
| products_search_vector_trigger | BEFORE INSERT OR UPDATE | `products` | `products_generate_search_vector` |  |
| update_seller_gamification_updated_at | BEFORE UPDATE | `seller_gamification` | `update_updated_at_column` |  |
| update_quote_templates_updated_at | BEFORE UPDATE | `quote_templates` | `update_updated_at_column` |  |
| set_order_number | BEFORE INSERT | `orders` | `generate_order_number` |  |
| update_orders_updated_at | BEFORE UPDATE | `orders` | `update_updated_at_column` |  |
| update_sales_goals_updated_at | BEFORE UPDATE | `sales_goals` | `update_updated_at_column` |  |
| update_follow_up_reminders_updated_at | BEFORE UPDATE | `follow_up_reminders` | `update_updated_at_column` |  |
| update_user_onboarding_updated_at | BEFORE UPDATE | `user_onboarding` | `update_updated_at_column` |  |
| audit_quotes | AFTER INSERT OR UPDATE OR DELETE | `quotes` | `audit_trigger_func` |  |
| audit_orders | AFTER INSERT OR UPDATE OR DELETE | `orders` | `audit_trigger_func` |  |
| audit_products | AFTER INSERT OR UPDATE OR DELETE | `products` | `audit_trigger_func` |  |
| audit_bitrix_clients | AFTER INSERT OR UPDATE OR DELETE | `bitrix_clients` | `audit_trigger_func` |  |
| audit_sales_goals | AFTER INSERT OR UPDATE OR DELETE | `sales_goals` | `audit_trigger_func` |  |
| trigger_log_price | AFTER UPDATE | `products` | `log_price_change` |  |
| trigger_invalidate_token | BEFORE UPDATE OF APPROVED | `quote_approval_tokens` | `invalidate_approval_token` | `NEW.approved IS NOT NULL AND OLD.approved IS NULL` |
| update_user_2fa_settings_updated_at | BEFORE UPDATE | `user_2fa_settings` | `update_updated_at_column` |  |
| update_mockup_drafts_updated_at | BEFORE UPDATE | `mockup_drafts` | `update_updated_at_column` |  |
| update_companies_updated_at | BEFORE UPDATE | `companies` | `update_updated_at_column` |  |
| update_company_contacts_updated_at | BEFORE UPDATE | `company_contacts` | `update_updated_at_column` |  |
| update_company_addresses_updated_at | BEFORE UPDATE | `company_addresses` | `update_updated_at_column` |  |
| update_category_icons_updated_at | BEFORE UPDATE | `category_icons` | `update_updated_at_column` |  |
| update_product_novelties_updated_at | BEFORE UPDATE | `product_novelties` | `update_updated_at_column` |  |
| update_future_stock_entries_updated_at | BEFORE UPDATE | `future_stock_entries` | `update_updated_at_column` |  |
| update_simulator_wizard_drafts_updated_at | BEFORE UPDATE | `simulator_wizard_drafts` | `update_updated_at_column` |  |
| update_seller_carts_updated_at | BEFORE UPDATE | `seller_carts` | `update_updated_at_column` |  |
| update_seller_cart_items_updated_at | BEFORE UPDATE | `seller_cart_items` | `update_updated_at_column` |  |
| update_ip_whitelist_updated_at | BEFORE UPDATE | `ip_whitelist` | `update_updated_at_column` |  |
| update_city_whitelist_updated_at | BEFORE UPDATE | `city_whitelist` | `update_updated_at_column` |  |
| update_access_security_settings_updated_at | BEFORE UPDATE | `access_security_settings` | `update_updated_at_column` |  |
| trg_prevent_role_self_update | BEFORE UPDATE | `profiles` | `prevent_role_self_update` |  |
| prevent_profile_role_change_trigger | BEFORE UPDATE | `profiles` | `prevent_profile_role_change` |  |
| trigger_generate_quote_number | BEFORE INSERT | `quotes` | `generate_quote_number` |  |
| trg_generate_secure_approval_token | BEFORE INSERT | `quote_approval_tokens` | `generate_secure_token` |  |
| trg_invalidate_used_approval_token | BEFORE UPDATE | `quote_approval_tokens` | `invalidate_used_approval_token` |  |
| trg_validate_report_email | BEFORE INSERT OR UPDATE | `scheduled_reports` | `validate_scheduled_report_email` |  |
| trg_notify_new_order | AFTER INSERT | `orders` | `notify_new_order` |  |
| trg_notify_quote_client_response | AFTER UPDATE | `quote_approval_tokens` | `notify_quote_client_response` |  |
| update_collections_updated_at | BEFORE UPDATE | `collections` | `update_updated_at_column` |  |
| trg_validate_quote_status | BEFORE INSERT OR UPDATE | `quotes` | `validate_status_fields` |  |
| trg_validate_order_status | BEFORE INSERT OR UPDATE | `orders` | `validate_status_fields` |  |
| trg_validate_kit_status | BEFORE INSERT OR UPDATE | `custom_kits` | `validate_status_fields` |  |
| … +220 linhas — lista completa em `context.json` | | | | |

Erros lançados por funções SQL (`RAISE EXCEPTION` = regra de negócio no banco):

| Função | Mensagem | Origem |
|---|---|---|
| `fn_magazine_public_token` | fn_magazine_public_token: falha ao gerar token único após % tentativas | `qa/migrations-draft/_archived/2026-07-15_magazine_public_token_trigger.sql` |
| `quote_trocar_vendedor` | Orçamento não encontrado ou fora do seu acesso. | `supabase/arquivo/banco-orcamento-20261231/20270103205600_coordenador_decide_desconto.sql` |
| `quote_trocar_vendedor` | O novo vendedor não é da empresa deste orçamento ou está desativado. | `supabase/arquivo/banco-orcamento-20261231/20270103205600_coordenador_decide_desconto.sql` |
| `fn_quotes_seller_guard` | Só a gestão comercial troca o vendedor de um orçamento, e o coordenador nunca o do próprio nem para si. | `supabase/arquivo/banco-orcamento-20261231/20270103205600_coordenador_decide_desconto.sql` |
| `fn_spot_catalog_collect_harvest` | so % de % itens gravados: % | `supabase/arquivo/banco-orcamento-20261231/20270103212000_coleta_do_catalogo_spot_em_dois_passos.sql` |
| `fn_engraving_rule_confere` | O produto da regra não é deste fornecedor. | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `fn_engraving_rule_confere` | Técnica "%" não existe na tabela de gravação. | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `fn_engraving_rule_confere` | A gravação feita pelo fornecedor ainda está desligada. Ligue depois que o site novo estiver no ar. | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `fn_engraving_rule_confere` | Já existe uma regra ativa para o mesmo alvo neste período. | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `fn_preco_venda_do_item` | A gravação pelo fornecedor não vale para este item: %. | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `fn_quote_items_gravacao` | Diga por que a gravação não será a do fornecedor. | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `fn_quote_items_gravacao` | Item digitado à mão não tem gravação do fornecedor. | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `fn_quote_items_gravacao` | O preço de "%" com esta gravação é %. Atualize o item antes de salvar. | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `fn_exige_segundo_fator` | Confirme o segundo fator para continuar. | `supabase/arquivo/banco-orcamento-lote2-20261231/20270103211000_segundo_fator_nas_acoes_sensiveis.sql` |
| `fn_quote_itens_a_conferir` | Orçamento não encontrado ou fora do seu acesso. | `supabase/arquivo/banco-orcamento-lote2-20261231/20270103214000_preco_livre_pede_aprovacao.sql` |
| `fn_dar_motivos` | Este orçamento não precisa de aprovação. | `supabase/arquivo/banco-orcamento-lote2-20261231/20270103214000_preco_livre_pede_aprovacao.sql` |
| `fn_item_fora_foto` | A foto do orçamento do fornecedor não foi encontrada. Envie de novo. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | Você não tem acesso a esta empresa. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | O item fora do catálogo ainda não foi ligado. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | Escreva o nome do item (de 3 a 200 letras). | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | Informe a quantidade. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | O custo é informado por Compras. Peça a cotação deste item. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | Falta o multiplicador geral de preço na tabela de markup. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | Diga quantas peças vêm no lote. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | Informe um custo maior que zero. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_salvar` | Informe o fornecedor. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_quote_items_fora` | O custo de "%" não é deste item. Refaça o item. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_quote_items_fora` | O nome de "%" mudou. Para outro item, comece de novo. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_quote_items_fora` | % | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_quote_itens_fora_no_fim` | % | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_quote_itens_fora_no_fim` | Os itens fora do catálogo sem foto somam mais do que o limite. Anexe a foto do orçamento do fornecedor de "%". | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_pedir_cotacao` | Item não encontrado. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_pedir_cotacao` | Só item fora do catálogo vai para cotação. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_pedir_cotacao` | Este orçamento já foi encerrado. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_responder_cotacao` | Pedido de cotação não encontrado. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `fn_item_fora_responder_cotacao` | Resposta de cotação incompleta: %. | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `calculate_personalization_price` | Tecnica nao disponivel para este produto | `supabase/migrations/20250103070000_complete_catalog_structure.sql` |
| `charge_credits_for_job` | Saldo insuficiente. Necessário: R$ %, Disponível: R$ % | `supabase/migrations/20250103090000_mockup_ai_complete.sql` |
| `prevent_role_self_update` | Only admins can change roles | `supabase/migrations/20260326193116_2c55f931-6722-4778-bff4-71f5b4c39752.sql` |
| `prevent_profile_role_change` | Only admins can change the role field on profiles | `supabase/migrations/20260326193116_2c55f931-6722-4778-bff4-71f5b4c39752.sql` |
| `validate_scheduled_report_email` | email_to must match your registered email address | `supabase/migrations/20260404171222_ce98e80f-4714-4121-9a56-4dedf6e4349a.sql` |
| `validate_discount_approval_status` | Invalid discount approval status: % | `supabase/migrations/20260414193435_871210cd-f0d8-40ee-ae9f-401b4887727f.sql` |
| `validate_commission_status` | Invalid commission status: % | `supabase/migrations/20260416153503_5163f0f9-e6f0-4664-9f53-8cdb24d9150e.sql` |
| `validate_ip_access_control` | Invalid list_type: must be allow or block | `supabase/migrations/20260416184056_e28ea309-c50d-46b1-85e5-9e283352d97d.sql` |
| `validate_status_fields` | Invalid quote status: % | `supabase/migrations/20260417002650_32b39205-15c0-414a-806d-a6559212727d.sql` |
| `validate_status_fields` | Invalid order status: % | `supabase/migrations/20260417002650_32b39205-15c0-414a-806d-a6559212727d.sql` |
| `validate_status_fields` | Invalid fulfillment status: % | `supabase/migrations/20260417002650_32b39205-15c0-414a-806d-a6559212727d.sql` |
| `validate_status_fields` | Invalid kit status: % | `supabase/migrations/20260417002650_32b39205-15c0-414a-806d-a6559212727d.sql` |
| `validate_status_fields` | Invalid token status: % | `supabase/migrations/20260417002650_32b39205-15c0-414a-806d-a6559212727d.sql` |
| `validate_status_fields` | Invalid approval token status: % | `supabase/migrations/20260417002650_32b39205-15c0-414a-806d-a6559212727d.sql` |
| `get_web_vitals_regression` | Access denied | `supabase/migrations/20260417115234_fc88065c-9498-42e5-8acd-a10b991168fa.sql` |
| `get_web_vitals_summary` | Access denied: admin only | `supabase/migrations/20260417170750_40444ea3-f73b-48ab-b056-23f1624bef26.sql` |
| `increment_kit_template_usage` | Authentication required | `supabase/migrations/20260418183756_107f80f6-c724-4ce3-a61f-d3b256419118.sql` |
| `check_hardening_status` | Admin only | `supabase/migrations/20260419120255_fabedf0c-c79b-4592-90a7-7a95419763c1.sql` |
| `validate_secret_rotation_action_type` | Invalid action_type: must be set or rotate | `supabase/migrations/20260423163018_48a8bc1a-aa05-4f86-b4d2-c667c918ccbc.sql` |
| `set_connections_auto_test_interval` | forbidden: admin role required | `supabase/migrations/20260423184705_66fc9fa5-418b-4da9-af3e-f876550a4499.sql` |
| `set_connections_auto_test_interval` | invalid interval: must be one of 5, 10, 15, 30, 60, 120, 240 minutes | `supabase/migrations/20260423184705_66fc9fa5-418b-4da9-af3e-f876550a4499.sql` |
| `set_connections_auto_test_interval` | cron job connections-auto-test not found | `supabase/migrations/20260423184705_66fc9fa5-418b-4da9-af3e-f876550a4499.sql` |
| `set_connection_failure_window_minutes` | forbidden: admin role required | `supabase/migrations/20260423185624_0cc97b9f-b1ba-469a-914d-6ac6422b584d.sql` |
| `set_connection_failure_window_minutes` | invalid window: must be one of 0, 15, 30, 60, 120, 240 minutes | `supabase/migrations/20260423185624_0cc97b9f-b1ba-469a-914d-6ac6422b584d.sql` |
| `get_auto_test_job_status` | forbidden: admin role required | `supabase/migrations/20260423190831_794cb398-e9f7-4572-b089-46170a6da8c4.sql` |
| `log_full_scope_grant` | unauthorized | `supabase/migrations/20260425212807_54b0bb33-1b1f-47d7-a5d3-4409ca43bf80.sql` |
| `guard_mcp_api_keys_writes` | Direct writes to mcp_api_keys are not allowed | `supabase/migrations/20260425214848_66d5769e-6e89-4d0d-b49b-c44d1dd2285b.sql` |
| `auto_revoke_orphan_full_keys` | invalid source: % | `supabase/migrations/20260426122751_c0bc82e4-dc78-47da-8da4-74691b181d3d.sql` |
| `execute_role_migration_batch` | forbidden: only admin can execute role migration batches | `supabase/migrations/20260426124745_a1de9fd9-f880-4613-8aa4-9a0684805b7b.sql` |
| `execute_role_migration_batch` | invalid items: expected non-empty jsonb array | `supabase/migrations/20260426124745_a1de9fd9-f880-4613-8aa4-9a0684805b7b.sql` |
| `execute_role_migration_batch` | label is required | `supabase/migrations/20260426124745_a1de9fd9-f880-4613-8aa4-9a0684805b7b.sql` |
| `execute_role_migration_batch` | reason is required (min 5 chars) | `supabase/migrations/20260426124745_a1de9fd9-f880-4613-8aa4-9a0684805b7b.sql` |
| `execute_role_migration_batch` | invalid operation: % | `supabase/migrations/20260426124745_a1de9fd9-f880-4613-8aa4-9a0684805b7b.sql` |
| `_rls_test_as` | forbidden | `supabase/migrations/20260426130639_eb1f50ad-de51-4942-95a7-e7f8b03f59d8.sql` |
| `log_rls_denial` | unauthenticated | `supabase/migrations/20260426131442_16ccbfea-d95c-4715-9650-8fa00b4709e7.sql` |
| `log_rls_denial` | invalid_operation | `supabase/migrations/20260426131442_16ccbfea-d95c-4715-9650-8fa00b4709e7.sql` |
| `enforce_seller_id_owner` | Não autorizado: seller_id (%) difere do usuário autenticado (%). | `supabase/migrations/20260426135521_227101ce-6c81-415d-9006-5c0f8545fc74.sql` |
| `enforce_user_id_owner` | Não autorizado: user_id (%) difere do usuário autenticado (%). | `supabase/migrations/20260426135521_227101ce-6c81-415d-9006-5c0f8545fc74.sql` |
| `enforce_created_by_owner` | Não autorizado: created_by (%) difere do usuário autenticado (%). | `supabase/migrations/20260426135521_227101ce-6c81-415d-9006-5c0f8545fc74.sql` |
| `audit_rls_matrix` | audit_rls_matrix: acesso negado | `supabase/migrations/20260426142609_139bf928-30ad-4935-97d4-dffcb46d9f05.sql` |
| `repair_ownership_orphans` | repair_ownership_orphans: acesso negado | `supabase/migrations/20260426145642_948756c0-6c4a-4be4-8757-9533bd4e291a.sql` |
| `repair_ownership_orphans` | repair_ownership_orphans: nenhum relatório encontrado | `supabase/migrations/20260426145642_948756c0-6c4a-4be4-8757-9533bd4e291a.sql` |
| `get_app_health_summary` | forbidden | `supabase/migrations/20260427143410_881dc2e9-21c1-43d6-9609-d11b9fa60876.sql` |
| `lookup_request_id` | forbidden | `supabase/migrations/20260427143410_881dc2e9-21c1-43d6-9609-d11b9fa60876.sql` |
| `lookup_request_id` | invalid_request_id | `supabase/migrations/20260427143410_881dc2e9-21c1-43d6-9609-d11b9fa60876.sql` |
| `block_ip_temp` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `calculate_category_hierarchy` | Parent category % not found | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `clean_old_audit_logs` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `clear_user_token_revocations` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `complete_xbz_image_import` | Staging record not found: % | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `enable_step_up_for_user` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `expert_chat_send_message` | Conversation not found or access denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `fn_adicionar_mapeamento_fornecedor` | Variante de técnica não encontrada: % | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `fn_check_preco_minimo_faixa` | Preço unitário (R$ %) abaixo do mínimo da tabela % (R$ %). Para cadastrar este valor, ajuste preco_minimo_unitario na tabela-mãe primeiro ou revise se este preço está correto. | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `fn_import_spot_image` | Filename não reconhecido: % | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `fn_quote_children_enforce_parent_immutability` | % | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `fn_set_category_min_quantity` | Categoria com slug "%" não encontrada | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `fn_validate_member_supplier` | Produto % não encontrado na tabela products | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `fn_validate_packaging_type_on_compat` | packaging_id (%) não encontrado em products | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `fn_validate_packaging_type_on_compat` | O produto "%" tem product_type=%, deve ser "packaging" | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `force_logout_all_users` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `force_user_logout` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `grant_mcp_full_to_user` | Permission denied: only admins can grant MCP full to other users | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `ownership_repair` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `prevent_removing_last_owner` | Cannot remove the last owner of the organization | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `prevent_removing_last_owner` | Cannot demote the last owner of the organization | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `reset_user_step_up_state` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `revoke_mcp_full_from_user` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `rotate_mcp_key` | Key not found or access denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `step_up_token_create` | Challenge not verified | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `step_up_user_settings_set` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `store_user_token_revocation` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `toggle_user_step_up` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `trg_validate_allowed_techniques` | Técnica inválida em allowed_technique_ids: %. Valores válidos: consulte tecnicas_gravacao. | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `unblock_ip` | Permission denied | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `vault_delete_secret` | unauthorized: only dev role can delete from vault | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `vault_get_secret` | unauthorized: only dev role can read vault directly. Edge functions bypass via service_role. | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `vault_list_secret_names` | unauthorized: requires supervisor role or above | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `vault_set_secret` | unauthorized: only dev role can write to vault | `supabase/migrations/20260513000000_reconcile_orphan_functions_from_prod.sql` |
| `validate_quote_real_discount` | Vendedor sem limite de desconto cadastrado. Solicite ao administrador o cadastro em seller_discount_limits, ou peca aprovacao para o desconto de %%%. | `supabase/migrations/20260514165252_onda7_validate_quote_real_discount_fail_closed_null.sql` |
| `validate_quote_real_discount` | Desconto real (%%%) excede o limite do vendedor (%%%). Solicite aprovacao antes de salvar. | `supabase/migrations/20260514165252_onda7_validate_quote_real_discount_fail_closed_null.sql` |
| `create_organization_with_owner` | Not authenticated | `supabase/migrations/20260519230000_harden_create_organization_with_owner.sql` |
| `create_organization_with_owner` | Organization name is required | `supabase/migrations/20260519230000_harden_create_organization_with_owner.sql` |
| `create_organization_with_owner` | Organization slug is required | `supabase/migrations/20260519230000_harden_create_organization_with_owner.sql` |
| `create_organization_with_owner` | Limite de % organizações por usuário atingido. Contate suporte para aumentar. | `supabase/migrations/20260519230000_harden_create_organization_with_owner.sql` |
| `create_organization_with_owner` | Slug "%" ja esta em uso. Escolha outro. | `supabase/migrations/20260519230000_harden_create_organization_with_owner.sql` |
| `is_admin_or_above` | forbidden: cannot query role of another user | `supabase/migrations/20260522093521_rls_002_security_definer_hardening.sql` |
| `is_coord_or_above` | forbidden: cannot query role of another user | `supabase/migrations/20260522093521_rls_002_security_definer_hardening.sql` |
| `start_step_up_challenge` | Nao autenticado | `supabase/migrations/20260522113351_lote_a_06_funcoes_step_up.sql` |
| `verify_step_up_password` | Nao autenticado | `supabase/migrations/20260522113351_lote_a_06_funcoes_step_up.sql` |
| `cron_invoke_edge` | Vault secret % not found | `supabase/migrations/20260522114648_lote_f_04_cron_invoke_edge.sql` |
| `cron_invoke_edge` | Vault secret edge_anon_key not found | `supabase/migrations/20260522114648_lote_f_04_cron_invoke_edge.sql` |
| `fn_trigger_schema_drift_fetch` | lovable_url nao configurado | `supabase/migrations/20260522151608_fase_4_gate_ci_drift_check_sql_native.sql` |
| `fn_trigger_schema_drift_fetch` | lovable_anon_key nao configurado | `supabase/migrations/20260522151608_fase_4_gate_ci_drift_check_sql_native.sql` |
| `enforce_password_reset_rate_limit` | Muitas solicitações de redefinição de senha. Tente novamente mais tarde. | `supabase/migrations/20260524210001_harden_anon_grants_and_password_reset_rate_limit.sql` |
| `get_edge_functions_base_url` | app.edge_functions_base_url invalido: % | `supabase/migrations/20260525113000_runtime_edge_function_base_url.sql` |
| `get_edge_functions_base_url` | Secret EDGE_FUNCTIONS_BASE_URL invalido no vault: % | `supabase/migrations/20260525113000_runtime_edge_function_base_url.sql` |
| `get_edge_functions_base_url` | Base URL das Edge Functions nao configurada. Defina app.edge_functions_base_url ou secret EDGE_FUNCTIONS_BASE_URL. | `supabase/migrations/20260525113000_runtime_edge_function_base_url.sql` |
| `soft_delete_record` | Invalid table name: % | `supabase/migrations/20260604000001_fix_security_definer_search_path.sql` |
| `restore_record` | Invalid table name: % | `supabase/migrations/20260604000001_fix_security_definer_search_path.sql` |
| `permanent_delete_record` | Invalid table name: % | `supabase/migrations/20260604000001_fix_security_definer_search_path.sql` |
| `fn_process_raw_v2` | Acesso negado: requer perfil admin ou superior | `supabase/migrations/20260605164232_silver_unify_03_redirect_direct_to_gold.sql` |
| `fn_silver_to_gold` | Silver product % nao encontrado | `supabase/migrations/20260606124749_fn_silver_to_gold_locked_parity_v2.sql` |
| `fn_silver_to_gold` | Silver product % sem nome | `supabase/migrations/20260606124749_fn_silver_to_gold_locked_parity_v2.sql` |
| `fn_resolve_supplier` | Fornecedor % nao encontrado | `supabase/migrations/20260606142744_fase0_ingestao_bronze_foundation.sql` |
| `fn_resolve_supplier` | Fornecedor % inativo | `supabase/migrations/20260606142744_fase0_ingestao_bronze_foundation.sql` |
| `fn_ingest_bronze_batch` | feed invalido: % | `supabase/migrations/20260606142744_fase0_ingestao_bronze_foundation.sql` |
| `fn_ingest_bronze_batch` | p_items deve ser array jsonb | `supabase/migrations/20260606142744_fase0_ingestao_bronze_foundation.sql` |
| `fn_ingest_colors_batch` | organization_id não encontrado para supplier % | `supabase/migrations/20260606200931_fn_ingest_colors_batch_spot.sql` |
| `fn_ingest_colors_batch` | p_items deve ser array jsonb | `supabase/migrations/20260606200931_fn_ingest_colors_batch_spot.sql` |
| `fn_ingestion_run_open` | feed invalido: % | `supabase/migrations/20260607021829_extend_run_open_customization_options.sql` |
| `fn_ingest_customization_options_batch` | p_items deve ser array jsonb | `supabase/migrations/20260607024118_fix_customization_options_hotspot_extraction.sql` |
| `fn_upsert_asia_wp_batch` | fn_upsert_asia_wp_batch: p_items deve ser array jsonb | `supabase/migrations/20260607113213_asia_wp_batch_v1b_md5_hash.sql` |
| `fn_sync_asia_colors` | organization_id não encontrado para Asia Import | `supabase/migrations/20260607140915_fn_ingest_asia_hg_batch_v2_and_sync_colors.sql` |
| `fn_convert_cart_to_quote` | Nao autenticado. | `supabase/migrations/20260614210000_fix_convert_cart_to_quote_organization_id.sql` |
| `fn_convert_cart_to_quote` | Carrinho nao encontrado. | `supabase/migrations/20260614210000_fix_convert_cart_to_quote_organization_id.sql` |
| `fn_convert_cart_to_quote` | Este carrinho nao pertence ao usuario atual. | `supabase/migrations/20260614210000_fix_convert_cart_to_quote_organization_id.sql` |
| `fn_convert_cart_to_quote` | Carrinho vazio - adicione itens antes de gerar o orcamento. | `supabase/migrations/20260614210000_fix_convert_cart_to_quote_organization_id.sql` |
| `fn_convert_cart_to_quote` | Vendedor sem organizacao vinculada - nao e possivel gerar o orcamento. | `supabase/migrations/20260614210000_fix_convert_cart_to_quote_organization_id.sql` |
| `fn_cf_recon_dispatch` | CF_ACCOUNT_ID/CF_API_TOKEN ausentes no vault | `supabase/migrations/20260616175052_pi_cf_reconciliation_use_cf_api.sql` |
| `soft_delete_quote` | Orçamento não encontrado ou sem permissão de acesso | `supabase/migrations/20260618102416_quotes_add_cancelled_status.sql` |
| `soft_delete_quote` | Não é possível cancelar um orçamento com status "%". Apenas orçamentos ativos podem ser cancelados. | `supabase/migrations/20260618102416_quotes_add_cancelled_status.sql` |
| `soft_delete_quote` | Sem permissão para cancelar este orçamento | `supabase/migrations/20260618102416_quotes_add_cancelled_status.sql` |
| `convert_quote_to_order` | Sem permissão: apenas o vendedor responsável ou um coordenador pode converter este orçamento | `supabase/migrations/20260618102650_convert_quote_to_order_auth_and_history.sql` |
| `convert_quote_to_order` | Orçamento não encontrado | `supabase/migrations/20260618102650_convert_quote_to_order_auth_and_history.sql` |
| `convert_quote_to_order` | Apenas orçamentos aprovados podem ser convertidos | `supabase/migrations/20260618102650_convert_quote_to_order_auth_and_history.sql` |
| `convert_quote_to_order` | Este orçamento já foi convertido em pedido | `supabase/migrations/20260618102650_convert_quote_to_order_auth_and_history.sql` |
| `fn_set_product_on_sale` | p_expires_at é obrigatório para promoções (constraint chk_on_sale_requires_expires) | `supabase/migrations/20260618173742_fix_secdef_functions_search_path.sql` |
| `fn_set_product_on_sale` | p_expires_at deve ser uma data futura (recebido: %) | `supabase/migrations/20260618173742_fix_secdef_functions_search_path.sql` |
| `fn_set_product_on_sale` | p_discount_pct deve estar entre 0 e 100 (recebido: %) | `supabase/migrations/20260618173742_fix_secdef_functions_search_path.sql` |
| `fn_set_product_on_sale` | Produto % não encontrado | `supabase/migrations/20260618173742_fix_secdef_functions_search_path.sql` |
| `fn_create_quote_v3` | Unauthorized | `supabase/migrations/20260619110000_fix_rpc_bugs_contact_id_clearable_fields_item_columns.sql` |
| `fn_favorite_items_no_archived_list` | cannot_add_to_archived_list | `supabase/migrations/20260620170001_fix_favorites_gaps_11_12.sql` |
| `fn_qa_orcamento_regression` | RBK | `supabase/migrations/20260621212000_fn_qa_orcamento_regression.sql` |
| `fn_qa_orcamento_regression` | RBK | `supabase/migrations/20260621212000_fn_qa_orcamento_regression.sql` |
| `fn_notify_user` | fn_notify_user: authentication required | `supabase/migrations/20260622143055_fix_workspace_notifications_cross_user_insert_regression.sql` |
| `fn_notify_user` | fn_notify_user: target user does not exist | `supabase/migrations/20260622143055_fix_workspace_notifications_cross_user_insert_regression.sql` |
| `fn_notify_user` | fn_notify_user: invalid type % | `supabase/migrations/20260622143055_fix_workspace_notifications_cross_user_insert_regression.sql` |
| `enforce_seller_cart_limit` | Limite de 10 carrinhos por vendedor atingido | `supabase/migrations/20260623111612_9ccac68e-356c-4f1c-96f5-a4399f651f1e.sql` |
| `check_seller_cart_limit` | Limite de 10 carrinhos por vendedor atingido | `supabase/migrations/20260623124424_6d7c15e4-9aba-4f70-8619-f3ba7af1d5c6.sql` |
| `fn_batch_update_cart_item_sort_order` | Não autenticado | `supabase/migrations/20260623130951_cart_batch_sort_order_rpc.sql` |
| `fn_resync_full_path_readable` | Category % not found or parent has no full_path_readable | `supabase/migrations/20260623132323_fix_fn_resync_fpr_subtree_ancestor_chain.sql` |
| `prevent_category_loops` | Self-reference: category % cannot be its own parent | `supabase/migrations/20260623134124_optimize_trigger_prevent_loops_cte_exists.sql` |
| `prevent_category_loops` | Circular reference: category % cannot be its own ancestor (detected in chain of %) | `supabase/migrations/20260623134124_optimize_trigger_prevent_loops_cte_exists.sql` |
| `prevent_category_loops` | Max hierarchy depth (%) exceeded: parent chain already has % levels | `supabase/migrations/20260623134124_optimize_trigger_prevent_loops_cte_exists.sql` |
| `fn_standardize_kit_component` | kit_component_enrichment_raw % não encontrado | `supabase/migrations/20260624135450_kit_silver_item_color_path.sql` |
| `fn_promote_kit_component_padronizacao` | kit_component_padronizacao % não encontrada ou não está approved | `supabase/migrations/20260624135450_kit_silver_item_color_path.sql` |
| `fn_pkc_guard_not_sellable` | component_code % colide com SKU vendável em products | `supabase/migrations/20260624153343_kit_component_identity_guards.sql` |
| `fn_pkc_guard_not_sellable` | component_sku % colide com SKU vendável em products | `supabase/migrations/20260624153343_kit_component_identity_guards.sql` |
| `fn_pkc_freeze_slot` | slot_code é imutável (% -> %) no componente % | `supabase/migrations/20260624153343_kit_component_identity_guards.sql` |
| `fn_kcvs_guard_not_sellable` | component_sku % colide com SKU vendável em products | `supabase/migrations/20260624153509_kit_component_variant_skus_table.sql` |
| `fn_decompose_kit_from_ficha` | kit % nao encontrado | `supabase/migrations/20260624204942_decompose_fn_support_legacy_colorcode.sql` |
| `fn_decompose_kit_from_ficha` | kit % tem % componentes (esperado 1) | `supabase/migrations/20260624204942_decompose_fn_support_legacy_colorcode.sql` |
| `fn_decompose_kit_from_ficha` | internal_code/cor nao extraivel do sku % - defer manual | `supabase/migrations/20260624204942_decompose_fn_support_legacy_colorcode.sql` |
| `fn_kit_from_ficha` | produto % nao encontrado | `supabase/migrations/20260624205955_kit_from_ficha_v2_fixes.sql` |
| `fn_kit_from_ficha` | produto % ja tem % componentes | `supabase/migrations/20260624205955_kit_from_ficha_v2_fixes.sql` |
| `fn_kit_from_ficha` | produto % tem so % pecas reais (<2) | `supabase/migrations/20260624205955_kit_from_ficha_v2_fixes.sql` |
| `fn_dar_enforce_initial_status` | discount_approval_requests deve nascer com status pending (recebido: %) | `supabase/migrations/20260625221758_enforce_dar_initial_status_pending.sql` |
| `fn_dar_check_valid_until_future` | valid_until nao pode estar no passado ao aprovar (recebido: %, hoje: %) | `supabase/migrations/20260626123517_enforce_dar_valid_until_future_on_approval.sql` |
| `fn_dar_forbid_reopen` | discount_approval_requests nao pode retornar para pending a partir de % (re-open proibido; crie nova solicitacao) | `supabase/migrations/20260626123656_forbid_dar_reopen_to_pending.sql` |
| `fn_sync_color_variation_group` | color_variations: group_id(%) <> color_group_id(%) — divergencia bloqueada (fn_sync_color_variation_group) | `supabase/migrations/20260626124627_sync_color_variations_dual_fk_and_notnull.sql` |
| `validate_material_percentages` | Total de percentuais da parte "%" excede 100%% (atual: %, novo: %) | `supabase/migrations/20260626134930_harden_validate_material_percentages_onconflict_safe.sql` |
| `fn_validate_packaging_config_hierarchy` | Hierarquia de folgas invalida (min<tight<good<=max) no(s) perfil(is): % | `supabase/migrations/20260626141721_packaging_robustness_v1.sql` |
| `fn_validate_selected_packaging` | selected_packaging_id % nao referencia produto type=packaging ativo | `supabase/migrations/20260626142542_quote_items_selected_packaging_foundation.sql` |
| `fn_import_stock_xbz` | Fornecedor XBZ nao encontrado | `supabase/migrations/20260626152721_m3_xbz_price_last_verified_honest_passo4_plus_backfill_20260626.sql` |
| `fn_link_images_to_variants_by_synonym` | fn_link_images_to_variants_by_synonym DESATIVADA: matching por codigo (_xbz_codes) e ambiguo e gera mislink de cor (ver migration color_revert_bad_synonym_variant_links / 2026-06). Use fn_color_link_all_suppliers(false) para vinculacao segura. | `supabase/migrations/20260626194642_color_disable_unsafe_synonym_linker.sql` |
| `fn_auto_classify_product_image` | fn_auto_classify: image_types incompleta — tipos essenciais (gallery, main) ausentes. fix_version:anti_uuid_hardcode_20260627 | `supabase/migrations/20260627112657_20260627000006_fix_fn_auto_classify_uuid_max_bug.sql` |
| `fn_pbd_block_system_delete` | Badge de sistema "%" nao pode ser excluida (apenas desabilitada via is_enabled). | `supabase/migrations/20260627140025_create_product_badge_definitions_registry_pbd_v1.sql` |
| `fn_pbd_before_write` | badge_key e imutavel (% -> %) | `supabase/migrations/20260627154718_harden_pbd_before_write_symmetric_is_system_insert_pbd_v1_3.sql` |
| `prevent_non_admin_quote_item_price_change` | Preço unitário (unit_price) não pode ser alterado por este usuário. O preço vem do catálogo e é somente leitura. | `supabase/migrations/20260629142224_7e644177-527b-4b92-93a3-79ffee40ca4a.sql` |
| `enforce_seller_cart_ready_requires_items` | EMPTY_CART: carrinho vazio não pode estar pronto para orçamento | `supabase/migrations/20260710203410_a9a3ddf5-a44e-4b3c-baa4-356225bfbe85.sql` |
| `get_profile_and_roles` | get_profile_and_roles: _user_id cannot be null | `supabase/migrations/20260714121410_fix_auth_hydration_v3_perf_safety.sql` |
| `get_profile_and_roles` | forbidden: cannot query profile of another user | `supabase/migrations/20260714121410_fix_auth_hydration_v3_perf_safety.sql` |
| `restore_seller_cart` | not_authenticated | `supabase/migrations/20260716164056_restore_seller_cart_fn.sql` |
| `restore_seller_cart` | invalid_snapshot | `supabase/migrations/20260716164056_restore_seller_cart_fn.sql` |
| `restore_seller_cart` | seller_mismatch | `supabase/migrations/20260716164056_restore_seller_cart_fn.sql` |
| `fn_anon_insert_rate_guard` | anon_insert_rate_limit_exceeded: % (limite %/min por IP) | `supabase/migrations/20260905033718_audit_r3_anon_insert_rate_guard.sql` |
| `magazine_remove_items_atomic` | magazine_auth_required | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `magazine_remove_items_atomic` | magazine_item_ids_invalid | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `magazine_remove_items_atomic` | magazine_item_ids_duplicated | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `magazine_remove_items_atomic` | magazine_not_found | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `magazine_remove_items_atomic` | magazine_forbidden | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `magazine_remove_items_atomic` | magazine_not_editable | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `magazine_remove_items_atomic` | magazine_edit_conflict | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `magazine_remove_items_atomic` | magazine_item_not_found | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `magazine_reorder_items_atomic` | magazine_auth_required | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `magazine_reorder_items_atomic` | magazine_item_ids_invalid | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `magazine_reorder_items_atomic` | magazine_item_ids_duplicated | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `magazine_reorder_items_atomic` | magazine_not_found | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `magazine_reorder_items_atomic` | magazine_forbidden | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `magazine_reorder_items_atomic` | magazine_not_editable | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `magazine_reorder_items_atomic` | magazine_edit_conflict | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `magazine_reorder_items_atomic` | magazine_reorder_requires_complete_item_set | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `magazine_duplicate_atomic` | magazine_auth_required | `supabase/migrations/20260909190000_magazine_duplicate_remap_page_order.sql` |
| `magazine_duplicate_atomic` | magazine_not_found | `supabase/migrations/20260909190000_magazine_duplicate_remap_page_order.sql` |
| `magazine_duplicate_atomic` | magazine_forbidden | `supabase/migrations/20260909190000_magazine_duplicate_remap_page_order.sql` |
| `magazine_add_items_atomic` | magazine_auth_required | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_add_items_atomic` | magazine_items_invalid | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_add_items_atomic` | magazine_items_invalid | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_add_items_atomic` | magazine_not_found | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_add_items_atomic` | magazine_forbidden | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_add_items_atomic` | magazine_not_editable | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_add_items_atomic` | magazine_edit_conflict | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_add_items_atomic` | magazine_items_invalid | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_add_items_atomic` | magazine_item_limit_exceeded | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `magazine_publish_atomic` | magazine_auth_required | `supabase/migrations/20260909190300_magazine_publish_atomic.sql` |
| `magazine_publish_atomic` | magazine_not_found | `supabase/migrations/20260909190300_magazine_publish_atomic.sql` |
| `magazine_publish_atomic` | magazine_forbidden | `supabase/migrations/20260909190300_magazine_publish_atomic.sql` |
| `magazine_publish_atomic` | magazine_publish_token_missing | `supabase/migrations/20260909190300_magazine_publish_atomic.sql` |
| `magazine_publish_atomic` | magazine_not_publishable | `supabase/migrations/20260909190300_magazine_publish_atomic.sql` |
| `magazine_publish_atomic` | magazine_publish_requirements_not_met | `supabase/migrations/20260909190300_magazine_publish_atomic.sql` |
| `magazine_publish_atomic` | magazine_publish_token_missing | `supabase/migrations/20260909190300_magazine_publish_atomic.sql` |
| `magazine_update_metadata_atomic` | magazine_auth_required | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_patch_invalid | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_patch_unknown_fields: % | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_title_invalid | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_subtitle_invalid | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_branding_invalid | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_content_invalid | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_page_order_invalid | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_page_order_invalid | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_not_found | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_forbidden | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_update_metadata_atomic` | magazine_not_editable | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `magazine_guard_and_version_v2` | magazine_publish_requires_rpc | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_import_marker_forbidden | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_import_marker_immutable | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_deleted_read_only | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_published_read_only | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_published_read_only | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_transition_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_transition_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_archived_read_only | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_archived_read_only | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_publish_requirements_not_met | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_page_order_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_guard_and_version_v2` | magazine_edit_version_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_items_guard_v2` | magazine_not_found | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_items_guard_v2` | magazine_not_editable | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_items_guard_v2` | magazine_item_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_items_guard_v2` | magazine_item_limit_exceeded | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_lock_v2` | magazine_auth_required | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_lock_v2` | magazine_not_found | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_lock_v2` | magazine_forbidden | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_lock_v2` | magazine_edit_conflict | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_create_v2` | magazine_auth_required | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_create_v2` | magazine_create_payload_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_create_v2` | magazine_organization_forbidden | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_update_metadata_v2` | magazine_not_editable | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_update_metadata_v2` | magazine_patch_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_update_metadata_v2` | magazine_title_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_update_metadata_v2` | magazine_subtitle_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_update_metadata_v2` | magazine_template_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_update_metadata_v2` | magazine_branding_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_update_metadata_v2` | magazine_content_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_update_metadata_v2` | magazine_page_order_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_add_items_v2` | magazine_not_editable | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_add_items_v2` | magazine_items_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_add_items_v2` | magazine_items_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_add_items_v2` | magazine_item_limit_exceeded | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_remove_items_v2` | magazine_not_editable | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_remove_items_v2` | magazine_item_ids_invalid | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_remove_items_v2` | magazine_item_not_found | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `magazine_reorder_items_v2` | magazine_not_editable | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| … +453 linhas — lista completa em `context.json` | | |

## E. Estados, máquinas de estado e transições

### E.1 Colunas de status no banco

| Tabela | Coluna | Valores permitidos (enum/CHECK) | Default |
|---|---|---|---|
| `optimization_queue` | `status` | `blocked`, `done`, `failed`, `pending`, `running`, `skipped` | `pending` |
| `optimization_queue` | `guardrail_status` | **livre (sem enum/CHECK)** |  |
| `quotes` | `status` | **livre (sem enum/CHECK)** | `draft` |
| `archive.conversation_delivery_status` | `status` | **livre (sem enum/CHECK)** | `sent` |
| `archive.magic_up_public_shares` | `status` | **livre (sem enum/CHECK)** | `active` |
| `archive.sm_site_402_20261216` | `site_status` | `pending`, `processing`, `processed`, `failed`, `skipped`, `quarantined` |  |
| `archive.sm_worker_partitions` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `archive.system_changelog` | `step_number` | **livre (sem enum/CHECK)** |  |
| `cf_recon.action_log` | `old_status` | **livre (sem enum/CHECK)** |  |
| `cf_recon.action_log` | `new_status` | **livre (sem enum/CHECK)** |  |
| `cf_recon.cf_ghost_check_queue` | `status` | `checked_alive`, `checked_dead`, `error`, `false_positive`, `pending` | `pending` |
| `cf_recon.crawl_run` | `status` | `completed`, `failed`, `partial`, `running` | `running` |
| `cf_recon.remediation` | `status` | `done`, `in_progress`, `open`, `wontfix` | `open` |
| `_bkp_spr_cor_requeue_20261220` | `status` | `pending`, `processing`, `processed`, `failed`, `skipped`, `quarantined` |  |
| `access_blocked_log` | `state` | **livre (sem enum/CHECK)** |  |
| `acesso_usuario` | `situacao` | **livre (sem enum/CHECK)** |  |
| `ai_enrichment_queue` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `ai_usage_logs` | `status` | **livre (sem enum/CHECK)** | `success` |
| `asia_image_import_queue` | `status` | `done`, `error`, `pending`, `quarantine`, `skipped`, `uploading` | `pending` |
| `asia_upload_mapping` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `city_whitelist` | `state` | **livre (sem enum/CHECK)** |  |
| `content_articles` | `status` | `archived`, `draft`, `published` | `draft` |
| `conversation_audit_logs` | `status` | **livre (sem enum/CHECK)** | `active` |
| `e2e_cleanup_audit` | `status` | `auth_failed`, `error`, `forbidden`, `invalid`, `not_found`, `ok`, `partial_error`, `rate_limited`, `started`, `success`, `unauthorized` |  |
| `enriched_contacts` | `enrichment_status` | `complete`, `enriching`, `failed`, `partial`, `pending` | `pending` |
| `external_connections` | `status` | `active`, `degraded`, `disabled`, `error`, `unconfigured` | `unconfigured` |
| `external_connections_sync_log` | `status` | **livre (sem enum/CHECK)** | `ok` |
| `image_backfill_queue` | `status` | `done`, `failed`, `pending`, `processing`, `skipped` | `pending` |
| `import_pipeline_steps` | `fase` | **livre (sem enum/CHECK)** |  |
| `import_pipeline_steps` | `etapa` | **livre (sem enum/CHECK)** |  |
| `import_pipeline_steps` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `ingestion_run_log` | `status` | `aborted_rate_limit`, `failed`, `ok`, `ok_com_erros`, `running` | `running` |
| `kit_component_ficha_staging` | `match_status` | `ambiguous`, `no_component`, `pending`, `promoted`, `skipped` | `pending` |
| `kit_component_padronizacao` | `padronizacao_status` | `approved`, `pending`, `promoted`, `rejected` | `pending` |
| `magic_up_campaigns` | `status` | **livre (sem enum/CHECK)** | `draft` |
| `mockup_generation_jobs` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `notifications` | `delivery_status` | **livre (sem enum/CHECK)** |  |
| `optimization_queue_runs` | `status` | **livre (sem enum/CHECK)** |  |
| `optimization_queue_runs` | `guardrail_status` | **livre (sem enum/CHECK)** |  |
| `orders` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `orders` | `fulfillment_status` | **livre (sem enum/CHECK)** | `unfulfilled` |
| `password_reset_requests` | `status` | `approved`, `pending`, `rejected` | `pending` |
| `pipeline_known_issues` | `status` | `fixed`, `in_progress`, `open`, `wont_fix` | `open` |
| `pipeline_run_log` | `status` | **livre (sem enum/CHECK)** | `running` |
| `product_deactivation_requests` | `status` | `approved`, `cancelled`, `executed`, `pending`, `rejected` | `pending` |
| `product_fiscal` | `tax_reference_state` | **livre (sem enum/CHECK)** |  |
| `product_supply` | `sync_status` | **livre (sem enum/CHECK)** |  |
| `product_sync_logs` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `product_videos` | `cloudflare_status` | **livre (sem enum/CHECK)** | `pending` |
| `produtos_padronizacao_variantes` | `status` | `pending`, `standardized`, `rejected`, `promoted` | `pending` |
| `produtos_site_padronizacao` | `status` | `pending`, `standardized`, `rejected`, `promoted` | `pending` |
| `role_migration_batches` | `status` | `pending`, `running`, `completed`, `failed`, `cancelled` | `pending` |
| `role_migration_items` | `status` | `pending`, `success`, `failed`, `skipped` | `pending` |
| `seller_carts` | `status` | `em_separacao`, `pronto_orcamento` | `em_separacao` |
| `simulator_wizard_drafts` | `wizard_step` | **livre (sem enum/CHECK)** | `product` |
| `sm_category_pages` | `status` | `done`, `failed`, `partial`, `pending`, `processing` | `pending` |
| `sm_site_url_map` | `search_status` | **livre (sem enum/CHECK)** |  |
| `supplier_products_raw` | `status` | `pending`, `processing`, `processed`, `failed`, `skipped`, `quarantined` | `pending` |
| `supplier_products_raw` | `images_status` | `pending`, `processing`, `processed`, `failed`, `skipped`, `quarantined` | `pending` |
| `supplier_products_raw` | `stock_status` | `pending`, `processing`, `processed`, `failed`, `skipped`, `quarantined` | `pending` |
| `supplier_products_raw` | `site_status` | `pending`, `processing`, `processed`, `failed`, `skipped`, `quarantined` | `pending` |
| `video_validation_log` | `validation_status` | **livre (sem enum/CHECK)** |  |
| `webhook_dispatcher_log` | `quote_status` | **livre (sem enum/CHECK)** |  |
| `webhook_dispatcher_log` | `http_status` | **livre (sem enum/CHECK)** |  |
| `webhook_dispatcher_log` | `delivery_status` | `delivered`, `failed`, `pending`, `timeout` | `pending` |
| `video_import_queue` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `video_sim_results` | `queue_status` | **livre (sem enum/CHECK)** |  |
| `webhook_delivery_metrics` | `http_status` | **livre (sem enum/CHECK)** |  |
| `webhook_outbox` | `status` | `dead_letter`, `failed`, `pending`, `processing`, `sent` | `pending` |
| `xbz_upload_mapping` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `supplier_stricker.sync_log` | `status` | **livre (sem enum/CHECK)** | `running` |
| `custom_kits` | `status` | **livre (sem enum/CHECK)** | `draft` |
| `discount_approval_requests` | `status` | **livre (sem enum/CHECK)** |  |
| `magazines` | `status` | **livre (sem enum/CHECK)** | `draft` |
| `product_images` | `cf_sync_status` | **livre (sem enum/CHECK)** | `pending` |
| `produtos_padronizacao` | `status` | `pending`, `standardized`, `rejected`, `promoted` | `pending` |
| `supplier_customization_raw` | `status` | `pending`, `processing`, `processed`, `failed`, `skipped`, `quarantined` | `pending` |
| `supplier_freshness_alert_log` | `situacao` | **livre (sem enum/CHECK)** |  |
| `tarefa_colunas` | `status` | `backlog`, `cancelled`, `doing`, `done`, `todo`, `waiting` |  |
| `tarefa_robo_execucoes` | `status` | `erro`, `ignorada`, `morta`, `ok`, `pendente` | `pendente` |
| `tarefa_robo_passos` | `status` | `desfeito`, `erro`, `ok`, `pulado`, `sem_destino` |  |
| `tarefas` | `status` | `backlog`, `cancelled`, `doing`, `done`, `todo`, `waiting` | `todo` |
| `tarefas` | `status_mudou_em` | **livre (sem enum/CHECK)** | `now` |
| `user_onboarding` | `current_step` | **livre (sem enum/CHECK)** | `0` |
| `quotes_inbound` | `status` | **livre (sem enum/CHECK)** |  |
| `webhook_inbound_log` | `http_status` | **livre (sem enum/CHECK)** |  |
| `admin_audit_log_y2025m12` | `status` | **livre (sem enum/CHECK)** |  |
| `admin_audit_log_y2026m01` | `status` | **livre (sem enum/CHECK)** |  |
| `admin_audit_log_y2026m02` | `status` | **livre (sem enum/CHECK)** |  |
| `admin_audit_log_y2026m03` | `status` | **livre (sem enum/CHECK)** |  |
| `admin_audit_log_y2026m04` | `status` | **livre (sem enum/CHECK)** |  |
| `admin_audit_log_y2026m05` | `status` | **livre (sem enum/CHECK)** |  |
| `admin_audit_log_y2026m06` | `status` | **livre (sem enum/CHECK)** |  |
| `conversation_delivery_status` | `status` | **livre (sem enum/CHECK)** | `sent` |
| `magic_up_public_shares` | `status` | **livre (sem enum/CHECK)** | `active` |
| `webhook_delivery_metrics_y2026m05` | `http_status` | **livre (sem enum/CHECK)** |  |
| `webhook_delivery_metrics_y2026m06` | `http_status` | **livre (sem enum/CHECK)** |  |
| `auth.mfa_factors` | `status` | **livre (sem enum/CHECK)** |  |
| `cron.job_run_details` | `status` | **livre (sem enum/CHECK)** |  |
| `sourced_item_requests` | `status` | `aberta`, `cancelada`, `respondida`, `sem_fornecedor` | `aberta` |
| `quote_item_decisions` | `step` | **livre (sem enum/CHECK)** |  |
| `quote_item_decisions` | `price_status` | **livre (sem enum/CHECK)** |  |
| `reward_redemptions` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `sync_jobs` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `bitrix_deals` | `stage` | **livre (sem enum/CHECK)** |  |
| `bitrix_sync_logs` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `company_addresses` | `estado` | **livre (sem enum/CHECK)** |  |
| `future_stock_entries` | `status` | `cancelled`, `completed`, `confirmed`, `in_transit`, `partial`, `pending` | `pending` |
| `cotacoes` | `status` | `aguardando_coleta`, `atrasado`, `cancelado`, `contratado`, `cotado`, `em_risco`, `em_transito`, `entregue` | `cotado` |
| `simulation_runs` | `status` | **livre (sem enum/CHECK)** | `running` |
| `quote_approval_tokens` | `status` | **livre (sem enum/CHECK)** | `active` |
| `kit_share_tokens` | `status` | **livre (sem enum/CHECK)** | `active` |
| `_deprecated_silver_products_20260606` | `norm_status` | `raw`, `normalizing`, `normalized`, `validated`, `rejected`, `promoted` | `raw` |
| `_deprecated_silver_variants_20260606` | `norm_status` | `raw`, `normalizing`, `normalized`, `validated`, `rejected`, `promoted` | `raw` |
| `_deprecated_silver_print_areas_20260606` | `norm_status` | `raw`, `normalizing`, `normalized`, `validated`, `rejected`, `promoted` | `raw` |
| `_deprecated_silver_images_queue_20260606` | `img_status` | **livre (sem enum/CHECK)** | `pending` |
| `asia_legacy_upload_queue` | `status` | `done`, `error`, `pending`, `skip_404`, `uploading` | `pending` |

### E.2 Mapas de transição declarados no código

- **WORKFLOW_STATUS_CLASSES** (`src/components/workflows/WorkflowCanvas.tsx`):
  ```ts
  draft: 'bg-muted text-muted-foreground', active: 'bg-primary/10 text-primary', paused: 'bg-warning/10 text-warning',
  ```
- **ALLOWED_FILTER_KEYS** (`src/hooks/stock/stockPagination.ts`):
  ```ts
  products: new Set(['active', 'is_active', 'supplier_id', 'category_id', 'brand']), product_variants: new Set(['is_active', 'product_id', 'color_id', 'supplier_id']), variant_supplier_sources: new Set(['is_active', 'variant_id', 'supplier_id']),
  ```
- **DAR_VALID_TRANSITIONS** (`src/lib/discount-approval-status-config.ts`):
  ```ts
  pending: ['approved', 'rejected'], approved: [], rejected: [], expired: [],
  ```
- **MAGAZINE_VALID_TRANSITIONS** (`src/lib/magazine-status-config.ts`):
  ```ts
  draft: ['published', 'archived'], published: ['draft', 'archived'], archived: ['draft'],
  ```
- **PASSWORD_RESET_VALID_TRANSITIONS** (`src/lib/password-reset-status-config.ts`):
  ```ts
  pending: ['approved', 'rejected'], approved: [], rejected: [],
  ```
- **QUOTE_VALID_TRANSITIONS** (`src/lib/quote-status-config.ts`):
  ```ts
  draft: ['pending', 'pending_approval', 'sent', 'cancelled'], pending_approval: ['draft', 'pending', 'cancelled'], pending: ['draft', 'pending_approval', 'sent', 'expired', 'cancelled'], sent: ['approved', 'rejected', 'viewed', 'pending', 'expired', 'cancelled'], viewed: ['approved', 'rejected', 'pending', 'expired', 'cancelled'], approved: ['converted'], // committed: DB rejects ->sent/->cancelled (see note above) converted: [], rejected: ['draft', 'sent', 'cancelled'], expired: ['draft', 'pending', 'sent', 'cancelled'], cancelled: [],
  ```

### E.3 Valores de status usados no código (escreve / compara / filtra)

| Campo | Valor | Uso | Onde |
|---|---|---|---|
| `type` | `ADD_PERSONALIZATION` | compara, escreve | `src/hooks/simulator/useWizardPricing.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `ADD_TOAST` | compara, escreve | `recovery/src-legacy/src/hooks/use-toast.ts` |
| `type` | `CANCEL_PERSONALIZATION` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `CLEAR` | compara, escreve | `src/hooks/simulation/usePositionHistory.ts` |
| `type` | `DISMISS_TOAST` | compara, escreve | `recovery/src-legacy/src/hooks/use-toast.ts` |
| `type` | `DUPLICATE_PERSONALIZATION` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `EDIT_PERSONALIZATION` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `LOAD_DRAFT` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `PUSH` | compara, escreve | `src/hooks/simulation/usePositionHistory.ts` |
| `type` | `RECALC_PERSONALIZATION_PRICING` | compara, escreve | `src/hooks/simulator/useWizardPricing.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `REDO` | compara, escreve | `src/hooks/simulation/usePositionHistory.ts` |
| `type` | `REMOVE_ALL_PERSONALIZATIONS` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `REMOVE_PERSONALIZATION` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `REMOVE_TOAST` | compara, escreve | `recovery/src-legacy/src/hooks/use-toast.ts` |
| `type` | `RESET_WIZARD` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SELECT_COMPARISON` | compara, escreve | `src/hooks/simulator/useWizardPricing.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SELECT_LOCATION` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SELECT_PRODUCT` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SET_AVAILABLE_LOCATIONS` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SET_CALCULATING` | compara, escreve | `src/hooks/simulator/useWizardPricing.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SET_CLIENT_COMPANY` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SET_COMPARISON_RESULTS` | compara, escreve | `src/hooks/simulator/useWizardPricing.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SET_ERROR` | compara, escreve | `src/hooks/simulator/useWizardPricing.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SET_QUANTITY` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SET_STEP` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/useWizardPricing.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `START_NEW_PERSONALIZATION` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `SW_STALE_CHUNK` | compara, escreve | `public/sw.js`<br>`src/lib/sw-register.ts` |
| `type` | `UNDO` | compara, escreve | `src/hooks/simulation/usePositionHistory.ts` |
| `type` | `UPDATE_PERSONALIZATION` | compara, escreve | `src/hooks/simulator/useWizardPricing.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `UPDATE_SPECS` | compara, escreve | `src/hooks/simulator/useSimulatorWizard.ts`<br>`src/hooks/simulator/wizardReducer.ts`<br>`src/types/domain/simulator-wizard.ts` |
| `type` | `UPDATE_TOAST` | compara, escreve | `recovery/src-legacy/src/hooks/use-toast.ts` |
| `type` | `__REDO__` | compara, escreve | `src/hooks/simulator/useUndoRedo.ts` |
| `type` | `__UNDO__` | compara, escreve | `src/hooks/simulator/useUndoRedo.ts` |
| `type` | `action` | compara, escreve | `recovery/src-legacy/src/hooks/useContextualSuggestions.ts`<br>`src/components/search/GlobalSearchIdleState.tsx`<br>`src/hooks/intelligence/useContextualSuggestions.ts` |
| `type` | `add_position` | compara, escreve | `src/components/pricing/simulator/upsell/UpsellSection.tsx`<br>`src/components/pricing/simulator/upsell/upsell-engine.ts` |
| `type` | `added` | compara | `src/lib/query-config.ts` |
| `type` | `agent` | compara, escreve | `src/components/workflows/WorkflowCanvas.tsx`<br>`src/components/workflows/WorkflowEditDialog.tsx`<br>`src/components/workflows/workflowModel.ts`<br>`supabase/functions/run-workflow/index.ts` |
| `type` | `apparel` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `array` | escreve | `src/components/admin/products/bulk-import/StepUpload.tsx`<br>`supabase/functions/comparison-ai-advisor/index.ts`<br>`supabase/functions/kit-ai-builder/index.ts`<br>`supabase/functions/market-intelligence-insights/index.ts`<br>`supabase/functions/semantic-search/index.ts` |
| `type` | `art_file` | escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `auth_error` | escreve | `tests/p0/_mocks.ts` |
| `type` | `bag` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `base64` | escreve | `supabase/functions/_shared/ai-router/anthropic-native.ts` |
| `type` | `basic` | compara | `public/sw.js` |
| `type` | `best-seller` | compara, escreve | `recovery/src-legacy/src/hooks/useProductIntelligenceBadges.ts`<br>`src/components/products/ProductCard.tsx`<br>`src/hooks/products/useProductIntelligenceBadges.ts`<br>`src/pages/products/product-detail/ProductDetailHero.tsx` |
| `type` | `bitmap` | escreve | `src/types/canvas-confetti.d.ts` |
| `type` | `boolean` | compara, escreve | `src/lib/telemetry/bridgeCallMetrics.ts`<br>`supabase/functions/voice-agent/systemPrompt.ts` |
| `type` | `bottle` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `bulk` | compara, escreve | `src/components/admin/products/image-gallery/ProductImageGallery.tsx`<br>`src/components/admin/products/image-gallery/useProductImageGallery.ts` |
| `type` | `cart_template` | escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `category` | compara, escreve | `recovery/src-legacy/src/hooks/useSearch.ts`<br>`src/components/search/AdvancedSearch.tsx`<br>`src/components/search/SearchResultGroups.tsx`<br>`src/components/search/SmartSearchInput.tsx`<br>`src/components/search/useGlobalSearch.ts`<br>… +3 |
| `type` | `change` | compara, escreve | `src/pages/products/seller-carts/cartViewModePrefs.ts`<br>`src/pages/products/seller-carts/cartViewModeTelemetry.ts` |
| `type` | `childList` | compara | `src/hooks/ui/useScrollLockFix.ts` |
| `type` | `cif` | compara | `src/components/pdf/ProposalHtmlTemplate.tsx` |
| `type` | `class-a` | escreve | `src/hooks/products/useProductIntelligenceBadges.ts` |
| `type` | `clear` | escreve | `src/hooks/intelligence/useVoiceCommandHistory.ts` |
| `type` | `client` | compara, escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `collection` | compara, escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `command` | compara, escreve | `src/components/search/GlobalSearchPalette.tsx`<br>`src/components/search/useGlobalSearch.ts` |
| `type` | `company` | escreve | `recovery/src-legacy/src/pages/ClientsPage.tsx`<br>`src/components/bi/ClientSelector.tsx`<br>`src/components/cart/CartCompanyPicker.tsx`<br>`src/components/quotes/company-contact/CompanySearchDropdown.tsx`<br>`src/pages/clients/ClientsPage.tsx` |
| `type` | `complementary` | compara, escreve | `src/components/pricing/simulator/upsell/UpsellSection.tsx`<br>`src/components/pricing/simulator/upsell/upsell-engine.ts` |
| `type` | `component` | escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `condition` | compara | `src/components/workflows/workflowModel.ts`<br>`supabase/functions/run-workflow/index.ts` |
| `type` | `conversation` | compara, escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `critical` | compara, escreve | `recovery/src-legacy/src/hooks/usePushNotifications.tsx`<br>`src/components/inventory/StockAlertDialogs.tsx`<br>`src/hooks/stock/stockAlerts.ts`<br>`src/hooks/ui/usePushNotifications.tsx` |
| `type` | `daily_reset` | escreve | `src/pages/products/seller-carts/cartViewModePrefs.ts` |
| `type` | `declining` | escreve | `src/hooks/products/useProductIntelligenceBadges.ts` |
| `type` | `degraded` | compara, escreve | `recovery/src-legacy/src/lib/external-db/cold-start-recorder.ts`<br>`src/lib/external-db/bridge-status-events.ts`<br>`src/lib/external-db/invoke.ts` |
| `type` | `dragenter` | compara | `src/components/search/VisualSearchButton.tsx` |
| `type` | `dragleave` | compara | `src/components/search/VisualSearchButton.tsx` |
| `type` | `dragover` | compara | `src/components/search/VisualSearchButton.tsx` |
| `type` | `drinkware` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `email` | escreve | `src/services/authService.ts` |
| `type` | `emergente` | escreve | `recovery/src-legacy/src/hooks/useProductIntelligenceBadges.ts` |
| `type` | `emerging` | escreve | `src/hooks/products/useProductIntelligenceBadges.ts` |
| `type` | `ending-soon` | compara | `src/components/products/ProductStatusBadge.tsx` |
| `type` | `error` | compara, escreve | `src/components/a11y/AriaLive.tsx`<br>`src/components/admin/connections/useIncidentTimeline72h.ts`<br>`src/components/admin/connections/useRecentIncidents.ts`<br>`src/hooks/ui/useWorkspaceNotifications.tsx`<br>`supabase/functions/connections-health-check/index.ts` |
| `type` | `event` | escreve | `src/lib/telemetry/navigationMetrics.ts`<br>`src/utils/performance-budget.ts`<br>`supabase/functions/_shared/error-reporter.ts`<br>`supabase/functions/crm-callback-alerts/index.ts` |
| `type` | `expiring` | compara | `src/hooks/quotes/useFollowUpReminders.ts` |
| `type` | `featured` | compara, escreve | `recovery/src-legacy/src/hooks/useProductIntelligenceBadges.ts`<br>`src/components/novelties/NoveltyCards.tsx`<br>`src/components/novelties/NoveltyProductGrid.tsx`<br>`src/components/products/ProductCard.tsx`<br>`src/components/products/ProductStatusBadge.tsx`<br>… +2 |
| `type` | `filter` | compara, escreve | `recovery/src-legacy/src/hooks/useContextualSuggestions.ts`<br>`recovery/src-legacy/src/hooks/useVoiceCommandHistory.ts`<br>`src/components/search/GlobalSearchIdleState.tsx`<br>`src/hooks/intelligence/useContextualSuggestions.ts` |
| `type` | `fob` | compara | `src/components/pdf/ProposalHtmlTemplate.tsx` |
| `type` | `fob_pre` | compara | `src/components/pdf/ProposalHtmlTemplate.tsx` |
| `type` | `frequent-restock` | escreve | `src/hooks/products/useProductIntelligenceBadges.ts` |
| `type` | `function` | escreve | `supabase/functions/_shared/ai-router/openai-bridge.ts`<br>`supabase/functions/comparison-ai-advisor/index.ts`<br>`supabase/functions/generate-product-seo/index.ts`<br>`supabase/functions/kit-ai-builder/index.ts`<br>`supabase/functions/kit-identity-suggest/index.ts`<br>… +4 |
| `type` | `general` | compara, escreve | `recovery/src-legacy/src/hooks/useSearch.ts`<br>`src/components/intelligence/RankingFilterToolbar.tsx`<br>`src/components/search/EmptySearchState.tsx`<br>`src/components/search/SmartSearchInput.tsx`<br>`src/components/search/useGlobalSearch.ts`<br>… +1 |
| `type` | `grant` | compara | `src/components/admin/mockup-creditos/MockupCreditosPanel.tsx` |
| `type` | `headwear` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `history` | compara, escreve | `recovery/src-legacy/src/hooks/useSearch.ts`<br>`src/components/catalog/CatalogHeader.tsx`<br>`src/components/search/AdvancedSearch.tsx`<br>`src/components/search/SearchResultGroups.tsx`<br>`src/components/search/SmartSearchInput.tsx`<br>… +1 |
| `type` | `hot-item` | compara, escreve | `src/components/products/ProductCard.tsx`<br>`src/hooks/products/useProductIntelligenceBadges.ts`<br>`src/pages/products/product-detail/ProductDetailHero.tsx` |
| `type` | `image` | escreve | `supabase/functions/_shared/ai-router/anthropic-native.ts` |
| `type` | `image_url` | compara, escreve | `supabase/functions/_shared/ai-router/anthropic-native.ts`<br>`supabase/functions/_shared/ai-router/google-genai.ts`<br>`supabase/functions/analyze-logo-colors/index.ts`<br>`supabase/functions/generate-ad-image/index.ts`<br>`supabase/functions/magic-up-score/index.ts`<br>… +1 |
| `type` | `in_app_enabled` | escreve | `src/components/notifications/NotificationPreferences.tsx` |
| `type` | `info` | compara, escreve | `recovery/src-legacy/src/hooks/usePushNotifications.tsx`<br>`recovery/src-legacy/src/hooks/useWorkspaceNotifications.tsx`<br>`src/hooks/bi/useSeasonalPeakNotifications.ts`<br>`src/hooks/ui/usePushNotifications.tsx`<br>`src/lib/access/request-dev-access.ts`<br>… +1 |
| `type` | `json` | escreve | `supabase/functions/cors-audit/index.ts` |
| `type` | `json_object` | escreve | `supabase/functions/word-magic/index.ts` |
| `type` | `json_schema` | compara, escreve | `supabase/functions/_shared/ai-router/openai-bridge.ts`<br>`supabase/functions/_shared/ai-router/openai-compatible.ts` |
| `type` | `kit` | compara, escreve | `src/components/novelties/NoveltyProductGrid.tsx`<br>`src/components/products/ProductCard.tsx`<br>`src/components/products/ProductStatusBadge.tsx`<br>`src/components/products/useProductStatusNavigation.ts`<br>`src/components/search/useGlobalSearch.ts`<br>… +1 |
| `type` | `largest-contentful-paint` | escreve | `src/lib/telemetry/navigationMetrics.ts`<br>`src/utils/performance-budget.ts` |
| `type` | `last-units` | escreve | `recovery/src-legacy/src/hooks/useProductIntelligenceBadges.ts`<br>`src/hooks/products/useProductIntelligenceBadges.ts` |
| `type` | `layout-shift` | escreve | `src/lib/telemetry/navigationMetrics.ts`<br>`src/utils/performance-budget.ts` |
| `type` | `limited-stock` | compara | `src/components/products/ProductStatusBadge.tsx` |
| `type` | `longtask` | escreve | `src/lib/telemetry/navigationMetrics.ts` |
| `type` | `low_stock` | compara, escreve | `src/components/inventory/StockAlertDialogs.tsx`<br>`src/hooks/stock/stockAlerts.ts` |
| `type` | `magic_up` | escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `main` | compara | `src/lib/external-db/products.ts` |
| `type` | `manual` | compara | `src/hooks/quotes/useFollowUpReminders.ts` |
| `type` | `matchAll` | escreve | `tests/sw/sw-harness.ts` |
| `type` | `mcp` | compara, escreve | `src/components/admin/connections/SecretField.utils.ts`<br>`supabase/functions/_shared/connection-test-runner.ts` |
| `type` | `media` | escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `mixed` | compara, escreve | `src/components/search/GlobalSearchPalette.tsx`<br>`src/components/search/useGlobalSearch.ts`<br>`supabase/functions/semantic-search/index.ts` |
| `type` | `mockup` | escreve | `src/components/search/useGlobalSearch.ts` |
| `type` | `monthly` | compara, escreve | `recovery/src-legacy/src/hooks/useSalesGoals.ts`<br>`src/hooks/intelligence/useSalesGoals.ts` |
| `type` | `n8n` | compara, escreve | `src/components/admin/connections/SecretField.utils.ts`<br>`supabase/functions/_shared/connection-test-runner.ts` |
| `type` | `navigation` | compara, escreve | `recovery/src-legacy/src/hooks/useContextualSuggestions.ts`<br>`src/components/search/GlobalSearchIdleState.tsx` |
| `type` | `new-arrival` | escreve | `recovery/src-legacy/src/hooks/useProductIntelligenceBadges.ts`<br>`src/hooks/products/useProductIntelligenceBadges.ts` |
| `type` | `no_response` | compara | `src/hooks/quotes/useFollowUpReminders.ts` |
| `type` | `no_view` | compara | `src/hooks/quotes/useFollowUpReminders.ts` |
| `type` | `normal` | escreve | `recovery/src-legacy/src/hooks/useProductIntelligenceBadges.ts` |
| `type` | `notebook` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `novelty` | compara | `src/components/novelties/NoveltyProductGrid.tsx`<br>`src/components/products/ProductCard.tsx`<br>`src/components/products/ProductStatusBadge.tsx`<br>`src/components/products/useProductStatusNavigation.ts`<br>`src/pages/products/FiltersPage.tsx` |
| `type` | `number` | compara, escreve | `src/components/admin/products/ProductFormFullscreen.tsx`<br>`src/components/admin/products/SupplierFiscalInfo.tsx`<br>`src/lib/telemetry/bridgeCallMetrics.ts`<br>`supabase/functions/kit-ai-builder/index.ts`<br>`supabase/functions/mcp-server/index.ts`<br>… +1 |
| `type` | `object` | compara, escreve | `src/lib/telemetry/bridgeCallMetrics.ts`<br>`supabase/functions/comparison-ai-advisor/index.ts`<br>`supabase/functions/generate-product-seo/index.ts`<br>`supabase/functions/kit-ai-builder/index.ts`<br>`supabase/functions/kit-identity-suggest/index.ts`<br>… +5 |
| `type` | `on-sale` | escreve | `recovery/src-legacy/src/hooks/useProductIntelligenceBadges.ts` |
| `type` | `openWindow` | escreve | `tests/sw/sw-harness.ts` |
| `type` | `order` | escreve | `src/hooks/products/useProductInsights.ts` |
| `type` | `out-of-stock` | compara | `src/components/products/ProductStatusBadge.tsx` |
| `type` | `out_of_stock` | compara, escreve | `src/components/inventory/StockAlertDialogs.tsx`<br>`src/hooks/stock/stockAlerts.ts` |
| `type` | `packaging` | compara | `src/components/products/ProductCard.tsx`<br>`src/components/products/ProductStatusBadge.tsx` |
| `type` | `path` | escreve | `src/types/canvas-confetti.d.ts` |
| `type` | `pen` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `popular` | escreve | `recovery/src-legacy/src/hooks/useProductIntelligenceBadges.ts` |
| `type` | `price_drop` | escreve, filtra | `supabase/functions/comparison-price-watcher/index.ts` |
| `type` | `product` | compara, escreve | `recovery/src-legacy/src/components/command/commandActions.tsx`<br>`recovery/src-legacy/src/hooks/useSearch.ts`<br>`recovery/src-legacy/src/pages/FiltersPage.tsx`<br>`src/components/search/AdvancedSearch.tsx`<br>`src/components/search/SearchResultGroups.tsx`<br>… +5 |
| `type` | `promo_champions` | compara, escreve | `src/components/admin/connections/SecretField.utils.ts`<br>`supabase/functions/_shared/connection-test-runner.ts` |
| `type` | `promotion` | compara, escreve | `recovery/src-legacy/src/components/search/SmartSuggestions.tsx`<br>`src/components/novelties/NoveltyProductGrid.tsx`<br>`src/components/products/ProductCard.tsx`<br>`src/components/products/ProductStatusBadge.tsx`<br>`src/components/products/useProductStatusNavigation.ts` |
| `type` | `quantity_tier` | compara, escreve | `src/components/pricing/simulator/upsell/UpsellSection.tsx`<br>`src/components/pricing/simulator/upsell/upsell-engine.ts` |
| `type` | `quarterly` | compara | `recovery/src-legacy/src/hooks/useSalesGoals.ts`<br>`src/hooks/intelligence/useSalesGoals.ts` |
| `type` | `quote` | compara, escreve | `recovery/src-legacy/src/hooks/useProductInsights.ts`<br>`src/components/search/useGlobalSearch.ts`<br>`src/hooks/products/useProductInsights.ts` |
| `type` | `quote_comment` | escreve | `recovery/src-legacy/src/hooks/useQuoteComments.ts`<br>`src/hooks/useQuoteComments.ts` |
| `type` | `react_error_boundary` | escreve | `src/components/errors/EnhancedErrorBoundary.tsx` |
| `type` | `recent` | escreve | `recovery/src-legacy/src/components/search/SmartSuggestions.tsx` |
| `type` | `recommended` | escreve | `recovery/src-legacy/src/components/search/SmartSuggestions.tsx` |
| `type` | `recovered` | compara, escreve | `recovery/src-legacy/src/lib/external-db/bridge-telemetry-client.ts`<br>`recovery/src-legacy/src/lib/external-db/cold-start-recorder.ts`<br>`src/lib/external-db/bridge-status-events.ts`<br>`src/lib/external-db/invoke.ts` |
| `type` | `recovery` | compara | `recovery/src-legacy/src/pages/ResetPassword.tsx`<br>`src/pages/auth/ResetPassword.tsx` |
| `type` | `related` | escreve | `recovery/src-legacy/src/components/search/SmartSuggestions.tsx` |
| `type` | `rotate` | compara, escreve | `src/components/admin/connections/RotationHistoryDialog.tsx` |
| `type` | `search` | compara, escreve | `recovery/src-legacy/src/hooks/useContextualSuggestions.ts`<br>`src/components/search/GlobalSearchIdleState.tsx` |
| `type` | `security` | compara, escreve, filtra | `recovery/src-legacy/src/hooks/usePushNotifications.tsx`<br>`src/components/security/useSecurityData.ts`<br>`src/hooks/ui/usePushNotifications.tsx`<br>`supabase/functions/detect-new-device/index.ts` |
| `type` | `simulator_error_boundary` | escreve | `src/components/simulator/wizard/SimulatorErrorBoundary.tsx` |
| `type` | `single` | compara, escreve | `src/components/admin/products/image-gallery/ProductImageGallery.tsx` |
| `type` | `solid` | escreve | `src/lib/bi/pptxGenerator.ts` |
| `type` | `spring` | escreve | `recovery/src-legacy/src/pages/CollectionsPage.tsx`<br>`recovery/src-legacy/src/pages/FavoritesPage.tsx`<br>`recovery/src-legacy/src/pages/FiltersPage.tsx`<br>`src/components/admin/connections/RotateSecretConfirmDialog.tsx`<br>`src/components/admin/connections/SaveSecretConfirmDialog.tsx`<br>… +24 |
| `type` | `stockout_predicted` | escreve | `src/hooks/stock/stockAlerts.ts` |
| `type` | `string` | compara, escreve | `src/lib/error-reporter.ts`<br>`src/lib/telemetry/bridgeCallMetrics.ts`<br>`supabase/functions/comparison-ai-advisor/index.ts`<br>`supabase/functions/generate-product-seo/index.ts`<br>`supabase/functions/kit-ai-builder/index.ts`<br>… +6 |
| `type` | `success` | escreve | `supabase/functions/collections-watcher/index.ts`<br>`supabase/functions/favorites-watcher/index.ts` |
| `type` | `suggestion` | escreve | `eslint.config.js` |
| `type` | `supabase` | compara, escreve | `recovery/src-legacy/src/hooks/useConnectionsOverview.ts`<br>`recovery/src-legacy/src/hooks/useConsecutiveFailures.ts`<br>`src/components/admin/connections/SecretField.utils.ts`<br>`src/hooks/common/useConsecutiveFailures.ts`<br>`src/pages/admin/AdminConexoesStatusPage.tsx`<br>… +1 |
| `type` | `supplier` | compara, escreve | `recovery/src-legacy/src/hooks/useSearch.ts`<br>`src/components/search/AdvancedSearch.tsx`<br>`src/components/search/SearchResultGroups.tsx`<br>`src/components/search/SmartSearchInput.tsx`<br>`src/hooks/common/useSearch.ts`<br>… +2 |
| `type` | `tag` | escreve | `tests/a11y/axe-helper.ts` |
| `type` | `tech` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `technique_upgrade` | compara, escreve | `src/components/pricing/simulator/upsell/UpsellSection.tsx`<br>`src/components/pricing/simulator/upsell/upsell-engine.ts` |
| `type` | `text` | compara, escreve | `supabase/functions/_shared/ai-router/anthropic-native.ts`<br>`supabase/functions/_shared/ai-router/google-genai.ts`<br>`supabase/functions/_shared/ai-router/types.ts`<br>`supabase/functions/analyze-logo-colors/index.ts`<br>`supabase/functions/generate-ad-image/index.ts`<br>… +3 |
| `type` | `textile` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `toggle_active` | compara, escreve | `src/components/admin/products/useProductVariants.ts`<br>`src/components/products/VariantGridMatrix.tsx` |
| `type` | `tool` | compara | `src/components/workflows/WorkflowCanvas.tsx`<br>`supabase/functions/run-workflow/index.ts` |
| `type` | `tool_use` | compara | `supabase/functions/_shared/ai-router/anthropic-native.ts` |
| `type` | `transient_edge_runtime` | escreve | `src/lib/error-reporter.ts` |
| `type` | `trending` | compara, escreve | `recovery/src-legacy/src/components/search/SmartSuggestions.tsx`<br>`src/components/products/ProductStatusBadge.tsx` |
| `type` | `umbrella` | escreve | `supabase/functions/generate-ad-image/index.ts` |
| `type` | `unavailable` | compara, escreve | `recovery/src-legacy/src/lib/external-db/bridge-telemetry-client.ts`<br>`recovery/src-legacy/src/lib/external-db/cold-start-recorder.ts`<br>`src/lib/external-db/bridge-status-events.ts`<br>`src/lib/external-db/invoke.ts` |
| `type` | `unhandled_error` | escreve | `src/lib/error-reporter.ts` |
| `type` | `unhandled_promise_rejection` | escreve | `src/lib/error-reporter.ts` |
| `type` | `update_stock` | compara, escreve | `src/components/admin/products/useProductVariants.ts`<br>`src/components/products/VariantGridMatrix.tsx` |
| `type` | `updated` | compara | `src/lib/query-config.ts` |
| `type` | `urgency` | compara | `src/components/products/ProductStatusBadge.tsx` |
| `type` | `urgent` | compara | `supabase/functions/send-notification/index.ts` |
| `type` | `url` | escreve | `supabase/functions/_shared/ai-router/anthropic-native.ts` |
| `type` | `view` | escreve | `recovery/src-legacy/src/hooks/useProductInsights.ts`<br>`src/hooks/products/useProductInsights.ts` |
| `type` | `warning` | compara, escreve | `recovery/src-legacy/src/hooks/useDiscountApproval.ts`<br>`src/components/admin/connections/useIncidentTimeline72h.ts`<br>`src/components/admin/connections/useRecentIncidents.ts`<br>`src/lib/access/log-access-denied.ts`<br>`supabase/functions/connections-health-check/index.ts` |
| `type` | `webhook_outbound` | compara | `supabase/functions/_shared/connection-test-runner.ts` |
| `type` | `websearch` | escreve | `src/lib/db/postgrest.ts` |
| `type` | `weekly` | compara | `recovery/src-legacy/src/hooks/useSalesGoals.ts`<br>`src/hooks/intelligence/useSalesGoals.ts` |
| `type` | `window` | escreve | `public/sw.js` |
| `status` | `APROVADO` | compara | `src/components/admin/products/video-gallery/videoValidation.ts` |
| `status` | `APROVADO_COM_RESSALVAS` | compara | `src/components/admin/products/video-gallery/videoValidation.ts` |
| `status` | `CHANNEL_ERROR` | compara | `src/components/dashboard/MyDiscountRequestsWidget.tsx`<br>`src/hooks/kit-builder/useCustomKitsRealtime.ts`<br>`src/hooks/kit-builder/useKitCollaboration.ts`<br>`src/hooks/quotes/useQuotes.ts`<br>`src/hooks/ui/usePushNotifications.tsx`<br>… +1 |
| `status` | `CLOSED` | compara | `src/components/dashboard/MyDiscountRequestsWidget.tsx` |
| `status` | `CRITICAL` | compara | `src/components/system/PipelineHealthHistoryCard.tsx`<br>`src/lib/system/pipeline-observability.ts` |
| `status` | `Concluído` | compara | `src/components/kit-builder/PersonalizationConfig.tsx` |
| `status` | `FAIL` | compara | `src/hooks/admin/usePublicContract.ts` |
| `status` | `Inválido` | compara | `src/components/kit-builder/PersonalizationConfig.tsx` |
| `status` | `OK` | compara | `src/components/inventory/StockHeroRiskBanner.tsx` |
| `status` | `PASS` | compara | `src/hooks/admin/usePublicContract.ts` |
| `status` | `PASSED` | compara | `src/components/audit/AuditReport.tsx` |
| `status` | `REPROVADO` | compara | `src/components/admin/products/video-gallery/videoValidation.ts` |
| `status` | `SUBSCRIBED` | compara | `src/components/dashboard/MyDiscountRequestsWidget.tsx` |
| `status` | `Status` | escreve | `src/components/audit/AuditHistory.tsx` |
| `status` | `TIMED_OUT` | compara | `src/components/dashboard/MyDiscountRequestsWidget.tsx`<br>`src/hooks/kit-builder/useCustomKitsRealtime.ts`<br>`src/hooks/kit-builder/useKitCollaboration.ts`<br>`src/hooks/quotes/useQuotes.ts`<br>`src/hooks/ui/usePushNotifications.tsx`<br>… +1 |
| `status` | `UNKNOWN` | compara | `src/hooks/stock/useEmaRiskSummary.ts` |
| `status` | `WARN` | compara | `src/components/inventory/StockHeroRiskBanner.tsx`<br>`src/hooks/admin/usePublicContract.ts` |
| `status` | `WARNING` | compara | `src/lib/system/pipeline-observability.ts` |
| `status` | `aborted_rate_limit` | compara | `src/lib/ops/infra-diagnostics.ts` |
| `status` | `active` | compara, escreve, filtra | `recovery/src-legacy/src/hooks/useNovelties.ts`<br>`src/components/admin/connections/ConnectionStatusBadge.tsx`<br>`src/components/admin/connections/DataSourceDebugTab.tsx`<br>`src/components/admin/connections/N8nTab.tsx`<br>`src/components/admin/connections/PromoChampionsTab.tsx`<br>… +9 |
| `status` | `aging` | compara, escreve | `src/components/products/PriceFreshnessBadge.tsx`<br>`src/utils/price-freshness.ts`<br>`src/utils/stock-freshness.ts` |
| `status` | `aligned` | escreve | `src/components/bi/ClientCategoryRadar.tsx` |
| `status` | `all` | compara, escreve | `recovery/src-legacy/src/hooks/useConnectionsOverviewFilters.ts`<br>`recovery/src-legacy/src/hooks/useVariantStock.ts`<br>`src/components/admin/DiscountApprovalFilterBar.tsx`<br>`src/components/admin/connections/ConnectionsOverviewFilters.tsx`<br>`src/components/admin/connections/WebhookOutboxPanel.tsx`<br>… +15 |
| `status` | `already_applied` | escreve | `supabase/functions/crm-callback-reprocess/index.ts` |
| `status` | `approved` | compara, escreve | `recovery/block04_functions.sql`<br>`recovery/full-public-schema.sql`<br>`recovery/patches/D4.2_quote_advanced/functions.sql`<br>`recovery/src-legacy/src/components/quotes/QuoteRowQuickActions.tsx`<br>`recovery/src-legacy/src/hooks/usePasswordResetRequests.ts`<br>… +31 |
| `status` | `archived` | compara, escreve | `src/components/kit-library/KitCard.tsx`<br>`src/lib/kit-builder/persistence.ts`<br>`src/pages/kit-builder/KitLibraryPage.tsx`<br>`src/pages/magazine/MagazineEditorPage.tsx`<br>`src/pages/magazine/pg.ts`<br>… +2 |
| `status` | `atencao` | compara | `_resgate/2026-12-14/SecurityLevelsCard.tsx`<br>`_resgate/2026-12-14/SecurityLevelsCard2.tsx`<br>`src/components/infrastructure/SecurityLevelsCard.tsx` |
| `status` | `available` | compara | `src/components/kit-builder/KitSummary.tsx` |
| `status` | `blocked` | compara, escreve | `src/pages/Simulation.tsx`<br>`src/pages/admin/telemetry/useOptimizationQueue.ts`<br>`supabase/functions/simulation-orchestrator/index.ts` |
| `status` | `bom` | compara | `_resgate/2026-12-14/SecurityLevelsCard.tsx`<br>`_resgate/2026-12-14/SecurityLevelsCard2.tsx`<br>`src/components/infrastructure/SecurityLevelsCard.tsx` |
| `status` | `cancelled` | compara, escreve | `src/components/admin/connections/IssueMcpKeyForm.tsx`<br>`src/components/admin/security/keys/RotateMcpKeyDialog.tsx`<br>`src/components/admin/security/keys/UpdateMcpKeyDialog.tsx`<br>`src/components/common/StatusTimeline.tsx`<br>`src/components/quotes/QuoteStatusTimeline.tsx`<br>… +8 |
| `status` | `changed` | compara, escreve | `src/hooks/kit-builder/useKitPriceValidation.ts`<br>`src/lib/kit-builder/revalidation-messages.ts`<br>`src/pages/kit-builder/useKitBuilderQuote.ts` |
| `status` | `client-only` | escreve | `src/components/bi/ClientCategoryRadar.tsx` |
| `status` | `compatible` | compara | `src/components/kit-builder/BoxComparisonDialog.tsx`<br>`src/components/kit-builder/BoxSelector.tsx`<br>`src/lib/kit-builder/ai-composition.ts` |
| `status` | `completed` | compara | `src/components/admin/mockup-creditos/MockupCreditosPanel.tsx`<br>`src/lib/inventory/future-stock-stats.ts` |
| `status` | `confirmed` | compara, escreve | `src/hooks/stock/stockFetcher.ts`<br>`src/lib/inventory/future-stock-stats.ts`<br>`src/pages/auth/SSOCallbackPage.tsx` |
| `status` | `confirming` | compara | `src/pages/auth/SSOCallbackPage.tsx` |
| `status` | `converted` | compara, filtra | `recovery/src-legacy/src/components/quotes/QuoteRowQuickActions.tsx`<br>`recovery/src-legacy/src/hooks/useQuoteFunnel.ts`<br>`src/components/quotes/MarginInsightBadge.tsx`<br>`src/components/quotes/QuoteConvertToOrderButton.tsx`<br>`src/components/quotes/QuotesStatusChips.tsx`<br>… +3 |
| `status` | `crit` | compara, escreve | `recovery/src-legacy/src/components/admin/telemetry/PlatformFailureCards.tsx`<br>`src/components/admin/telemetry/PlatformFailureCards.tsx` |
| `status` | `critical` | compara | `recovery/src-legacy/src/hooks/useVariantStock.ts`<br>`src/components/inventory/StockDashboard.tsx`<br>`src/hooks/products/useVariantStock.ts`<br>`src/hooks/stock/stockAlerts.ts`<br>`src/lib/inventory/stock-filter.ts`<br>… +1 |
| `status` | `dados_insuficientes` | compara, escreve | `src/components/freight-plan/FreightPlanPanel.tsx`<br>`src/components/freight-plan/ProductionLeadTimeCard.tsx`<br>`src/hooks/freight/useFreightPlan.ts`<br>`src/hooks/freight/useKitFreightPlan.ts`<br>`src/lib/freight/planFreight.ts`<br>… +1 |
| `status` | `dead_letter` | compara | `src/components/admin/connections/WebhookOutboxPanel.tsx`<br>`src/hooks/admin/useWebhookOutbox.ts` |
| `status` | `degraded` | compara, escreve | `api/ready.ts`<br>`src/components/system/CloudStatusBanner.tsx`<br>`src/lib/external-db/invoke.ts` |
| `status` | `delivered` | compara, escreve | `src/components/common/StatusTimeline.tsx`<br>`supabase/functions/semantic-search/index.ts` |
| `status` | `denied` | compara, escreve, filtra | `src/components/admin/security/keys/audit/McpAuditRow.tsx`<br>`src/components/admin/security/keys/audit/useStepUpAttempts.ts`<br>`supabase/functions/connections-hub-audit/index.ts`<br>`supabase/functions/mcp-keys-issue/index.ts`<br>`supabase/functions/mcp-keys-revoke/index.ts`<br>… +4 |
| `status` | `desligado` | compara | `supabase/functions/dp-colaboradores-bridge/index.ts` |
| `status` | `destructive` | compara | `src/components/kit-builder/VolumeIndicator.tsx`<br>`src/pages/admin/AdminClientPerformancePage.tsx` |
| `status` | `dimension` | compara, escreve | `src/components/pricing/calculator/QuantityComparisonTable.tsx` |
| `status` | `done` | compara | `src/components/magic-up/MagicUpBatchGenerationPanel.tsx`<br>`src/components/mockup/MockupCompletionStates.tsx`<br>`src/pages/admin/telemetry/useOptimizationQueue.ts`<br>`supabase/migrations/20261209110000_captura_funcoes_esteira_do_banco.sql`<br>`supabase/rollbacks/20261209110000_rollback.sql` |
| `status` | `down` | compara | `recovery/src-legacy/src/hooks/useCloudStatus.ts`<br>`src/components/system/CloudStatusBanner.tsx`<br>`src/hooks/ui/useCloudStatus.ts`<br>`src/lib/external-db/invoke.ts` |
| `status` | `draft` | compara, escreve, filtra | `recovery/src-legacy/src/hooks/useKitAutoSave.ts`<br>`recovery/src-legacy/src/hooks/useKitTemplates.ts`<br>`recovery/src-legacy/src/hooks/useMagicUpGeneration.ts`<br>`recovery/src-legacy/src/hooks/useMagicUpState.ts`<br>`recovery/src-legacy/src/hooks/useQuoteBuilderState.ts`<br>… +41 |
| `status` | `duplicate_ignored` | escreve | `supabase/functions/receive-crm-callback/index.ts` |
| `status` | `em_separacao` | escreve | `src/hooks/products/useSellerCarts.ts` |
| `status` | `empty` | escreve | `src/components/admin/connections/KeysValidationTab.tsx` |
| `status` | `error` | compara, escreve | `api/health.ts`<br>`api/ready.ts`<br>`recovery/src-legacy/src/pages/SystemStatusPage.tsx`<br>`src/components/admin/connections/IssueMcpKeyForm.tsx`<br>`src/components/admin/security/keys/RotateMcpKeyDialog.tsx`<br>… +37 |
| `status` | `expired` | compara | `src/components/admin/security/keys/McpKeyDetailsDrawer.tsx`<br>`src/components/admin/security/keys/McpKeyRow.tsx`<br>`src/components/admin/security/keys/useMcpKeys.ts`<br>`src/components/quotes/QuoteStatusTimeline.tsx`<br>`src/components/quotes/QuoteValidityBanner.tsx`<br>… +4 |
| `status` | `expiring_soon` | compara | `src/components/novelties/NoveltyCards.tsx` |
| `status` | `fail` | compara, escreve | `recovery/src-legacy/src/hooks/useConnectionsOverviewFilters.ts`<br>`src/components/admin/connections/ConnectionTestHistoryPanel.tsx`<br>`src/hooks/intelligence/useConnectionsOverviewFilters.ts`<br>`supabase/functions/full-op-diagnostics/index.ts` |
| `status` | `failed` | compara, escreve | `recovery/src-legacy/src/components/admin/CatalogQualityDashboard.tsx`<br>`src/components/admin/connections/SmokeTestChecklist.tsx`<br>`src/components/admin/connections/WebhookOutboxPanel.tsx`<br>`src/components/magic-up/MagicUpBatchGenerationPanel.tsx`<br>`src/components/workflows/WorkflowCanvas.tsx`<br>… +10 |
| `status` | `forbidden` | escreve | `supabase/functions/e2e-cleanup/handler_characterization_test.ts`<br>`supabase/functions/e2e-cleanup/index.ts` |
| `status` | `found` | compara, escreve | `src/lib/pricing/supplierCostTier.ts`<br>`src/services/quoteService.ts` |
| `status` | `fresh` | compara, escreve | `src/components/products/PriceFreshnessBadge.tsx`<br>`src/utils/stock-freshness.ts` |
| `status` | `fulfilled` | compara, escreve | `src/components/admin/connections/CredentialsChangedBanner.tsx`<br>`src/components/admin/connections/GlobalRefreshFromDbButton.tsx`<br>`src/hooks/mockup/mockupGenerationService.ts`<br>`src/hooks/mockup/mockupGeneratorModel.ts`<br>`src/hooks/quotes/useQuoteBuilderState.helpers.ts`<br>… +7 |
| `status` | `gap` | compara, escreve | `src/components/bi/ClientCategoryRadar.tsx` |
| `status` | `healthy` | compara, escreve | `recovery/src-legacy/src/hooks/useCloudStatus.ts`<br>`src/components/system/CloudStatusBanner.tsx`<br>`src/components/system/CloudStatusDot.tsx`<br>`src/contexts/CloudStatusContext.tsx`<br>`src/hooks/ui/useCloudStatus.ts`<br>… +1 |
| `status` | `idle` | compara, escreve | `src/components/admin/connections/SmokeTestChecklist.tsx`<br>`src/components/mockup/MockupCompletionStates.tsx`<br>`src/components/quotes/QuoteAutoSave.tsx`<br>`src/hooks/kit-builder/useKitStockValidation.ts`<br>`src/pages/auth/postLoginGuards.ts` |
| `status` | `in-stock` | compara | `recovery/src-legacy/src/pages/ComparePage.tsx`<br>`recovery/src-legacy/src/pages/product-detail/ProductDetailHero.tsx`<br>`src/components/compare/ComparisonRadarChart.tsx`<br>`src/components/products/ProductQuickView.tsx`<br>`src/components/products/table-view/ProductTableRow.tsx`<br>… +2 |
| `status` | `in_stock` | compara, escreve | `recovery/src-legacy/src/hooks/useVariantStock.ts`<br>`src/components/inventory/StockDashboard.tsx`<br>`src/components/simulator/StockAlert.tsx`<br>`src/hooks/products/useVariantStock.ts`<br>`src/types/stock.ts` |
| `status` | `in_transit` | compara | `src/lib/inventory/future-stock-stats.ts` |
| `status` | `incoming` | compara | `recovery/src-legacy/src/hooks/useVariantStock.ts`<br>`src/components/inventory/StockDashboard.tsx`<br>`src/hooks/products/useVariantStock.ts`<br>`src/lib/inventory/stock-filter.ts`<br>`src/types/stock.ts` |
| `status` | `incompatible` | compara, escreve | `src/components/kit-builder/BoxComparisonDialog.tsx`<br>`src/components/kit-builder/BoxSelector.tsx`<br>`src/lib/kit-builder/ai-composition.ts`<br>`src/lib/kit-builder/box-recommendations.ts` |
| `status` | `incomplete` | compara, escreve | `src/hooks/freight/useKitFreightPlan.ts`<br>`src/lib/freight/fromKit.ts`<br>`src/lib/freight/planFreight.ts`<br>`src/lib/freight/readiness.ts`<br>`src/lib/freight/resolveItemDimensions.ts` |
| `status` | `inconclusive` | compara, escreve | `src/components/kit-builder/BoxComparisonDialog.tsx`<br>`src/components/kit-builder/BoxSelector.tsx`<br>`src/lib/kit-builder/box-recommendations.ts` |
| `status` | `insufficient_data` | escreve | `src/pages/admin/telemetry/useRegressionGuardrail.ts` |
| `status` | `invalid` | escreve | `src/lib/freight/planSchema.ts`<br>`supabase/functions/e2e-cleanup/index.ts` |
| `status` | `loading` | compara, escreve | `recovery/src-legacy/src/pages/SystemStatusPage.tsx`<br>`src/components/ui/StatusBadge.tsx`<br>`src/pages/system/SystemStatusPage.tsx`<br>`src/utils/stock-availability.ts` |
| `status` | `lost` | compara | `src/types/crmDeals.ts` |
| `status` | `low-stock` | compara | `recovery/src-legacy/src/pages/ComparePage.tsx`<br>`recovery/src-legacy/src/pages/product-detail/ProductDetailHero.tsx`<br>`src/components/compare/ComparisonRadarChart.tsx`<br>`src/components/compare/StockRiskBadge.tsx`<br>`src/components/inventory/StockBadge.tsx`<br>… +5 |
| `status` | `low_stock` | compara | `recovery/src-legacy/src/hooks/useVariantStock.ts`<br>`src/components/inventory/StockDashboard.tsx`<br>`src/components/simulator/StockAlert.tsx`<br>`src/hooks/products/useVariantStock.ts`<br>`src/hooks/stock/stockAlerts.ts`<br>… +2 |
| `status` | `missing` | compara, escreve | `src/components/admin/connections/MaskedSuffixBadge.tsx`<br>`src/lib/masked-suffix.ts` |
| `status` | `morto` | compara | `supabase/functions/_shared/promo-tarefas/eventos.ts` |
| `status` | `nao_cabe` | compara, escreve | `src/components/freight-plan/FreightPlanPanel.tsx`<br>`src/lib/freight/packMixed.ts`<br>`src/lib/freight/packSingleProduct.ts`<br>`src/lib/freight/planFreight.ts` |
| `status` | `none` | compara | `src/lib/carts/shipping-deadline.ts`<br>`src/pages/products/seller-carts/useSellerCartsPage.ts` |
| `status` | `not_found` | escreve | `supabase/functions/e2e-cleanup/index.ts` |
| `status` | `not_ready` | escreve | `api/ready.ts` |
| `status` | `novo` | escreve | `recovery/src-legacy/src/hooks/useSellerCarts.ts` |
| `status` | `number` | compara | `recovery/src-legacy/src/components/admin/telemetry/BridgeCallDetailDrawer.tsx`<br>`src/components/admin/connections/SecretsManagerHealthPanel.tsx`<br>`src/components/admin/connections/TestAllConnectionsButton.tsx`<br>`src/components/admin/telemetry/BridgeCallDetailDrawer.tsx`<br>`src/contexts/SellerCartContext.tsx`<br>… +11 |
| `status` | `offline` | compara | `src/components/quotes/QuoteAutoSave.tsx` |
| `status` | `ok` | compara, escreve | `api/health.ts`<br>`api/ready.ts`<br>`recovery/src-legacy/src/components/admin/telemetry/PlatformFailureCards.tsx`<br>`recovery/src-legacy/src/hooks/useConnectionsOverviewFilters.ts`<br>`recovery/src-legacy/src/pages/SystemStatusPage.tsx`<br>… +41 |
| `status` | `open` | compara | `src/lib/system/pipeline-observability.ts`<br>`src/types/crmDeals.ts` |
| `status` | `order` | compara | `src/components/dashboard/MyClientsWidget.tsx` |
| `status` | `out-of-stock` | compara, escreve | `recovery/src-legacy/src/pages/ComparePage.tsx`<br>`recovery/src-legacy/src/pages/product-detail/ProductDetailHero.tsx`<br>`src/components/compare/ComparisonRadarChart.tsx`<br>`src/components/compare/StockRiskBadge.tsx`<br>`src/components/products/ProductQuickView.tsx`<br>… +4 |
| `status` | `out_of_stock` | compara | `recovery/src-legacy/src/hooks/useVariantStock.ts`<br>`src/components/inventory/StockDashboard.tsx`<br>`src/components/inventory/VariantStockTable.tsx`<br>`src/components/simulator/StockAlert.tsx`<br>`src/hooks/products/useVariantStock.ts`<br>… +2 |
| `status` | `overdue` | compara | `src/lib/carts/shipping-deadline.ts`<br>`src/pages/products/CartsListPage.tsx` |
| `status` | `overstocked` | compara | `src/components/inventory/StockDashboard.tsx`<br>`src/hooks/products/useVariantStock.ts`<br>`src/types/stock.ts` |
| `status` | `partial` | compara, escreve | `src/lib/inventory/future-stock-stats.ts`<br>`supabase/functions/anonymize-user/index.ts` |
| `status` | `pass` | compara, escreve | `supabase/functions/full-op-diagnostics/index.ts` |
| `status` | `passed` | compara, escreve | `src/components/admin/connections/SmokeTestChecklist.tsx` |
| `status` | `pending` | compara, escreve, filtra | `recovery/src-legacy/src/hooks/useDiscountApproval.ts`<br>`recovery/src-legacy/src/hooks/usePasswordResetRequests.ts`<br>`recovery/src-legacy/src/pages/QuoteViewPage.tsx`<br>`src/components/admin/DiscountApprovalFilterBar.tsx`<br>`src/components/admin/DiscountApprovalHeaderBadge.tsx`<br>… +28 |
| `status` | `pending_approval` | compara, escreve | `recovery/src-legacy/src/hooks/useDiscountApproval.ts`<br>`recovery/src-legacy/src/hooks/useQuoteBuilderState.ts`<br>`recovery/src-legacy/src/pages/QuoteViewPage.tsx`<br>`src/components/quotes/QuoteKanbanBoard.tsx`<br>`src/components/quotes/QuoteStatusTimeline.tsx`<br>… +5 |
| `status` | `processing` | compara, escreve | `src/components/ui/StatusBadge.tsx`<br>`supabase/functions/product-webhook/index.ts`<br>`supabase/functions/word-magic/index.ts`<br>`supabase/migrations/20250103090000_mockup_ai_complete.sql`<br>`supabase/migrations/20261209171000_mockup_job_e_credito_porta_de_entrada.sql` |
| `status` | `pronto_orcamento` | compara | `recovery/src-legacy/src/components/cart/CartHealthChecklist.tsx`<br>`src/components/cart/CartHealthChecklist.tsx` |
| `status` | `published` | compara, escreve | `src/pages/magazine/MagazineEditorPage.tsx`<br>`src/pages/magazine/MagazineListPage.tsx`<br>`src/pages/magazine/hooks/useMagazineGoldImport.ts`<br>`src/pages/magazine/pg.ts`<br>`src/services/magazineService.ts`<br>… +1 |
| `status` | `queued` | compara | `supabase/functions/_shared/ci-vitality.ts` |
| `status` | `quote` | compara | `src/components/dashboard/MyClientsWidget.tsx` |
| `status` | `rate_limited` | escreve | `supabase/functions/e2e-cleanup/index.ts` |
| `status` | `ready` | compara, escreve | `api/ready.ts`<br>`src/components/kit-library/KitLibraryStats.tsx`<br>`src/lib/kit-builder/persistence.ts`<br>`src/pages/kit-builder/KitLibraryPage.tsx`<br>`src/utils/stock-availability.ts` |
| `status` | `regression` | compara | `src/components/admin/telemetry/RegressionGuardrailBanner.tsx` |
| `status` | `rejected` | compara, escreve | `recovery/src-legacy/src/components/quotes/QuoteRowQuickActions.tsx`<br>`recovery/src-legacy/src/hooks/usePasswordResetRequests.ts`<br>`recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts`<br>`src/components/admin/DiscountManagementPanel.tsx`<br>`src/components/admin/PasswordResetApproval.tsx`<br>… +14 |
| `status` | `reprocessed` | escreve | `supabase/functions/crm-callback-reprocess/index.ts` |
| `status` | `revoked` | compara | `src/components/admin/security/keys/McpKeyRow.tsx`<br>`src/components/admin/security/keys/useMcpKeys.ts` |
| `status` | `running` | compara, escreve | `src/components/admin/connections/SmokeTestChecklist.tsx`<br>`src/components/admin/telemetry/OptimizationQueuePanel.tsx`<br>`src/components/mockup/MockupCompletionStates.tsx`<br>`supabase/functions/run-workflow/index.ts`<br>`tests/p0/_mocks.ts` |
| `status` | `saved` | compara | `src/components/quotes/QuoteAutoSave.tsx` |
| `status` | `saving` | compara | `src/components/quotes/QuoteAutoSave.tsx` |
| `status` | `sem_dados` | compara | `_resgate/2026-12-14/SecurityLevelsCard.tsx`<br>`_resgate/2026-12-14/SecurityLevelsCard2.tsx`<br>`src/components/infrastructure/SecurityLevelsCard.tsx` |
| `status` | `sent` | compara, escreve, filtra | `recovery/src-legacy/src/hooks/useSalesHistory.ts`<br>`recovery/src-legacy/src/hooks/useSalesHistoryMacro.ts`<br>`recovery/src-legacy/src/pages/QuoteViewPage.tsx`<br>`recovery/src-legacy/src/pages/quote-view/QuoteActionHandlers.ts`<br>`recovery/src-legacy/src/pages/quote-view/QuoteBitrixSync.ts`<br>… +10 |
| … +168 linhas — lista completa em `context.json` | | | |

### E.4 Enums e listas de valores

| Nome | Valores | Onde |
|---|---|---|
| app_role | `dev`, `supervisor`, `admin`, `manager`, `agente`, `coordenador`, `vendedor` | banco |
| categoria_cor_enum | `pantone`, `basica`, `institucional`, `especial`, `bordado`, `hot_stamping`, `serigrafia`, `sublimacao` | banco |
| conversation_event_type | `text`, `image`, `audio`, `video`, `file`, `system` | banco |
| familia_cor_enum | `amarelo`, `laranja`, `vermelho`, `coral`, `rosa`, `magenta`, `roxo`, `lilas`, `azul`, `ciano`, `verde`, `marrom`, `bege`, `neutro`, `metalico` | banco |
| magazine_reaction_kind | `like`, `love`, `fire`, `idea` | banco |
| magazine_status | `draft`, `published`, `archived` | banco |
| org_role | `owner`, `admin`, `member` | banco |
| payment_status | `pending`, `authorized`, `captured`, `refunded`, `failed` | banco |
| produtos_padronizacao_status | `pending`, `standardized`, `rejected`, `promoted` | banco |
| role_migration_item_status | `pending`, `success`, `failed`, `skipped` | banco |
| role_migration_status | `pending`, `running`, `completed`, `failed`, `cancelled` | banco |
| silver_norm_status | `raw`, `normalizing`, `normalized`, `validated`, `rejected`, `promoted` | banco |
| step_up_action | `promote_dev`, `demote_dev`, `mcp_full_issue`, `mcp_full_escalate`, `secret_rotation`, `secret_revoke`, `mcp_key_revoke`, `mcp_key_rotate` | banco |
| supplier_raw_status | `pending`, `processing`, `processed`, `failed`, `skipped`, `quarantined` | banco |
| tipo_cor_enum | `solid`, `metalica`, `fluorescente`, `pastel`, `neon`, `especial` | banco |
| SecurityStatus | bom \| atencao \| sem_dados | `_resgate/2026-12-14/useSecurityLevels.ts` |
| SecurityStatus | bom \| atencao \| sem_dados | `_resgate/2026-12-14/useSecurityLevels2.ts` |
| AiApiFormat | openai_compatible \| anthropic_native \| google_native \| custom | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| AuditAction | INSERT \| UPDATE \| DELETE | `recovery/src-legacy/src/hooks/useAuditLog.ts` |
| AuditEntityType | products \| product_variants \| product_images \| product_videos \| quotes \| quote_items \| orders \| order_items \| suppliers \| categories \| material_types \| color_variations \| companies \| company_contacts | `recovery/src-legacy/src/hooks/useAuditLog.ts` |
| ViewMode | grid \| list \| table | `recovery/src-legacy/src/hooks/useCatalogState.ts` |
| SortOption | relevance \| name \| price-asc \| price-desc \| stock \| newest \| color-match \| best-seller-supplier \| best-seller-promo | `recovery/src-legacy/src/hooks/useCatalogState.ts` |
| ConnectionType | supabase \| bitrix24 \| n8n \| mcp \| webhook_outbound | `recovery/src-legacy/src/hooks/useConnectionTester.ts` |
| ErrorKind | timeout \| network \| dns \| http \| auth \| config \| unknown | `recovery/src-legacy/src/hooks/useConnectionTester.ts` |
| OverviewStatusFilter | all \| ok \| fail | `recovery/src-legacy/src/hooks/useConnectionsOverviewFilters.ts` |
| OverviewWindowFilter | any \| 5m \| 1h \| 24h \| 7d \| never | `recovery/src-legacy/src/hooks/useConnectionsOverviewFilters.ts` |
| DEV_EXPECTED_TABLES | "admin_audit_log", "ai_usage_logs", "ai_usage_quotas", "bot_detection_log", "external_connections_sync_log", "integration_credentials", "inbound_webhook_endpoints", "inbound_webhook_events", "ip_access_control", | `recovery/src-legacy/src/hooks/useDevAccessAudit.ts` |
| EXTERNAL_CATEGORIES_QUERY_KEY | 'external-categories' | `recovery/src-legacy/src/hooks/useExternalCategoriesQuery.ts` |
| ALLOWED_FRESHNESS_THRESHOLDS | 30, 60, 90 | `recovery/src-legacy/src/hooks/useProductFreshnessOverride.ts` |
| RoleName | dev \| supervisor \| agente | `recovery/src-legacy/src/hooks/useRBAC.tsx` |
| RETEST_COOLDOWN_PRESETS_MS | 3000, 10_000, 30_000, 60_000 | `recovery/src-legacy/src/hooks/useRetestCooldownSetting.ts` |
| ReportFrequency | daily \| weekly \| monthly | `recovery/src-legacy/src/hooks/useScheduledReports.ts` |
| ReportType | sales \| quotes \| clients \| products \| orders | `recovery/src-legacy/src/hooks/useScheduledReports.ts` |
| HistoryType | product \| company \| general | `recovery/src-legacy/src/hooks/useSearchHistory.ts` |
| CartStatus | novo \| em_negociacao \| pronto_orcamento | `recovery/src-legacy/src/hooks/useSellerCarts.ts` |
| StepUpAction | promote_dev \| demote_dev \| mcp_full_issue \| mcp_full_escalate \| mcp_key_revoke \| mcp_key_rotate \| secret_rotation \| secret_revoke | `recovery/src-legacy/src/hooks/useStepUpAuth.ts` |
| IntelligenceFlag | hot-product \| stockout-risk \| stagnant \| negotiation-opportunity \| frequent-restock \| class-a | `recovery/src-legacy/src/hooks/useStockHistory.ts` |
| SortOption | recommended \| price_asc \| price_desc \| time_asc \| time_desc \| popularity | `recovery/src-legacy/src/hooks/useTechniqueRecommendations.ts` |
| EmailEventType | quote_sent \| quote_approved \| quote_rejected \| order_created | `recovery/src-legacy/src/hooks/useTransactionalEmail.ts` |
| DiscountApprovalStatus | all \| approved \| pending \| rejected | `src/components/admin/DiscountApprovalFilterBar.tsx` |
| ATTRIBUTE_DATA_TYPES | 'text', 'number', 'boolean', 'select', 'multiselect' | `src/components/admin/attributes-manager/attributeUtils.ts` |
| GROUP_ICON_OPTIONS | { value: 'cpu', label: 'Especificações' }, { value: 'ruler', label: 'Dimensões' }, { value: 'layers', label: 'Materiais' }, { value: 'zap', label: 'Funcionalidades' }, { value: 'book', label: 'Papelaria' }, { value: 'briefcase', label: 'Bolsas' }, { value: 'coffee', label: 'Garrafas e copos' }, { va … | `src/components/admin/attributes-manager/attributeUtils.ts` |
| ENGINE_RULE_TYPES | 'keyword', 'material', 'category', 'technique', 'price', 'stock', | `src/components/admin/auto-tag-rules/autoTagRuleModel.ts` |
| BADGE_CATEGORIES | 'status_estoque', 'novidade', 'curadoria', 'comercial', 'inteligencia', 'atributo', 'acao', 'sistema', | `src/components/admin/badges-manager/types.ts` |
| SOURCE_KINDS | 'computed', 'manual', 'pipeline', 'intelligence', 'ui_only', 'hybrid', | `src/components/admin/badges-manager/types.ts` |
| PLACEMENTS | 'card_header_left', 'card_header_right', 'card_body', 'card_footer', 'corner_bl', 'corner_br', 'intelligence_panel', 'product_detail', 'catalog', | `src/components/admin/badges-manager/types.ts` |
| SURFACES | 'catalog', 'super_filter', 'product_detail', 'novelties', 'comparison', 'quote_builder', 'inventory', | `src/components/admin/badges-manager/types.ts` |
| COLOR_TOKENS | 'neutral', 'red', 'orange', 'amber', 'yellow', 'green', 'teal', 'cyan', 'blue', 'indigo', 'violet', 'purple', 'pink', 'stone', 'brand', | `src/components/admin/badges-manager/types.ts` |
| CredentialSource | all \| db \| env \| none | `src/components/admin/connections/CredentialsSourceFilterContext.tsx` |
| FieldSourceKind | ambos (sync trigger) \| external_connections \| integration_credentials | `src/components/admin/connections/FieldSourceDrillDownDialog.tsx` |
| SeverityFilter | all \| P0 \| P1 \| P2 | `src/components/admin/connections/SeverityFilterContext.tsx` |
| TestProgressPhase | completed \| failed \| idle \| running | `src/components/admin/connections/TestProgressIndicator.tsx` |
| ConnectionStatus | active \| error \| unconfigured | `src/components/admin/connections/connectionStatus.ts` |
| TargetZone | health \| operation | `src/components/admin/connections/incidentZoneMapping.ts` |
| Severity | optional \| recommended \| required | `src/components/admin/connections/keysValidationGroups.ts` |
| SecretErrorCategory | conflict \| network \| permission \| rate_limit \| server \| timeout \| unknown \| validation \| whitelist | `src/components/admin/connections/secretErrors.ts` |
| MetricTone | default \| destructive \| success \| warning | `src/components/admin/connections/useIntegrationsHealthCard.ts` |
| PulseSeverity | P0 \| P1 \| P2 | `src/components/admin/connections/usePulseBarStatus.ts` |
| IncidentSeverity | P0 \| P1 \| P2 | `src/components/admin/connections/useRecentIncidents.ts` |
| IncidentSource | notification \| test_history | `src/components/admin/connections/useRecentIncidents.ts` |
| ZoneId | ai-router \| connections \| health \| operation | `src/components/admin/connections/useZoneVisibility.ts` |
| FAQ_SCOPES | 'product', 'category', 'general', 'personalization', 'shipping', 'payment', | `src/components/admin/faqs/faqModel.ts` |
| StepId | classification \| commercial \| content \| engraving \| essentials \| fiscal \| kits \| media \| packaging | `src/components/admin/products/HorizontalStepper.tsx` |
| SectionId | classification \| commercial \| dimensions \| fiscal \| flags \| info \| marketing \| media \| packaging \| price \| seo | `src/components/admin/products/ProductFormHelpers.tsx` |
| LeadTimeSource | excecao \| padrao | `src/components/admin/products/leadTimeSource.ts` |
| MarketingCategoryKey | datasComemorativas \| endomarketing \| publicoAlvo | `src/components/admin/products/productMarketingData.ts` |
| Step | complete \| importing \| mapping \| preview \| upload | `src/components/admin/products/bulk-import/types.ts` |
| CONTACT_ROLES | 'Proprietário', 'Diretor', 'Gerente', 'Vendedor', 'Financeiro', 'Compras', 'Logística', 'Suporte', 'Outro', | `src/components/admin/products/new-supplier/types.ts` |
| WizardStep | component \| details \| list \| location \| technique | `src/components/admin/products/sections/engraving/types.ts` |
| Parede | a_confirmar \| dupla \| simples | `src/components/admin/products/sections/engraving/useProductPrintAttributes.ts` |
| ValidationTone | approved \| rejected \| warning | `src/components/admin/products/video-gallery/videoValidation.ts` |
| StatusFilter | active \| all \| expired \| revoked | `src/components/admin/security/keys/useMcpKeys.ts` |
| SortKey | created_desc \| expires_asc \| last_used_desc | `src/components/admin/security/keys/useMcpKeys.ts` |
| AuditAction | mcp_key.auto_revoked \| mcp_key.issue_denied \| mcp_key.issue_error \| mcp_key.issued \| mcp_key.revoke_denied \| mcp_key.revoke_error \| mcp_key.revoked \| mcp_key.rotate_denied \| mcp_key.rotate_error \| mcp_key.rotated \| mcp_key.scope_escalated \| mcp_key.update_denied \| mcp_key.update_error \| mcp_key.updated \| mcp_tool.denied \| mcp_tool.error \| mcp_tool.granted | `src/components/admin/security/keys/audit/useMcpAuditFeed.ts` |
| ViolationPeriod | 7d \| 24h \| 30d \| all | `src/components/admin/security/keys/audit/useMcpViolations.ts` |
| StepUpReason | step_up_invalid \| step_up_required | `src/components/admin/security/keys/audit/useStepUpAttempts.ts` |
| SHIPPING_BOX_FORM_FIELDS | 'code', 'name', 'outerHeightCm', 'outerWidthCm', 'outerLengthCm', 'wallThicknessMm', 'maxWeightKg', 'emptyWeightG', 'fillFactor', 'sortOrder', | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| CONTACT_ROLES | 'Proprietário', 'Diretor', 'Gerente', 'Vendedor', 'Financeiro', 'Compras', 'Logística', 'Suporte', 'Outro', | `src/components/admin/suppliers-manager/types.ts` |
| BulkWizardMode | cart \| collection \| compare \| favorite \| pdf \| quote | `src/components/catalog/BulkVariantWizard.tsx` |
| HighlightResult | best \| neutral \| worst | `src/components/compare/ComparisonHighlights.tsx` |
| FavoritesSort | category \| name-asc \| name-desc \| oldest \| price-asc \| price-desc \| recent | `src/components/favorites/FavoritesSortBar.tsx` |
| InsightFocus | auto \| conversion \| rupture \| ticket | `src/components/intelligence/MarketIntelligenceInsightsCard.tsx` |
| JanelaChegada | ate7 \| ate30 \| ate90 \| depois \| sem_data \| vencida | `src/components/inventory/RestockForecastPanel.tsx` |
| StockStatus | in-stock \| incoming \| low-stock \| out-of-stock \| pre-order | `src/components/inventory/StockBadge.tsx` |
| StockKpiFilter | all \| critical \| in_stock \| out_of_stock | `src/components/inventory/stockKpiCards.ts` |
| StockKpiSlug | em-estoque \| risco-de-ruptura \| sem-estoque \| total-de-variacoes | `src/components/inventory/stockKpiCards.ts` |
| RiskSeverity | critical \| ok \| warning | `src/components/inventory/risk/types.ts` |
| BoxSortMode | occupancy \| price \| score | `src/components/kit-builder/BoxSelector.types.ts` |
| BoxViewMode | grid \| list | `src/components/kit-builder/BoxSelector.types.ts` |
| Occasion | birthday \| event \| reactivation \| vip \| welcome \| year-end | `src/components/kit-builder/KitOccasionSelector.tsx` |
| SortOption | last-used \| name-asc \| price-desc \| recent \| usage-desc | `src/components/kit-library/KitLibraryFilters.tsx` |
| PENDING_DISCOUNT_APPROVALS_QUERY_KEY | 'pending-discount-approvals-count' | `src/components/layout/sidebar/pending-approval-badge.ts` |
| MockupCompletionStatus | done \| error \| idle \| running | `src/components/mockup/MockupCompletionStates.tsx` |
| MOCKUP_KILL_SWITCHES | 'edge_generate_mockup' | `src/components/mockup/MockupSwitchNotice.tsx` |
| TechniqueCategory | digital \| laser \| other \| serigrafia | `src/components/mockup/techniqueColorUtils.ts` |
| LaserTone | claro \| escuro | `src/components/mockup/techniqueColorUtils.ts` |
| GeometryState | ilustrativa \| sem_regra \| validada | `src/components/mockup/logo-editor/LogoPreviewCanvas.tsx` |
| UpsellType | add_position \| complementary \| quantity_tier \| technique_upgrade | `src/components/pricing/simulator/upsell/upsell-engine.ts` |
| UpsellPriority | high \| low \| medium | `src/components/pricing/simulator/upsell/upsell-engine.ts` |
| QUANTITY_TIERS | 50, 100, 250, 500, 1000, 2500 | `src/components/pricing/simulator/upsell/upsell-engine.ts` |
| ProductStatusBadgeType | featured \| kit \| novelty \| out-of-stock \| packaging \| promotion \| urgency | `src/components/products/ProductStatusBadge.tsx` |
| UrgencyType | ending-soon \| limited-stock \| trending | `src/components/products/ProductStatusBadge.tsx` |
| SortCol | name \| price \| sku \| stock \| supplier | `src/components/products/ProductTableSortHeader.tsx` |
| SortDir | asc \| desc | `src/components/products/ProductTableSortHeader.tsx` |
| VariantActionMode | collection \| compare \| favorite \| quote \| share | `src/components/products/VariantPickerDialog.tsx` |
| SwatchViewMode | grid \| list \| table | `src/components/products/swatchSizing.ts` |
| SwatchSizeToken | lg \| md \| sm \| xs \| xxs | `src/components/products/swatchSizing.ts` |
| PLAYBACK_RATES | 0.5, 0.75, 1, 1.25, 1.5, 2 | `src/components/products/gallery/usePromoFlixPlayer.ts` |
| TemplateKey | formal \| informal \| promotional | `src/components/products/share/MessageTemplates.ts` |
| EngravingBadgeVariant | boxed \| plain | `src/components/quotes/EngravingBadge.tsx` |
| PdfPrintFallbackReason | iframe-exception \| not-ready \| popup-blocked \| print-exception \| safari \| watchdog-timeout | `src/components/quotes/PdfPrintHelpDialog.tsx` |
| QuoteBuilderStep | client \| conditions \| items \| personalization \| review | `src/components/quotes/QuoteBuilderStepper.tsx` |
| SaveStatus | error \| idle \| offline \| saved \| saving | `src/components/quotes/quoteAutoSaveStatus.ts` |
| SearchResultType | art_file \| cart_template \| category \| client \| collection \| command \| component \| conversation \| kit \| magic_up \| media \| mockup \| product \| quote \| reminder | `src/components/search/useGlobalSearch.ts` |
| FaixaNota | bom \| critico \| melhorar \| sem_nota | `src/components/seo/SeoAuditSnapshotPanel.tsx` |
| EdgeFallbackVariant | disconnected \| empty \| error \| loading | `src/components/shared/EdgeFallback.tsx` |
| DatePickerFieldVariant | compact \| input | `src/components/ui/date-picker-field.tsx` |
| StatVariant | danger \| default \| info \| orange \| success \| warning | `src/components/ui/stat-card.tsx` |
| AppRole | admin \| agente \| coordenador \| dev \| manager \| supervisor \| vendedor | `src/contexts/AuthContext.tsx` |
| FUTURE_STOCK_WINDOWS | 7, 15, 30 | `src/hooks/useFutureStockPreference.ts` |
| ReplenishmentStatus | active \| expired \| expiring_soon | `src/hooks/useReplenishments.ts` |
| StockStatus | in-stock \| low-stock \| out-of-stock | `src/hooks/useReplenishments.ts` |
| AI_QUOTA_SUMMARY_QUERY_KEY | 'admin-ai-quota-summary' | `src/hooks/admin/useAiQuotaSummary.ts` |
| ASIA_IMAGE_QUEUE_KEY | 'asia-image-queue' | `src/hooks/admin/useAsiaImageQueue.ts` |
| AuditAction | DELETE \| INSERT \| UPDATE | `src/hooks/admin/useAuditLog.ts` |
| AuditEntityType | categories \| color_variations \| companies \| company_contacts \| material_types \| order_items \| orders \| product_images \| product_variants \| product_videos \| products \| quote_items \| quotes \| suppliers | `src/hooks/admin/useAuditLog.ts` |
| AUTO_TAG_RULES_KEY | 'admin-auto-tag-rules' | `src/hooks/admin/useAutoTagRules.ts` |
| AUTO_TAG_RULES_TAGS_KEY | 'admin-auto-tag-rules-tags' | `src/hooks/admin/useAutoTagRules.ts` |
| TOM_VOZ_VALUES | 'premium', 'economico', 'sustentavel', 'inovador', 'profissional', 'casual', | `src/hooks/admin/useCategoryCopywriting.ts` |
| COPYWRITING_LIST_FIELDS | 'personas', 'ocasioes', 'keywords_seo', 'ctas', 'diferenciais', 'beneficios_emocionais', 'objecoes_comuns', | `src/hooks/admin/useCategoryCopywriting.ts` |
| CategoryMarketingKind | datasComemorativas \| publicoAlvo | `src/hooks/admin/useCategoryMarketingLinks.ts` |
| ChampionsStatusFilter | all \| delivered \| failed \| pending \| timeout | `src/hooks/admin/useChampionsDeliveries.ts` |
| CURATION_KEY | 'commemorative-curation' | `src/hooks/admin/useCommemorativeDateCuration.ts` |
| CRM_SELLER_LINKS_QUERY_KEY | 'admin-crm-seller-links' | `src/hooks/admin/useCrmSellerLinks.ts` |
| DEV_EXPECTED_TABLES | 'admin_audit_log', 'ai_usage_logs', 'ai_usage_quotas', 'bot_detection_log', 'external_connections_sync_log', 'integration_credentials', 'inbound_webhook_endpoints', 'inbound_webhook_events', 'ip_access_control', | `src/hooks/admin/useDevAccessAudit.ts` |
| DP_COLABORADORES_QUERY_KEY | 'dp-colaboradores' | `src/hooks/admin/useDpColaboradores.ts` |
| MOCKUP_CREDITOS_QUERY_KEY | 'admin-mockup-creditos' | `src/hooks/admin/useMockupCreditos.ts` |
| MOCKUP_JOBS_QUERY_KEY | 'admin-mockup-jobs' | `src/hooks/admin/useMockupCreditos.ts` |
| MOCKUP_EXTRATO_QUERY_KEY | 'admin-mockup-extrato' | `src/hooks/admin/useMockupCreditos.ts` |
| MOCKUP_TEMPLATES_QUERY_KEY | 'admin-mockup-templates' | `src/hooks/admin/useMockupCreditos.ts` |
| MOCKUP_LINKS_QUERY_KEY | 'admin-mockup-links-aprovacao' | `src/hooks/admin/useMockupCreditos.ts` |
| NAVIGATION_PATTERNS_QUERY_KEY | 'navigation-patterns' | `src/hooks/admin/useNavigationPatterns.ts` |
| NAVIGATION_PATTERNS_PERIODS | 7, 30, 90 | `src/hooks/admin/useNavigationPatterns.ts` |
| NoveltyStatusFilter | destaques \| expirando \| inativas \| todas \| vigentes | `src/hooks/admin/useNoveltiesPipeline.ts` |
| MatchType | exact_hash \| keyword \| visual_similar | `src/hooks/admin/useProductVisualSearch.ts` |
| PublicContractStatus | FAIL \| PASS \| WARN | `src/hooks/admin/usePublicContract.ts` |
| PUBLIC_CONTRACT_COST_CHECKS | 'P0_cost_price_nao_vaza', 'P0_suggested_nao_vaza', 'anon_SEM_grant_custo', | `src/hooks/admin/usePublicContract.ts` |
| ReprocessAction | automations \| materials \| products | `src/hooks/admin/useReprocessCatalog.ts` |
| RETEST_COOLDOWN_PRESETS_MS | 3000, 10_000, 30_000, 60_000 | `src/hooks/admin/useRetestCooldownSetting.ts` |
| SeoStatusCode | bom \| otimo \| outro \| regular \| ruim | `src/hooks/admin/useSeoCatalog.ts` |
| AlertSeverity | critical \| info \| warning | `src/hooks/admin/useSystemAlerts.ts` |
| SYSTEM_ALERTS_QUERY_KEY | 'system-alerts' | `src/hooks/admin/useSystemAlerts.ts` |
| SYSTEM_HEALTH_KEY | 'system-health' | `src/hooks/admin/useSystemHealth.ts` |
| TELEMETRY_WINDOWS | 1, 7, 30 | `src/hooks/admin/useTelemetryOverview.ts` |
| EventType | approved \| expired \| order_created \| rejected \| sent_to_client | `src/hooks/admin/useV4Callbacks.ts` |
| VIDEO_QUEUE_SUPPLIERS | { value: 'SPOT', label: 'Spot' }, { value: 'asia', label: 'Asia Import' }, { value: 'xbz', label: 'XBZ' }, { value: 'somarcas', label: 'Só Marcas' }, | `src/hooks/admin/useVideoQueueStats.ts` |
| OutboxStatus | dead_letter \| failed \| pending \| processing \| sent | `src/hooks/admin/useWebhookOutbox.ts` |
| XBZ_STAGING_STATUSES | 'pending', 'uploading', 'uploaded', 'error' | `src/hooks/admin/useXbzImageStaging.ts` |
| COLUNAS_DE_COR_DA_MARCA | 'brand_colors', 'cores_marca' | `src/hooks/assistant/useClientBrandSignals.ts` |
| RoleName | agente \| dev \| supervisor | `src/hooks/auth/useRBAC.tsx` |
| StepUpAction | demote_dev \| mcp_full_escalate \| mcp_full_issue \| mcp_key_revoke \| mcp_key_rotate \| promote_dev \| secret_revoke \| secret_rotation | `src/hooks/auth/useStepUpAuth.ts` |
| HealthTier | attention \| healthy \| risk \| unknown | `src/hooks/bi/useClientHealthScore.ts` |
| ComparisonClassification | above \| below \| no_data \| on_par | `src/hooks/bi/useClientVsIndustry.ts` |
| MONTH_NAMES | 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro', | `src/hooks/calendar/useCommemorativeCalendar.ts` |
| ATTRIBUTE_DEFINITIONS_QK | 'admin', 'attribute_definitions' | `src/hooks/catalog/useAttributeDefinitions.ts` |
| ATTRIBUTE_GROUPS_QK | 'admin', 'attribute_groups' | `src/hooks/catalog/useAttributeGroups.ts` |
| B2B_COLLECTIONS_KEY | 'b2b-collections' | `src/hooks/collections/useB2bCollections.ts` |
| HistoryType | company \| general \| product | `src/hooks/common/useSearchHistory.ts` |
| EmailEventType | order_created \| quote_approved \| quote_rejected \| quote_sent | `src/hooks/common/useTransactionalEmail.ts` |
| EngravingHealthStatus | CRITICO \| DEGRADADO \| SAUDAVEL | `src/hooks/gravacao/useEngravingHealthCheck.ts` |
| SecurityStatus | atencao \| bom \| sem_dados | `src/hooks/infrastructure/useSecurityLevels.ts` |
| AI_GENERATION_STATS_QUERY_KEY | 'ai-generation-stats' | `src/hooks/intelligence/useAiGenerationStats.ts` |
| AiApiFormat | anthropic_native \| custom \| google_native \| openai_compatible | `src/hooks/intelligence/useAiRouter.ts` |
| AiRoutingPeriod | day \| month \| week | `src/hooks/intelligence/useAiRoutingDecisions.ts` |
| ConnectionType | mcp \| n8n \| promo_champions \| supabase \| webhook_outbound | `src/hooks/intelligence/useConnectionTester.ts` |
| ErrorKind | auth \| config \| dns \| http \| network \| timeout \| unknown | `src/hooks/intelligence/useConnectionTester.ts` |
| OverviewStatusFilter | all \| fail \| ok | `src/hooks/intelligence/useConnectionsOverviewFilters.ts` |
| OverviewWindowFilter | 1h \| 5m \| 7d \| 24h \| any \| never | `src/hooks/intelligence/useConnectionsOverviewFilters.ts` |
| ReportFrequency | daily \| monthly \| weekly | `src/hooks/intelligence/useScheduledReports.ts` |
| ReportType | clients \| orders \| products \| quotes \| sales | `src/hooks/intelligence/useScheduledReports.ts` |
| IntelligenceFlag | class-a \| frequent-restock \| hot-product \| negotiation-opportunity \| stagnant \| stockout-risk | `src/hooks/intelligence/useStockHistory.ts` |
| FilterKey | category \| product \| supplier | `src/hooks/intelligence/useZeroResultDiagnosis.ts` |
| KitStockStatus | available \| checking \| idle \| unavailable \| unknown | `src/hooks/kit-builder/useKitStockValidation.ts` |
| MockupGenerationErrorCode | edge_error \| missing_dimensions | `src/hooks/mockup/mockupGeneratorModel.ts` |
| AbcMetric | quantity \| revenue \| stock_value | `src/hooks/products/useAbcCurve.ts` |
| ViewMode | grid \| list \| table | `src/hooks/products/useCatalogState.helpers.ts` |
| SortOption | best-seller-promo \| best-seller-supplier \| color-match \| name \| newest \| price-asc \| price-desc \| stock | `src/hooks/products/useCatalogState.helpers.ts` |
| SpecificClassifier | kit_executivo \| porta_caneta \| porta_copo \| porta_garrafa \| porta_retrato \| porta_whisky | `src/hooks/products/useCategorySuggestion.ts` |
| SuggestionConfidence | alta \| baixa | `src/hooks/products/useCategorySuggestion.ts` |
| FitRating | good \| loose \| tight | `src/hooks/products/useCompatiblePackagings.ts` |
| MotivoSemMapeamento | sem_cadastro \| sem_destino | `src/hooks/products/useDeparaCobertura.ts` |
| DEPARA_PERIODOS | 7, 30, 90 | `src/hooks/products/useDeparaCobertura.ts` |
| STATUS_AUDITADOS | 'COMPLETO', 'PARCIAL', 'VAZIO', 'CRITICO' | `src/hooks/products/useDimensionQuality.ts` |
| DiscontinuedStatus | all \| has_request \| inactive \| stock_zero | `src/hooks/products/useDiscontinuedProducts.ts` |
| EXTERNAL_CATEGORIES_QUERY_KEY | 'external-categories' | `src/hooks/products/useExternalCategoriesQuery.ts` |
| FISCAL_HEALTH_KEY | 'fiscal-health' | `src/hooks/products/useFiscalHealth.ts` |
| HOME_HIGHLIGHTS_QUERY_KEY | 'home-highlights' | `src/hooks/products/useHomeHighlights.ts` |
| DiscoverMinFit | good \| loose \| tight | `src/hooks/products/usePackagingAdminTools.ts` |
| DiscoverProfile | bottles \| default \| fragile \| precision | `src/hooks/products/usePackagingAdminTools.ts` |
| PACKING_COUNT_KEY | 'packaging-count-by-packing' | `src/hooks/products/usePackagingAdminTools.ts` |
| PACKAGING_COVERAGE_KEY | 'packaging-coverage' | `src/hooks/products/usePackagingCoverage.ts` |
| PACKAGING_HEALTH_KEY | 'packaging-health' | `src/hooks/products/usePackagingCoverage.ts` |
| TechniquesErrorKind | empty \| network \| rpc \| unknown | `src/hooks/products/useProductCustomizationOptions.ts` |
| ALLOWED_FRESHNESS_THRESHOLDS | 30, 60, 90 | `src/hooks/products/useProductFreshnessOverride.ts` |
| PublicationHoldReason | sem_imagem \| sem_preco | `src/hooks/products/usePublicationHolds.ts` |
| ReplenishmentStatus | active \| expired \| expiring_soon | `src/hooks/products/useReplenishments.ts` |
| StockStatus | in-stock \| low-stock \| out-of-stock | `src/hooks/products/useReplenishments.ts` |
| CartStatus | em_separacao \| pronto_orcamento | `src/hooks/products/useSellerCarts.helpers.ts` |
| AlertLevel | critical \| low \| out | `src/hooks/products/useStockAlerts.ts` |
| StockNotificationKind | low \| new \| restocked \| stockout | `src/hooks/products/useStockNotifications.ts` |
| SupplierComparisonSort | commonColors \| leadTime \| price \| score \| stock | `src/hooks/products/useSupplierComparison.ts` |
| SUPPLIER_PROMISES_KEY | 'supplier-promises' | `src/hooks/products/useSupplierPromises.ts` |
| MotivoIlegivel | data-invalida \| envelope-invalido \| fora-de-forma \| inacessivel \| json-invalido | `src/hooks/quotes/quoteDraftApply.ts` |
| MinOrderMode | avisar \| bloquear | `src/hooks/quotes/useCommercialRules.ts` |
| COMMERCIAL_RULES_KEY | 'quote-commercial-rules' | `src/hooks/quotes/useCommercialRules.ts` |
| FOLLOW_UP_QUERY_KEY | 'follow-up-reminders' | `src/hooks/quotes/useFollowUpReminders.ts` |
| SortOption | popularity \| price_asc \| price_desc \| recommended \| time_asc \| time_desc | `src/hooks/simulation/useTechniqueRecommendations.ts` |
| EtlStatus | ERROR \| OK \| WARN | `src/hooks/stock/useEmaRiskSummary.ts` |
| RuptureLevel | ALERTA \| ATENÇÃO \| CRÍTICO \| OK \| RUPTURA | `src/hooks/stock/useRuptureAlerts.ts` |
| ConfidenceLevel | ALTA \| BAIXA \| INSUFICIENTE \| MÉDIA | `src/hooks/stock/useRuptureAlerts.ts` |
| RuptureLevel | ALERTA \| ATENÇÃO \| CRÍTICO \| OK \| RUPTURA | `src/hooks/stock/useRupturePurchasePlan.ts` |
| VoiceAgentPhase | error \| idle \| listening \| processing \| speaking | `src/hooks/voice/types.ts` |
| GOLD_RELATIONS | 'v_products_public', 'v_suppliers_public', 'v_print_area_techniques_public', 'v_variant_sale_prices_public', 'v_product_images_cdn', 'v_products_min_price', 'product_variants', 'variant_supplier_sources', 'vw_medallion_coverage', 'v_pipeline_progress', | `src/integrations/supabase/gold-relations.ts` |
| BatchEndReason | completed \| max-batches \| stopped | `src/lib/batch-runner.ts` |
| CatalogStockStatus | in-stock \| low-stock \| out-of-stock | `src/lib/catalog-stock-status.ts` |
| CloudStatus | degraded \| down \| healthy \| unknown \| warming | `src/lib/cloud-status.ts` |
| ErrorTone | auth \| config \| dns \| http \| network \| timeout \| unknown | `src/lib/connection-error-copy.ts` |
| DiscountApprovalStatus | approved \| expired \| pending \| rejected | `src/lib/discount-approval-status-config.ts` |
| FeatureFlag | advanced_analytics \| ai_recommendations | `src/lib/feature-flags.ts` |
| MaskedSuffixStatus | missing \| short \| valid | `src/lib/masked-suffix.ts` |
| TriggerSource | drawer-open \| focus \| hover | `src/lib/notifications-metrics.ts` |
| FetchSource | filter-change \| initial \| mutation \| polling \| prefetch | `src/lib/notifications-metrics.ts` |
| BadgeRenderSource | cache \| network | `src/lib/notifications-metrics.ts` |
| PasswordResetStatus | approved \| pending \| rejected | `src/lib/password-reset-status-config.ts` |
| AppRole | admin \| agente \| coordenador \| dev \| manager \| supervisor \| vendedor | `src/lib/roles.ts` |
| Role | agente \| desconhecido \| dev \| supervisor | `src/lib/access/access-denied-strings.tsx` |
| DevRouteUxEvent | abandon \| back \| copy_link \| fallback \| mail \| request_access \| retry \| view | `src/lib/access/dev-route-telemetry.ts` |
| ConfidenceLevel | alta \| altissima \| baixa \| boa \| media | `src/lib/admin/classificationAudit.ts` |
| ApplyOutcome | APLICADO \| DRY-RUN \| SEM MUDANCA | `src/lib/admin/classificationAudit.ts` |
| CART_SWITCH_SOURCES | 'quick_add_selector', 'seller_carts_page' | `src/lib/analytics/cartAnalytics.ts` |
| CART_CHECKOUT_SOURCES | 'carts_list_page', 'cart_detail_header' | `src/lib/analytics/cartAnalytics.ts` |
| CART_SWITCH_FAILURE_REASONS | 'mutation_failed', 'session_expired', 'rate_limited', | `src/lib/analytics/cartAnalytics.ts` |
| SubstituteAppliedFailureStage | buffer_push \| custom_event \| mirror_invoke \| mirror_response \| unexpected | `src/lib/analytics/intelligenceAnalytics.ts` |
| ZERO_RESULT_ACTIONS | 'clear_filter', 'widen_window', 'apply_substitute', 'undo', | `src/lib/analytics/zeroResultAnalytics.ts` |
| ChaveDeSinal | cor \| estoque \| giro \| gravacao \| novidade \| preco \| ramo | `src/lib/assistant/buildReason.ts` |
| ClasseDeGiro | A \| B \| C | `src/lib/assistant/buildReason.ts` |
| ConfiancaDeCor | aproximada \| distante \| exata \| proxima | `src/lib/assistant/logoColorToGroups.ts` |
| ConfiancaRamo | alta \| baixa \| media | `src/lib/assistant/ramoAliases.ts` |
| RAMOS_CANONICOS | 'Agro', 'Celulose', 'Educação', 'Energia', 'Ferramentas e Ferragens', 'Financeiro', 'Holdings', 'Indústria Alimentícia', 'Indústria Automobilística', 'Indústria Construção', 'Indústria Eletrônicos', 'Indústria Embalagens', 'Indústria Farmacêutica', 'Indústria Fitas Adesivas', 'Indústria Química', 'I … | `src/lib/assistant/ramoAliases.ts` |
| AccessDeniedReason | insufficient_role \| unauthenticated | `src/lib/auth/access-redirect.ts` |
| FlowPhase | auth-listener-subscribed \| auth-state-change \| ip-blocked \| mount \| pkce-exchange-failed \| pkce-exchange-ok \| pkce-exchange-start \| provider-error-hash \| provider-error-query \| redirect-home \| redirect-login \| session-check-initial \| session-found-immediately \| timeout-recheck \| unexpected-error \| url-parsed | `src/lib/auth/auth-flow-tracer.ts` |
| FlowOutcome | failure \| pending \| success | `src/lib/auth/auth-flow-tracer.ts` |
| AUTH_BLOCKED_PREFIXES | '/auth', '/login', '/logout', '/signup', '/sign-up', '/register', '/reset-password', '/forgot-password', '/unauthorized', | `src/lib/auth/post-login-redirect.ts` |
| AuthErrorKind | credential \| network \| ratelimit \| server \| timeout \| unknown | `src/lib/auth/safeAuthCall.ts` |
| StepUpErrorKind | dev_role_required \| step_up_invalid \| step_up_required | `src/lib/auth/step-up-error.ts` |
| SalesScope | all \| self \| team | `src/lib/auth/visibility-scope.ts` |
| BackendDataGroupId | cadastros-categorias \| cadastros-papelaria \| catalogo-comercial \| embalagens-kits \| fornecedores \| ia-custo \| pipeline \| seguranca-auditoria \| visoes | `src/lib/backend-data/types.ts` |
| BICategorySlug | agendas \| blocos \| canetas \| eletronicos \| garrafas \| kits \| mochilas \| necessaires \| outros \| vestuario | `src/lib/bi/categoryResolver.ts` |
| ShippingDeadlineStatus | none \| ok \| overdue \| soon | `src/lib/carts/shipping-deadline.ts` |
| DeadlineFilter | all \| month \| none \| overdue \| soon \| week | `src/lib/carts/shipping-deadline.ts` |
| AlvoExclusao | ramo \| segmento | `src/lib/crm/ramos-catalogo.ts` |
| CrmSellerLinkAction | created \| unchanged \| updated | `src/lib/crm/seller-links.ts` |
| Operation | batch_insert \| delete \| insert \| select \| update \| upsert | `src/lib/db/postgrest.ts` |
| DiagnosticoFormato | json \| tabela | `src/lib/diagnostics/registry.ts` |
| DiagnosticoGrupo | catalogo \| infraestrutura \| seguranca \| uso | `src/lib/diagnostics/registry.ts` |
| EndpointCategory | auth \| comparison \| connection \| crm \| dropbox \| magazine \| magic-up \| mcp \| other \| quote \| secrets \| visual-search \| webhook | `src/lib/edge/invokeBottlenecks.ts` |
| InvokeEventKind | breaker_open \| failed \| ok \| start | `src/lib/edge/invokeTelemetrySink.ts` |
| EdgeErrorKind | client \| contract \| credential \| network \| ratelimit \| server \| timeout \| unknown | `src/lib/edge/safeInvokeCall.ts` |
| ImportMode | insert \| upsert | `src/lib/external-db/batch-import.ts` |
| BridgeStatusType | degraded \| recovered \| unavailable | `src/lib/external-db/bridge-status-events.ts` |
| Operation | batch_insert \| delete \| insert \| select \| update \| upsert | `src/lib/external-db/bridge.ts` |
| KIT_AUDITED_FIELDS | 'component_name', 'material', 'color', 'height_mm', 'width_mm', 'length_mm', 'diameter_mm', 'circumference_mm', 'weight_g', // 'capacity_ml', // FIX 2026-06-27: coluna não existe em product_kit_components (PostgREST 400/42703) 'component_type_code', 'personalization_notes', | `src/lib/external-db/kit-coverage.ts` |
| BRIDGE_ALIASES | 'tecnica_gravacao', // → tabela_preco_gravacao_oficial 'personalization_techniques', // real table (uuid PK, EN cols) — NOT aliased; see rest-native.ts "BUG A" 'customization_price_tables', // → tabela_preco_fornecedores_gravacao (via bridge alias) 'customization_price_tiers', // → tabela_preco_grav … | `src/lib/external-db/tables.ts` |
| COMPANY_TABLES | 'client_contacts', 'organizations', 'companies' | `src/lib/external-db/tables.ts` |
| GroupReason | mixed \| ships_separately \| single_product | `src/lib/freight/buildGroups.ts` |
| PRODUCT_MEASURE_COLUMNS | 'id', 'name', 'sku', 'height_cm', 'width_cm', 'length_cm', 'diameter_cm', 'weight_g', 'ships_separately', | `src/lib/freight/columns.ts` |
| FitLimit | geometry \| volume \| weight | `src/lib/freight/fitCount.ts` |
| FreightPlanOrigin | kit \| quote \| simulator | `src/lib/freight/telemetry.ts` |
| MeasureSource | cylinder \| product | `src/lib/freight/types.ts` |
| MissingMeasure | height \| length \| weight \| width | `src/lib/freight/types.ts` |
| MixMode | misturar \| separar | `src/lib/freight/types.ts` |
| FreightPlanStatus | dados_insuficientes \| nao_cabe \| ok | `src/lib/freight/types.ts` |
| FunnelStageKey | orders \| quotes \| searches \| views | `src/lib/intelligence/conversion-funnel.ts` |
| DegradationReason | missing_relation \| permission_denied \| quota_exceeded \| schema_mismatch | `src/lib/intelligence/degradation.ts` |
| HealthBand | danger \| good \| warning | `src/lib/inventory/health-score.ts` |
| RUPTURE_HORIZON_OPTIONS | 3, 7, 15, 30 | `src/lib/inventory/rupture-risk.ts` |
| ConfidenceBand | high \| low \| medium \| unknown | `src/lib/inventory/supplier-reliability/types.ts` |
| BoxRecommendationStatus | compatible \| incompatible \| inconclusive | `src/lib/kit-builder/box-recommendations.ts` |
| KitMakerGuideChapterId | ai \| box \| items \| personalization \| summary | `src/lib/kit-builder/guide-content.ts` |
| KitType | montado \| original \| simples | `src/lib/kit-builder/types.ts` |
| KitOrigin | ai \| manual \| template | `src/lib/kit-builder/types.ts` |
| KitValidationCategory | cadastral \| financeira \| fisica \| personalizacao | `src/lib/kit-builder/types.ts` |
| KitValidationTarget | box \| items \| personalization | `src/lib/kit-builder/types.ts` |
| KitValidationCode | box_dimensions_unknown \| box_missing \| item_dimensions_unknown \| item_incompatible \| items_missing \| kit_name_missing \| personalization_dimension_exceeded \| personalization_incomplete \| personalization_price_pending \| personalization_sublimacao_peca_branca \| price_unknown \| volume_exceeded \| weight_exceeded | `src/lib/kit-builder/types.ts` |
| KitBuilderStep | box \| items \| personalization \| summary | `src/lib/kit-builder/types.ts` |
| KitBuilderFlow | box-first \| items-first | `src/lib/kit-builder/types.ts` |
| LeadTimeIssueCode | invalid_input \| personalization_lead_time \| supplier_lead_time | `src/lib/lead-time/types.ts` |
| SupplierLeadTimeSource | product_exception \| supplier_default | `src/lib/lead-time/types.ts` |
| MultiPersonalizationRule | max \| sum | `src/lib/lead-time/types.ts` |
| PersonalizationSource | price_table \| registered | `src/lib/lead-time/types.ts` |
| … +128 linhas — lista completa em `context.json` | | |

## F. Validações de entrada

### F.1 Schemas Zod

- **marginAlertSchema** (`src/components/admin/DiscountMarginAlert.tsx`, z.object):
  ```ts
  { custo_disponivel: z.boolean(), itens: z.number(), itens_sem_custo: z.number(), multiplo_do_custo: z.number().nullable(), margem_percentual: z.number().nullable(), abaixo_de_2x: z.boolean(), }
  ```
- **divisorSchema** (`src/components/admin/freight-settings/freightSettingsFormSchema.ts`, z.string, encadeia refine, transform):
  ```ts
  
  ```
- **freightSettingsFormSchema** (`src/components/admin/freight-settings/freightSettingsFormSchema.ts`, z.object):
  ```ts
  { originCep: z.string().regex(CEP_PATTERN, 'Informe o CEP completo, no formato 00000-000.'), cubicDivisorCorreios: divisorSchema, cubicDivisorRodoviario: divisorSchema, defaultFillFactor: z .string() .trim() .regex(FACTOR_PATTERN, FACTOR_MESSAGE) .transform((text) => Number(text.replace(',', '.'))) .refine((value) => value >= FILL_FACTOR_MIN && value <= FILL_FACTOR_MAX, FACTOR_MESSAGE), internalBufferDays: z .string() .trim() .regex(INTEGER_PATTERN, BUFFER_FORMAT_MESSAGE) .transform(Number) .refine((value) => value <= BUFFER_DAYS_MAX, BUFFER_RANGE_MESSAGE), multiPersonalizationRule: z.enum(['max', 'sum']), }
  ```
- **productFormSchema** (`src/components/admin/products/ProductFormSchema.ts`, z.object):
  ```ts
  { // Info básica sku: z.string().trim().min(1, 'SKU é obrigatório').max(50, 'SKU muito longo'), name: z.string().trim().min(1, 'Nome é obrigatório').max(300, 'Nome muito longo'), description: z.string().max(5000, 'Descrição muito longa').optional().default(''), short_description: z.string().max(500, 'Descrição curta muito longa').optional().default(''), brand: z.string().max(100).optional().default(''), // Categoria e fornecedor (IDs reais do BD externo) category_id: z.string().optional().default(''), supplier_id: z.string().min(1, 'Fornecedor é obrigatório'), supplier_reference: z.string().max(100).optional().default(''), supplier_product_url: z.string().max(500).optional().default(''), // Preço e estoque sale_price: z.coerce.number().min(0, 'Preço não pode ser negativo').default(0), cost …
  ```
- **shippingBoxFormSchema** (`src/components/admin/shipping-boxes/shippingBoxFormSchema.ts`, z.object, encadeia superRefine, transform):
  ```ts
  { code: z .string() .transform(normalizeShippingBoxCode) .pipe( z .string() .regex( CODE_PATTERN, 'Use de 1 a 6 caracteres: letras de A a Z e números, sem espaço nem acento (ex.: P, GG, M2).', ), ), name: z .string() .trim() .min(1, 'Informe o nome da caixa.') .max( SHIPPING_BOX_NAME_MAX_LENGTH, `O nome pode ter até ${SHIPPING_BOX_NAME_MAX_LENGTH} caracteres.`, ), outerHeightCm: outerMeasure('Altura'), outerWidthCm: outerMeasure('Largura'), outerLengthCm: outerMeasure('Comprimento'), wallThicknessMm: z .string() .transform((text) => toNumber(text, INTEGER)) .pipe( z .number({ error: 'Informe a espessura em milímetros, número inteiro (ex.: 3).' }) .min(1, 'A espessura da parede vai de 1 a 20 mm.') .max(20, 'A espessura da parede vai de 1 a 20 mm.'), ), // Digitado em kg, sai daqui em GRAMAS …
  ```
  - Regras cruzadas (refine): “${axis.label}: a parede de ${box.wallThicknessMm} mm ocupa a medida inteira. A medida interna precisa ser maior que zero.”
- **FormSchema** (`src/components/admin/users/PromotionDialog.tsx`, z.object):
  ```ts
  { password: z.string().min(1, 'Informe sua senha'), reason: z .string() .trim() .min(10, 'Justificativa deve ter pelo menos 10 caracteres') .max(500, 'Máximo 500 caracteres'), }
  ```
- **forgotPasswordSchema** (`src/components/auth/ForgotPasswordForm.tsx`, z.object):
  ```ts
  { email: z.string().email('Email inválido'), }
  ```
- **suggestionSchema** (`src/components/kit-builder/KitAIPromptDialog.tsx`, z.object):
  ```ts
  { kit_type: z.enum(['montado', 'original', 'simples']), box_keywords: z.array(z.string().trim().min(1).max(80)).min(1).max(4), item_keywords: z.array(z.string().trim().min(1).max(80)).min(3).max(6), target_price_brl: z.object({ min: z.number().finite().nonnegative(), max: z.number().finite().nonnegative(), }), narrative: z.string().trim().min(1).max(500), title: z.string().trim().min(1).max(80).optional(), description: z.string().trim().min(1).max(160).optional(), style_tag: z.string().trim().min(1).max(40).optional(), }
  ```
- **validateAccessResponseSchema** (`src/hooks/admin/useIPValidation.ts`, z.object):
  ```ts
  { allowed: z.boolean(), reason: z.string(), details: z.record(z.string(), z.unknown()).optional(), }
  ```
- **crmDealStageSchema** (`src/hooks/crm/useCrmDeals.ts`, z.enum):
  ```ts
  [ 'new', 'qualified', 'proposal_sent', 'negotiation', 'won', 'lost', ]
  ```
- **crmDealStatusSchema** (`src/hooks/crm/useCrmDeals.ts`, z.enum):
  ```ts
  ['open', 'won', 'lost']
  ```
- **crmDealStageSourceSchema** (`src/hooks/crm/useCrmDeals.ts`, z.enum):
  ```ts
  ['quote', 'manual']
  ```
- **crmDealRowSchema** (`src/hooks/crm/useCrmDeals.ts`, z.object):
  ```ts
  { id: z.string(), quote_id: z.string().nullable(), deal_number: z.coerce.number().nullable(), organization_id: z.string().nullable(), title: z.string(), stage: crmDealStageSchema, status: crmDealStatusSchema, stage_source: crmDealStageSourceSchema, amount: z.coerce.number(), currency: z.string(), quote_number: z.string().nullable(), client_id: z.string().nullable(), contact_id: z.string().nullable(), client_name: z.string().nullable(), client_company: z.string().nullable(), client_email: z.string().nullable(), client_phone: z.string().nullable(), seller_id: z.string().nullable(), pdf_url: z.string().nullable(), source: z.string(), created_by: z.string().nullable(), created_at: z.string(), updated_at: z.string(), last_synced_at: z.string(), closed_at: z.string().nullable(), }
  ```
- **crmDealItemRowSchema** (`src/hooks/crm/useCrmDeals.ts`, z.object):
  ```ts
  { id: z.string(), deal_id: z.string(), quote_item_id: z.string().nullable(), product_id: z.string().nullable(), product_sku: z.string().nullable(), product_name: z.string(), color_name: z.string().nullable(), quantity: z.coerce.number(), unit_price: z.coerce.number(), subtotal: z.coerce.number(), created_at: z.string(), }
  ```
- **crmDealStageUpdateResultSchema** (`src/hooks/crm/useCrmDeals.ts`, z.object):
  ```ts
  { ok: z.boolean(), code: z.string().optional(), error: z.string().optional(), deal_id: z.string().optional(), deal_number: z.coerce.number().nullable().optional(), stage: crmDealStageSchema.optional(), status: crmDealStatusSchema.optional(), stage_source: crmDealStageSourceSchema.optional(), unchanged: z.boolean().optional(), message: z.string().optional(), }
  ```
- **parsed** (`src/hooks/crm/useCrmDeals.ts`, z.array):
  ```ts
  crmDealRowSchema
  ```
- **parsedItems** (`src/hooks/crm/useCrmDeals.ts`, z.array):
  ```ts
  crmDealItemRowSchema
  ```
- **crmDealCreateResultSchema** (`src/hooks/crm/useCrmDeals.ts`, z.object):
  ```ts
  { ok: z.boolean(), code: z.string().optional(), error: z.string().optional(), deal_id: z.string().optional(), deal_number: z.coerce.number().nullable().optional(), stage: crmDealStageSchema.optional(), status: crmDealStatusSchema.optional(), stage_source: crmDealStageSourceSchema.optional(), }
  ```
- **shippingDeadlineSchema** (`src/lib/carts/shipping-deadline.ts`, z.union, encadeia refine, transform):
  ```ts
  [z.string().trim(), z.null()]
  ```
  - Regras cruzadas (refine): “Data inválida. Use o formato dd/mm/aaaa.” · “Data inválida.” · “A data não pode estar no passado.”
- **dimensionsSchema** (`src/lib/freight/planSchema.ts`, z.object):
  ```ts
  { heightCm: z.number().positive(), widthCm: z.number().positive(), lengthCm: z.number().positive(), }
  ```
- **cubicWeightSchema** (`src/lib/freight/planSchema.ts`, z.object):
  ```ts
  { correios: z.number().nonnegative(), rodoviario: z.number().nonnegative(), }
  ```
- **packVolumeSchema** (`src/lib/freight/planSchema.ts`, z.object):
  ```ts
  { box: shippingBoxSchema, items: z.array(z.object({ productId: z.string(), quantity: z.number().int().positive() })), grossWeightG: z.number().nonnegative(), cubicWeightG: cubicWeightSchema, volumeM3: z.number().nonnegative(), fillRatio: z.number().nonnegative(), }
  ```
- **incompleteItemSchema** (`src/lib/freight/planSchema.ts`, z.object):
  ```ts
  { productId: z.string(), name: z.string(), missing: z.array(z.enum(['height', 'length', 'weight', 'width'])), }
  ```
- **freightPlanShape** (`src/lib/freight/planSchema.ts`, z.object):
  ```ts
  { status: z.enum(['dados_insuficientes', 'nao_cabe', 'ok']), volumes: z.array(packVolumeSchema), totals: z.object({ boxesByCode: z.record(z.string(), z.number().int().positive()), grossWeightG: z.number().nonnegative(), volumeM3: z.number().nonnegative(), cubicWeightG: cubicWeightSchema, }), warnings: z.array(z.string()), missing: z.array(incompleteItemSchema), mixMode: z.enum(['misturar', 'separar']), computedAt: z.iso.datetime({ offset: true }), itemsHash: z.string().min(1), }
  ```
- **cepSchema** (`src/lib/freight/quoteContract.ts`, z.string):
  ```ts
  { error: 'o CEP deve ser um texto' }
  ```
- **isoDateSchema** (`src/lib/freight/quoteContract.ts`, z.string):
  ```ts
  { error: 'a data deve ser um texto' }
  ```
- **positiveNumber** (`src/lib/freight/quoteContract.ts`, z.number):
  ```ts
  { error: 'informe um número válido' }
  ```
- **quoteVolumeSchema** (`src/lib/freight/quoteContract.ts`, z.object):
  ```ts
  { height_cm: positiveNumber, width_cm: positiveNumber, length_cm: positiveNumber, weight_g: z .number({ error: 'informe um número válido' }) .int('o peso deve ser em gramas inteiras') .positive('o peso deve ser maior que zero'), }
  ```
- **quoteRequestSchema** (`src/lib/freight/quoteContract.ts`, z.object):
  ```ts
  { origin_cep: cepSchema, destination_cep: cepSchema, declared_value_brl: positiveNumber, volumes: z.array(quoteVolumeSchema).min(1, 'informe ao menos um volume'), ready_date: isoDateSchema.optional(), }
  ```
- **quoteOptionSchema** (`src/lib/freight/quoteContract.ts`, z.object):
  ```ts
  { carrier: z.string().min(1), service: z.string().min(1), price_brl: positiveNumber, transit_business_days: z.number().int().nonnegative(), delivery_date: isoDateSchema.optional(), option_id: z.string().min(1), }
  ```
- **quoteResponseSchema** (`src/lib/freight/quoteContract.ts`, z.object):
  ```ts
  { quote_id: z.string().min(1), options: z.array(quoteOptionSchema).min(1, 'a cotação veio sem opções'), computed_at: z.iso.datetime({ offset: true }), }
  ```
- **quoteErrorSchema** (`src/lib/freight/quoteContract.ts`, z.object):
  ```ts
  { error: z.enum([ 'invalid_request', 'unauthorized', 'rate_limited', 'carrier_error', 'carrier_timeout', ]), message: z.string().min(1), request_id: z.string().min(1).optional(), }
  ```
- **snapshotNumber** (`src/lib/kit-builder/snapshot/read-draft.ts`, z.number):
  ```ts
  
  ```
- **snapshotDimension** (`src/lib/kit-builder/snapshot/read-draft.ts`, z.number):
  ```ts
  
  ```
- **itemPersonalizationSnapshotSchema** (`src/lib/kit-builder/snapshot/read-draft.ts`, z.object):
  ```ts
  { enabled: z.boolean(), techniqueId: z.string().optional(), techniqueName: z.string().optional(), techniqueCode: z.string().optional(), colors: snapshotNumber.optional(), width: snapshotNumber.optional(), height: snapshotNumber.optional(), positionCode: z.string().optional(), positionName: z.string().optional(), position: z.string().optional(), artworkUrl: z.string().optional(), generatedMockupUrl: z.string().optional(), artworkColors: z.array(z.string()).optional(), estimatedPrice: snapshotNumber.optional(), setupCost: snapshotNumber.optional(), totalPrice: snapshotNumber.optional(), pricedQuantity: snapshotNumber.optional(), }
  ```
- **personalizationSnapshotSchema** (`src/lib/kit-builder/snapshot/read-draft.ts`, z.object):
  ```ts
  { box: itemPersonalizationSnapshotSchema.default({ enabled: false }), items: z.record(z.string(), itemPersonalizationSnapshotSchema).default({}), }
  ```
- **boxSnapshotSchema** (`src/lib/kit-builder/snapshot/read-draft.ts`, z.object):
  ```ts
  { id: z.string(), name: z.string(), sku: z.string(), imageUrl: z.string().nullable(), price: snapshotNumber, priceKnown: z.boolean().optional(), internalWidth: snapshotDimension, internalHeight: snapshotDimension, internalDepth: snapshotDimension, internalVolume: snapshotDimension, dimensionsKnown: z.boolean().optional(), boxType: z.string().optional(), color: z.string().optional(), material: z.string().optional(), materials: z.array(z.string()).optional(), finish: z.string().optional(), weight: snapshotNumber.optional(), maxWeight: snapshotNumber.optional(), }
  ```
- **itemSnapshotSchema** (`src/lib/kit-builder/snapshot/read-draft.ts`, z.object):
  ```ts
  { id: z.string(), name: z.string(), sku: z.string(), imageUrl: z.string().nullable(), price: snapshotNumber, priceKnown: z.boolean().optional(), width: snapshotDimension, height: snapshotDimension, depth: snapshotDimension, volume: snapshotDimension, quantity: z.number().int().positive().safe(), lineId: z.string().optional(), dimensionsKnown: z.boolean().optional(), weight: snapshotNumber.optional(), stock: snapshotNumber.nullable().optional(), category: z.string().optional(), material: z.string().optional(), selectedColor: z .object({ name: z.string(), hex: z.string().optional() }) .passthrough() .optional(), selectedVariantId: z.string().optional(), selectedSize: z.string().optional(), isOptional: z.boolean().optional(), isReplaceable: z.boolean().optional(), isPackaging: z.boolean().opt …
  ```
- **items** (`src/lib/kit-builder/snapshot/read-draft.ts`, z.array):
  ```ts
  itemSnapshotSchema
  ```
- **optionalNumber** (`src/lib/quotes/quoteDraftRecovery.ts`, z.number, encadeia optional):
  ```ts
  
  ```
- **nullableString** (`src/lib/quotes/quoteDraftRecovery.ts`, z.string):
  ```ts
  
  ```
- **company** (`src/lib/quotes/quoteDraftRecovery.ts`, z.object):
  ```ts
  { id: z.string(), name: z.string(), cnpj: z.string().optional(), ramo_atividade: z.string().optional(), }
  ```
- **contact** (`src/lib/quotes/quoteDraftRecovery.ts`, z.object):
  ```ts
  { id: z.string(), name: z.string(), email: z.string().optional(), phone: z.string().optional(), cargo: z.string().optional(), }
  ```
- **personalization** (`src/lib/quotes/quoteDraftRecovery.ts`, z.object):
  ```ts
  { technique_id: z.string(), technique_name: z.string().optional(), location_code: z.string().optional(), location_name: z.string().optional(), colors_count: optionalNumber, positions_count: optionalNumber, area_cm2: optionalNumber, width_cm: optionalNumber, height_cm: optionalNumber, personalized_quantity: optionalNumber, setup_cost: optionalNumber, unit_cost: optionalNumber, total_cost: optionalNumber, notes: z.string().optional(), }
  ```
- **item** (`src/lib/quotes/quoteDraftRecovery.ts`, z.object):
  ```ts
  { id: z.string().optional(), quote_id: z.string().optional(), product_id: z.string(), product_variant_id: nullableString, product_name: z.string(), product_description: nullableString, product_sku: z.string().optional(), product_image_url: z.string().optional(), has_personalization: z.boolean().optional(), personalization_config: z.json().optional(), personalization_cost: optionalNumber, mockup_urls: z.array(z.string()).optional(), artwork_urls: z.array(z.string()).optional(), quantity: z.number().finite(), unit_price: z.number().finite(), discount_percentage: optionalNumber, discount_amount: optionalNumber, subtotal: optionalNumber, color_name: z.string().optional(), color_hex: z.string().optional(), notes: z.string().optional(), sort_order: optionalNumber, bitrix_product_id: z.union([z.s …
  ```
- **quoteDraftRecoverySchema** (`src/lib/quotes/quoteDraftRecovery.ts`, z.object):
  ```ts
  { clientId: nullableString, contactId: nullableString, companyInfo: company.nullish(), contactInfo: contact.nullish(), validityDays: nullableString, validUntil: z .string() .refine((value) => value === '' || isCalendarDate(value)) .nullish(), discountType: z.enum(['amount', 'percent']).nullish(), discountValue: z.number().finite().nullish(), negotiationMarkup: z.number().finite().nullish(), notes: nullableString, internalNotes: nullableString, paymentMethod: nullableString, paymentTerms: nullableString, deliveryTime: z .string() .refine((value) => !value.startsWith('date:') || isCalendarDate(value.slice(5))) .nullish(), deliveryMode: z.enum(['data', 'prazo']).nullish(), deliveryDate: z.iso.datetime().nullish(), estimatedDeliveryDays: z.number().int().nonnegative().nullish(), shippingMethod …
  ```
  - Regras cruzadas (refine): “percent” · “prazo”
- **safeString** (`src/lib/security/validation.ts`, z.string, encadeia transform):
  ```ts
  
  ```
- **safeHtml** (`src/lib/security/validation.ts`, z.string, encadeia transform):
  ```ts
  
  ```
- **uuidSchema** (`src/lib/security/validation.ts`, z.string):
  ```ts
  
  ```
- **emailSchema** (`src/lib/security/validation.ts`, z.string):
  ```ts
  
  ```
- **userSchema** (`src/lib/security/validation.ts`, z.object):
  ```ts
  { id: uuidSchema, email: emailSchema, full_name: z.string().min(1).max(255).optional(), }
  ```
- **propertyMappingFormSchema** (`src/lib/suppliers/property-mappings.ts`, z.object):
  ```ts
  { supplier_code: z.string().trim().min(1, 'Escolha o fornecedor'), raw_pattern: z.string().trim().min(1, 'Informe o texto do fornecedor (aceita % como curinga)'), property_code: z.string().trim().min(1, 'Escolha a propriedade'), priority: z .number({ error: 'Prioridade deve ser um número inteiro de 0 a 100' }) .int('Prioridade deve ser um número inteiro de 0 a 100') .min(0, 'Prioridade deve ser de 0 a 100') .max(100, 'Prioridade deve ser de 0 a 100'), notes: z.string().trim().max(500, 'Nota com no máximo 500 caracteres').optional(), }
  ```
- **strongPasswordSchema** (`src/lib/validations/authSchema.ts`, z.string):
  ```ts
  
  ```
- **loginSchema** (`src/lib/validations/authSchema.ts`, z.object):
  ```ts
  { email: z .string() .min(1, 'Email é obrigatório') .email('Email inválido') .transform((val) => val.toLowerCase()), password: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres'), }
  ```
- **signupSchema** (`src/lib/validations/authSchema.ts`, z.object, encadeia refine):
  ```ts
  { fullName: z .string() .min(2, 'Nome deve ter pelo menos 2 caracteres') .max(100, 'Nome deve ter no máximo 100 caracteres'), email: z.string().min(1, 'Email é obrigatório').email('Email inválido'), password: strongPasswordSchema, confirmPassword: z.string(), }
  ```
  - Regras cruzadas (refine): “Senhas não conferem”
- **forgotPasswordSchema** (`src/lib/validations/authSchema.ts`, z.object):
  ```ts
  { email: z.string().min(1, 'Email é obrigatório').email('Email inválido'), }
  ```
- **resetPasswordSchema** (`src/lib/validations/authSchema.ts`, z.object, encadeia refine):
  ```ts
  { password: strongPasswordSchema, confirmPassword: z.string(), }
  ```
  - Regras cruzadas (refine): “Senhas não conferem”
- **salesGoalSchema** (`src/lib/validations/goalSchema.ts`, z.object, encadeia refine):
  ```ts
  { title: z .string() .min(2, 'Título deve ter pelo menos 2 caracteres') .max(100, 'Título deve ter no máximo 100 caracteres'), target_value: z .number() .positive('Meta deve ser um valor positivo') .max(999999999, 'Valor máximo excedido'), goal_type: z.enum(['revenue', 'quotes', 'orders', 'conversion'], { error: 'Tipo de meta é obrigatório', }), period: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'yearly'], { error: 'Período é obrigatório', }), start_date: z .string() .min(1, 'Data de início é obrigatória') .refine(isValidCalendarDate, 'Data de início inválida'), end_date: z .string() .min(1, 'Data de fim é obrigatória') .refine(isValidCalendarDate, 'Data de fim inválida'), notes: z .string() .max(500, 'Notas devem ter no máximo 500 caracteres') .optional() .or(z.literal('')), }
  ```
  - Regras cruzadas (refine): “Data de início inválida” · “Data de fim inválida” · “Data de fim deve ser posterior à data de início”
- **profileSchema** (`src/lib/validations/profileSchema.ts`, z.object):
  ```ts
  { full_name: z .string() .min(2, 'Nome deve ter pelo menos 2 caracteres') .max(100, 'Nome deve ter no máximo 100 caracteres'), phone: z .string() .max(20, 'Telefone deve ter no máximo 20 caracteres') .refine( (val) => !val || phoneRegex.test(val.replace(/\s/g, '')), 'Formato de telefone inválido. Ex: (11) 99999-9999', ) .optional() .or(z.literal('')), }
  ```
  - Regras cruzadas (refine): “Formato de telefone inválido. Ex: (11) 99999-9999”
- **quoteFormSchema** (`src/lib/validations/quoteSchema.ts`, z.object, encadeia refine):
  ```ts
  { clientId: z.string().min(1, 'Empresa é obrigatória'), contactId: z.string().min(1, 'Contato é obrigatório'), paymentMethod: z.string().min(1, 'Forma de pagamento é obrigatória'), paymentTerms: z.string().min(1, 'Prazo de pagamento é obrigatório'), deliveryTime: z.string().min(1, 'Prazo de entrega é obrigatório'), shippingType: z.string().min(1, 'Tipo de frete é obrigatório'), shippingCost: z.number().default(0), validUntil: z.string().optional(), discountType: z.enum(['percent', 'amount']).default('percent'), discountValue: z.number().min(0, 'Desconto não pode ser negativo').default(0), notes: z.string().max(2000, 'Observações devem ter no máximo 2000 caracteres').optional(), }
  ```
  - Regras cruzadas (refine): “Valor do frete inconsistente com a modalidade selecionada” · “Desconto percentual não pode exceder 100%”
- **quoteItemSchema** (`src/lib/validations/quoteSchema.ts`, z.object):
  ```ts
  { product_id: z.string().min(1, 'Produto é obrigatório'), product_name: z.string().min(1, 'Nome do produto é obrigatório'), product_sku: z.string().optional(), product_image_url: z.string().optional(), quantity: z.number().int().min(1, 'Quantidade mínima é 1'), unit_price: z.number().min(0, 'Preço não pode ser negativo'), color_name: z.string().optional(), color_hex: z.string().optional(), }
  ```
- **ipSchema** (`src/pages/admin/AdminSegurancaAcessoPage.tsx`, z.object):
  ```ts
  { ip_address: z .string() .trim() .min(3, 'IP inválido') .max(45, 'IP muito longo') .regex(/^[0-9a-fA-F:./]+$/, 'Use apenas IPv4, IPv6 ou CIDR'), list_type: z.enum(['allow', 'block']), reason: z.string().trim().max(500, 'Máx 500 caracteres').optional().or(z.literal('')), expires_at: z.string().optional().or(z.literal('')), }
  ```
- **crmSyncResultSchema** (`src/pages/quotes/quote-view/QuoteCrmSync.ts`, z.object):
  ```ts
  { ok: z.boolean(), code: z.string().optional(), error: z.string().optional(), message: z.string().optional(), deal_id: z.string().optional(), deal_number: z.coerce.number().nullable().optional(), stage: z.string().optional(), status: z.string().optional(), quote_id: z.string().optional(), quote_number: z.string().optional(), }
  ```
- **nameSchema** (`src/services/magazineUserTemplatesService.ts`, z.string, encadeia pipe, transform):
  ```ts
  
  ```
- **magazineContentSettingsSchema** (`src/types/magazine.ts`, z.object):
  ```ts
  { showPrice: z.boolean(), showCode: z.boolean(), showPersonalization: z.boolean(), showDescription: z.boolean(), showDimensions: z.boolean(), showMaterials: z.boolean(), showColors: z.boolean(), groupByCategory: z.boolean(), introText: z.string(), closingText: z.string(), }
  ```
- **magazineClientBrandingSchema** (`src/types/magazine.ts`, z.object):
  ```ts
  { clientName: z.string().nullable(), clientLogoUrl: z.string().nullable(), clientCrmId: z.string().nullable(), colors: z.object({ primary: z.string(), secondary: z.string(), text: z.string() }), category: z.enum(MAGAZINE_CATEGORIES).nullable(), }
  ```
- **magazineProductSnapshotSchema** (`src/types/magazine.ts`, z.object):
  ```ts
  { id: z.string(), name: z.string(), sku: z.string(), shortDescription: z.string(), description: z.string().nullable(), price: z.number(), sale_price: z.number(), image_url: z.string(), images: z.array(z.string()), colors: z.array( z.object({ name: z.string(), hex: z.string(), group: z.string() }).passthrough(), ), category_name: z.string().nullable(), category_id: z.string().nullable(), materials: z.array(z.string()), hasPersonalization: z.boolean().nullable(), dimensions: z .object({ height_cm: z.number().nullable(), width_cm: z.number().nullable(), length_cm: z.number().nullable(), diameter_cm: z.number().nullable(), circumference_cm: z.number().nullable(), weight_g: z.number().nullable(), capacity_ml: z.number().nullable(), }) .partial() .passthrough(), }
  ```
- **quoteStatusSchema** (`src/types/quote.ts`, z.enum):
  ```ts
  QUOTE_STATUSES
  ```
- **cpfOptionalSchema** (`src/utils/br-schemas.ts`, z.string, encadeia nullable, optional, refine, transform):
  ```ts
  
  ```
  - Regras cruzadas (refine): “CPF deve conter exatamente 11 dígitos (sem máscara).” · “CPF inválido (dígitos verificadores não conferem).”
- **cepOptionalSchema** (`src/utils/br-schemas.ts`, z.string, encadeia nullable, optional, refine, transform):
  ```ts
  
  ```
  - Regras cruzadas (refine): “CEP deve conter exatamente 8 dígitos (sem máscara).” · “CEP inválido.”
- **phoneBrOptionalSchema** (`src/utils/br-schemas.ts`, z.string, encadeia nullable, optional, refine, transform):
  ```ts
  
  ```
  - Regras cruzadas (refine): “Telefone deve ter 10 ou 11 dígitos com DDD (sem máscara).” · “Telefone inválido (verifique DDD e formato).”
- **cnpjOptionalSchema** (`src/utils/cnpj-schema.ts`, z.string, encadeia nullable, optional, refine, transform):
  ```ts
  
  ```
  - Regras cruzadas (refine): “CNPJ deve conter exatamente 14 caracteres (sem máscara), com as 2 últimas posições numéricas.” · “CNPJ inválido (dígitos verificadores não conferem).”
- **dataOpcional** (`supabase/functions/_shared/freightQuoteContract.ts`, z.string, encadeia refine):
  ```ts
  
  ```
  - Regras cruzadas (refine): “a data não existe”
- **upstreamOptionSchema** (`supabase/functions/_shared/freightQuoteContract.ts`, z.object):
  ```ts
  { carrier: z.string().min(1), service: z.string().min(1), price_brl: z.number().positive(), transit_business_days: z.number().int().min(0), delivery_date: dataOpcional.optional(), option_id: z.string().min(1), }
  ```
- **upstreamQuoteSchema** (`supabase/functions/_shared/freightQuoteContract.ts`, z.object):
  ```ts
  { quote_id: z.string().min(1), options: z.array(upstreamOptionSchema).min(1), computed_at: z.string().min(1), }
  ```
- **uuidSchema** (`supabase/functions/_shared/zod-validate.ts`, z.string):
  ```ts
  
  ```
- **nonEmptyString** (`supabase/functions/_shared/zod-validate.ts`, z.string):
  ```ts
  
  ```
- **positiveInt** (`supabase/functions/_shared/zod-validate.ts`, z.number):
  ```ts
  
  ```
- **nonNegativeNumber** (`supabase/functions/_shared/zod-validate.ts`, z.number):
  ```ts
  
  ```
- **emailSchema** (`supabase/functions/_shared/zod-validate.ts`, z.string):
  ```ts
  
  ```
- **tokenSchema** (`supabase/functions/_shared/zod-validate.ts`, z.string):
  ```ts
  
  ```
- **imageInputSchema** (`supabase/functions/_shared/zod-validate.ts`, z.string):
  ```ts
  
  ```
- **paginationSchema** (`supabase/functions/_shared/zod-validate.ts`, z.object):
  ```ts
  { page: z.number().int().min(1).default(1), limit: z.number().int().min(1).max(500).default(50), }
  ```
- **ChatMessage** (`supabase/functions/_shared/contracts/schemas/bi-copilot.ts`, z.object):
  ```ts
  { role: z.enum(["user", "assistant"]), content: z.string().max(10000), }
  ```
- **BiCopilotV1** (`supabase/functions/_shared/contracts/schemas/bi-copilot.ts`, z.object):
  ```ts
  { question: z.string().min(1).max(500), context: z.record(z.unknown()).optional(), history: z.array(ChatMessage).max(50).optional(), }
  ```
- **BiCopilotV2** (`supabase/functions/_shared/contracts/schemas/bi-copilot.ts`, z.object):
  ```ts
  { question: z.string().min(3).max(500), context: z.record(z.unknown()), history: z.array(ChatMessage).max(50).optional(), }
  ```
- **BlockIpTemporarilyV1** (`supabase/functions/_shared/contracts/schemas/block-ip-temporarily.ts`, z.object):
  ```ts
  { ip: z.string().min(1).max(45).regex(IP_REGEX_V1, { message: "IP inválido (use IPv4, IPv6 ou CIDR)", }), reason: z.string().max(500).optional(), hours: z.number().int().min(1).max(720).optional(), }
  ```
- **BlockIpTemporarilyV2** (`supabase/functions/_shared/contracts/schemas/block-ip-temporarily.ts`, z.object):
  ```ts
  { ip: z.string().min(1).max(45).regex(IP_REGEX_V2, { message: "IP inválido (use IPv4, IPv6 ou CIDR)", }), reason: z.string().min(1).max(500), hours: z.number().int().min(1).max(720), }
  ```
- **CheckLoginBodySchema** (`supabase/functions/_shared/contracts/schemas/check-login.ts`, z.object):
  ```ts
  { email: z.string().max(320).trim().toLowerCase().regex( /^[^\s@]+@[^\s@]+\.[^\s@]+$/, "E-mail inválido", ), turnstile_token: z.string().max(4096).optional(), }
  ```
- **SellerScopeEnum** (`supabase/functions/_shared/contracts/schemas/e2e-cleanup.ts`, z.enum):
  ```ts
  ["self", "explicit"]
  ```
- **E2eCleanupV1** (`supabase/functions/_shared/contracts/schemas/e2e-cleanup.ts`, z.object):
  ```ts
  { email: z.string().email().max(320).optional(), dryRun: z.boolean().optional(), sellerScope: SellerScopeEnum.optional(), sellerId: z.string().max(100).optional(), nameFilterPrefix: z.string().max(100).optional(), }
  ```
- **E2eCleanupV2** (`supabase/functions/_shared/contracts/schemas/e2e-cleanup.ts`, z.object, encadeia refine):
  ```ts
  { email: z.string().email().max(320), dryRun: z.boolean(), sellerScope: SellerScopeEnum.default("self"), sellerId: z.string().uuid().optional(), nameFilterPrefix: z.string().min(1).max(100).optional(), confirm: z.literal(true), idempotency_key: z.string().uuid(), }
  ```
  - Regras cruzadas (refine): “sellerId is required when sellerScope=”
- **ForceGlobalLogoutV1** (`supabase/functions/_shared/contracts/schemas/force-global-logout.ts`, z.object):
  ```ts
  { confirm: z.literal("FORCE_LOGOUT_ALL"), }
  ```
- **ForceGlobalLogoutV2** (`supabase/functions/_shared/contracts/schemas/force-global-logout.ts`, z.object):
  ```ts
  { confirm: z.literal("FORCE_LOGOUT_ALL"), idempotency_key: z.string().uuid(), }
  ```
- **KitAiBuilderV1** (`supabase/functions/_shared/contracts/schemas/kit-ai-builder.ts`, z.object):
  ```ts
  { prompt: z .string() .min(6, { message: "prompt inválido (6–2000 chars)" }) .max(2000, { message: "prompt inválido (6–2000 chars)" }), }
  ```
- **KitAiBuilderV2** (`supabase/functions/_shared/contracts/schemas/kit-ai-builder.ts`, z.object):
  ```ts
  { prompt: z.string().min(6).max(2000), idempotency_key: z.string().uuid(), }
  ```
- **KitAiBuilderSuggestion** (`supabase/functions/_shared/contracts/schemas/kit-ai-builder.ts`, z.object):
  ```ts
  { kit_type: z.enum(["montado", "original", "simples"]), box_keywords: z.array(z.string().trim().min(1).max(80)).min(1).max(4), item_keywords: z.array(z.string().trim().min(1).max(80)).min(3).max(6), target_price_brl: z .object({ min: z.number().finite().nonnegative(), max: z.number().finite().nonnegative() }) .strict() .refine((value) => value.max >= value.min, { message: "target_price_brl.max must be greater than or equal to min", }), narrative: z.string().trim().min(1).max(500), // Opcionais (etapa 17): sem eles, o cliente mantém o fallback atual // ("Kit sugerido N") — nunca quebram um cliente que ainda não os lê. title: z.string().trim().min(1).max(80).optional(), description: z.string().trim().min(1).max(160).optional(), style_tag: z.string().trim().min(1).max(40).optional(), }
  ```
  - Regras cruzadas (refine): “target_price_brl.max must be greater than or equal to min”
- **LogLoginAttemptBodySchema** (`supabase/functions/_shared/contracts/schemas/log-login-attempt.ts`, z.object):
  ```ts
  { email: z.string().email().max(255).transform((e) => e.trim().toLowerCase()), user_id: z.string().uuid().nullish(), // Aceito por compatibilidade com clientes antigos, mas IGNORADO — // qualquer valor vindo do body é forjável. O IP gravado é o da conexão. ip_address: z.string().max(45).optional(), success: z.boolean(), failure_reason: z.string().max(500).nullish(), user_agent: z.string().max(512).nullish(), }
  ```
- **InsightFocusEnum** (`supabase/functions/_shared/contracts/schemas/market-intelligence-insights.ts`, z.enum):
  ```ts
  ["auto", "conversion", "ticket", "rupture"]
  ```
- **MarketIntelligenceInsightsV1** (`supabase/functions/_shared/contracts/schemas/market-intelligence-insights.ts`, z.object):
  ```ts
  { days: z.number().int().min(1).max(365).optional(), categoryId: z.string().max(100).nullable().optional(), supplierId: z.string().max(100).nullable().optional(), productId: z.string().max(100).nullable().optional(), categoryName: z.string().max(255).nullable().optional(), supplierName: z.string().max(255).nullable().optional(), productName: z.string().max(255).nullable().optional(), forceRefresh: z.boolean().optional(), focus: InsightFocusEnum.optional(), }
  ```
- **MarketIntelligenceInsightsV2** (`supabase/functions/_shared/contracts/schemas/market-intelligence-insights.ts`, z.object):
  ```ts
  { days: z.number().int().min(1).max(365).default(30), categoryId: z.string().uuid().nullable().optional(), supplierId: z.string().uuid().nullable().optional(), productId: z.string().uuid().nullable().optional(), categoryName: z.string().min(1).max(255).nullable().optional(), supplierName: z.string().min(1).max(255).nullable().optional(), productName: z.string().min(1).max(255).nullable().optional(), forceRefresh: z.boolean().default(false), focus: InsightFocusEnum.default("auto"), }
  ```
- **OwnershipAuditV1** (`supabase/functions/_shared/contracts/schemas/ownership-audit.ts`, z.object):
  ```ts
  { triggered_by: z.string().max(64).optional(), }
  ```
- **OwnershipAuditV2** (`supabase/functions/_shared/contracts/schemas/ownership-audit.ts`, z.object):
  ```ts
  { triggered_by: z.string().min(1).max(64), }
  ```
- **OwnershipRepairV1** (`supabase/functions/_shared/contracts/schemas/ownership-repair.ts`, z.object):
  ```ts
  { report_id: z.string().max(100).optional(), dry_run: z.boolean().optional(), triggered_by: z.string().max(64).optional(), }
  ```
- **OwnershipRepairV2** (`supabase/functions/_shared/contracts/schemas/ownership-repair.ts`, z.object):
  ```ts
  { report_id: z.string().uuid().optional(), dry_run: z.boolean(), triggered_by: z.string().min(1).max(64), idempotency_key: z.string().uuid(), }
  ```
- **JsonPrimitive** (`supabase/functions/_shared/contracts/schemas/product-webhook.ts`, z.union):
  ```ts
  [z.string(), z.number(), z.boolean(), z.null()]
  ```
- **ProductV1** (`supabase/functions/_shared/contracts/schemas/product-webhook.ts`, z.object):
  ```ts
  { external_id: z.string().max(255).optional(), sku: z.string().min(1).max(100), name: z.string().min(1).max(500), description: z.string().max(5000).optional(), price: z.number().nonnegative(), min_quantity: z.number().int().positive().optional(), category_id: z.number().int().optional(), category_name: z.string().max(255).optional(), subcategory: z.string().max(255).optional(), supplier_id: z.string().max(255).optional(), supplier_name: z.string().max(255).optional(), stock: z.number().int().nonnegative().optional(), stock_status: z.string().max(50).optional(), is_kit: z.boolean().optional(), is_active: z.boolean().optional(), featured: z.boolean().optional(), new_arrival: z.boolean().optional(), on_sale: z.boolean().optional(), images: z.array(z.string().url().max(2000)).max(50).optional( …
  ```
  - Regras cruzadas (refine): “tags must have at most 100 keys” · “metadata must have at most 100 keys”
- **ProductWebhookV1** (`supabase/functions/_shared/contracts/schemas/product-webhook.ts`, z.object):
  ```ts
  { action: z.enum(["sync", "upsert", "delete", "batch_upsert"]), products: z.array(ProductV1).max(500).optional(), product: ProductV1.optional(), external_ids: z.array(z.string().max(255)).max(500).optional(), }
  ```
- **ProductWebhookV2** (`supabase/functions/_shared/contracts/schemas/product-webhook.ts`, z.object, encadeia superRefine):
  ```ts
  { action: z.enum(["upsert", "delete", "batch_upsert"]), products: z.array(ProductV2).max(500).optional(), product: ProductV2.optional(), external_ids: z.array(z.string().min(1).max(255)).max(500).optional(), /** Idempotency key obrigatória em v2. */ idempotency_key: z.string().uuid(), }
  ```
  - Regras cruzadas (refine): “product and products are mutually exclusive”
- **ReceiveCrmCallbackV1** (`supabase/functions/_shared/contracts/schemas/receive-crm-callback.ts`, z.object):
  ```ts
  { external_quote_id: z.string().uuid(), crm_quote_id: z.string().uuid().optional(), event_type: z.enum(ALLOWED_EVENT_TYPES), status: z.string().optional(), occurred_at: z.string().datetime({ offset: true }), payload: z .object(PayloadFields) .catchall(z.any()) .default({}), }
  ```
- **ReceiveCrmCallbackV2** (`supabase/functions/_shared/contracts/schemas/receive-crm-callback.ts`, z.object, encadeia superRefine):
  ```ts
  { external_quote_id: z.string().uuid(), crm_quote_id: z.string().uuid(), event_type: z.enum(ALLOWED_EVENT_TYPES), occurred_at: z.string().datetime({ offset: true }), payload: z.object({ ...PayloadFields, order_number: z.string().trim().min(1).max(64).optional(), rejection_reason: z.string().trim().min(1).max(2000).optional(), total_value: z.number().finite().nonnegative().optional(), quote_number: z.string().trim().min(1).max(64).optional(), }).strict(), }
  ```
  - Regras cruzadas (refine): “rejection_reason”
- **SecretsManagerBodySchema** (`supabase/functions/_shared/contracts/schemas/secrets-manager.ts`, z.object):
  ```ts
  { action: z.enum([ "list", "set", "delete", "status", "rotate", "rotation_history", "refresh_cache", "cache_metrics", "reset_cache_metrics", ]), names: z.array(z.string()).optional(), name: z.string().optional(), value: z.string().optional(), notes: z.string().max(500).optional(), }
  ```
- **EmailEvent** (`supabase/functions/_shared/contracts/schemas/send-transactional-email.ts`, z.enum):
  ```ts
  [ "quote_sent", "quote_approved", "quote_rejected", "order_created", // step_up_otp: o código de confirmação em 2 passos. Acrescentado em // 2026-12-02 porque `step-up-verify` mandava `{templateName:'step-up-otp'}` // — nome de campo que este contrato não tem — e o parseContract recusava com // 400. Resultado: o OTP nunca era enviado e o audit gravava // `email_dispatched:true`. Ver supabase/functions/step-up-verify/index.ts. "step_up_otp", ]
  ```
- **SendTransactionalEmailV1** (`supabase/functions/_shared/contracts/schemas/send-transactional-email.ts`, z.object):
  ```ts
  { event_type: EmailEvent, recipient_email: z.string().email().max(320), recipient_name: z.string().max(200).optional(), data: z.record(z.unknown()).default({}), }
  ```
- **SendTransactionalEmailV2** (`supabase/functions/_shared/contracts/schemas/send-transactional-email.ts`, z.object):
  ```ts
  { event_type: EmailEvent, recipient_email: z.string().email().max(320), recipient_name: z.string().min(1).max(200).optional(), data: z.record(z.unknown()), idempotency_key: z.string().uuid(), }
  ```
- **ModeEnum** (`supabase/functions/_shared/contracts/schemas/simulation-orchestrator.ts`, z.enum):
  ```ts
  ["resilience", "load", "fuzzing"]
  ```
- **TargetFnEnum** (`supabase/functions/_shared/contracts/schemas/simulation-orchestrator.ts`, z.enum):
  ```ts
  [ "external-db-bridge", "webhook-inbound", "product-webhook", "webhook-dispatcher", ]
  ```
- **SimulationOrchestratorV1** (`supabase/functions/_shared/contracts/schemas/simulation-orchestrator.ts`, z.object):
  ```ts
  { count: z.number().int().min(1).max(10000).optional(), targetFunctions: z.array(z.string().max(100)).max(20).optional(), mode: ModeEnum.optional(), }
  ```
- **SimulationOrchestratorV2** (`supabase/functions/_shared/contracts/schemas/simulation-orchestrator.ts`, z.object):
  ```ts
  { count: z.number().int().min(1).max(10000).default(100), targetFunctions: z.array(TargetFnEnum).min(1).max(20), mode: ModeEnum, idempotency_key: z.string().uuid(), }
  ```
- **ActionEnum** (`supabase/functions/_shared/contracts/schemas/step-up-verify.ts`, z.enum):
  ```ts
  [ "promote_dev", "demote_dev", "mcp_full_issue", "mcp_full_escalate", "mcp_key_revoke", "mcp_key_rotate", "secret_rotation", "secret_revoke", ]
  ```
- **StepUpVerifyV1** (`supabase/functions/_shared/contracts/schemas/step-up-verify.ts`, z.object):
  ```ts
  { step: z.enum(["request", "verify_password", "verify_otp", "cancel"]), action: ActionEnum.optional(), action_label: z.string().max(200).optional(), target_ref: z.string().max(500).nullable().optional(), challenge_id: z.string().max(100).optional(), password: z.string().max(1000).optional(), otp: z.string().max(20).optional(), cancel_reason: z.string().max(500).optional(), }
  ```
- **RequestStepV2** (`supabase/functions/_shared/contracts/schemas/step-up-verify.ts`, z.object):
  ```ts
  { step: z.literal("request"), action: ActionEnum, action_label: z.string().min(1).max(200).optional(), target_ref: z.string().max(500).nullable().optional(), }
  ```
- **VerifyPasswordStepV2** (`supabase/functions/_shared/contracts/schemas/step-up-verify.ts`, z.object):
  ```ts
  { step: z.literal("verify_password"), challenge_id: z.string().uuid(), password: z.string().min(1).max(1000), }
  ```
- **VerifyOtpStepV2** (`supabase/functions/_shared/contracts/schemas/step-up-verify.ts`, z.object):
  ```ts
  { step: z.literal("verify_otp"), challenge_id: z.string().uuid(), otp: z.string().min(4).max(20), }
  ```
- **CancelStepV2** (`supabase/functions/_shared/contracts/schemas/step-up-verify.ts`, z.object):
  ```ts
  { step: z.literal("cancel"), challenge_id: z.string().uuid(), cancel_reason: z.string().max(500).optional(), }
  ```
- **StepUpVerifyV2** (`supabase/functions/_shared/contracts/schemas/step-up-verify.ts`, z.discriminatedUnion):
  ```ts
  "step", [ RequestStepV2, VerifyPasswordStepV2, VerifyOtpStepV2, CancelStepV2, ]
  ```
- **DirectionEnum** (`supabase/functions/_shared/contracts/schemas/sync-external-db.ts`, z.enum):
  ```ts
  ["to-external", "from-external"]
  ```
- **AllowedTableEnum** (`supabase/functions/_shared/contracts/schemas/sync-external-db.ts`, z.enum):
  ```ts
  SYNC_ALLOWED_TABLES
  ```
- **SyncExternalDbV1** (`supabase/functions/_shared/contracts/schemas/sync-external-db.ts`, z.object):
  ```ts
  { table: AllowedTableEnum, direction: DirectionEnum.optional(), since: z.string().max(50).optional(), }
  ```
- **SyncExternalDbV2** (`supabase/functions/_shared/contracts/schemas/sync-external-db.ts`, z.object):
  ```ts
  { table: AllowedTableEnum, direction: DirectionEnum, since: z.string().datetime({ offset: true }).optional(), idempotency_key: z.string().uuid(), }
  ```
- **TrendsInsightsV1** (`supabase/functions/_shared/contracts/schemas/trends-insights.ts`, z.object):
  ```ts
  { days: z.number().int().min(1).max(365).optional(), }
  ```
- **TrendsInsightsV2** (`supabase/functions/_shared/contracts/schemas/trends-insights.ts`, z.object):
  ```ts
  { days: z.number().int().min(1).max(365), }
  ```
- **Verify2faTokenBodySchema** (`supabase/functions/_shared/contracts/schemas/verify-2fa-token.ts`, z.object):
  ```ts
  { action: z.enum(["verify", "disable"]), token: z.string().max(64).nullable().optional(), target_user_id: z.string().uuid().optional(), is_admin_bypass: z.boolean().optional(), }
  ```
- **WebhookDispatcherV1** (`supabase/functions/_shared/contracts/schemas/webhook-dispatcher.ts`, z.object):
  ```ts
  { event: z.string().min(1), payload: z.unknown().optional(), replay_delivery_id: z.string().uuid().optional(), test_mode: z.boolean().optional(), test_webhook_id: z.string().uuid().optional(), }
  ```
- **Dispatch** (`supabase/functions/_shared/contracts/schemas/webhook-dispatcher.ts`, z.object):
  ```ts
  { mode: z.literal("dispatch"), event: z.string().min(1).max(150), payload: z.record(z.unknown()), }
  ```
- **Replay** (`supabase/functions/_shared/contracts/schemas/webhook-dispatcher.ts`, z.object):
  ```ts
  { mode: z.literal("replay"), replay_delivery_id: z.string().uuid(), }
  ```
- **TestRun** (`supabase/functions/_shared/contracts/schemas/webhook-dispatcher.ts`, z.object):
  ```ts
  { mode: z.literal("test"), event: z.string().min(1).max(150), payload: z.record(z.unknown()), test_webhook_id: z.string().uuid(), }
  ```
- **WebhookDispatcherV2** (`supabase/functions/_shared/contracts/schemas/webhook-dispatcher.ts`, z.discriminatedUnion):
  ```ts
  "mode", [ Dispatch, Replay, TestRun, ]
  ```
- **WebhookInboundV2** (`supabase/functions/_shared/contracts/schemas/webhook-inbound.ts`, z.object):
  ```ts
  { /** Tipo do evento (ex.: "order.created"). */ event: z.string().min(1).max(150).regex( /^[a-z][a-z0-9_.-]*$/i, "event must be slug-like (letters, digits, '.', '_', '-')", ), /** Timestamp ISO em que o evento ocorreu no sistema de origem. */ occurred_at: z.string().datetime(), /** Payload livre do emissor; objeto exigido para evitar bytes soltos. */ data: z.record(z.unknown()), /** Idempotency-key opcional do emissor — quando presente, deve ser UUID. */ idempotency_key: z.string().uuid().optional(), }
  ```
- **EnvelopeSchema** (`supabase/functions/_shared/promo-tarefas/eventos.ts`, z.object):
  ```ts
  { evento_id: z.string().regex(UUID), tipo: z.string().regex(TIPO), dados: z.unknown() .transform((v) => v ?? {}) .pipe(z.record(z.unknown())), ids: z.unknown() .transform((v) => v ?? {}) .pipe( z.record(z.string()).superRefine((ids, ctx) => { for (const chave of Object.keys(ids)) { if (!NOME_ID.test(chave)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: chave }); } }), ), ocorrido_em: z.unknown() .transform((v) => v ?? null) .pipe(z.union([z.null(), z.string().refine((s) => !Number.isNaN(Date.parse(s)))])), versao: z.unknown().transform((v) => (typeof v === 'number' ? v : 1)), origem: z.unknown().transform((v) => (typeof v === 'string' ? v : null)), correlacao_id: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)), }
  ```
- **RecommendationRequestSchema** (`supabase/functions/ai-recommendations/index.ts`, z.object):
  ```ts
  { client: z.object({ name: z.string(), company: z.string().optional(), industry: z.string().optional(), preferences: z.array(z.string()).optional(), purchaseHistory: z.array(z.string()).optional(), budget: z.string().optional(), }), products: z.array(z.object({ id: z.string(), name: z.string(), category: z.string(), tags: z.array(z.string()).optional(), })), }
  ```
- **LogoSchema** (`supabase/functions/analyze-logo-colors/index.ts`, z.object):
  ```ts
  { imageBase64: z.string().min(10, 'imageBase64 is required').max(10_000_000, 'Image too large'), }
  ```
- **ColorSchema** (`supabase/functions/analyze-logo-colors/index.ts`, z.object):
  ```ts
  { name: z.string().min(1).max(60), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/), }
  ```
- **AnonymizeUserSchema** (`supabase/functions/anonymize-user/index.ts`, z.object):
  ```ts
  { confirm_phrase: z.literal("EXCLUIR MINHA CONTA"), }
  ```
- **MetricSchema** (`supabase/functions/app-vitals-ingest/index.ts`, z.object):
  ```ts
  { name: z.enum(VITAL_NAMES), value: z.number().finite().min(0).max(1_000_000), rating: z.enum(["good", "needs-improvement", "poor"]).optional(), route: z.string().max(512).optional(), request_id: z.string().max(128).optional(), }
  ```
- **BodySchema** (`supabase/functions/app-vitals-ingest/index.ts`, z.object):
  ```ts
  { metrics: z.array(MetricSchema).min(1).max(20), }
  ```
- **bodySchema** (`supabase/functions/bulk-random-passwords/index.ts`, z.object):
  ```ts
  { mode: z.enum(["dry_run", "apply"]).optional(), // Numéricos sem teto aqui: o handler já faz Math.min/Math.max nos valores. length: z.number().optional(), includeUpper: z.boolean().optional(), includeLower: z.boolean().optional(), includeDigits: z.boolean().optional(), includeSymbols: z.boolean().optional(), excludeEmails: z.array(z.string().max(320)).optional(), onlyEmails: z.array(z.string().max(320)).optional(), maxUsers: z.number().optional(), pageSize: z.number().optional(), }
  ```
- **CategoriesRequestSchema** (`supabase/functions/categories-api/index.ts`, z.object):
  ```ts
  { action: z.enum(['tree', 'all', 'descendants', 'products_by_categories']), categoryIds: z.array(z.string()).max(200).optional(), includeDescendants: z.boolean().optional(), }
  ```
- **CnpjBodySchema** (`supabase/functions/cnpj-lookup/index.ts`, z.object):
  ```ts
  { cnpj: z .string() .min(1, 'CNPJ é obrigatório') .transform((v) => v.toUpperCase().replace(/[^0-9A-Z]/g, '')) .refine( (v) => /^[0-9A-Z]{12}[0-9]{2}$/.test(v), 'CNPJ deve ter 14 caracteres (2 últimos numéricos)', ), }
  ```
  - Regras cruzadas (refine): “CNPJ deve ter 14 caracteres (2 últimos numéricos)”
- **ActionSchema** (`supabase/functions/commemorative-dates/index.ts`, z.object):
  ```ts
  { action: z.enum(['get_active_dates', 'get_upcoming_dates', 'get_products_by_date', 'get_dates_with_colors']), params: z.object({ days_ahead: z.number().int().min(1).max(365).optional(), slug: z.string().trim().min(1).max(200).optional(), limit: z.number().int().min(1).max(500).optional(), include_all_colors: z.boolean().optional(), }).optional(), }
  ```
- **ProductSchema** (`supabase/functions/comparison-ai-advisor/index.ts`, z.object):
  ```ts
  { id: z.union([z.string(), z.number()]).transform(String), name: z.string().min(1).max(300), price: z.number().nonnegative(), stock: z.number().nonnegative().optional().default(0), minQuantity: z.number().nonnegative().optional().default(1), colorsCount: z.number().nonnegative().optional().default(0), stockStatus: z.string().optional().default('in-stock'), category: z.string().optional().nullable(), supplier: z.string().optional().nullable(), }
  ```
- **BodySchema** (`supabase/functions/comparison-ai-advisor/index.ts`, z.object):
  ```ts
  { products: z.array(ProductSchema).min(2).max(6), }
  ```
- **BodySchema** (`supabase/functions/connection-tester/index.ts`, z.object):
  ```ts
  { action: z.enum(["test", "last_test", "test_history", "last_test_full", "consecutive_failures_overview"]).optional().default("test"), type: z.enum(["supabase", "promo_champions", "n8n", "mcp", "webhook_outbound"]), config: z.record(z.string()).optional(), connection_id: z.string().uuid().optional(), env_key: z.enum(["promobrind", "crm"]).optional(), limit: z.number().int().min(1).max(50).optional(), timeout_ms: z.number().int().min(1000).max(30000).optional(), id: z.string().uuid().optional(), }
  ```
- **BodySchema** (`supabase/functions/connections-hub-audit/index.ts`, z.object):
  ```ts
  { confirm: z.boolean().optional(), action: z.string().max(100).optional(), }
  ```
- **BodySchema** (`supabase/functions/crm-callback-reprocess/index.ts`, z.union):
  ```ts
  [ z.object({ event_id: z.string().uuid() }), z.object({ batch: z.literal(true), external_quote_id: z.string().uuid().optional(), since: z.string().datetime({ offset: true }).optional(), limit: z.number().int().min(1).max(500).default(100), }), ]
  ```
- **CrmOrderBySchema** (`supabase/functions/crm-db-bridge/index.ts`, z.union):
  ```ts
  [ z.string().regex(/^[a-z_][a-z0-9_]*(\s+(asc|desc))?$/i), z.object({ column: z.string().regex(COLUMN_RE), ascending: z.boolean().optional() }), ]
  ```
- **CrmSearchSchema** (`supabase/functions/crm-db-bridge/index.ts`, z.object):
  ```ts
  { column: z.string().regex(COLUMN_RE), term: z.string().min(1).max(500), }
  ```
- **BatchQuerySchema** (`supabase/functions/crm-db-bridge/index.ts`, z.object):
  ```ts
  { table: z.string().trim().min(1).max(100).regex(/^[a-z_][a-z0-9_]*$/i), filters: CrmFiltersSchema.optional(), select: z.string().max(2000).optional(), orderBy: z.union([CrmOrderBySchema, z.array(CrmOrderBySchema).min(1).max(3)]).optional(), limit: z.number().int().min(1).max(1000).optional(), offset: z.number().int().min(0).optional(), search: CrmSearchSchema.optional(), }
  ```
- **CrmRequestSchema** (`supabase/functions/crm-db-bridge/index.ts`, z.object):
  ```ts
  { operation: z.enum(["select", "search", "insert", "update", "delete", "batch"]), table: z.string().trim().min(1).max(100).regex(/^[a-z_][a-z0-9_]*$/i).optional(), id: z.string().uuid().optional(), filters: CrmFiltersSchema.optional(), select: z.string().max(2000).optional(), orderBy: z.union([CrmOrderBySchema, z.array(CrmOrderBySchema).min(1).max(3)]).optional(), limit: z.number().int().min(1).max(1000).optional(), offset: z.number().int().min(0).optional(), search: CrmSearchSchema.optional(), relations: z.string().max(2000).optional(), queries: z.array(BatchQuerySchema).max(10).optional(), }
  ```
- **DeviceInfoSchema** (`supabase/functions/detect-new-device/index.ts`, z.object):
  ```ts
  { fingerprint: z.string().min(1).max(256), userAgent: z.string().max(1024), browserName: z.string().max(100), osName: z.string().max(100), deviceType: z.string().max(50), }
  ```
- **BodySchema** (`supabase/functions/detect-new-device/index.ts`, z.object):
  ```ts
  { userId: z.string().uuid(), userEmail: z.string().email().max(255), deviceInfo: DeviceInfoSchema, }
  ```
- **RequestSchema** (`supabase/functions/dp-colaboradores-bridge/index.ts`, z.object):
  ```ts
  { action: z.enum(['list', 'by_email']).optional(), email: z.string().trim().email().optional(), }
  ```
- **BodySchema** (`supabase/functions/dropbox-list/index.ts`, z.object):
  ```ts
  { path: z.string().max(1000).default(''), action: z.enum(['list', 'check']).default('list'), // BUG-A19 FIX: aceita cursor para paginação (Dropbox has_more / cursor) cursor: z.string().max(500).optional(), }
  ```
- **TtsRequestSchema** (`supabase/functions/elevenlabs-tts/index.ts`, z.object):
  ```ts
  { text: z.string().min(1, 'text cannot be empty').max(5000, 'text too long (max 5000 chars)'), voiceId: z.string().optional(), }
  ```
- **MessageSchema** (`supabase/functions/expert-chat/index.ts`, z.object):
  ```ts
  { role: z.enum(['user', 'assistant', 'system']), content: z.string().min(1).max(10000), }
  ```
- **TextFilterSchema** (`supabase/functions/expert-chat/index.ts`, z.union, encadeia nullable, optional):
  ```ts
  [z.string().min(1).max(200), z.array(z.string().min(1).max(200)).max(25)]
  ```
- **ExpertChatBodySchema** (`supabase/functions/expert-chat/index.ts`, z.object):
  ```ts
  { messages: z.array(MessageSchema).min(1).max(50), clientId: z.string().uuid().optional().nullable(), categoryFilter: TextFilterSchema, priceMin: z.number().nonnegative().optional().nullable(), priceMax: z.number().nonnegative().optional().nullable(), materialFilter: TextFilterSchema, colorFilter: TextFilterSchema, genderFilter: TextFilterSchema, supplierFilter: TextFilterSchema, techniqueFilter: TextFilterSchema, publicoFilter: TextFilterSchema, dataComemorativaFilter: TextFilterSchema, endomarketingFilter: TextFilterSchema, nichoFilter: TextFilterSchema, tagFilter: TextFilterSchema, onlyInStock: z.boolean().optional().nullable(), onlyNew: z.boolean().optional().nullable(), onlyKit: z.boolean().optional().nullable(), onlyBestseller: z.boolean().optional().nullable(), onlyFeatured: z.boole …
  ```
- **BodySchema** (`supabase/functions/external-db-inspect/index.ts`, z.object):
  ```ts
  { mode: z.enum(['tables', 'columns']).default('tables'), tableName: z.string().trim().min(1).max(100).regex(/^[a-z_][a-z0-9_]*$/i, 'Invalid table name').optional(), }
  ```
- **RequestSchema** (`supabase/functions/freight-quote/index.ts`, z.object):
  ```ts
  { origin_cep: z.string().regex(CEP, "origin_cep deve estar no formato 00000-000"), destination_cep: z.string().regex(CEP, "destination_cep deve estar no formato 00000-000"), declared_value_brl: z.number().positive("declared_value_brl deve ser maior que zero"), volumes: z .array( z.object({ height_cm: z.number().positive(), width_cm: z.number().positive(), length_cm: z.number().positive(), weight_g: z.number().int().positive(), }), ) .min(1, "volumes precisa de ao menos um item"), ready_date: z.string().regex(DATA_ISO, "ready_date deve estar no formato AAAA-MM-DD").optional(), }
  ```
- **BodySchema** (`supabase/functions/full-op-diagnostics/index.ts`, z.object):
  ```ts
  { // Dry-run de validate_mcp_key. Quando ausente, esse check é "skipped". mcp_key_plain: z.string().min(8).max(512).optional(), // Dry-run de step-up. Quando ausente, esse check é "skipped". step_up_token: z.string().min(8).max(512).optional(), step_up_action: z.string().min(1).max(64).optional(), step_up_target_ref: z.string().max(255).nullable().optional(), }
  ```
- **BodySchema** (`supabase/functions/generate-ad-image/index.ts`, z.object, encadeia refine):
  ```ts
  { productImageUrl: z.string().url(), logoBase64: z.string().optional(), logoUrl: z.string().url().optional(), productName: z.string().nullable().optional(), productColor: z.string().nullable().optional(), techniqueName: z.string().nullable().optional(), locationName: z.string().nullable().optional(), scenePrompt: z.string().min(1, "Scene prompt is required"), sceneCategory: z.string().nullable().optional(), brandColorHex: z.string().nullable().optional(), brandColorName: z.string().nullable().optional(), campaignBrief: z.record(z.unknown()).nullable().optional(), outputChannel: z.string().nullable().optional(), aspectRatio: z.string().nullable().optional(), qualityMode: z.string().nullable().optional(), compositionMode: z.string().nullable().optional(), creativeMode: z.string().nullable(). …
  ```
  - Regras cruzadas (refine): “Either logoBase64 or logoUrl must be provided”
- **AdPromptSchema** (`supabase/functions/generate-ad-prompt/index.ts`, z.object):
  ```ts
  { productName: z.string().trim().min(1, 'Product name is required').max(255), productColor: z.string().max(100).nullable().optional(), productCategory: z.string().max(100).nullable().optional(), techniqueName: z.string().max(100).nullable().optional(), locationName: z.string().max(100).nullable().optional(), maxWidth: z.union([z.string(), z.number()]).nullable().optional(), maxHeight: z.union([z.string(), z.number()]).nullable().optional(), dimensionUnit: z.string().max(10).nullable().optional(), isCurved: z.boolean().nullable().optional(), clientSegment: z.string().max(200).nullable().optional(), clientName: z.string().max(200).nullable().optional(), brandColorName: z.string().max(100).nullable().optional(), objective: z.string().max(500).nullable().optional(), tone: z.string().max(100).n …
  ```
- **mockupBodySchema** (`supabase/functions/generate-mockup/index.ts`, z.object):
  ```ts
  { productImageUrl: z.string().max(4096).optional(), // Mesmo teto do base64ToBytes (MAX_IMAGE_BYTES=15MiB decodificados): // 15*1024*1024 * 4/3 ≈ 20.971.520 chars + margem p/ prefixo data URL. logoBase64: z.string().max(21_000_000).optional(), logoUrl: z.string().max(4096).optional(), techniqueName: z.string().max(200).optional(), techniquePrompt: z.string().max(8000).optional(), areaName: z.string().max(200).optional(), // `z.unknown()` de propósito: um `areas` malformado (objeto, string) não pode // derrubar o safeParse inteiro — `batchExceedsLimit` já só conta array. areas: z.unknown().optional(), positionX: z.coerce.number().finite().optional(), positionY: z.coerce.number().finite().optional(), logoWidthCm: z.coerce.number().finite().optional(), logoHeightCm: z.coerce.number().finite() …
  ```
- **ProductSeoSchema** (`supabase/functions/generate-product-seo/index.ts`, z.object):
  ```ts
  { product: z.object({ name: z.string().trim().min(1, 'Nome do produto é obrigatório').max(255), sku: z.string().max(100).optional(), description: z.string().max(5000).optional(), short_description: z.string().max(1000).optional(), brand: z.string().max(200).optional(), category_name: z.string().max(200).optional(), country_of_origin: z.string().max(100).optional(), materials: z.string().max(500).optional(), sale_price: z.union([z.string(), z.number()]).optional(), }), }
  ```
- **urlParamSchema** (`supabase/functions/image-proxy/index.ts`, z.string):
  ```ts
  
  ```
- **AxisEnum** (`supabase/functions/intelligence-substitute-applied/index.ts`, z.enum):
  ```ts
  ["categoryId", "supplierId", "productId"]
  ```
- **CulpritEnum** (`supabase/functions/intelligence-substitute-applied/index.ts`, z.enum):
  ```ts
  [ "categoryId", "supplierId", "productId", "window", "intersection", ]
  ```
- **BodySchema** (`supabase/functions/intelligence-substitute-applied/index.ts`, z.object):
  ```ts
  { axis: AxisEnum, substituteId: z.string().min(1).max(128), substituteName: z.string().max(255).nullable().optional(), days: z.number().int().min(1).max(365), culpritBefore: CulpritEnum.nullable().optional(), /** Timestamp emitido pelo cliente — preservado no metadata para conciliação. */ clientTs: z.string().datetime().optional(), }
  ```
- **BodySchema** (`supabase/functions/kit-identity-suggest/index.ts`, z.object):
  ```ts
  { name: z.string().max(200).optional(), description: z.string().max(500).nullable().optional(), items: z .array( z.object({ name: z.string().max(200).optional(), sku: z.string().max(100).optional(), }), ) .max(50) .optional(), }
  ```
- **bodySchema** (`supabase/functions/load-test/index.ts`, z.object):
  ```ts
  { concurrency: z.number().int().min(1).max(10).optional(), totalRequests: z.number().int().min(1).max(100).optional(), targetEndpoint: z.string().max(256).refine( (v) => !v.startsWith("http://") && !v.startsWith("https://"), { message: "targetEndpoint deve ser caminho relativo (sem http/https)" } ).optional(), method: z.string().max(16).optional(), body: z.unknown().optional(), headers: z.record(z.string()).optional(), useIdempotency: z.boolean().optional(), }
  ```
  - Regras cruzadas (refine): “targetEndpoint deve ser caminho relativo (sem http/https)”
- **itemSchema** (`supabase/functions/magazine-import-local/index.ts`, z.object):
  ```ts
  { localItemId: z.string().min(1).max(200), productId: z.string().uuid(), productSnapshot: z.record(z.unknown()), variantColorName: z.string().nullable().optional(), position: z.number().int().min(0).max(1_000_000_000), pageNumber: z.number().int().min(1).max(200).nullable().optional(), overrides: z.record(z.unknown()).optional(), }
  ```
- **magazineSchema** (`supabase/functions/magazine-import-local/index.ts`, z.object, encadeia superRefine):
  ```ts
  { localId: z.string().min(1).max(200), // chave idempotente, escopada por usuário no BD title: z.string().min(1).max(200).default('Nova Revista'), subtitle: z.string().max(300).default(''), templateId: z.string().default('editorial-vogue'), branding: z.record(z.unknown()).optional(), content: z.record(z.unknown()).optional(), pageOrder: z.unknown().nullable().optional(), items: z.array(itemSchema).max(500).default([]), // FIX A12: limite de itens por revista status: z.enum(['draft', 'published', 'archived']).default('draft'), }
  ```
  - Regras cruzadas (refine): “productId”
- **bodySchema** (`supabase/functions/magazine-import-local/index.ts`, z.object):
  ```ts
  { magazines: z.array(magazineSchema).max(200), // FIX A12: limite de revistas por import }
  ```
- **CriterionSchema** (`supabase/functions/magic-up-score/index.ts`, z.object):
  ```ts
  { id: z.string().min(1), label: z.string().min(1), score: z.number().min(0).max(100), passed: z.boolean(), weight: z.number().min(1).max(5), recommendation: z.string().min(1), }
  ```
- **BodySchema** (`supabase/functions/magic-up-score/index.ts`, z.object):
  ```ts
  { imageUrl: z.string().min(10), productName: z.string().optional().nullable(), clientName: z.string().optional().nullable(), campaignBrief: z.record(z.unknown()).optional().nullable(), brandKit: z.record(z.unknown()).optional().nullable(), creativeControls: z.record(z.unknown()).optional().nullable(), promptText: z.string().optional().nullable(), channel: z.string().optional().nullable(), aspectRatio: z.string().optional().nullable(), }
  ```
- **DiagnosisSchema** (`supabase/functions/magic-up-score/index.ts`, z.object):
  ```ts
  { total: z.number().min(0).max(100), label: z.string().min(1), summary: z.string().min(1), criteria: z.array(CriterionSchema).min(4).max(10), strengths: z.array(z.string()).default([]), risks: z.array(z.string()).default([]), recommendations: z.array(z.string()).default([]), }
  ```
- **createRoleSchema** (`supabase/functions/manage-users/authz.ts`, z.enum):
  ```ts
  [ 'dev', 'supervisor', 'coordenador', 'agente', 'vendedor', ]
  ```
- **uuidSchema** (`supabase/functions/manage-users/index.ts`, z.string):
  ```ts
  
  ```
- **emailSchema** (`supabase/functions/manage-users/index.ts`, z.string):
  ```ts
  
  ```
- **promotionRoleSchema** (`supabase/functions/manage-users/index.ts`, z.enum):
  ```ts
  ['supervisor', 'coordenador', 'agente', 'vendedor']
  ```
- **CreateSchema** (`supabase/functions/manage-users/index.ts`, z.object):
  ```ts
  { action: z.literal('create'), email: emailSchema, password: z.string().min(8).max(128), full_name: z.string().max(200).optional().default(''), role: createRoleSchema.optional(), }
  ```
- **UpdateEmailSchema** (`supabase/functions/manage-users/index.ts`, z.object):
  ```ts
  { action: z.literal('update_email'), user_id: uuidSchema, new_email: emailSchema, }
  ```
- **UpdatePasswordSchema** (`supabase/functions/manage-users/index.ts`, z.object):
  ```ts
  { action: z.literal('update_password'), user_id: uuidSchema, new_password: z.string().min(8).max(128), }
  ```
- **UpdateProfileSchema** (`supabase/functions/manage-users/index.ts`, z.object):
  ```ts
  { action: z.literal('update_profile'), user_id: uuidSchema, full_name: z.string().trim().max(200).nullable().optional(), email: emailSchema.nullable().optional(), is_active: z.boolean().optional(), avatar_url: z.string().url().max(2048).nullable().optional(), // Bucket vatars é privado (20261206080000): o caminho é a fonte da verdade e // a URL gravada é uma URL assinada, que não bate com o prefixo público. avatar_path: z.string().max(512).nullable().optional(), }
  ```
- **DeleteSchema** (`supabase/functions/manage-users/index.ts`, z.object):
  ```ts
  { action: z.literal('delete'), user_id: uuidSchema, }
  ```
- **RevokeSessionsSchema** (`supabase/functions/manage-users/index.ts`, z.object):
  ```ts
  { action: z.literal('revoke_sessions'), user_id: uuidSchema, }
  ```
- **PromoteRoleSchema** (`supabase/functions/manage-users/index.ts`, z.object):
  ```ts
  { action: z.literal('promote_role'), user_id: uuidSchema, new_role: promotionRoleSchema, caller_password: z.string().min(1).max(128), reason: z.string().trim().min(10, 'Justificativa muito curta').max(500), }
  ```
- **PayloadSchema** (`supabase/functions/manage-users/index.ts`, z.discriminatedUnion):
  ```ts
  'action', [ CreateSchema, UpdateEmailSchema, UpdatePasswordSchema, UpdateProfileSchema, DeleteSchema, RevokeSessionsSchema, PromoteRoleSchema, ]
  ```
- **MaterialsRequestSchema** (`supabase/functions/materials-api/index.ts`, z.object):
  ```ts
  { action: z.enum(['groups', 'types', 'types_by_group', 'product_materials', 'products_by_materials', 'stats', 'search', 'complete']), groupId: z.string().max(255).optional(), materialId: z.string().uuid().optional(), productId: z.string().uuid().optional(), materialTypeIds: z.array(z.string().uuid()).max(200).optional(), materialTypeSlugs: z.array(z.string().max(100)).max(200).optional(), materialGroupSlugs: z.array(z.string().max(100)).max(50).optional(), limit: z.number().int().min(1).max(500).default(100), search: z.string().max(200).optional(), }
  ```
- **BodySchema** (`supabase/functions/mcp-keys-issue/index.ts`, z.object, encadeia superRefine):
  ```ts
  { name: z.string().trim().min(3).max(100), scopes: z .array(z.enum(KNOWN_SCOPES as unknown as [string, ...string[]])) .min(1) .max(KNOWN_SCOPES.length), expires_at: z .string() .datetime({ offset: true }) .nullable() .optional(), justification: z.string().trim().max(1000).optional().nullable(), confirmation_phrase: z.string().optional().nullable(), step_up_token: z.string().min(32).max(256).optional().nullable(), target_repo: z.string().trim().max(200).optional().nullable(), target_tool: z.string().trim().max(100).optional().nullable(), }
  ```
  - Regras cruzadas (refine): “Chaves com escopo ”
- **BodySchema** (`supabase/functions/mcp-keys-revoke/index.ts`, z.object):
  ```ts
  { key_id: z.string().uuid(), reason: z.string().trim().max(500).optional().nullable(), /** Token de step-up (senha + OTP) — obrigatório para revogar qualquer chave MCP. */ step_up_token: z.string().min(32).max(256).optional().nullable(), }
  ```
- **BodySchema** (`supabase/functions/mcp-keys-rotate/index.ts`, z.object):
  ```ts
  { source_key_id: z.string().uuid(), justification: z.string().trim().max(1000).optional().nullable(), confirmation_phrase: z.string().optional().nullable(), /** Token de step-up (senha + OTP) — obrigatório ao rotacionar chave FULL. */ step_up_token: z.string().min(32).max(256).optional().nullable(), }
  ```
- **BodySchema** (`supabase/functions/mcp-keys-update/index.ts`, z.object):
  ```ts
  { key_id: z.string().uuid(), name: z.string().trim().min(3).max(100).optional(), description: z.string().trim().max(1000).nullable().optional(), scopes: z .array(z.enum(KNOWN_SCOPES as unknown as [string, ...string[]])) .min(1) .max(KNOWN_SCOPES.length) .optional(), expires_at: z.string().datetime({ offset: true }).nullable().optional(), justification: z.string().trim().max(1000).optional().nullable(), confirmation_phrase: z.string().optional().nullable(), /** Token de step-up (senha + OTP) — obrigatório para escalar para FULL. */ step_up_token: z.string().min(32).max(256).optional().nullable(), }
  ```
- **MockupContextSchema** (`supabase/functions/mockup-assistant/index.ts`, z.object):
  ```ts
  { productName: z.string().trim().max(200).optional(), techniqueName: z.string().trim().max(200).optional(), dimensions: z.string().trim().max(200).optional(), hasLogo: z.boolean().optional(), }
  ```
- **MockupAssistantRequestSchema** (`supabase/functions/mockup-assistant/index.ts`, z.object):
  ```ts
  { message: z.string().trim().min(1, 'A mensagem não pode ser vazia').max(2000), history: z .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(2000) })) .max(20) .optional(), context: MockupContextSchema.optional(), }
  ```
- **InputSchema** (`supabase/functions/product-visual-search/index.ts`, z.object):
  ```ts
  { imageBase64: z.string().min(10, 'Image is required').max(10_000_000, 'Image too large'), searchTerms: z.array(z.string()).optional(), categoryFilter: z.string().optional(), }
  ```
- **Body** (`supabase/functions/quote-sync-promo-champions/index.ts`, z.object):
  ```ts
  { quote_id: z.string().uuid(), quote_number: z.string().optional().nullable(), status: z.string().optional().nullable(), client_id: z.string().optional().nullable(), client_name: z.string().optional().nullable(), total: z.number().optional().nullable(), updated_at: z.string().optional().nullable(), seller_email: z.string().optional().nullable(), }
  ```
- **Body** (`supabase/functions/quotes-lifecycle/index.ts`, z.discriminatedUnion):
  ```ts
  'op', [ z.object({ op: z.literal('convert_quote_to_order'), params: z.object({ p_quote_id: z.string().uuid(), p_seller_id: z.string().uuid(), p_organization_id: z.string().uuid().nullish(), }), }), ]
  ```
- **BodySchema** (`supabase/functions/rate-limit-check/index.ts`, z.object):
  ```ts
  { endpoint: z.enum(['login', 'api', 'ai', 'approval']).default('api'), }
  ```
- **QuerySchema** (`supabase/functions/rls-matrix-export/index.ts`, z.object):
  ```ts
  { format: z.enum(["csv", "pdf"]).default("csv") }
  ```
- **StepSchema** (`supabase/functions/run-workflow/index.ts`, z.object):
  ```ts
  { id: z.string(), name: z.string().default(''), type: z.enum(['agent', 'condition', 'output', 'tool']), description: z.string().optional().default(''), agentModel: z.string().optional().nullable(), prompt: z.string().optional().nullable(), config: z.record(z.unknown()).optional().default({}), }
  ```
- **RunRequestSchema** (`supabase/functions/run-workflow/index.ts`, z.object):
  ```ts
  { workflow_id: z.string().uuid(), input: z.string().max(4000).optional().default(''), }
  ```
- **folderSchema** (`supabase/functions/secure-upload/index.ts`, z.string, encadeia refine):
  ```ts
  
  ```
- **ProductForRankSchema** (`supabase/functions/semantic-search/index.ts`, z.object):
  ```ts
  { id: z.string().min(1), name: z.string().optional().default(''), description: z.string().optional().default(''), tags: z.array(z.string()).optional().default([]), category: z.string().optional().default(''), }
  ```
- **SearchSchema** (`supabase/functions/semantic-search/index.ts`, z.object):
  ```ts
  { query: z.string().trim().min(2, 'Query too short').max(500, 'Query too long'), products: z.array(ProductForRankSchema).max(500).optional(), limit: z.number().int().min(1).max(100).optional().default(20), }
  ```
- **NotificationSchema** (`supabase/functions/send-notification/index.ts`, z.object, encadeia refine):
  ```ts
  { user_id: z.string().uuid(), // title/message prontos OU template_code (+ variables) renderizado de notification_templates. title: z.string().min(1).max(500).optional(), message: z.string().min(1).max(5000).optional(), template_code: z.string().min(1).max(100).optional(), variables: z.record(z.union([z.string().max(1000), z.number(), z.boolean()])).optional(), type: z.string().max(50).optional().default('info'), category: z.string().max(50).optional().default('system'), action_url: z.string().max(2000).optional().nullable(), metadata: z.record(z.unknown()).optional().nullable(), // P08: chave determinística para deduplicação em retry idempotency_key: z.string().max(128).optional().nullable(), }
  ```
  - Regras cruzadas (refine): “Informe template_code ou title + message”
- **AccessBodySchema** (`supabase/functions/validate-access/index.ts`, z.object):
  ```ts
  { ip: z.string().max(45).optional(), userAgent: z.string().max(512).optional(), }
  ```
- **BodySchema** (`supabase/functions/verify-email/index.ts`, z.object):
  ```ts
  { // token_hash: gerado pelo Supabase no link de verificação de email // type: tipo de verificação ('email' | 'recovery' | 'invite' | 'magiclink') token_hash: z.string().min(1, "token_hash não fornecido"), type: z.enum(['email', 'recovery', 'invite', 'magiclink']).default('email'), }
  ```
- **ImageSchema** (`supabase/functions/visual-search/index.ts`, z.object):
  ```ts
  { imageBase64: z.string().min(10, 'Image is required').max(10_000_000, 'Image too large'), category: z.string().optional(), color: z.string().optional(), manualKeywords: z.string().optional(), }
  ```
- **TranscriptSchema** (`supabase/functions/voice-agent/index.ts`, z.object):
  ```ts
  { transcript: z.string().min(1, 'transcript cannot be empty').max(1000, 'transcript too long'), }
  ```
- **RequestSchema** (`supabase/functions/word-magic/index.ts`, z.object):
  ```ts
  { product_id: z.string().uuid('product_id deve ser um UUID válido'), force_regenerate: z.boolean().optional().default(false), }
  ```
- **uuidSchema** (`tests/contracts/webhook-schemas.ts`, z.string):
  ```ts
  
  ```
- **nonEmptyString** (`tests/contracts/webhook-schemas.ts`, z.string):
  ```ts
  
  ```
- **positiveInt** (`tests/contracts/webhook-schemas.ts`, z.number):
  ```ts
  
  ```
- **nonNegativeNumber** (`tests/contracts/webhook-schemas.ts`, z.number):
  ```ts
  
  ```
- **emailSchema** (`tests/contracts/webhook-schemas.ts`, z.string):
  ```ts
  
  ```
- **ValidationFieldErrorSchema** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { path: z.string().min(1), code: z.string().min(1), message: z.string().min(1), }
  ```
- **ValidationErrorBodySchema** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { code: z.string().min(1), message: z.string().min(1), fields: z.array(ValidationFieldErrorSchema), }
  ```
- **ProductPayloadV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { external_id: z.string().max(255).optional(), sku: z.string().min(1).max(100), name: z.string().min(1).max(500), description: z.string().max(5000).optional(), price: z.number().nonnegative(), min_quantity: z.number().int().positive().optional(), category_id: z.number().int().optional(), category_name: z.string().max(255).optional(), subcategory: z.string().max(255).optional(), supplier_id: z.string().max(255).optional(), supplier_name: z.string().max(255).optional(), stock: z.number().int().nonnegative().optional(), stock_status: z.string().max(50).optional(), is_kit: z.boolean().optional(), is_active: z.boolean().optional(), featured: z.boolean().optional(), new_arrival: z.boolean().optional(), on_sale: z.boolean().optional(), images: z.array(z.string().url().max(2000)).max(50).optional( …
  ```
- **ProductWebhookSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { action: z.enum(["sync", "upsert", "delete", "batch_upsert"]), products: z.array(ProductPayloadV1).max(500).optional(), product: ProductPayloadV1.optional(), external_ids: z.array(z.string().max(255)).max(500).optional(), }
  ```
- **ProductWebhookSchemaV2** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { version: z.literal("v2"), action: z.enum(["sync", "upsert", "delete", "batch_upsert"]), products: z.array(ProductPayloadV2).max(500).optional(), product: ProductPayloadV2.optional(), selectors: z .array( z.object({ type: z.enum(["external_id", "sku"]), value: z.string().min(1).max(255), }) ) .max(500) .optional(), }
  ```
- **WebhookDispatcherSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { event: z.string().min(1), payload: z.unknown().optional(), replay_delivery_id: z.string().uuid().optional(), test_mode: z.boolean().optional(), test_webhook_id: z.string().uuid().optional(), }
  ```
- **WebhookInboundQuerySchema** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { slug: z.string().min(1).max(120), }
  ```
- **CnpjLookupSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { cnpj: z .string() .min(11) .max(20) .regex(/^[\d./-]+$/, "CNPJ must contain only digits and . / -"), }
  ```
- **ExternalDbBridgeSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { operation: z.enum(["select", "insert", "update", "delete", "count", "rpc"]), table: z.string().min(1).max(120).optional(), rpc: z.string().min(1).max(120).optional(), filters: z.record(z.unknown()).optional(), data: z.record(z.unknown()).optional(), limit: z.number().int().min(1).max(1000).optional(), offset: z.number().int().nonnegative().optional(), order_by: z.string().max(120).optional(), ascending: z.boolean().optional(), }
  ```
- **SendNotificationSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { user_id: uuidSchema, title: nonEmptyString.max(200), body: nonEmptyString.max(2000), type: z.enum(["info", "success", "warning", "error", "system"]).optional(), link: z.string().url().max(2000).optional(), metadata: z.record(z.unknown()).optional(), }
  ```
- **SendTransactionalEmailSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object, encadeia refine):
  ```ts
  { to: z.union([emailSchema, z.array(emailSchema).min(1).max(100)]), subject: nonEmptyString.max(255), template: nonEmptyString.max(120).optional(), html: z.string().min(1).max(500_000).optional(), text: z.string().min(1).max(500_000).optional(), variables: z.record(z.unknown()).optional(), }
  ```
  - Regras cruzadas (refine): “One of template, html or text is required”
- **RateLimitCheckSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { key: nonEmptyString.max(200), limit: positiveInt, window_seconds: positiveInt, }
  ```
- **LogLoginAttemptSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { email: emailSchema, success: z.boolean(), ip: z.string().max(64).optional(), user_agent: z.string().max(500).optional(), reason: z.string().max(255).optional(), }
  ```
- **AiRecommendationsSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object, encadeia refine):
  ```ts
  { user_context: z.record(z.unknown()).optional(), query: z.string().trim().min(1).max(500).optional(), limit: z.number().int().min(1).max(50).optional(), }
  ```
  - Regras cruzadas (refine): “Provide query or user_context”
- **AnalyzeLogoColorsSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { imageBase64: z.string().min(10).max(10_000_000), }
  ```
- **BiCopilotSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { question: nonEmptyString.max(500), context: z.record(z.unknown()).optional(), history: z.array(z.object({ role: z.string(), content: z.string() })).max(50).optional(), }
  ```
- **CategoriesApiSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { action: z.enum(["tree", "all", "descendants", "products_by_categories"]), categoryIds: z.array(uuidSchema).max(200).optional(), includeDescendants: z.boolean().optional(), }
  ```
- **CommemorativeDatesSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { action: z.enum(["list", "get", "create", "update", "delete"]).default("list"), id: uuidSchema.optional(), data: z.record(z.unknown()).optional(), }
  ```
- **ComparisonAiAdvisorSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { products: z.array(z.object({ id: z.union([z.string(), z.number()]), name: nonEmptyString.max(300), price: nonNegativeNumber, })).min(2).max(6), }
  ```
- **ElevenLabsTtsSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { text: nonEmptyString.max(5000), voiceId: z.string().optional(), }
  ```
- **ExpertChatSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { message: nonEmptyString.max(4000), conversation_id: uuidSchema.optional(), context: z.record(z.unknown()).optional(), }
  ```
- **MockupAssistantContextSchema** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { productName: z.string().trim().max(200).optional(), techniqueName: z.string().trim().max(200).optional(), dimensions: z.string().trim().max(200).optional(), hasLogo: z.boolean().optional(), }
  ```
- **MockupAssistantSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { message: nonEmptyString.max(2000), history: z .array( z.object({ role: z.enum(["user", "assistant"]), content: nonEmptyString.max(2000), }), ) .max(20) .optional(), context: MockupAssistantContextSchema.optional(), }
  ```
- **GenerateAdImageSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { productImageUrl: z.string().url(), scenePrompt: nonEmptyString, logoBase64: z.string().optional(), logoUrl: z.string().url().optional(), productName: z.string().optional(), aspectRatio: z.string().optional(), }
  ```
- **GenerateAdPromptSchemaV1** (`tests/contracts/webhook-schemas.ts`, z.object):
  ```ts
  { productName: nonEmptyString.max(255), productColor: z.string().max(100).optional(), productCategory: z.string().max(100).optional(), numberOfPrompts: z.number().int().min(1).max(6).optional(), }
  ```
- **fieldIssueSchema** (`tests/edge-functions/live/_schemas.ts`, z.union):
  ```ts
  [ z.string(), z.object({ path: z.string(), message: z.string(), code: z.string().optional() }).passthrough(), ]
  ```
- **errorEnvelopeSchema** (`tests/edge-functions/live/_schemas.ts`, z.object):
  ```ts
  { code: z.string().optional(), error: z.string().optional(), message: z.string().optional(), // Lista canônica OU o formato `zod.flatten().fieldErrors` ({ campo: [mensagens] }), // emitido pelas mcp-keys-* (`{ error: "validation_failed", fields }`). fields: z.union([z.array(fieldIssueSchema), z.record(z.string(), z.array(z.string()))]).optional(), }
  ```
- **healthSchema** (`tests/edge-functions/live/_schemas.ts`, z.object, encadeia refine):
  ```ts
  { status: z.string().optional(), ok: z.boolean().optional(), healthy: z.boolean().optional(), }
  ```
  - Regras cruzadas (refine): “health sem status/ok/healthy”
- **catalogListSchema** (`tests/edge-functions/live/_schemas.ts`, z.union):
  ```ts
  [ z.array(z.unknown()), z.object({ data: z.array(z.unknown()) }).passthrough(), z.object({ items: z.array(z.unknown()) }).passthrough(), z.object({ results: z.array(z.unknown()) }).passthrough(), ]
  ```
- **materialsGroupsSchema** (`tests/edge-functions/live/_schemas.ts`, z.union):
  ```ts
  [ z .object({ data: z.object({ groups: z.array(z.unknown()), count: z.number() }).passthrough(), success: z.literal(true), }) .passthrough(), z.object({ data: z.array(z.unknown()), _unconfigured: z.literal(true) }).passthrough(), ]
  ```
- **auditReportSchema** (`tests/edge-functions/live/_schemas.ts`, z.object):
  ```ts
  {}
  ```

### F.2 react-hook-form (register/rules)

| Campo | Regras | Arquivo |
|---|---|---|
| `sku` | `onChange: () => { if (!skuManuallyEdited) onSkuManualEdit();` | `src/components/admin/products/sections/ProductInfoSection.tsx` |
| `product_type` | `onChange: (e: React.ChangeEvent<HTMLSelectElement>) => { setValue('is_kit', e.target.value === 'kit');` | `src/components/admin/products/sections/ProductPriceSection.tsx` |
| `price_freshness_threshold_days` | `valueAsNumber: true` | `src/components/admin/products/sections/ProductPriceSection.tsx` |

### F.3 Restrições em inputs HTML (required/min/max/pattern)

| Campo | Restrições | Arquivo |
|---|---|---|
| `days` | type=number, min=1, max=365 | `recovery/src-legacy/src/components/favorites/ShareListDialog.tsx` |
| `validity` | type=number, min=1, max=365 | `recovery/src-legacy/src/components/quotes/QuoteTemplateForm.tsx` |
| `discount_percent` | type=number, min=0, max=100, step=0.1 | `recovery/src-legacy/src/components/quotes/QuoteTemplateForm.tsx` |
| `discount_amount` | type=number, min=0, step=0.01 | `recovery/src-legacy/src/components/quotes/QuoteTemplateForm.tsx` |
| `login-email` | type=email | `recovery/src-legacy/src/pages/Auth.tsx` |
| `rules-default-discount` | type=number, min=0, max=100, step=0.5 | `src/components/admin/CommercialRulesCard.tsx` |
| `rules-min-order` | min, type=number, min=0, step=100, min | `src/components/admin/CommercialRulesCard.tsx` |
| `rules-validity-days` | type=number, min=MIN_VALIDITY_DAYS, max=MAX_VALIDITY_DAYS, step=1 | `src/components/admin/CommercialRulesCard.tsx` |
| `ids.min` | min, type=number, min=0, max=100, step=0.5, min | `src/components/admin/DiscountApprovalFilterBar.tsx` |
| `ids.max` | max, type=number, min=0, max=100, step=0.5, max | `src/components/admin/DiscountApprovalFilterBar.tsx` |
| `attr-def-name` | disabled=!!definition | `src/components/admin/attributes-manager/AttributeDefinitionDialog.tsx` |
| `attr-def-order` | type=number | `src/components/admin/attributes-manager/AttributeDefinitionDialog.tsx` |
| `atr-value-max` | max | `src/components/admin/auto-tag-rules/AutoTagRuleDialog.tsx` |
| `bf-key` | disabled=isEdit, min | `src/components/admin/badges-manager/BadgeFormDialog.tsx` |
| `bf-prio` | type=number | `src/components/admin/badges-manager/BadgeFormDialog.tsx` |
| `bf-sort` | type=number | `src/components/admin/badges-manager/BadgeFormDialog.tsx` |
| `feriados-ano` | type=number, min=FIRST_YEAR, max=LAST_YEAR | `src/components/admin/business-calendar/BusinessCalendarManager.tsx` |
| `feriado-data` | type=date | `src/components/admin/business-calendar/BusinessCalendarManager.tsx` |
| `feriado-nome` | max | `src/components/admin/business-calendar/BusinessCalendarManager.tsx` |
| `spm-supplier` | disabled=loadingSuppliers | `src/components/admin/cadastros/SupplierPropertyMappingsTab.tsx` |
| `spm-property` | disabled=properties.isLoading | `src/components/admin/cadastros/SupplierPropertyMappingsTab.tsx` |
| `spm-pattern` | pattern | `src/components/admin/cadastros/SupplierPropertyMappingsTab.tsx` |
| `id` | max | `src/components/admin/categories-manager/CategoryCopywritingForm.tsx` |
| `mod-ci` | type=number, step=0.01 | `src/components/admin/connections/AiModelsTab.tsx` |
| `mod-co` | type=number, step=0.01 | `src/components/admin/connections/AiModelsTab.tsx` |
| `mod-cimg` | type=number, step=0.001 | `src/components/admin/connections/AiModelsTab.tsx` |
| `mod-mit` | type=number, max | `src/components/admin/connections/AiModelsTab.tsx` |
| `mod-mot` | type=number, max | `src/components/admin/connections/AiModelsTab.tsx` |
| `prov-priority` | type=number | `src/components/admin/connections/AiProvidersTab.tsx` |
| `prov-timeout` | type=number | `src/components/admin/connections/AiProvidersTab.tsx` |
| `prov-retries` | type=number, max | `src/components/admin/connections/AiProvidersTab.tsx` |
| `bridge-products-min-price` | min, type=number, min=0, step=0.01, min | `src/components/admin/connections/BridgeProductsPreviewPanel.tsx` |
| `bridge-products-max-price` | max, type=number, min=0, step=0.01, max | `src/components/admin/connections/BridgeProductsPreviewPanel.tsx` |
| `bridge-products-min-stock` | min, type=number, min=0, step=1, min | `src/components/admin/connections/BridgeProductsPreviewPanel.tsx` |
| `mcp-key-expires` | type=datetime-local | `src/components/admin/connections/IssueMcpKeyForm.tsx` |
| `id` | disabled=disabled | `src/components/admin/freight-settings/FreightSettingsForm.tsx` |
| `preco-qtd` | type=number, min=1 | `src/components/admin/packaging/SupplierPricesDialog.tsx` |
| `fId` | min=0, step=0.1 | `src/components/admin/products/sections/ProductDimensionsSection.tsx` |
| `fId` | min=0, step=0.1 | `src/components/admin/products/sections/ProductDimensionsSection.tsx` |
| `ipi_rate` | min=0, step=0.01 | `src/components/admin/products/sections/ProductFiscalSection.tsx` |
| `description` | min | `src/components/admin/products/sections/ProductInfoSection.tsx` |
| `lead_time_days` | min=0 | `src/components/admin/products/sections/ProductInfoSection.tsx` |
| `box_height_mm` | min=0, step=0.1 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_width_mm` | min=0, step=0.1 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_length_mm` | min=0, step=0.1 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_internal_height_cm` | min=0, step=0.1 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_internal_width_cm` | min=0, step=0.1 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_internal_length_cm` | min=0, step=0.1 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_weight_kg` | min=0, step=0.01 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_volume_cm3` | min=0 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_quantity` | min=0 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `box_inner_quantity` | min=0 | `src/components/admin/products/sections/ProductPackagingSection.tsx` |
| `suggested_price` | readOnly | `src/components/admin/products/sections/ProductPriceSection.tsx` |
| `stock_quantity` | min=0 | `src/components/admin/products/sections/ProductPriceSection.tsx` |
| `min_quantity` | min, min, min=1 | `src/components/admin/products/sections/ProductPriceSection.tsx` |
| `min_order_quantity` | min, min, min=0 | `src/components/admin/products/sections/ProductPriceSection.tsx` |
| `ramo-nome` | max | `src/components/admin/ramos-atividade/RamoFormDialog.tsx` |
| `ramo-slug` | max | `src/components/admin/ramos-atividade/RamoFormDialog.tsx` |
| `ramo-ordem` | type=number, min=0 | `src/components/admin/ramos-atividade/RamoFormDialog.tsx` |
| `segmento-nome` | max | `src/components/admin/ramos-atividade/SegmentoFormDialog.tsx` |
| `segmento-slug` | max | `src/components/admin/ramos-atividade/SegmentoFormDialog.tsx` |
| `segmento-icone` | max | `src/components/admin/ramos-atividade/SegmentoFormDialog.tsx` |
| `segmento-ordem` | type=number, min=0 | `src/components/admin/ramos-atividade/SegmentoFormDialog.tsx` |
| `block-hours` | type=number, min=1, max=720 | `src/components/admin/security/BlockIpButton.tsx` |
| `dev-test-upload` | disabled=isUploading | `src/components/admin/security/SecureUploadManager.tsx` |
| `upd-mcp-expires` | type=datetime-local | `src/components/admin/security/keys/UpdateMcpKeyDialog.tsx` |
| `diag-token` | type=password, step | `src/components/admin/security/keys/diagnostics/FullOpDiagnosticsPanel.tsx` |
| `id` | max, max | `src/components/admin/shipping-boxes/ShippingBoxFormDialog.tsx` |
| `sup-latitude` | type=number, step=any | `src/components/admin/suppliers-manager/SupplierAddressTab.tsx` |
| `sup-longitude` | type=number, step=any | `src/components/admin/suppliers-manager/SupplierAddressTab.tsx` |
| `sup-markup` | type=number | `src/components/admin/suppliers-manager/SupplierFormDialog.tsx` |
| `sup-min-order` | min, type=number, min | `src/components/admin/suppliers-manager/SupplierFormDialog.tsx` |
| `sup-prazo` | type=number | `src/components/admin/suppliers-manager/SupplierFormDialog.tsx` |
| `sup-priority` | type=number | `src/components/admin/suppliers-manager/SupplierFormDialog.tsx` |
| `id` | type=number, min=min | `src/components/admin/telemetry/BridgeAlertsCard.tsx` |
| `pfa-threshold-503` | type=number, min=0, max=100, step=0.5 | `src/components/admin/telemetry/PlatformFailureAlertBanner.tsx` |
| `pfa-threshold-coldstart` | type=number, min=0, max=100, step=0.5 | `src/components/admin/telemetry/PlatformFailureAlertBanner.tsx` |
| `pfa-min-samples` | min, type=number, min=1, step=1, min | `src/components/admin/telemetry/PlatformFailureAlertBanner.tsx` |
| `recurring-errors-min` | min, type=number, min=1 | `src/components/admin/telemetry/RecurringErrorsCard.tsx` |
| `create-email` | type=email | `src/components/admin/users/CreateUserDialog.tsx` |
| `avatar-upload` | accept=image/*, disabled=isUploading | `src/components/admin/users/EditUserDialog.tsx` |
| `edit-email` | type=email | `src/components/admin/users/EditUserDialog.tsx` |
| `password` | type=password | `src/components/admin/users/PromotionDialog.tsx` |
| `forgot-email` | type=email | `src/components/auth/ForgotPasswordForm.tsx` |
| `su-pwd` | type=password | `src/components/auth/StepUpAuthDialog.tsx` |
| `su-otp` | pattern=[0-9]{6, max | `src/components/auth/StepUpAuthDialog.tsx` |
| `crm-deal-email` | type=email | `src/components/crm/CrmDealCreateDialog.tsx` |
| `freight-quote-ready` | type=date | `src/components/freight-plan/FreightQuotePanel.tsx` |
| `freight-quote-requested` | type=date | `src/components/freight-plan/FreightQuotePanel.tsx` |
| `estimated-delivery-days` | type=number, min=0 | `src/components/freight-plan/ProductionLeadTimeCard.tsx` |
| `po-qty` | type=number, min=1 | `src/components/inventory/PurchaseOrderModal.tsx` |
| `stock-view-name` | max | `src/components/inventory/StockSavedViewsMenu.tsx` |
| `stock-view-description` | max | `src/components/inventory/StockSavedViewsMenu.tsx` |
| `markup` | type=number, min=0, max=500, step=5 | `src/components/kit-builder/KitMarginSimulator.tsx` |
| `kit-qty` | type=number, min=1 | `src/components/kit-builder/kit-summary/KitIdentificationCard.tsx` |
| `qtyInputId` | type=number, min=minQuantity | `src/components/products/QuickAddToQuote.tsx` |
| `custom-qty` | type=number, min=minQuantity | `src/components/products/inline-price/QuantityCalculator.tsx` |
| `custom-qty-col` | type=number, min=minQuantity | `src/components/products/inline-price/QuantityCalculator.tsx` |
| `quote-client-email` | type=email | `src/components/quotes/ClientPicker.tsx` |
| `validity` | type=number, min=1, max=maxValidityDays | `src/components/quotes/QuoteTemplateForm.tsx` |
| `discount_percent` | type=number, min=0, max=100, step=0.1 | `src/components/quotes/QuoteTemplateForm.tsx` |
| `discount_amount` | type=number, min=0, step=0.01 | `src/components/quotes/QuoteTemplateForm.tsx` |
| `visual-search-input` | accept=image/jpeg,image/png,image/webp,image/gif, disabled=isLoading | `src/components/search/VisualSearchButton.tsx` |
| `automation-supplier` | disabled=loadingSuppliers | `src/components/system/AutomationStatsCard.tsx` |
| `fieldId` | required=required | `src/components/ui/LabeledField.tsx` |
| `fieldId` | required=required | `src/components/ui/LabeledField.tsx` |
| `resolvedId` | disabled, disabled | `src/components/ui/input.tsx` |
| `resolvedId` | min, disabled, disabled | `src/components/ui/textarea.tsx` |
| `crm-link-email` | type=email, disabled=!!correctTarget | `src/pages/admin/AdminCrmSellerLinksPage.tsx` |
| `curation-score` | type=number, min=0, max=100 | `src/pages/admin/AdminDatasComemorativasPage.tsx` |
| `exp` | type=datetime-local | `src/pages/admin/AdminSegurancaAcessoPage.tsx` |
| `best-seller-threshold` | type=number, min=1, step=1, disabled=!draft.bestSeller.enabled, min | `src/pages/admin/IntelligenceBadgeSettingsPage.tsx` |
| `tpl-price` | type=number, step=0.01 | `src/pages/admin/KitTemplatesAdminPage.tsx` |
| `test-file` | disabled=uploading | `src/pages/admin/StorageTestPage.tsx` |
| `login-email` | type=email | `src/pages/auth/Auth.tsx` |
| `simulator-kit-quantity` | type=number, min=1 | `src/pages/freight/FreightSimulatorPage.tsx` |
| `user-template-name` | max | `src/pages/magazine/components/SaveAsTemplateDialog.tsx` |
| `magazine-intro-text` | max | `src/pages/magazine/components/steps/ContentStep.tsx` |
| `magazine-closing-text` | max | `src/pages/magazine/components/steps/ContentStep.tsx` |
| `magic-logo-upload` | accept=image/*, disabled=m.logoUploading | `src/pages/magic-up/MagicUpLogoCard.tsx` |
| `visual-search-input` | accept=image/jpeg,image/png,image/webp,image/gif | `src/pages/tools/VisualSearchPage.tsx` |

## G. Fórmulas e derivações (como valores são calculados)

### G.1 Colunas calculadas no banco

| Tabela | Coluna | Expressão |
|---|---|---|
| `markup_configurations` | `priority` | `CASE WHEN ("variant_id" IS NOT NULL) THEN 1 WHEN ("product_id" IS NOT NULL) THEN 2 WHEN ("category_id" IS NOT NULL) THEN 3 WHEN ("supplier_id" IS NOT NULL) THEN 4 WHEN ("organization_id" IS NOT NULL) THEN 5 ELSE 6 END` |
| `shipping_boxes` | `inner_height_cm` | `outer_height_cm - (wall_thickness_mm * 2) / 10.0` |
| `shipping_boxes` | `inner_width_cm` | `outer_width_cm - (wall_thickness_mm * 2) / 10.0` |
| `shipping_boxes` | `inner_length_cm` | `outer_length_cm - (wall_thickness_mm * 2) / 10.0` |
| `sm_category_pages` | `site_url` | `CASE WHEN category_id IS NOT NULL THEN 'https://www.somarcas.com.br/' \|\| category_id::text \|\| '/categorias/' \|\| slug ELSE NULL END` |
| `supplier_products_raw` | `images_processed` | `images_status = 'processed'::supplier_raw_status` |
| `webhook_deliveries` | `idempotency_key` | `webhook_id::text \|\| ':' \|\| payload_hash` |
| `categories` | `active` | `is_active` |
| `supplier_replenishment_events` | `delay_days` | `CASE WHEN actual_date IS NULL THEN NULL ELSE actual_date - promised_date END` |
| `supplier_replenishment_events` | `fulfillment_ratio` | `CASE WHEN actual_quantity IS NULL OR promised_quantity = 0 THEN NULL ELSE LEAST(1.0, actual_quantity::numeric / promised_quantity::numeric) END` |
| `tabela_preco_gravacao_oficial` | `codigo` | `codigo_tabela` |
| `tabela_preco_gravacao_oficial` | `nome_grupo` | `grupo_tecnica` |
| `sourced_item_costs` | `unit_cost` | `round(entered_cost / pieces_per_unit, 4)` |

### G.2 Views (consultas derivadas)

| View | SELECT |
|---|---|
| `analytics.mv_media_health` | `SELECT "s"."code" AS "source_supplier", "count"(DISTINCT "p"."id") AS "total_produtos", "count"(DISTINCT CASE WHEN ("pi_main"."id" IS NOT NULL) THEN "p"."id" ELSE NULL::"uuid" END) AS "com_img_principal", "count"(DISTINCT CASE WHEN ("pi_any"."id" IS NOT NULL) THEN "p"."id" ELSE NULL::"uuid" END) AS …` |
| `analytics.mv_product_cards` | `SELECT "p"."id", "p"."name", "p"."slug", "p"."sku", "p"."short_description", "p"."sale_price", "p"."is_active", "p"."is_new", "p"."is_featured", "p"."is_stockout", "p"."category_id", "p"."main_category_id", "p"."colors", "p"."product_type", "p"."supplier_id", "p"."primary_image_url", "pi"."url_cdn" …` |
| `analytics.mv_product_compositions` | `SELECT "p"."id" AS "product_id", "p"."organization_id", "p"."name" AS "product_name", "count"(DISTINCT "pm"."material_id") AS "total_materials", "sum"("pm"."percentage") AS "total_percentage", "array_agg"("json_build_object"('material_id', "mt"."id", 'material_name', "mt"."name", 'group_name', "mg". …` |
| `analytics.mv_product_intelligence` | `WITH product_metrics AS ( SELECT sv.product_id, SUM(sv.total_depleted_30d) AS total_depleted_30d, SUM(sv.total_depleted_90d) AS total_depleted_90d, SUM(sv.current_stock) AS total_current_stock, AVG(sv.avg_daily_depletion_7d) AS avg_depletion_7d, AVG(sv.avg_daily_depletion_30d) AS avg_depletion_30d, …` |
| `cf_recon.v_cf_orphans` | `SELECT ci.image_id, ci.uploaded_at, ci.filename FROM cf_recon.cf_image ci LEFT JOIN public.product_images pi ON (pi.cloudflare_image_id)::text = ci.image_id WHERE pi.id IS NULL AND ci.crawl_run_id IS NOT NULL` |
| `cf_recon.v_divergence` | `SELECT pi.id AS db_id, pi.cloudflare_image_id, pi.cf_sync_status, pi.cf_id_scheme, pi.source_supplier, pi.is_active, pi.deleted_at IS NOT NULL AS is_deleted, ci.image_id IS NOT NULL AS exists_in_cf, CASE WHEN ci.image_id IS NOT NULL AND ci.crawl_run_id IS NOT NULL AND pi.cf_sync_status = 'verified' …` |
| `cf_recon.v_verification_queue` | `select pi.id, pi.cloudflare_image_id, pi.cf_sync_status, pi.cf_id_scheme, pi.source_supplier, pi.cf_check_attempts, pi.is_active, pi.created_at from public.product_images pi where pi.cf_sync_status <> 'verified' and pi.deleted_at is null and coalesce(pi.cf_id_scheme,'') <> 'hash_legacy'` |
| `cf_recon.v_health_dashboard` | `SELECT (SELECT COUNT(*) FROM public.product_images) AS db_total, (SELECT COUNT(*) FROM public.product_images WHERE is_active) AS db_active, (SELECT COUNT(*) FROM public.product_images WHERE cf_sync_status = 'verified') AS verified, (SELECT COUNT(*) FROM public.product_images WHERE cf_sync_status = ' …` |
| `cf_recon.v_inactive_alive` | `select pi.id, pi.product_id, pi.cloudflare_image_id, pi.cf_sync_status, pi.source_supplier, pi.cf_id_scheme, pi.updated_at from public.product_images pi where pi.is_active is false and pi.deleted_at is null` |
| `cf_recon.v_inactive_alive_cf_cost` | `select ia.id, ia.product_id, ia.cloudflare_image_id, ia.cf_sync_status, ia.source_supplier from cf_recon.v_inactive_alive ia join cf_recon.cf_image ci on ci.image_id = ia.cloudflare_image_id` |
| `cf_recon.v_products_without_active_image` | `select p.id as product_id, p.name, p.is_active as product_active, (select count(*) from public.product_images pi where pi.product_id=p.id) as total_images, (select count(*) from public.product_images pi where pi.product_id=p.id and pi.cf_sync_status='missing') as broken_images from public.products p …` |
| `classification_audit.v_gaps_acionaveis` | `SELECT "s"."product_id", "p"."name" AS "produto", "p"."sku", "s"."category_id", "c"."full_path_readable" AS "categoria_sugerida", "c"."level" AS "nivel", "s"."matches", "s"."tokens_matched", "s"."score", CASE WHEN ("s"."matches" >= 4) THEN '🟢 altissima'::"text" WHEN ("s"."matches" = 3) THEN '🟢 alta' …` |
| `classification_audit.v_kits_para_revisao` | `SELECT "p"."sku", "p"."name" AS "produto", "c"."full_path_readable" AS "categoria_sugerida", "s"."matches", "s"."tokens_matched", "s"."score", ( SELECT "string_agg"("c2"."name", ' · '::"text" ORDER BY "c2"."level") AS "string_agg" FROM ("public"."product_category_assignments" "pca2" JOIN "public"."c …` |
| `prod_audit.v_category_suggestions_review` | `SELECT "id", "rule_name" AS "regra", "confidence" AS "confianca", "product_sku" AS "sku", "product_name" AS "produto", "suggested_category_path" AS "sugestao", "array_to_string"("current_categories", ' ∥ '::"text") AS "categorias_atuais", "reason" AS "motivo", "reviewed" AS "revisado", "accepted" AS …` |
| `ai_insights_cache` | `SELECT id, user_id, function_name, cache_key, payload, model, tokens_input, tokens_output, duration_ms, created_at, expires_at FROM public.dashboard_insights_cache` |
| `bi_quotes_summary` | `SELECT "q"."seller_id", "p"."full_name" AS "seller_name", "q"."organization_id", ("date_trunc"('month'::"text", "q"."created_at"))::"date" AS "month", "q"."status", "count"(*) AS "quote_count", "round"("sum"("q"."total"), 2) AS "total_revenue", "round"("avg"("q"."total"), 2) AS "avg_ticket", "round" …` |
| `categories_tree_visual` | `SELECT "id", "bitrix_id", "name", "level", "parent_id", "tree_structure", "sort_path" FROM "analytics"."categories_tree_visual"` |
| `category_icons` | `SELECT id, name AS category_name, icon, NULL::text AS description, is_active FROM categories c WHERE icon IS NOT NULL` |
| `evento_fila_motivos` | `select 'sem_destino'::text as motivo, null::text as destino, count(*)::bigint as quantidade, min(f.criado_em) as mais_antiga from public.evento_publicacao_falha f where f.motivo = 'sem_destino' and f.republicado_em is null group by 1 union all select 'entrega_morta', e.destino, count(*), min(e.proxi …` |
| `evento_fila_saude` | `select d.nome as destino, d.ativo, count(*) filter (where e.status = 'pendente') as pendentes, count(*) filter (where e.status in ('erro', 'enviando') and e.ultimo_erro is not null) as com_erro, count(*) filter (where e.status = 'morto') as mortos, (select count(*) from public.evento_publicacao_falh …` |
| `evento_rota_entrada` | `select i.origem, max(i.recebido_em) as ultimo_teste_recebido_em, count(*)::bigint as testes_recebidos from public.evento_inbox i where i.tipo = 'kit.rota.teste' group by i.origem` |
| `evento_rota_saude` | `select d.nome as destino, d.ativo, case when not d.ativo then 'desligado' when t.status is null then 'sem_teste' when t.status = 'entregue' then 'ok' when t.status in ('pendente', 'enviando') and t.ultimo_erro is null then 'aguardando' else 'falhando' end as situacao, t.pedido_em as ultimo_teste_em, …` |
| `materials_complete` | `SELECT "mt"."id" AS "material_id", "mt"."organization_id", "mt"."name" AS "material_name", "mt"."slug" AS "material_slug", "mt"."description", "mg"."id" AS "group_id", "mg"."name" AS "group_name", "mg"."slug" AS "group_slug", "mt"."is_active", "count"(DISTINCT "pm"."product_id") AS "products_count", …` |
| `mv_ema_kpi_by_level` | `SELECT "nivel_alerta", "prioridade", "count"(DISTINCT "variant_id") AS "total_variantes", "count"(*) AS "total_vss", "round"("avg"("cobertura_dias"), 1) AS "avg_cobertura", "round"("min"("cobertura_dias"), 1) AS "min_cobertura", "round"("max"("score_composto"), 2) AS "max_score", "round"("avg"("scor …` |
| `mv_material_group_stats` | `SELECT "group_id", "organization_id", "group_name", "group_slug", "total_materials", "active_materials", "products_using" FROM "analytics"."mv_material_group_stats"` |
| `mv_media_health` | `SELECT "source_supplier", "total_produtos", "com_img_principal", "com_qualquer_img", "pct_cobertura_principal", "pct_cobertura_qualquer", "total_imagens", "imagens_vinculadas", "imagens_com_seo" FROM "analytics"."mv_media_health"` |
| `mv_product_cards` | `SELECT "id", "name", "slug", "sku", "short_description", "sale_price", "is_active", "is_new", "is_featured", "is_stockout", "category_id", "main_category_id", "colors", "product_type", "supplier_id", "primary_image_url", "primary_image_cdn", "variant_count", "total_stock", "earliest_restock_date", " …` |
| `mv_product_compositions` | `SELECT "product_id", "organization_id", "product_name", "total_materials", "total_percentage", "materials_detail" FROM "analytics"."mv_product_compositions"` |
| `mv_product_images_audit` | `SELECT pi.id, pi.product_id, pi.cloudflare_image_id, pi.source_supplier, pi.organization_id, pi.created_at, pi.updated_at, it.code AS image_type_code, it.category AS image_type_category, it.subcategory AS image_type_subcategory, it.is_color_specific, it.show_in_gallery, it.show_in_simulator, it.is_p …` |
| `mv_product_intelligence` | `SELECT product_id, total_depleted_30d, total_depleted_90d, total_current_stock, avg_depletion_7d, avg_depletion_30d, min_days_to_stockout, max_velocity_trend, total_restocked_30d, supplier_count, avg_current_price, abc_classification, turnover_score, is_hot_product, is_stagnant, is_negotiation_oppor …` |
| `mv_stock_velocity` | `SELECT * FROM analytics.mv_stock_velocity` |
| `products_with_materials` | `SELECT "p"."id" AS "product_id", "p"."organization_id", "p"."name" AS "product_name", "mt"."id" AS "material_id", "mt"."name" AS "material_name", "mg"."name" AS "material_group", "pm"."part", "pm"."percentage", "pm"."sort_order", "p"."created_at", "pm"."created_at" AS "material_added_at" FROM ((("pu …` |
| `v_catalog_stats` | `SELECT COUNT(pv.id)::bigint AS total_variants, COUNT(DISTINCT p.supplier_id)::bigint AS total_suppliers FROM public.product_variants pv JOIN public.products p ON p.id = pv.product_id WHERE (p.is_deleted IS NOT TRUE) AND (p.is_active = TRUE) AND (pv.is_active IS NOT FALSE)` |
| `v_category_keywords` | `WITH "tokens" AS ( SELECT "c"."id" AS "category_id", "c"."full_path_readable", "c"."level", "c"."name" AS "category_name", "unnest"("regexp_split_to_array"("lower"("extensions"."unaccent"("c"."name")), '[\s\\|>/,\.\-]+'::"text")) AS "token" FROM "public"."categories" "c" WHERE "c"."is_active" ) SELEC …` |
| `v_cf_drift_dashboard` | `WITH stats AS ( SELECT (SELECT COUNT(*) FROM cf_recon.cf_image) AS recon_total, (SELECT COUNT(*) FROM public.product_images WHERE deleted_at IS NULL) AS pi_active_total, (SELECT COUNT(*) FROM public.product_images WHERE deleted_at IS NULL AND cf_sync_status='verified') AS pi_verified, (SELECT COUNT( …` |
| `v_cf_image_remediation` | `SELECT p.id AS product_id, p.primary_image_url, (SELECT count(*) FROM public.product_images pi WHERE pi.product_id=p.id AND pi.is_active) AS active_imgs, (SELECT count(*) FROM public.product_images pi WHERE pi.product_id=p.id AND pi.is_active AND pi.cf_sync_status='verified') AS verified_active_imgs …` |
| `v_cf_recon_progress` | `SELECT cf_sync_status, count(*) AS n, round(100.0*count(*)/NULLIF(sum(count(*)) OVER (),0),2) AS pct FROM public.product_images GROUP BY cf_sync_status` |
| `v_color_coverage_monitor` | `WITH "imagens" AS ( SELECT "pi"."supplier_code", "pi"."image_type", "count"(*) AS "total", "count"("pi"."color_id") AS "com_color_id" FROM "public"."product_images" "pi" WHERE ("pi"."is_active" = true) GROUP BY "pi"."supplier_code", "pi"."image_type" ), "variantes" AS ( SELECT "pi_sup"."supplier_cod …` |
| `v_color_nuances_public` | `SELECT cn.id, cn.name, cn.slug, cn.description, cn.sort_order FROM public.color_nuances cn WHERE cn.is_active = true` |
| `v_commemorative_dates_calendar` | `SELECT id, name, slug, date_day, date_month, is_fixed_date, variable_date_rule, category, target_audience, icon_name, color_hex, campaign_start_days, is_featured, CASE WHEN is_fixed_date AND date_day IS NOT NULL THEN (lpad(date_day::text, 2, '0'::text) \|\| '/'::text) \|\| lpad(date_month::text, 2, '0': …` |
| `v_commemorative_dates_with_colors` | `SELECT "id", "name", "slug", "date_day", "date_month", "is_fixed_date", "category", "icon_name", "color_hex" AS "date_color", "campaign_start_days", "is_featured", "is_active", COALESCE(( SELECT "json_agg"("json_build_object"('color_group_id', "cg"."id", 'color_name', "cg"."name", 'color_hex', "cg". …` |
| `v_compras_catalogo` | `SELECT p.id AS pim_product_id, v.id AS pim_variant_id, p.sku, p.sku_promo, p.name, p.supplier_id, s.code AS supplier_code, s.name AS supplier_name, COALESCE(v.supplier_sku, p.supplier_reference) AS supplier_reference, p.supplier_external_id, p.cost_price, p.sale_price, p.suggested_price, p.ipi_rate, …` |
| `v_compras_precos_faixa` | `select pcp.product_id as pim_product_id, null::uuid as pim_variant_id, band.qty_min, lead(band.qty_min) over ( partition by pcp.id order by band.ord ) - 1 as qty_max, band.unit_cost, null::numeric as unit_price, 'spot_customization'::text as source, pcp.service_code, pcp.table_code, pcp.component, p …` |
| `vw_variant_sale_prices` | `SELECT "pv"."id" AS "variant_id", "pv"."product_id", "pv"."sku", "pv"."color_name", "vss"."cost_price_1", "vss"."cost_price_2", "vss"."cost_price_3", "vss"."cost_price_4", "vss"."cost_price_5", "vss"."min_qty_1", "vss"."min_qty_2", "vss"."min_qty_3", "vss"."min_qty_4", "vss"."min_qty_5", COALESCE("m …` |
| `v_compras_precos_variante` | `select product_id as pim_product_id, variant_id as pim_variant_id, 1 as tier, min_qty_1 as qty_min, (min_qty_2 - 1) as qty_max, cost_price_1 as unit_cost, sale_price_1 as unit_price, 'vw_variant_sale_prices' as source from public.vw_variant_sale_prices where min_qty_1 is not null union all select pr …` |
| `v_connection_health` | `SELECT captured_at, total_conns, active_conns, idle_in_tx_conns, max_conns, usage_pct, CASE WHEN usage_pct >= 90 THEN '🔴 CRÍTICO' WHEN usage_pct >= 75 THEN '🟠 ALERTA' WHEN usage_pct >= 50 THEN '🟡 ATENÇÃO' ELSE '🟢 NORMAL' END AS status, top_users FROM public.db_connection_snapshots ORDER BY captured_ …` |
| `v_crm_callback_health` | `SELECT "date_trunc"('hour'::"text", "occurred_at") AS "bucket", "event_type", "result", "count"(*) AS "total", "count"(*) FILTER (WHERE ("error_message" IS NOT NULL)) AS "with_error", "percentile_disc"((0.95)::double precision) WITHIN GROUP (ORDER BY (EXTRACT(epoch FROM ("received_at" - "occurred_at …` |
| `v_db_health_audit` | `SELECT 'B02_quote_markup_nao_persistido'::text AS check_id, count(*) AS total_issues, 'negotiation_markup_percent=0 mas total > subtotal sem frete/imposto/desconto'::text AS descricao, 'HIGH'::text AS severidade FROM quotes WHERE quotes.negotiation_markup_percent = 0::numeric AND quotes.total > quot …` |
| `v_db_health_check` | `SELECT "pg_size_pretty"("pg_database_size"("current_database"())) AS "db_size", ( SELECT "count"(*) AS "count" FROM ("pg_stat_user_indexes" "s" JOIN "pg_index" "i" ON (("s"."indexrelid" = "i"."indexrelid"))) WHERE (("s"."schemaname" = 'public'::"name") AND ("s"."idx_scan" = 0) AND (NOT "i"."indispri …` |
| `v_dimensions_source_divergence` | `SELECT p.id, p.sku, p.supplier_id, s.name AS supplier_name, p.dimensions_source, p.length_cm AS scalar_length_cm, p.width_cm AS scalar_width_cm, p.height_cm AS scalar_height_cm, p.weight_g, NULL::numeric AS jsonb_length_cm, NULL::numeric AS jsonb_width_cm, NULL::numeric AS jsonb_height_cm, NULL::num …` |
| `v_enrichment_stats` | `SELECT "count"(*) AS "total_contacts", "count"("work_email") AS "total_emails_found", "count"("phone_mobile") AS "total_phones_found", "count"( CASE WHEN ("enrichment_status" = 'complete'::"text") THEN 1 ELSE NULL::integer END) AS "complete_enrichments", "count"( CASE WHEN ("enrichment_status" = 'pa …` |
| `v_gravacao_cobertura` | `SELECT t.grupo_tecnica, t.codigo_tabela, t.nome AS tecnica_nome, t.ativo AS tecnica_ativa, COUNT(DISTINCT pat.product_id) AS produtos_configurados, COUNT(DISTINCT pat.id) AS total_areas_configuradas, MIN(pat.max_width) AS min_largura_cm, MAX(pat.max_width) AS max_largura_cm, ROUND(AVG(COALESCE(pat.m …` |
| `v_image_quality_stats` | `WITH "stats" AS ( SELECT COALESCE("pi"."supplier_code", 'SEM_FORNECEDOR'::character varying) AS "supplier", "count"(*) AS "total", "count"(*) FILTER (WHERE (("pi"."width_px" >= 1200) AND ("pi"."height_px" >= 1200))) AS "otimas", "count"(*) FILTER (WHERE (("pi"."width_px" >= 800) AND ("pi"."height_px …` |
| `v_integration_credentials_metadata` | `SELECT ic.id, ic.secret_name, ic.provider, ic.credential_type, ic.description, ic.length, ic.masked_suffix, ic.is_active, ic.expires_at, ic.created_at, ic.updated_at FROM public.integration_credentials ic WHERE public.is_admin_or_above()` |
| `v_kill_switch_hits_summary` | `SELECT switch_name, source, operation, target, count(*) AS hits, count(*) FILTER (WHERE occurred_at > now() - interval '1 hour') AS hits_1h, count(*) FILTER (WHERE occurred_at > now() - interval '24 hours') AS hits_24h, count(*) FILTER (WHERE occurred_at > now() - interval '7 days') AS hits_7d, max( …` |
| `v_kit_component_completeness` | `SELECT s.*, CASE WHEN s.completude_pct = 100 THEN 'complete' WHEN s.completude_pct >= 50 THEN 'partial' ELSE 'minimal' END AS true_status FROM ( SELECT f.component_id, f.kit_product_id, f.component_name, f.component_type_code, f.is_packaging, f.has_type, f.has_weight, f.has_dims, f.has_color, f.has_ …` |
| `v_kit_completeness_by_supplier` | `SELECT sup.name AS supplier_name, sup.code AS supplier_code, count(*) AS total_components, count(*) FILTER (WHERE c.true_status='complete') AS truly_complete, round(100.0*count(*) FILTER (WHERE c.true_status='complete')/count(*),1) AS pct_truly_complete, round(avg(c.completude_pct),1) AS avg_complet …` |
| `v_kit_component_complete` | `SELECT "pkc"."id", "pkc"."kit_product_id", "p"."sku" AS "kit_sku", "p"."name" AS "kit_name", "s"."name" AS "supplier_name", "s"."code" AS "supplier_code", "pkc"."component_name", "pkc"."component_type_code", "pkc"."display_order", "pkc"."quantity", "pkc"."is_optional", "pkc"."is_replaceable", "pkc". …` |
| `v_kit_component_identity_health` | `SELECT s.name AS supplier, count(*) AS variant_component_rows, count(DISTINCT k.kit_product_id) AS kits, count(DISTINCT k.component_id) AS components, count(*) FILTER (WHERE k.component_sku IS NOT NULL) AS with_qualified_code, count(*) FILTER (WHERE k.item_color_id IS NOT NULL) AS with_canonical_col …` |
| `v_kit_component_media_public` | `SELECT pkc.id AS kit_component_id, pkc.kit_product_id, pkc.component_product_id, pkc.component_code, pkc.component_name, pkc.primary_image_url, pkc.images, pkc.display_order FROM public.product_kit_components pkc JOIN public.products p ON p.id = pkc.kit_product_id AND p.is_active = true AND p.is_del …` |
| `v_kit_component_print_areas_public` | `SELECT kpa.id, kpa.kit_component_id, kpa.location_code, kpa.location_name, kpa.location_order, kpa.max_width, kpa.max_height, kpa.shape, kpa.is_curved, kpa.technique_order FROM public.kit_component_print_areas kpa JOIN public.product_kit_components pkc ON pkc.id = kpa.kit_component_id JOIN public.pr …` |
| `v_kit_component_skus` | `SELECT c.id AS component_id, c.kit_product_id, v.id AS variant_id, p.sku AS parent_sku, v.sku AS variant_sku, v.color_code AS variant_color_code, v.color_name AS variant_color_name, c.slot_code, c.component_name, c.component_type_code, c.is_packaging, c.color_id AS item_color_id, c.component_code AS …` |
| `v_kit_enrichment_dashboard` | `SELECT "s"."name" AS "supplier_name", "s"."code" AS "supplier_code", "count"(*) AS "total_components", "count"(*) FILTER (WHERE (("pkc"."enrichment_status")::"text" = 'complete'::"text")) AS "complete", "count"(*) FILTER (WHERE (("pkc"."enrichment_status")::"text" = 'partial'::"text")) AS "partial", …` |
| `v_xbz_ficha_parse_queue` | `WITH ficha AS ( SELECT spr.product_id, max(spr.site_data->>'ficha_tecnica_pdf') AS ficha_pdf_url, max(spr.site_scraped_at) AS last_scraped FROM supplier_products_raw spr WHERE spr.supplier_id='d6718a29-e954-4c1b-bd84-03ea24884900' AND coalesce(spr.site_data->>'ficha_tecnica_pdf','')<>'' GROUP BY spr …` |
| `v_kit_ficha_pipeline_health` | `SELECT (SELECT count(*) FROM kit_component_ficha_staging) AS staging_total, (SELECT count(*) FROM kit_component_ficha_staging WHERE match_status='pending') AS staging_pendentes, (SELECT count(*) FROM kit_component_ficha_staging WHERE match_status='promoted') AS staging_promovidos, (SELECT count(*) F …` |
| `v_kit_max_quantity` | `SELECT "p"."id" AS "kit_id", "p"."name" AS "kit_name", "p"."sku" AS "kit_sku", "min"( CASE WHEN ("pkc"."quantity" > 0) THEN "floor"(((COALESCE("vs"."quantity", 0))::numeric / ("pkc"."quantity")::numeric)) ELSE (0)::numeric END) AS "max_kits_possiveis", "count"("pkc"."id") AS "total_componentes", "co …` |
| `v_kit_pipeline_health` | `WITH "bronze_stats" AS ( SELECT "count"(*) AS "total_bronze", "count"(*) FILTER (WHERE ("kit_component_enrichment_raw"."processed" = true)) AS "bronze_processed", "count"(*) FILTER (WHERE ("kit_component_enrichment_raw"."processed" = false)) AS "bronze_pending", "count"(*) FILTER (WHERE ("kit_compon …` |
| `v_kit_with_components` | `SELECT "p"."id" AS "kit_id", "p"."name" AS "kit_name", "p"."sku" AS "kit_sku", "p"."description" AS "kit_description", "p"."primary_image_url" AS "kit_image", "pkc"."id" AS "component_id", "pkc"."component_code", COALESCE("pkc"."component_name", ("cp"."name")::character varying) AS "component_name", …` |
| `v_media_statistics` | `WITH "image_stats" AS ( SELECT COALESCE("it"."code", "pi"."image_type", 'unknown'::character varying) AS "tipo_code", COALESCE("it"."name", "pi"."image_type", 'Desconhecido'::character varying) AS "tipo_nome", COALESCE("it"."category", 'other'::character varying) AS "categoria", "count"(*) AS "quant …` |
| `v_media_stats` | `SELECT 'images'::"text" AS "media_type", "count"(*) AS "total_count", "count"(DISTINCT "pi"."product_id") AS "products_with_media", "sum"(COALESCE("pi"."file_size_bytes", (0)::bigint)) AS "total_bytes", "pg_size_pretty"(COALESCE("sum"("pi"."file_size_bytes"), (0)::numeric)) AS "total_size_formatted" …` |
| `v_mfa_pendencias` | `SELECT ur.user_id, array_agg(DISTINCT ur.role::text) AS roles, (ex.user_id IS NOT NULL) AS tem_excecao, ex.granted_at, ex.reason FROM public.user_roles ur LEFT JOIN public.mfa_exemptions ex ON ex.user_id = ur.user_id WHERE ur.role IN ('supervisor','admin','manager') AND NOT EXISTS ( SELECT 1 FROM au …` |
| `v_monthly_costs` | `SELECT "provider_name", "to_char"("created_at", 'YYYY-MM'::"text") AS "month", "count"(*) AS "total_calls", "count"( CASE WHEN "success" THEN 1 ELSE NULL::integer END) AS "successful_calls", "sum"("cost_usd") AS "total_cost", "round"("avg"("response_time_ms"), 0) AS "avg_response_ms" FROM "public"." …` |
| `v_my_markup_config` | `SELECT "mc"."id", "mc"."organization_id", "mc"."supplier_id", "mc"."category_id", "mc"."product_id", "mc"."variant_id", "mc"."description", "mc"."is_active", "mc"."priority", "mc"."created_at", "mc"."updated_at" FROM ("public"."markup_configurations" "mc" JOIN "public"."user_organizations" "uo" ON ( …` |
| `v_needs_enrichment` | `SELECT "id", "first_name", "last_name", "current_company", "company_domain", "enrichment_status", "last_enriched_at" FROM "public"."enriched_contacts" WHERE ((("work_email" IS NULL) AND ("phone_mobile" IS NULL)) OR ("enrichment_status" = ANY (ARRAY['pending'::"text", 'failed'::"text"])) OR ("last_en …` |
| `v_performance_dashboard` | `WITH "top_queries" AS ( SELECT "left"("pg_stat_statements"."query", 80) AS "query_snippet", "pg_stat_statements"."calls", "round"(("pg_stat_statements"."mean_exec_time")::numeric, 2) AS "avg_ms", "round"((("pg_stat_statements"."total_exec_time")::numeric / (1000)::numeric), 2) AS "total_seconds", 't …` |
| `v_personalization_techniques_public` | `SELECT pt.id, pt.name, pt.code, pt.description, pt.requires_color_count FROM public.personalization_techniques pt WHERE pt.is_active = true` |
| `v_pipeline_next_step` | `SELECT "id", "fase", "etapa", "titulo", "descricao", "comando_resumo", "dependencia", "status", "resultado", "error_message", "started_at", "completed_at", "created_at", "updated_at" FROM "public"."import_pipeline_steps" WHERE ((("status")::"text" = ANY ((ARRAY['pending'::character varying, 'error': …` |
| `v_pipeline_progress` | `SELECT "fase", "count"(*) AS "total_etapas", "count"(*) FILTER (WHERE (("status")::"text" = 'done'::"text")) AS "concluidas", "count"(*) FILTER (WHERE (("status")::"text" = 'running'::"text")) AS "em_andamento", "count"(*) FILTER (WHERE (("status")::"text" = 'error'::"text")) AS "com_erro", "count"( …` |
| `v_price_history_safe` | `SELECT "id", "variant_id", "change_type", "change_reason", "changed_by", "changed_at", "source" FROM "public"."price_history"` |
| `v_print_area_techniques_public` | `SELECT "id", "product_id", "tabela_preco_id", "location_code", "location_name", "location_order", "max_width", "max_height", "is_curved", "shape", "technique_order", "is_active", "notes", "unit_cost", "created_at", "updated_at" FROM public.print_area_techniques WHERE is_active = true` |
| `v_suppliers_public` | `SELECT id, name, code, trading_name, logo_url, website, active, is_product_supplier, is_engraving_supplier, state_uf, low_stock_threshold FROM suppliers` |
| `v_product_active_badge` | `SELECT p.id AS product_id, p.sku, p.name, p.is_active, p.is_stockout, p.is_new, p.is_bestseller, p.is_featured, false AS is_on_sale, p.has_gift_box, p.has_commercial_packaging, p.stock_quantity > 0 AND p.stock_quantity <= s.low_stock_threshold AS is_low_stock, p.is_active AND p.price_last_verified_a …` |
| `v_product_compositions_public` | `SELECT mpc.product_id, mpc.product_name, mpc.total_materials, mpc.total_percentage, mpc.materials_detail FROM analytics.mv_product_compositions mpc JOIN public.products p ON p.id = mpc.product_id AND p.is_active = true AND p.is_deleted IS NOT TRUE` |
| `v_product_image_hash_duplicates` | `SELECT content_hash, COUNT(*) AS duplicate_count, array_agg(cloudflare_image_id ORDER BY cloudflare_image_id) AS cf_ids, array_agg(id ORDER BY cloudflare_image_id) AS image_ids, MIN(created_at) AS oldest_upload FROM product_images WHERE content_hash IS NOT NULL AND deleted_at IS NULL GROUP BY conten …` |
| `v_product_images_cdn` | `SELECT "pi"."id", "pi"."product_id", "pi"."variant_id", "pi"."color_id", "pi"."cloudflare_image_id", "pi"."url_cdn", "regexp_replace"("pi"."url_cdn", '/[^/]+$'::"text", ''::"text") AS "url_base", "pi"."url_cdn" AS "url_public", ("regexp_replace"("pi"."url_cdn", '/[^/]+$'::"text", ''::"text") \|\| '/th …` |
| `v_product_images_quality_gap` | `SELECT pi.source_supplier, it.code AS image_type, count(*) AS total, count(*) FILTER (WHERE pi.is_active) AS ativas, count(*) FILTER (WHERE pi.width_px IS NULL OR pi.height_px IS NULL) AS sem_dimensoes, count(*) FILTER (WHERE pi.format IS NULL) AS sem_format, count(*) FILTER (WHERE pi.file_size_byte …` |
| `v_product_properties_public` | `SELECT pp.id, pp.product_id, pp.property_code, pp.property_value, pp.source FROM public.product_properties pp JOIN public.products p ON p.id = pp.product_id AND p.is_active = true AND p.is_deleted IS NOT TRUE` |
| `v_product_tags_public` | `SELECT pt.id, pt.product_id, pt.tag_id FROM public.product_tags pt JOIN public.products p ON p.id = pt.product_id AND p.is_active = true AND p.is_deleted IS NOT TRUE JOIN public.tags t ON t.id = pt.tag_id AND t.is_active = true` |
| `v_product_tokens` | `WITH "tokens" AS ( SELECT "p"."id" AS "product_id", "p"."name" AS "product_name", "p"."is_active", "unnest"("regexp_split_to_array"("lower"("extensions"."unaccent"((("p"."name" \|\| ' '::"text") \|\| COALESCE("p"."description", ''::"text")))), '[\s\\|>/,\.\-()0-9]+'::"text")) AS "token" FROM "public"."pr …` |
| `v_product_videos_cdn` | `SELECT "pv"."id", "pv"."product_id", "pv"."cloudflare_video_id", "pv"."url_stream", "pv"."url_hls", "pv"."url_dash", "pv"."url_thumbnail", ('https://iframe.cloudflarestream.com/'::"text" \|\| ("pv"."cloudflare_video_id")::"text") AS "url_embed", ('https://watch.cloudflarestream.com/'::"text" \|\| ("pv". …` |
| `v_product_videos_ready` | `SELECT "pv"."id" AS "video_id", "pv"."product_id", "pv"."cloudflare_video_id" AS "cloudflare_uid", "pv"."url_stream" AS "url_embed", "pv"."url_hls", "pv"."url_thumbnail", "public"."get_cloudflare_video_thumbnail"("pv"."cloudflare_video_id", NULL::integer, 320, 180) AS "url_thumbnail_card", "public". …` |
| `v_products_ai_coverage` | `SELECT s.name AS supplier_name, COUNT(p.id) AS total_products, COUNT(p.id) FILTER (WHERE p.ai_description IS NOT NULL AND length(p.ai_description)>20) AS com_ai_desc, ROUND(100.0*COUNT(p.id) FILTER (WHERE p.ai_description IS NOT NULL AND length(p.ai_description)>20)/NULLIF(COUNT(p.id),0),1) AS pct_a …` |
| `v_products_complete` | `SELECT p.id AS product_id, p.name AS product_name, p.sku, p.description, p.cost_price, p.is_active AS product_active, p.organization_id, c.id AS category_id, c.name AS category_name, c.level AS category_level, c.full_path_readable AS category_path, cp.name AS parent_category_name, ( SELECT string_ag …` |
| `v_products_dimensions_audit` | `SELECT p.id AS product_id, p.sku, p.name, s.name AS supplier_name, p.is_active, p.dimensions_source, p.length_cm, p.width_cm, p.height_cm, p.diameter_cm, p.shape_type, p.weight_g, (p.length_cm IS NULL AND p.width_cm IS NULL AND p.height_cm IS NULL) AS sem_dimensoes, (p.length_cm IS NOT NULL AND p.wi …` |
| `v_products_images_summary` | `SELECT "p"."id" AS "product_id", "p"."name" AS "product_name", "count"("pi"."id") AS "total_images", "count"("pi"."id") FILTER (WHERE ("pi"."is_primary" = true)) AS "primary_images", "count"(DISTINCT "pi"."color_id") FILTER (WHERE ("pi"."color_id" IS NOT NULL)) AS "colors_with_images", "string_agg"( …` |
| `v_products_kit_builder` | `SELECT id, sku, name, description, product_type, cost_price, stock_quantity, colors, images, is_active, length_cm, width_cm, height_cm, internal_length_cm, internal_width_cm, internal_height_cm, CASE WHEN product_type = 'packaging'::text THEN round(COALESCE(internal_length_cm, 0::numeric) * COALESCE …` |
| `v_variant_sale_prices_public` | `SELECT pv.id AS variant_id, pv.product_id, pv.sku, pv.color_name, vss.min_qty_1, round(vss.cost_price_1 * (1::numeric + COALESCE(mc_var.markup_percent, mc_prod.markup_percent, mc_cat.markup_percent, s.default_markup_percent, 115.0) / 100::numeric), 2) AS sale_price_1, vss.min_qty_2, round(vss.cost_p …` |
| `v_products_min_price` | `SELECT vp.product_id, p.name, p.sku, min(vp.sale_price_1) AS min_price, max(vp.sale_price_1) AS max_price, count(DISTINCT vp.variant_id) AS variants_count FROM public.v_variant_sale_prices_public vp JOIN public.v_products_public p ON p.id = vp.product_id GROUP BY vp.product_id, p.name, p.sku` |
| `v_products_missing_primary_image` | `SELECT "id" AS "product_id", "name" AS "product_name", "is_active", "created_at", ( SELECT "count"(*) AS "count" FROM "public"."product_images" "pi" WHERE (("pi"."product_id" = "p"."id") AND ("pi"."is_active" = true))) AS "total_images" FROM "public"."products" "p" WHERE (("is_active" = true) AND (N …` |
| `v_products_name_audit` | `WITH quality AS ( SELECT p.id AS product_id, p.sku, p.name, p.supplier_id, s.name AS supplier_name, p.is_active, p.slug, length(p.name) AS name_len, 'name' = ANY(COALESCE(p.locked_fields, '{}')) AS name_is_locked, fn_product_name_quality_score(p.name) AS quality_json FROM products p LEFT JOIN suppli …` |
| `v_products_pending_images` | `SELECT "p"."id", "p"."sku_promo", "p"."name", "p"."supplier_id", "s"."name" AS "supplier_name", "p"."is_active", "p"."created_at", "p"."updated_at", ( SELECT "count"(*) AS "count" FROM "public"."product_variants" "pv" WHERE (("pv"."product_id" = "p"."id") AND ("pv"."is_active" = true))) AS "active_v …` |
| `v_products_public_test` | `SELECT p.id, p.name, p.description, p.sku, p.category_id, p.supplier_id, NULL::numeric AS cost_price, p.sale_price, p.stock_quantity, p.is_active AS active, p.created_at, p.updated_at, NULL::numeric AS suggested_price, CASE WHEN p.length_cm IS NOT NULL OR p.width_cm IS NOT NULL OR p.height_cm IS NOT …` |
| `v_products_with_tags` | `SELECT "p"."id" AS "product_id", "p"."name", "p"."sku", "array_agg"("t"."name" ORDER BY "t"."name") FILTER (WHERE ("t"."name" IS NOT NULL)) AS "tag_names", "array_agg"("t"."slug" ORDER BY "t"."name") FILTER (WHERE ("t"."slug" IS NOT NULL)) AS "tag_slugs" FROM (("public"."products" "p" LEFT JOIN "pub …` |
| `v_products_without_images` | `SELECT "id" AS "product_id", "name" AS "product_name", "is_active", "created_at" FROM "public"."products" "p" WHERE (("is_active" = true) AND (NOT (EXISTS ( SELECT 1 FROM "public"."product_images" "pi" WHERE (("pi"."product_id" = "p"."id") AND ("pi"."is_active" = true)))))) ORDER BY "created_at" DES …` |
| `v_products_without_video` | `SELECT "id" AS "product_id", "name", "sku", "is_active", "created_at" FROM "public"."products" "p" WHERE (("is_active" = true) AND (NOT (EXISTS ( SELECT 1 FROM "public"."product_videos" "pv" WHERE (("pv"."product_id" = "p"."id") AND ("pv"."is_active" = true) AND (("pv"."cloudflare_status")::"text" = …` |
| `v_quote_seller_kpis` | `SELECT "q"."seller_id", "p"."full_name" AS "seller_name", "count"(*) AS "total_quotes", "count"(*) FILTER (WHERE ("q"."status" = 'draft'::"text")) AS "draft_count", "count"(*) FILTER (WHERE ("q"."status" = ANY (ARRAY['pending'::"text", 'sent'::"text", 'viewed'::"text"]))) AS "open_count", "count"(*) …` |
| `v_r1_produto_familia` | `SELECT p.id AS product_id, p.sku, p.name, p.is_active, p.is_kit, p.category_id, p.created_at, p.promo_code, rg.family_code AS regra_family_code, CASE WHEN f.status = 'desativada' THEN NULL ELSE rg.family_code END AS family_code, f.status AS family_status, CASE WHEN p.category_id IS NULL THEN 'sem_ca …` |
| `v_r1_produtos_sem_codigo` | `SELECT pf.product_id, pf.sku, pf.name, pf.is_kit, pf.category_id, c.name AS categoria, pf.motivo, pf.regra_family_code AS sigla_da_regra FROM public.v_r1_produto_familia pf LEFT JOIN public.categories c ON c.id = pf.category_id WHERE pf.is_active AND pf.promo_code IS NULL AND pf.family_code IS NULL` |
| `v_r1_variante_sufixo` | `SELECT v.id AS variant_id, v.product_id, v.sku, v.supplier_sku, v.is_active, v.color_id, cv.promo_abbr::text AS sufixo_cor, COALESCE(v.size_code::text, v.size_id::text, v.capacity_ml::text, '') AS chave_tamanho, CASE WHEN v.color_id IS NULL THEN 'sem_cor_promo' WHEN cv.promo_abbr IS NULL THEN 'cor_s …` |
| `v_r1_variantes_sem_codigo` | `SELECT vs.variant_id, vs.product_id, vs.sku, vs.supplier_sku, vs.color_id, vs.motivo FROM public.v_r1_variante_sufixo vs WHERE vs.is_active AND vs.motivo <> 'ok'` |
| `v_site_price_bands` | `WITH technique_prices AS ( SELECT p.sku, MIN(CASE WHEN f.quantidade_minima <= 100 AND COALESCE(f.quantidade_maxima, 2147483647) >= 100 THEN f.preco_unitario END) AS preco_min_100, MIN(CASE WHEN f.quantidade_minima <= 300 AND COALESCE(f.quantidade_maxima, 2147483647) >= 300 THEN f.preco_unitario END) …` |
| `v_site_product_techniques` | `SELECT p.sku, tpg.codigo_tabela AS tecnica, tpg.nome AS nome_amigavel, pat.location_code AS area, pat.location_name AS area_nome, tpg.max_cores AS cores_maximas, ( SELECT MIN(f.quantidade_minima) FROM public.tabela_preco_gravacao_oficial_faixa f WHERE f.tabela_preco_gravacao_id = tpg.id ) AS minimo_ …` |
| `v_site_products_public` | `select p.id, p.name, p.sku, p.slug, p.primary_image_url, p.primary_image_fallback_url, p.set_image_url, p.og_image_url, p.images, p.category_id, p.main_category_id, p.short_description, p.description, p.ai_title, p.ai_summary, p.ai_description, p.brand, p.min_quantity, p.is_new, p.is_featured, p.is_ …` |
| `v_slow_queries_analysis` | `SELECT "round"(("total_exec_time")::numeric, 0) AS "total_ms_acumulado", "calls", "round"(("mean_exec_time")::numeric, 2) AS "mean_ms", "round"(("stddev_exec_time")::numeric, 2) AS "stddev_ms", "round"(((((100.0)::double precision * "total_exec_time") / NULLIF("sum"("total_exec_time") OVER (), (0):: …` |
| `v_smoke_tests_latest_run` | `SELECT ran_at, test_name, test_category, result, details, duration_ms FROM public.smoke_test_runs WHERE ran_at = (SELECT max(ran_at) FROM public.smoke_test_runs) ORDER BY CASE WHEN result LIKE '%FAIL%' THEN 0 WHEN result LIKE '%WARN%' THEN 1 ELSE 2 END, test_name` |
| `v_smoke_tests_trend` | `SELECT ran_at, count(*)::integer AS total, count(*) FILTER (WHERE result LIKE '%PASS%')::integer AS passed, count(*) FILTER (WHERE result LIKE '%FAIL%')::integer AS failed, count(*) FILTER (WHERE result LIKE '%WARN%')::integer AS warned, avg(duration_ms) AS avg_duration_ms FROM public.smoke_test_run …` |
| `v_stock_velocity_safe` | `WITH p99_caps AS ( SELECT PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY avg_daily_depletion_7d) FILTER (WHERE avg_daily_depletion_7d > 0) AS cap_7d, PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY avg_daily_depletion_30d) FILTER (WHERE avg_daily_depletion_30d > 0) AS cap_30d, PERCENTILE_CONT(0.99) WITHI …` |
| `v_super_filtro_options` | `SELECT 'cor'::"text" AS "filtro_tipo", "cg"."name" AS "valor", "cg"."slug" AS "slug_ou_codigo", "cg"."hex_code" AS "hex", ("count"(DISTINCT "pv"."product_id"))::integer AS "total_produtos", "cg"."sort_order" AS "ordem" FROM ((("public"."color_groups" "cg" JOIN "public"."color_variations" "cv" ON ((( …` |
| `v_supplier_freshness` | `WITH sup AS ( SELECT s.id, s.code, s.name FROM public.suppliers s WHERE s.sync_enabled = true ), spr AS ( SELECT supplier_id, max(updated_at) FILTER (WHERE updated_at > COALESCE(GREATEST(site_enqueued_at, site_scraped_at, site_processed_at, stock_synced_at, stock_processed_at), '-infinity'::timestam …` |
| `v_system_alerts` | `WITH cron_alerts AS ( SELECT 'CRON_FAIL_RECENT'::text AS codigo, 'critical'::text AS severidade, 'Job ' \|\| j.jobid \|\| ' (' \|\| j.jobname \|\| ') com falhas na ultima hora' AS mensagem, COUNT(CASE WHEN d.status='failed' THEN 1 END)::text AS detalhe FROM cron.job_run_details d JOIN cron.job j ON j.jobid …` |
| `v_system_health_dashboard` | `WITH metrics AS ( SELECT 'database'::text AS categoria, 'total_tables_public'::text AS metrica, (( SELECT count(*) AS count FROM (pg_class c JOIN pg_namespace n ON ((n.oid = c.relnamespace))) WHERE ((n.nspname = 'public'::name) AND (c.relkind = 'r'::"char"))))::text AS valor, 'count'::text AS unit U …` |
| `v_tabela_preco_gravacao_oficial_public` | `SELECT id, codigo_tabela, codigo, codigo_curto, nome, nome_grupo, descricao, grupo_tecnica, cobra_por_cor, max_cores, desconto_segunda_cor, desconto_terceira_cor, desconto_quarta_cor_mais, preco_minimo_unitario, preco_maximo_unitario, cobra_por_area, area_maxima_cm2, area_maxima_texto, cobra_por_pon …` |
| `v_tags_public` | `SELECT t.id, t.name, t.slug, t.color_hex, t.description, t.usage_count FROM public.tags t WHERE t.is_active = true` |
| `v_top_patterns` | `SELECT "pattern_format", "count"(*) AS "usage_count", "avg"("pattern_confidence") AS "avg_confidence", "array_agg"(DISTINCT "company_domain" ORDER BY "company_domain") AS "example_domains" FROM "public"."company_email_patterns" GROUP BY "pattern_format" ORDER BY ("count"(*)) DESC` |
| `v_unmapped_images` | `SELECT "image_type" AS "tipo_detectado", "supplier_code", "count"(*) AS "quantidade", "array_agg"(DISTINCT "filename" ORDER BY "filename") FILTER (WHERE ("filename" IS NOT NULL)) AS "exemplos_arquivos" FROM "public"."product_images" "pi" WHERE (("is_active" = true) AND (("image_type_id" IS NULL) OR …` |
| `v_variants_with_commemorative_dates` | `SELECT "pv"."id" AS "variant_id", "pv"."name" AS "variant_name", "pv"."sku" AS "variant_sku", "pv"."color_name", "pv"."color_hex", "p"."id" AS "product_id", "p"."name" AS "product_name", "p"."sku" AS "product_sku", "cd"."id" AS "commemorative_date_id", "cd"."name" AS "commemorative_date_name", "cd". …` |
| `v_video_dashboard` | `SELECT COALESCE("video_type", 'sem_tipo'::character varying) AS "tipo", "cloudflare_status" AS "status", "count"(*) AS "quantidade", "count"(DISTINCT "product_id") AS "produtos", "sum"("duration_seconds") AS "duracao_total_seg", "round"("avg"("duration_seconds"), 0) AS "duracao_media_seg", "count"(* …` |
| `v_video_validation_recent` | `SELECT "vvl"."validated_at", "vvl"."action_type", "vvl"."validation_status", "vvl"."cloudflare_video_id", "vvl"."supplier_code", (("vvl"."width_px" \|\| 'x'::"text") \|\| "vvl"."height_px") AS "resolucao", ("vvl"."duration_seconds" \|\| 's'::"text") AS "duracao", "vvl"."issues", "vvl"."recommendations", " …` |
| `v_videos_pending` | `SELECT "pv"."id", "pv"."cloudflare_video_id", "p"."name" AS "product_name", "p"."sku", "pv"."cloudflare_status", "pv"."cloudflare_error", "pv"."created_at" FROM ("public"."product_videos" "pv" LEFT JOIN "public"."products" "p" ON (("pv"."product_id" = "p"."id"))) WHERE (("pv"."is_active" = true) AND …` |
| `v_videos_with_urls` | `SELECT "pv"."id", "pv"."product_id", "p"."name" AS "product_name", "p"."sku", "pv"."cloudflare_video_id", "pv"."video_type", "pv"."title", "pv"."duration_seconds", (("lpad"((("pv"."duration_seconds" / 60))::"text", 2, '0'::"text") \|\| ':'::"text") \|\| "lpad"((("pv"."duration_seconds" % 60))::"text", 2 …` |
| `v_webhook_delivery_stats` | `SELECT "date_trunc"('hour'::"text", "fired_at") AS "hora", "count"(*) AS "total_deliveries", "count"(*) FILTER (WHERE ("delivery_status" = 'delivered'::"text")) AS "delivered", "count"(*) FILTER (WHERE ("delivery_status" = 'failed'::"text")) AS "failed", "count"(*) FILTER (WHERE ("delivery_status" = …` |
| `vw_active_products_missing_gold_images` | `SELECT p.id AS product_id, p.name, p.supplier_id, p.sku, p.supplier_reference, p.primary_image_url, count(r.id) AS bronze_rows, count(*) FILTER (WHERE r.images_status::text = 'pending') AS bronze_imgs_pending, count(*) FILTER (WHERE r.images_processed = true) AS bronze_imgs_processadas, max(r.update …` |
| `vw_ai_enrichment_status` | `WITH queue_stats AS ( SELECT ai_enrichment_queue.enrichment_type, count(*) FILTER (WHERE ai_enrichment_queue.status = 'pending'::text) AS pending, count(*) FILTER (WHERE ai_enrichment_queue.status = 'processing'::text) AS processing, count(*) FILTER (WHERE ai_enrichment_queue.status = 'done'::text) …` |
| `vw_ai_history_stats` | `SELECT model, ai_provider, COUNT(*) AS total_geracoes, COUNT(DISTINCT product_id) AS produtos_unicos, SUM(total_tokens) AS total_tokens, ROUND(AVG(total_tokens), 0) AS media_tokens, SUM(generation_time_ms) AS total_ms, ROUND(AVG(generation_time_ms), 0) AS media_ms, ROUND( SUM(COALESCE(prompt_tokens, …` |
| `vw_asia_products_by_category` | `SELECT cat.value ->> 'id_asia'::text AS id_categoria_asia, cat.value ->> 'nome'::text AS nome_categoria, count(*) AS total_produtos, round(avg(pv.cost_price), 2) AS preco_medio, round(min(pv.cost_price), 2) AS preco_minimo, round(max(pv.cost_price), 2) AS preco_maximo, sum(pv.stock_quantity) AS esto …` |
| `vw_asia_products_by_color` | `SELECT lower(regexp_replace(pv.color_name, '\s+', '-', 'g')) AS slug_cor, pv.color_name AS nome_cor, pv.color_hex AS hex_cor, count(DISTINCT pv.variant_reference) AS total_produtos, round(avg(pv.cost_price), 2) AS preco_medio, sum(pv.stock_quantity) AS estoque_total FROM produtos_padronizacao_varian …` |
| `vw_asia_products_by_tag` | `SELECT tag.value ->> 'id_asia'::text AS id_tag_asia, tag.value ->> 'nome'::text AS nome_tag, count(*) AS total_produtos, round(avg(pv.cost_price), 2) AS preco_medio, sum(pv.stock_quantity) AS estoque_total FROM supplier_products_raw spr LEFT JOIN produtos_padronizacao_variantes pv ON pv.raw_id = spr …` |
| `vw_asia_products_errors` | `SELECT supplier_reference, raw_data ->> 'nome'::text AS nome_produto, process_errors, (status = 'processed'::supplier_raw_status) AS processed, processed_at, created_at FROM supplier_products_raw spr WHERE supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118'::uuid AND process_errors IS NOT NULL ORDE …` |
| `vw_asia_products_low_stock` | `SELECT spr.supplier_reference, spr.raw_data ->> 'nome'::text AS nome_produto, pv.cost_price AS preco, pv.stock_quantity AS estoque_atual, parse_asia_categories(spr.raw_data) AS categorias, spr.updated_at FROM supplier_products_raw spr LEFT JOIN produtos_padronizacao_variantes pv ON pv.raw_id = spr.i …` |
| `vw_asia_products_pending` | `SELECT spr.supplier_reference, spr.raw_data ->> 'nome'::text AS nome_produto, pv.cost_price AS preco, pv.stock_quantity AS estoque, parse_asia_categories(spr.raw_data) AS categorias, spr.imported_at, spr.created_at, EXTRACT(epoch FROM now() - spr.imported_at) / 3600::numeric AS horas_desde_import FR …` |
| `vw_asia_products_promo` | `SELECT spr.supplier_reference, spr.raw_data ->> 'nome'::text AS nome_produto, pv.cost_price AS preco, pv.stock_quantity AS estoque, parse_asia_categories(spr.raw_data) AS categorias, spr.updated_at FROM supplier_products_raw spr LEFT JOIN produtos_padronizacao_variantes pv ON pv.raw_id = spr.id WHER …` |
| `vw_asia_products_stats` | `SELECT count(*) AS total_produtos, count(CASE WHEN spr.status = 'processed'::supplier_raw_status THEN 1 ELSE NULL::integer END) AS produtos_processados, count(CASE WHEN spr.status <> 'processed'::supplier_raw_status THEN 1 ELSE NULL::integer END) AS produtos_pendentes, round(count(CASE WHEN spr.stat …` |
| `vw_category_accessories` | `SELECT "c_prod"."id" AS "product_category_id", "c_prod"."name" AS "product_category_name", "cac"."relationship_type", "cac"."display_label", "cac"."is_required", "c_acc"."id" AS "accessory_category_id", "c_acc"."name" AS "accessory_category_name", "c_acc"."full_path_readable" AS "accessory_path", "c …` |
| `vw_category_commemorative_dates` | `SELECT "c"."id" AS "category_id", "c"."name" AS "category_name", "cd"."id" AS "date_id", "cd"."name" AS "date_name", "cd"."date_day", "cd"."date_month", "cd"."target_audience", "ccd"."is_primary", "ccd"."relevance_score", "ccd"."custom_message" FROM (("public"."category_commemorative_dates" "ccd" JO …` |
| `vw_category_completeness` | `SELECT c.id, c.name, c.slug, c.level, c.is_active, c.is_visible, c.products_count, COUNT(DISTINCT p.id) FILTER (WHERE p.is_active = true) AS produtos_ativos_main, COUNT(DISTINCT pca.product_id) AS produtos_via_pca, EXISTS ( SELECT 1 FROM public.category_copywriting_config cfg WHERE cfg.category_id = …` |
| `vw_category_mapping_gaps` | `SELECT "s"."id" AS "supplier_id", "s"."name" AS "supplier_name", "sc"."id" AS "supplier_category_id", "sc"."supplier_code", "sc"."supplier_name" AS "supplier_category_name", "sc"."level" AS "supplier_level", ( SELECT "c"."name" FROM "public"."categories" "c" WHERE ("c"."is_active" = true) ORDER BY ( …` |
| `vw_category_target_audiences` | `SELECT "cta"."id", "cta"."category_id", "c"."name" AS "category_name", "cta"."target_audience_id", "ta"."name" AS "audience_name", "ta"."category" AS "audience_type", "ta"."slug" AS "audience_slug", "cta"."relevance_score", "cta"."is_primary", "cta"."display_order", "cta"."is_active", "cta"."created …` |
| `vw_category_variation_types` | `WITH RECURSIVE "category_tree" AS ( SELECT "c"."id" AS "category_id", "c"."name" AS "category_name", "c"."level" AS "category_level", "c"."parent_id", "cvt"."variation_type_id", "vt"."code" AS "variation_code", "vt"."name" AS "variation_name", "cvt"."is_required", "cvt"."display_order", false AS "is …` |
| `vw_chaves_sem_dono` | `select tabela, entidade, coluna, dono, sem_chave, total, case when total = 0 then 0::numeric else round(100.0 * sem_chave / total, 2) end as pct_sem_chave from public.chaves_sem_dono()` |
| `vw_classify_functions_status` | `SELECT "function_name", "is_field", "priority", CASE WHEN "is_active" THEN '✅ Ativa'::"text" ELSE '❌ Inativa'::"text" END AS "status", "description", "updated_at" FROM "public"."classify_functions_registry" ORDER BY "priority"` |
| `vw_color_coverage` | `WITH "variant_stats" AS ( SELECT "s"."id" AS "supplier_id", "s"."name" AS "supplier_name", "s"."code" AS "supplier_code", "count"("pv"."id") AS "total_variants", "count"("pv"."color_id") AS "com_color_id", ("count"(*) - "count"("pv"."color_id")) AS "sem_color_id", "round"(((("count"("pv"."color_id") …` |
| `vw_color_mapping` | `SELECT "ce"."id" AS "equivalence_id", "sc"."supplier_id", "s"."name" AS "supplier_name", "s"."code" AS "supplier_code_name", "sc"."id" AS "supplier_color_id", "sc"."code" AS "supplier_code", "sc"."name" AS "supplier_color_name", "sc"."hex_code" AS "supplier_hex", "cv"."id" AS "color_variation_id", " …` |
| `vw_component_types_usage` | `SELECT "kct"."code", "kct"."name", "kct"."category", "kct"."icon", "mt1"."name" AS "default_material", "mt2"."name" AS "secondary_material", (((("kct"."typical_length_mm" \|\| 'x'::"text") \|\| "kct"."typical_width_mm") \|\| 'x'::"text") \|\| "kct"."typical_height_mm") AS "typical_dimensions", "kct"."typica …` |
| `vw_duplicate_images` | `SELECT "cloudflare_image_id", "count"(*) AS "duplicatas", "array_agg"("id") AS "image_ids", "array_agg"(DISTINCT "product_id") AS "product_ids" FROM "public"."product_images" WHERE (("is_active" = true) AND ("cloudflare_image_id" IS NOT NULL)) GROUP BY "cloudflare_image_id" HAVING ("count"(*) > 1) O …` |
| `vw_image_type_coherence` | `SELECT 'image_type_vs_id'::"text" AS "metrica", "count"(*) FILTER (WHERE (("pi"."image_type")::"text" <> ("it"."code")::"text")) AS "divergentes", "count"(*) FILTER (WHERE ("pi"."image_type_id" IS NULL)) AS "fk_null", "count"(*) FILTER (WHERE ("pi"."image_type" IS NULL)) AS "varchar_null", "count"(* …` |
| `vw_image_type_dropblockers` | `WITH fn_refs AS ( SELECT p.proname AS object_name, 'function' AS object_type, n.nspname AS schema_name, 'Referencia image_type no corpo da função' AS blocker_reason FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.prosrc ILIKE '%image_type%' ), trg_refs A …` |
| `vw_images_pending_dimensions` | `SELECT "id", "cloudflare_image_id", "url_cdn", "url_original", "source_supplier", "supplier_code", "image_type", "product_id", "created_at" FROM "public"."product_images" "pi" WHERE (("width_px" IS NULL) AND ("is_active" = true) AND ("cloudflare_image_id" IS NOT NULL) AND (("cloudflare_image_id")::" …` |
| `vw_material_health` | `SELECT "s"."name" AS "fornecedor", "count"(DISTINCT "p"."id") AS "produtos_ativos", "count"(DISTINCT "pm"."product_id") AS "com_material_pm", "round"(((100.0 * ("count"(DISTINCT "pm"."product_id"))::numeric) / (NULLIF("count"(DISTINCT "p"."id"), 0))::numeric), 2) AS "cobertura_pm_pct", "count"(DISTI …` |
| `vw_medallion_coverage` | `SELECT s.name AS fornecedor, 'silver'::text AS camada, count(*) AS produtos, round(((100.0 * (sum( CASE WHEN (NULLIF(TRIM(BOTH FROM pp.ncm_code), ''::text) IS NOT NULL) THEN 1 ELSE 0 END))::numeric) / (count(*))::numeric), 1) AS ncm_pct, round(((100.0 * (sum( CASE WHEN (jsonb_array_length(COALESCE(p …` |
| `vw_media_stats_by_type` | `SELECT "it"."code" AS "tipo", "it"."name" AS "tipo_nome", "it"."category" AS "categoria", "count"("pi"."id") AS "total", "count"(DISTINCT "pi"."product_id") AS "produtos_distintos", "count"("pi"."variant_id") AS "com_variant", "count"("pi"."color_id") AS "com_color", "count"( CASE WHEN (("pi"."alt_t …` |
| `vw_product_novelties_active` | `SELECT pn.id AS novelty_id, pn.product_id, pn.supplier_id, pn.supplier_code, pn.supplier_product_code, pn.source, pn.detected_at, pn.expires_at, pn.is_active, pn.is_highlighted, pn.notes, pn.created_at AS novelty_created_at, pn.updated_at AS novelty_updated_at, p.name AS product_name, p.sku AS produ …` |
| `vw_novelties_home_highlights` | `SELECT novelty_id, product_id, product_name, product_sku, supplier_reference, primary_image_url, sale_price, detected_at, expires_at, days_remaining, expiring_soon, supplier_code, source, is_highlighted FROM public.vw_product_novelties_active WHERE is_highlighted = true ORDER BY detected_at DESC LIM …` |
| `vw_novelty_health` | `WITH "window_30d" AS ( SELECT "count"(*) AS "total_raw", "count"(*) FILTER (WHERE (("products"."is_stockout" = false) AND ("products"."sale_price" > (0)::numeric) AND ("products"."primary_image_url" IS NOT NULL))) AS "quality_ok", "count"(*) FILTER (WHERE ("products"."is_stockout" = true)) AS "stock …` |
| `vw_orphan_active_variants` | `select v.id as variant_id, v.sku as variant_sku, v.color_name, v.product_id, p.sku as product_sku, p.name as product_name, p.is_deleted as product_is_deleted, p.is_active as product_is_active, coalesce(v.stock_quantity,0) as variant_stock, case when p.is_deleted is true then 'under_deleted_product' …` |
| `vw_packaging_health` | `WITH stats AS ( SELECT (SELECT COUNT(*) FROM product_included_packagings WHERE active = true) AS pip_total, (SELECT COUNT(*) FROM product_included_packagings WHERE active = true AND material IS NOT NULL) AS pip_com_material, (SELECT COUNT(*) FROM product_included_packagings WHERE active = true AND i …` |
| `vw_packaging_suppliers` | `SELECT "pkg"."id" AS "packaging_id", "pkg"."code" AS "packaging_code", "pkg"."name" AS "packaging_name", "pt"."name" AS "packaging_type", "s"."id" AS "supplier_id", "s"."name" AS "supplier_name", "sp"."supplier_code", "sp"."unit_price", "sp"."currency", "sp"."min_order_quantity", "sp"."lead_time_day …` |
| `vw_packagings_catalog` | `SELECT p.id, p.sku, p.supplier_reference, p.name, p.internal_height_cm, p.internal_width_cm, p.internal_length_cm, p.height_cm AS ext_height, p.width_cm AS ext_width, p.length_cm AS ext_length, p.packaging_material, p.weight_g, p.supplier_id, s.name AS fornecedor, c_.cost_price::numeric(10,2) AS cos …` |
| `vw_product_all_packaging_options` | `SELECT p.id AS product_id, p.sku AS product_sku, p.name AS product_name, 'INCLUSA'::text AS tipo_embalagem, pip.id AS embalagem_id, NULL::character varying(50) AS embalagem_sku, pip.name AS embalagem_nome, pip.material AS embalagem_material, pip.color AS embalagem_cor, pip.has_inner_cradle AS tem_be …` |
| `vw_product_availability` | `SELECT pv.id AS variant_id, pv.product_id, pv.sku, pv.stock_quantity, pv.next_quantity_1, pv.next_date_1, pv.next_quantity_2, pv.next_date_2, pv.next_quantity_3, pv.next_date_3, CASE WHEN pv.stock_quantity > 0 THEN 'in_stock'::text WHEN pv.stock_quantity = 0 AND ( (pv.next_date_1 IS NOT NULL AND pv. …` |
| `vw_product_color_category_links` | `SELECT "p"."id" AS "product_id", "p"."name" AS "product_name", "p"."sku", "pv"."id" AS "variant_id", "pv"."sku" AS "variant_sku", "pv"."color_name", "pv"."color_hex", "cv"."group_id" AS "color_group_id", "cg"."name" AS "color_group_name", "c"."name" AS "linked_category", "c"."slug" AS "category_slug …` |
| `vw_product_commemorative_dates` | `SELECT "p"."id" AS "product_id", "p"."name" AS "product_name", "p"."sku", "cd"."id" AS "date_id", "cd"."name" AS "date_name", "cd"."date_day", "cd"."date_month", "cd"."target_audience", "pcd"."source", "pcd"."is_featured", "pcd"."relevance_score" FROM (("public"."product_commemorative_dates" "pcd" J …` |
| `vw_product_images_health` | `WITH base AS ( SELECT COUNT(*) AS total_images, COUNT(*) FILTER (WHERE is_active = true) AS active_images, COUNT(*) FILTER (WHERE is_active = false) AS inactive_images, COUNT(DISTINCT product_id) AS products_with_images, COUNT(*) FILTER (WHERE is_primary = true AND is_active = true) AS primary_image …` |
| `vw_product_images_variant_gap` | `SELECT "pi"."id" AS "image_id", "pi"."product_id", "p"."supplier_id", "pi"."source_supplier", "pi"."image_type", "pi"."applies_to_color", "pi"."cloudflare_image_id", "pi"."color_id", "cv"."name" AS "color_name", "cv"."hex_code", ( SELECT "count"(*) AS "count" FROM "public"."product_variants" "pv2" W …` |
| `vw_product_notebook_complete` | `SELECT p.id AS product_id, p.name AS product_name, p.sku, CASE WHEN can_view_all_sales() THEN p.cost_price ELSE NULL::numeric(10,2) END AS cost_price, p.is_active, s.name AS supplier_name, pf.code AS format_code, pf.name AS format_name, pf.width_cm, pf.height_cm, pr.code AS ruling_code, pr.name AS r …` |
| `vw_product_packaging_options` | `SELECT "p"."id" AS "product_id", "p"."supplier_reference" AS "product_ref", "p"."name" AS "product_name", "pkg"."id" AS "packaging_id", "pkg"."name" AS "packaging_name", "pt"."name" AS "packaging_type", "pp"."relationship_type", CASE "pp"."relationship_type" WHEN 'included'::"text" THEN '✅ Inclusa': …` |
| `vw_products_ai_status` | `SELECT "p"."id", "p"."sku", "p"."name", "c"."name" AS "category_name", "p"."ai_version", "p"."ai_generated_at", "p"."ai_model", CASE WHEN ("p"."ai_generated_at" IS NULL) THEN 'PENDENTE'::"text" WHEN ("p"."ai_version" = 1) THEN 'GERADO_V1'::"text" WHEN ("p"."ai_version" > 1) THEN ('ATUALIZADO_V'::"te …` |
| `vw_products_by_date` | `SELECT "cd"."id" AS "date_id", "cd"."name" AS "date_name", "cd"."date_day", "cd"."date_month", "cd"."target_audience", "cd"."campaign_start_days", "cd"."campaign_end_days", "p"."id" AS "product_id", "p"."name" AS "product_name", "p"."sku", "c"."name" AS "category_name", "pcd"."is_featured", "pcd"."r …` |
| `vw_products_by_property_category` | `SELECT "pd"."category", "count"(DISTINCT "pp"."product_id") AS "product_count", "count"("pp"."id") AS "property_count", "array_agg"(DISTINCT "pd"."name_pt" ORDER BY "pd"."name_pt") AS "properties_in_category" FROM ("public"."property_definitions" "pd" JOIN "public"."product_properties" "pp" ON (("pd …` |
| `vw_products_commercial_packing` | `SELECT p.id, p.sku, p.name, p.slug, p.packing_type, p.packing_classification, p.has_gift_box, p.sale_price, CASE WHEN can_view_all_sales() THEN p.cost_price ELSE NULL::numeric(10,2) END AS cost_price, p.category_id, c.name AS category_name, c.slug AS category_slug, p.supplier_id, s.name AS supplier_ …` |
| `vw_products_min_quantity` | `SELECT p.id, p.sku, p.name, p.category_id, c.name AS category_name, c.min_order_quantity AS category_min, p.min_order_quantity AS product_override, COALESCE(p.min_order_quantity, c.min_order_quantity, 1) AS effective_min_quantity, CASE WHEN p.min_order_quantity IS NOT NULL THEN 'product_override'::t …` |
| `vw_products_packaging_info` | `SELECT p.id, p.sku, p.supplier_reference, p.name, p.product_type, p.shape_type, p.height_cm, p.width_cm, p.length_cm, p.diameter_cm, p.weight_g, CASE p.shape_type WHEN 'cylindrical'::text THEN ((('ø'::text \|\| COALESCE(p.diameter_cm::text, '?'::text)) \|\| 'x'::text) \|\| COALESCE(p.height_cm::text, '?': …` |
| `vw_products_pending_variants` | `SELECT "s"."name" AS "fornecedor", "s"."code" AS "supplier_code", "p"."id" AS "product_id", "p"."supplier_reference", "p"."name" AS "product_name", "p"."is_active", ("p"."created_at")::"date" AS "criado_em", ("p"."updated_at")::"date" AS "atualizado_em", ( SELECT "spr"."status" FROM "public"."suppli …` |
| `vw_products_seo_status` | `SELECT p.id, p.name, p.sku, p.supplier_reference, p.slug, s.name AS supplier_name, CASE WHEN p.slug IS NOT NULL AND LENGTH(TRIM(p.slug)) > 0 THEN '✅' ELSE '❌' END AS has_slug, CASE WHEN p.meta_title IS NOT NULL AND LENGTH(TRIM(p.meta_title)) > 0 THEN '✅' ELSE '❌' END AS has_meta_title, CASE WHEN p.m …` |
| `vw_products_thermal_status` | `SELECT "id", "sku", "name", "is_thermal" AS "is_thermal_stored", "public"."fn_is_thermal_product"("id") AS "is_thermal_calculated" FROM "public"."products" "p"` |
| `vw_products_with_properties` | `SELECT "p"."id", "p"."sku", "p"."supplier_reference", "p"."name", "p"."is_thermal", "array_agg"(DISTINCT "pd"."name_pt" ORDER BY "pd"."name_pt") FILTER (WHERE ("pd"."name_pt" IS NOT NULL)) AS "properties", "array_agg"(DISTINCT "pd"."code" ORDER BY "pd"."code") FILTER (WHERE ("pd"."code" IS NOT NULL) …` |
| `vw_produtos_sem_ncm` | `WITH "base" AS ( SELECT "p"."id" AS "product_id", "p"."sku", "p"."supplier_reference", "p"."name", "p"."stock_quantity", "p"."is_active", "s"."name" AS "supplier", ( SELECT COALESCE(("spr"."raw_data" ->> 'Ncm'::"text"), ("spr"."raw_data" ->> 'ncm'::"text"), ("spr"."raw_data" ->> 'Taric'::"text"), (" …` |
| `vw_property_statistics` | `SELECT "pd"."code", "pd"."name_pt", "pd"."category", "pd"."is_thermal_indicator", "pd"."icon_code", "count"("pp"."id") AS "product_count", "pd"."display_order" FROM ("public"."property_definitions" "pd" LEFT JOIN "public"."product_properties" "pp" ON (("pd"."code" = "pp"."property_code"))) GROUP BY …` |
| `vw_qa_products_missing_images` | `SELECT "id", COALESCE("sku_promo", ("sku")::character varying) AS "sku", "name", "supplier_id", "created_at", CASE WHEN ((COALESCE("primary_image_url", ''::"text") = ''::"text") AND (NOT (("jsonb_typeof"("images") = 'array'::"text") AND ("jsonb_array_length"("images") > 0)))) THEN 'CRITICO'::"text" …` |
| `vw_rupture_confidence_audit` | `SELECT supplier_name, nivel_alerta, confidence_level, count(*) AS total_vss, count(*) FILTER (WHERE confidence_level = 'INSUFICIENTE'::text) AS insuficiente, count(*) FILTER (WHERE confidence_level = 'BAIXA'::text) AS baixa, count(*) FILTER (WHERE confidence_level = 'MÉDIA'::text) AS media, count(*) …` |
| `vw_rupture_gap_purchase` | `SELECT m.supplier_id, m.supplier_name, m.nivel_alerta, count(*) AS total_skus, sum(m.gap_unidades) AS total_gap_unidades, round(sum(m.gap_unidades::numeric * COALESCE(vss.cost_price, 0::numeric)), 2) AS valor_compra_estimado_r, min(m.cobertura_dias) AS pior_cobertura_dias, max(m.ema_diaria) AS maior …` |
| `vw_rupture_live_divergence` | `WITH ls AS ( SELECT vss.id AS vss_id, COALESCE(vss.stock_main_warehouse, 0) + COALESCE(vss.stock_other_warehouses, 0) AS stock_live, vss.last_synced_at FROM variant_supplier_sources vss WHERE vss.is_active = true AND vss.removed_from_api IS DISTINCT FROM true ) SELECT m.vss_id, m.supplier_name, m.su …` |
| `vw_seo_dashboard` | `WITH product_stats AS ( SELECT COUNT(*) AS total_products, COUNT(*) FILTER (WHERE slug IS NOT NULL AND LENGTH(TRIM(slug)) > 0) AS with_slug, COUNT(*) FILTER (WHERE meta_title IS NOT NULL AND LENGTH(TRIM(meta_title)) > 0) AS with_meta_title, COUNT(*) FILTER (WHERE meta_description IS NOT NULL AND LEN …` |
| `vw_sitemap_categories` | `SELECT 'category'::text AS url_type, '/categoria/' \|\| slug AS url_path, slug AS identifier, name AS title, updated_at AS lastmod, COALESCE(seo_priority, CASE WHEN level = 1 THEN 0.9 WHEN level = 2 THEN 0.8 ELSE 0.7 END ) AS priority, 'weekly'::text AS changefreq, image_url, COALESCE(meta_title, name …` |
| `vw_sitemap_products` | `SELECT 'product'::text AS url_type, '/produto/' \|\| COALESCE(slug, id::text) AS url_path, COALESCE(slug, id::text) AS identifier, name AS title, supplier_reference, updated_at AS lastmod, CASE WHEN is_featured = true THEN 1.0 WHEN is_bestseller = true THEN 0.9 WHEN is_new = true THEN 0.8 ELSE 0.7 END …` |
| `vw_sitemap_all` | `SELECT url_type, url_path, identifier, title, lastmod, priority, changefreq, image_url FROM public.vw_sitemap_products UNION ALL SELECT url_type, url_path, identifier, title, lastmod, priority, changefreq, image_url FROM public.vw_sitemap_categories ORDER BY priority DESC, lastmod DESC` |
| `vw_somarcas_materials` | `SELECT mt.name::text AS material, mg.name AS grupo_material, count(DISTINCT p.id) AS total_produtos, sum( CASE WHEN pv.stock_quantity > 0 THEN 1 ELSE 0 END) AS produtos_com_estoque, COALESCE(sum(pv.stock_quantity), 0::bigint) AS estoque_total, round(avg(pm.percentage), 1) AS percentual_medio, min(p. …` |
| `vw_somarcas_pending` | `SELECT "id", "supplier_reference" AS "sku", ("raw_data" ->> 'titulo'::"text") AS "titulo", (("raw_data" ->> 'estoque'::"text"))::integer AS "estoque", (("raw_data" ->> 'preco_com_gravacao_com_impostos'::"text"))::numeric AS "preco", "imported_at" FROM "public"."supplier_products_raw" WHERE (("suppli …` |
| `vw_somarcas_stats` | `SELECT "count"(*) AS "total_produtos", "count"(*) FILTER (WHERE ((("raw_data" ->> 'estoque'::"text"))::integer > 0)) AS "com_estoque", "count"(*) FILTER (WHERE ((("raw_data" ->> 'estoque'::"text"))::integer = 0)) AS "sem_estoque", "count"(*) FILTER (WHERE (("raw_data" ->> 'produto_ativo'::"text") = …` |
| `vw_somarcas_sync_status` | `SELECT ( SELECT "count"(*) AS "count" FROM "public"."supplier_products_raw" WHERE ("supplier_products_raw"."supplier_id" = '841cd690-210a-422a-908c-7676828db272'::"uuid")) AS "total_raw", ( SELECT "count"(*) AS "count" FROM "public"."supplier_products_raw" WHERE (("supplier_products_raw"."supplier_i …` |
| `vw_source_channel_coverage` | `SELECT "s"."name" AS "fornecedor", "spr"."source_channel", "spr"."source_endpoint", "count"(*) AS "total_linhas", "count"(DISTINCT ("spr"."raw_data" ->> 'CodigoAmigavel'::"text")) FILTER (WHERE ("spr"."supplier_id" = 'd6718a29-e954-4c1b-bd84-03ea24884900'::"uuid")) AS "produtos_unicos_xbz", "sum"( C …` |
| `vw_spot_cf_health` | `WITH "image_stats" AS ( SELECT "count"(*) AS "total_images", "count"( CASE WHEN (("pi"."image_type")::"text" = 'main'::"text") THEN 1 ELSE NULL::integer END) AS "main_images", "count"( CASE WHEN (("pi"."created_at")::"date" = ANY (ARRAY['2026-02-04'::"date", '2026-02-06'::"date"])) THEN 1 ELSE NULL: …` |
| `vw_spot_color_health` | `SELECT "code", "api_color_id", "name", "hex_code", "is_active", "notes", CASE WHEN (("hex_code" IS NULL) OR (("hex_code")::"text" = ''::"text")) THEN '⚠️ SEM HEX'::"text" WHEN (("hex_code")::"text" !~ '^#[0-9A-Fa-f]{6}$'::"text") THEN '⚠️ HEX INVÁLIDO'::"text" ELSE '✅ OK'::"text" END AS "hex_status" …` |
| `vw_spot_color_separator_reference` | `SELECT "sistema", "contexto", "padrao", "exemplo", "separador", "observacao" FROM ( VALUES ('SPOT API SKU'::"text",'Webservice OptionalsComplete'::"text",'{ProdReference}-{ColorCode}'::"text",'11103-103'::"text",'hyphen'::"text",'Chave natural do Bronze'::"text"), ('supplier_sku Silver'::"text",'pro …` |
| `vw_spot_image_coverage` | `SELECT "p"."sku", "p"."name", "count"(DISTINCT "pv"."id") AS "total_variants", "count"(DISTINCT "pv"."color_code") AS "total_colors", "count"(DISTINCT "pi_main"."id") AS "main_images", "count"(DISTINCT CASE WHEN ("pi_any"."color_id" IS NOT NULL) THEN "pi_any"."color_id" ELSE NULL::"uuid" END) AS "co …` |
| `vw_spot_price_alerts` | `SELECT spr.supplier_sku, spr.raw_data ->> 'Name'::text AS name, spr.raw_data ->> 'Price1'::text AS price1_raw, spr.raw_data ->> '_price_alert'::text AS price_alert, p.cost_price AS gold_cost_price, p.sale_price AS gold_sale_price, p.is_active, spr.updated_at FROM supplier_products_raw spr JOIN suppl …` |
| `vw_stock_quantity_outliers` | `select vss.id as source_id, vss.variant_id, pv.product_id, p.sku as product_sku, p.name as product_name, vss.supplier_id, vsp.name as supplier_name, vss.quantity as current_quantity, greatest(coalesce(vss.next_quantity_1,0), coalesce(vss.next_quantity_2,0), coalesce(vss.next_quantity_3,0), coalesce( …` |
| `vw_super_filtro_health` | `SELECT 'gold_products'::"text" AS "metrica", ("count"(*))::"text" AS "valor", CASE WHEN ("count"(*) >= 7000) THEN '✅'::"text" ELSE '⚠️'::"text" END AS "status" FROM "public"."products" WHERE (("products"."is_active" = true) AND ("products"."is_deleted" = false)) UNION ALL SELECT 'gender_filled'::"te …` |
| `vw_supplier_category_coverage` | `SELECT "s"."id" AS "supplier_id", "s"."name" AS "supplier_name", "count"("sc"."id") AS "total_supplier_cats", "count"("scm"."id") AS "mapped_cats", ("count"("sc"."id") - "count"("scm"."id")) AS "unmapped_cats", "round"(((("count"("scm"."id"))::numeric * 100.0) / (NULLIF("count"("sc"."id"), 0))::nume …` |
| `vw_supplier_color_mappings` | `SELECT "s"."id" AS "supplier_id", "s"."name" AS "supplier_name", "s"."code" AS "supplier_code", "sc"."id" AS "supplier_color_id", "sc"."code" AS "supplier_color_code", "sc"."name" AS "supplier_color_name", "sc"."hex_code" AS "supplier_hex", "cv"."id" AS "promo_variation_id", "cv"."name" AS "promo_na …` |
| `vw_supplier_field_mappings_summary` | `SELECT "s"."code" AS "supplier_code", "s"."name" AS "supplier_name", "m"."target_table", "m"."source_field", "m"."source_path", "m"."target_field", "m"."transform_type", "m"."source_unit", "m"."target_unit", "m"."priority", "m"."is_active" FROM ("public"."supplier_field_mappings" "m" JOIN "public"." …` |
| `vw_supplier_mapping_statistics` | `SELECT "spm"."supplier_code", "count"(*) AS "total_mappings", "count"(DISTINCT "spm"."property_code") AS "unique_properties", "sum"( CASE WHEN "pd"."is_thermal_indicator" THEN 1 ELSE 0 END) AS "thermal_mappings", "array_agg"(DISTINCT "pd"."category" ORDER BY "pd"."category") FILTER (WHERE ("pd"."cat …` |
| `vw_supplier_products_raw_errors` | `SELECT "s"."name" AS "supplier_name", "spr"."supplier_reference", "spr"."process_errors", "spr"."imported_at", "spr"."updated_at" FROM ("public"."supplier_products_raw" "spr" JOIN "public"."suppliers" "s" ON (("s"."id" = "spr"."supplier_id"))) WHERE ("spr"."process_errors" IS NOT NULL) ORDER BY "spr …` |
| `vw_supplier_products_raw_status` | `SELECT s.id AS supplier_id, s.name AS supplier_name, count(*) AS total_produtos, count(*) FILTER (WHERE spr.status = 'processed'::supplier_raw_status) AS processados, count(*) FILTER (WHERE spr.status <> 'processed'::supplier_raw_status) AS pendentes, count(*) FILTER (WHERE spr.process_errors IS NOT …` |
| `vw_system_health_quick` | `SELECT 'generated_columns_product_variants'::text AS check_name, CASE WHEN (( SELECT count(*) AS count FROM information_schema.columns WHERE columns.table_schema::name = 'public'::name AND columns.table_name::name = 'product_variants'::name AND (columns.column_name::name = ANY (ARRAY['next_entry_dat …` |
| `vw_thermal_products` | `SELECT "p"."id", "p"."sku", "p"."supplier_reference", "p"."name", "p"."is_thermal", "string_agg"(DISTINCT "pd"."name_pt", ', '::"text" ORDER BY "pd"."name_pt") AS "thermal_properties", "array_agg"(DISTINCT "pd"."code" ORDER BY "pd"."code") AS "thermal_codes" FROM (("public"."products" "p" JOIN "publ …` |
| `vw_xbz_products_by_category` | `SELECT ("raw_data" ->> 'web_tipo'::"text") AS "categoria", ("raw_data" ->> 'web_sub_tipo'::"text") AS "subcategoria", "count"(*) AS "total_produtos", "round"("avg"((("raw_data" ->> 'preco_venda'::"text"))::numeric), 2) AS "preco_medio" FROM "public"."supplier_products_raw" WHERE ("supplier_id" = 'd2 …` |
| `vw_xbz_products_by_color` | `SELECT ("raw_data" ->> 'cor_web_principal'::"text") AS "cor", "count"(*) AS "total_produtos", "round"("avg"((("raw_data" ->> 'preco_venda'::"text"))::numeric), 2) AS "preco_medio" FROM "public"."supplier_products_raw" WHERE (("supplier_id" = 'd2734e23-d633-4819-bb15-e51aa44e2118'::"uuid") AND (("raw …` |
| `vw_xbz_products_stats` | `SELECT "count"(*) AS "total_produtos", "count"( CASE WHEN ("status" = 'processed'::"public"."supplier_raw_status") THEN 1 ELSE NULL::integer END) AS "processados", "count"( CASE WHEN ("status" <> 'processed'::"public"."supplier_raw_status") THEN 1 ELSE NULL::integer END) AS "pendentes", "count"( CAS …` |
| `vw_xbz_produtos_sem_imagem` | `SELECT p.id AS product_id, p.supplier_reference, p.sku, p.name, p.stock_quantity, p.cost_price, p.sale_price, p.is_active, p.created_at::date AS criado_em, p.updated_at::date AS atualizado_em, COALESCE(spr.raw_data ->> 'ImageLink'::text, '(sem Bronze)'::text) AS image_link_bronze, COALESCE(spr.site_ …` |
| `vw_xbz_scraping_status` | `WITH "base" AS ( SELECT ("supplier_products_raw"."raw_data" ->> 'CodigoAmigavel'::"text") AS "codigo_pai", "supplier_products_raw"."site_status", "supplier_products_raw"."site_scraped_at", "supplier_products_raw"."site_attempts", "supplier_products_raw"."site_last_error", "supplier_products_raw"."si …` |
| `supplier_stricker.v_customization_by_technique` | `SELECT "technique_code", "technique_name", "count"(DISTINCT "prod_reference") AS "products_count", "count"(*) AS "options_count", "avg"(("area_width_cm" * "area_height_cm")) AS "avg_area_cm2", "min"("price") AS "min_price", "max"("price") AS "max_price" FROM "supplier_stricker"."customization_option …` |
| `supplier_stricker.v_images_by_product` | `SELECT "p"."prod_reference", "p"."name", "p"."main_image", "p"."optional_image_1", "p"."optional_image_2", "o"."sku", "o"."color_name", "o"."image_1", "o"."image_2", "o"."image_3", "o"."image_4", "o"."image_5", "o"."image_6", "o"."image_7" FROM ("supplier_stricker"."products" "p" LEFT JOIN "supplier …` |
| `supplier_stricker.v_products_complete` | `SELECT "p"."id", "p"."prod_reference", "p"."name", "p"."description", "p"."brand", "p"."type_name", "p"."subtype_name", "p"."is_stockout", "p"."main_image", "count"("o"."id") AS "total_variants", "count"(DISTINCT "o"."color_code") AS "total_colors", "min"("o"."price_1") AS "min_price", "max"("o"."pr …` |
| `supplier_stricker.v_stock_by_product` | `SELECT "p"."prod_reference", "p"."name", "count"(DISTINCT "o"."sku") AS "total_skus", "sum"("s"."stock_quantity") AS "total_stock", "min"("s"."stock_quantity") AS "min_stock_sku", "max"("s"."stock_quantity") AS "max_stock_sku", "bool_or"(("s"."stock_quantity" > 0)) AS "has_stock", "min"("s"."next_da …` |
| `v_full_scope_grants` | `SELECT sual.id AS audit_id, sual.created_at AS granted_at, sual.user_id AS granted_to_user_id, p.full_name AS granted_to_name, u.email AS granted_to_email, sual.action AS step_up_action, (sual.metadata->>'operation') AS operation, (sual.metadata->>'key_id')::uuid AS key_id, (sual.metadata->>'key_pre …` |
| `vault.decrypted_secrets` | `select id, name, secret as decrypted_secret, description, created_at from vault.secrets` |
| `v_color_hierarchy` | `SELECT cg.id AS group_id, cg.name AS group_name, cg.slug AS group_slug, cg.hex_code AS group_hex, cg.sort_order AS group_sort, cv.id AS variation_id, cv.name AS variation_name, cv.slug AS variation_slug, cv.hex_code AS variation_hex, cv.sort_order AS variation_sort FROM color_groups cg LEFT JOIN col …` |
| `v_product_novelties` | `SELECT n.id AS novelty_id, n.product_id, p.name AS product_name, p.sku AS product_sku, p.description AS product_description, p.price AS base_price, p.images[1] AS product_image, n.supplier_id, n.supplier_code, n.supplier_product_code, p.supplier_name, p.category_id, p.category_name, n.detected_at, n …` |
| `slow_queries_view` | `SELECT pg_stat_statements.userid::regrole::text AS "user", pg_stat_statements.dbid, pg_stat_statements.queryid, left(pg_stat_statements.query, 200) AS query_snippet, pg_stat_statements.calls, round((pg_stat_statements.total_exec_time / pg_stat_statements.calls)::numeric, 2) AS avg_ms, round(pg_stat_ …` |
| `v_products_public` | `SELECT p.id, p.name, p.description, p.sku, p.category_id, p.supplier_id, NULL::numeric AS cost_price, p.sale_price, p.stock_quantity, p.is_active AS active, p.created_at, p.updated_at, NULL::numeric AS suggested_price, CASE WHEN ((p.length_cm IS NOT NULL) OR (p.width_cm IS NOT NULL) OR (p.height_cm …` |
| `somarcas_catalogo_publico` | `SELECT id, raw_data ->> 'codigo' AS codigo, raw_data ->> 'titulo' AS titulo, raw_data ->> 'descricao' AS descricao, raw_data ->> 'url_foto' AS url_foto, raw_data -> 'matriz_de_fotos_adicionais' AS fotos_adicionais, raw_data -> 'matriz_de_categorias' AS categorias, raw_data -> 'produtos_similares' AS …` |
| `analytics.mv_stock_velocity` | `WITH latest_per_vss AS ( SELECT DISTINCT ON (sd.variant_supplier_source_id) sd.variant_supplier_source_id, sd.supplier_id, sd.supplier_branch_id, sd.variant_id, sd.product_id, sd.stock_close AS current_stock, sd.cost_price_close AS current_price, sd.summary_date AS last_update_date FROM stock_daily_ …` |
| `color_analysis_staging` | `SELECT * FROM archive.color_analysis_staging` |
| `import_staging_images` | `SELECT * FROM archive.import_staging_images` |
| `scraper_images_staging` | `SELECT * FROM archive.scraper_images_staging` |
| `sm_images_staging` | `SELECT * FROM archive.sm_images_staging` |
| `xbz_gallery_staging` | `SELECT * FROM archive.xbz_gallery_staging` |
| `archive.v_import_staging_by_product` | `SELECT s.parsed_sku, p.name AS product_name, count(*) AS total_images, count(*) FILTER (WHERE s.status::text = 'completed') AS completed, count(*) FILTER (WHERE s.status::text = 'pending') AS pending, count(*) FILTER (WHERE s.status::text = ANY ( ARRAY['upload_error'::varchar,'insert_error'::varchar …` |
| `archive.v_import_staging_progress` | `SELECT status, count(*) AS total, round((count(*)::numeric * 100.0) / sum(count(*)) OVER (), 2) AS percentual FROM archive.import_staging_images GROUP BY status ORDER BY CASE status WHEN 'completed' THEN 1 WHEN 'uploaded' THEN 2 WHEN 'extracted' THEN 3 WHEN 'pending' THEN 4 WHEN 'already_exists'THEN …` |
| `v_n8n_sync_errors` | `SELECT id, sync_type, media_type, product_id, source_url, error_message, retry_count, created_at FROM archive.media_sync_log WHERE ((status)::text = 'error'::text) ORDER BY created_at DESC LIMIT 100` |
| `v_n8n_sync_success_recent` | `SELECT id, sync_type, media_type, product_id, cloudflare_id, destination_url, file_size_bytes, processing_time_ms, created_at FROM archive.media_sync_log WHERE ((status)::text = 'success'::text) ORDER BY created_at DESC LIMIT 100` |
| `v_n8n_sync_summary` | `SELECT 'products_total'::text AS metric, (count(*))::text AS value FROM products WHERE is_active = true UNION ALL SELECT 'products_with_images'::text, (count(DISTINCT product_images.product_id))::text FROM product_images WHERE is_active = true UNION ALL SELECT 'products_without_images'::text, ((SELE …` |
| `mv_product_leaf_category` | `SELECT DISTINCT ON (pca.product_id) pca.product_id, c.id AS leaf_category_id, c.name AS leaf_category_name, c.level AS leaf_category_level, c.parent_id AS leaf_category_parent_id, c.slug AS leaf_category_slug, CASE WHEN p.main_category_id IS NULL THEN c.id WHEN c.id = p.main_category_id THEN c.id WH …` |
| `v_ai_function_routing_effective` | `SELECT r.id AS routing_id, r.function_name, r.is_active, r.required_capabilities, r.request_overrides, r.primary_model_id, pm.model_id AS primary_model, pm.capabilities AS primary_capabilities, pm.provider_id AS primary_provider_id, pp.slug AS primary_provider_slug, pm.is_active AS primary_active, p …` |
| `mv_stock_rupture_alert` | `WITH ema_calc AS ( SELECT sv.variant_supplier_source_id AS vss_id, sv.variant_id, sv.supplier_id, sv.current_stock, sv.current_price, sv.velocity_trend, sv.active_days_30d, sv.days_to_stockout, CASE WHEN sv.current_stock <= 10 AND GREATEST( 0.01, CASE WHEN sv.avg_daily_depletion_7d > 0 AND sv.avg_da …` |
| `mv_supplier_reliability` | `WITH events_base AS ( SELECT supplier_id, resolution, promised_date, delay_days, fulfillment_ratio, GREATEST(0::numeric, 1.0 - GREATEST(0::numeric, COALESCE(delay_days,0)::numeric) / 14.0) AS pontuality_score, LEAST(1.0::numeric, COALESCE(fulfillment_ratio, 0)) AS fulfillment_score FROM public.suppl …` |
| `v_health_gravacao` | `WITH tecnicas AS ( SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE ativo) AS ativas, COUNT(*) FILTER (WHERE NOT ativo) AS inativas, COUNT(*) FILTER (WHERE ativo AND NOT EXISTS ( SELECT 1 FROM tabela_preco_gravacao_oficial_faixa f WHERE f.tabela_preco_gravacao_id = t.id )) AS ativas_sem_faixa FROM t …` |
| `v_audit_paradoxos_gravacao` | `WITH p1 AS ( SELECT 'P1'::text AS codigo_paradoxo, 'Técnica ativa sem faixas de preço'::text AS descricao, t.codigo_tabela, t.nome, t.grupo_tecnica, NULL::text AS produto_sku, NULL::text AS location_code, NULL::text AS detalhe, 'ALTO'::text AS severidade FROM tabela_preco_gravacao_oficial t WHERE t. …` |

### G.3 Funções de cálculo/decisão no código

- **shouldSkipCache(request)** — `public/sw.js`
  ```
  const url = new URL(request.url); if (url.hostname.includes('.supabase.co')) return true; if (request.headers.has('Authorization')) return true; if (request.method !== 'GET') return true; return false;
  ```
- **generateToken()** — `recovery/src-legacy/src/components/collections/ShareCollectionDialog.tsx`
  ```
  setBusy(true); try { const expires = new Date(); expires.setDate(expires.getDate() + 30); const { data, error } = await supabase .from("collections") .update({ share_token: crypto.randomUUID(), share_expires_at: expires.toISOString(), is_public: true, }) .eq("id", collectionId) .select("share_token, share_expires_at, is_public") .single(); if (error) throw error; updateCollection(collectionId, { shareToken: data.share_token, shareExpiresAt: data.share_expires_at, isPublic: true, }); const url = …
  ```
- **generateLink()** — `recovery/src-legacy/src/components/compare/ShareComparisonDialog.tsx`
  ```
  setGenerating(true); try { const { data: userData } = await supabase.auth.getUser(); if (!userData.user) { toast.error("Faça login para compartilhar"); return; } const days = parseInt(expiresIn, 10); const expiresAt = new Date(Date.now() + days * 86400000).toISOString(); const { data, error } = await supabase .from("user_comparisons") .insert({ user_id: userData.user.id, client_id: clientId ?? null, client_name: clientName ?? null, items: JSON.parse(JSON.stringify(compareItems)), is_public: true …
  ```
- **GenerateButton({ onClick, isGenerating, disabled = false, hasAllRequirements = true, label = "Gerar Mockup com IA", className, }: Gener)** — `recovery/src-legacy/src/components/mockup/GenerateButton.tsx`
  ```
  const isReady = hasAllRequirements && !disabled && !isGenerating; return ( <motion.div whileHover={isReady ? { scale: 1.02 } : undefined} whileTap={isReady ? { scale: 0.98 } : undefined} className={cn("relative", className)} > {isReady && ( <motion.span aria-hidden className="absolute inset-0 rounded-md bg-primary/40 blur-md" animate={{ opacity: [0.3, 0.7, 0.3] }} transition={{ duration: 2, repeat: Infinity }} /> )} <Button type="button" size="lg" onClick={onClick} disabled={disabled || isGenera …
  ```
- **PriceResultV51({ productName, productPrice, quantity, priceData, showDetails = true, }: PriceResultV51Props)** — `recovery/src-legacy/src/components/pricing/simulator/PriceResultV51.tsx`
  ```
  const [copied, setCopied] = useState(false); // Cálculos derivados const productTotal = productPrice * quantity; const grandTotal = productTotal + priceData.total_price; const unitTotal = grandTotal / quantity; const handleCopyCode = () => { navigator.clipboard.writeText(priceData.codigo_orcamento); setCopied(true); toast.success('Código copiado!'); setTimeout(() => setCopied(false), 2000); }; return ( <Card className="border-primary/30 bg-primary/5"> <CardHeader className="pb-3"> <div className …
  ```
- **calculate()** — `recovery/src-legacy/src/components/pricing/simulator/QuantityAndResult.tsx`
  ```
  setIsCalculating(true); setError(null); try { // Usar o ID da técnica como ID da área const result = await calculatePrice(technique.id, quantity, colors); if (result?.success) { setPriceData(result); } else { setError('Erro ao calcular preço'); setPriceData(null); } } catch (err) { setError(err instanceof Error ? err.message : 'Erro desconhecido'); setPriceData(null); } finally { setIsCalculating(false); }
  ```
- **formatPrice(price: number)** — `recovery/src-legacy/src/components/products/EnhancedProductCard.tsx`
  ```
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", }).format(price);
  ```
- **formatCurrency(value: number)** — `recovery/src-legacy/src/components/quotes/AdminTemplatesManager.tsx`
  ```
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  ```
- **calculateTotal(template: QuoteTemplate)** — `recovery/src-legacy/src/components/quotes/AdminTemplatesManager.tsx`
  ```
  const itemsTotal = template.items_data.reduce((sum, item) => { const personalizationCost = item.personalizations?.reduce((pSum, p) => pSum + (p.unitCost || 0) * item.quantity + (p.setupCost || 0), 0) || 0; return sum + item.quantity * item.unitPrice + personalizationCost; }, 0); const discountValue = template.discount_percent > 0 ? itemsTotal * (template.discount_percent / 100) : template.discount_amount; return itemsTotal - discountValue;
  ```
- **formatCurrency(value: number)** — `recovery/src-legacy/src/components/quotes/QuoteTemplateForm.tsx`
  ```
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", }).format(value);
  ```
- **calculateTotal()** — `recovery/src-legacy/src/components/quotes/QuoteTemplateForm.tsx`
  ```
  const itemsTotal = (formData.items_data || []).reduce((sum, item) => { const itemBase = item.quantity * item.unitPrice; const personalizationCost = item.personalizations?.reduce((pSum, p) => { return pSum + (p.unitCost || 0) * item.quantity + (p.setupCost || 0); }, 0) || 0; return sum + itemBase + personalizationCost; }, 0); const discountValue = formData.discount_percent && formData.discount_percent > 0 ? itemsTotal * (formData.discount_percent / 100) : formData.discount_amount || 0; return ite …
  ```
- **formatCurrency(value: number)** — `recovery/src-legacy/src/components/quotes/QuoteTemplatesList.tsx`
  ```
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", }).format(value);
  ```
- **calculateTemplateTotal(template: QuoteTemplate)** — `recovery/src-legacy/src/components/quotes/QuoteTemplatesList.tsx`
  ```
  const itemsTotal = template.items_data.reduce((sum, item) => { const itemBase = item.quantity * item.unitPrice; const personalizationCost = item.personalizations?.reduce((pSum, p) => { return pSum + (p.unitCost || 0) * item.quantity + (p.setupCost || 0); }, 0) || 0; return sum + itemBase + personalizationCost; }, 0); const discountValue = template.discount_percent > 0 ? itemsTotal * (template.discount_percent / 100) : template.discount_amount; return itemsTotal - discountValue;
  ```
- **generateDeviceFingerprint()** — `recovery/src-legacy/src/hooks/useDeviceDetection.ts`
  ```
  const components = [ navigator.userAgent, navigator.language, navigator.platform, screen.width, screen.height, screen.colorDepth, new Date().getTimezoneOffset(), navigator.hardwareConcurrency || 'unknown', (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 'unknown', ]; const fingerprint = components.join('|'); // Simple hash function let hash = 0; for (let i = 0; i < fingerprint.length; i++) { const char = fingerprint.charCodeAt(i); hash = ((hash << 5) - hash) + char; hash = h …
  ```
- **mapPriceResponseToFlat(resp: Record<string, unknown>)** — `recovery/src-legacy/src/hooks/useGravacaoPriceV2.ts`
  ```
  return adaptPriceResponse(resp);
  ```
- **calculateCustomizationPrice(params: CalculatePriceParams)** — `recovery/src-legacy/src/hooks/useGravacaoPriceV2.ts`
  ```
  const result = await invokeExternalRpc<CustomizationPriceResponse>( 'fn_get_customization_price', { p_area_id: params.areaId, p_quantidade: params.quantidade, p_num_cores: params.numCores ?? 1, p_largura_cm: params.larguraCm ?? null, p_altura_cm: params.alturaCm ?? null, } ); return adaptPriceResponse(result);
  ```
- **generateMockup()** — `recovery/src-legacy/src/hooks/useMockupGenerator.ts`
  ```
  const areasWithLogos = personalizationAreas.filter((a) => a.logoPreview); if (!selectedClient || !productSelection || !selectedTechnique || areasWithLogos.length === 0) { toast.error('Selecione empresa, produto, técnica e faça upload de pelo menos um logo'); return; } const productImage = getProductImage(); if (!productImage) { toast.error('O produto selecionado não possui imagem'); return; } setIsLoading(true); setGeneratedMockup(null); setGeneratedBatchMockups([]); setGenerationError(null); se …
  ```
- **calcDaysRemaining(createdAt: string)** — `recovery/src-legacy/src/hooks/useNovelties.ts`
  ```
  const created = new Date(createdAt).getTime(); const now = Date.now(); const elapsed = Math.floor((now - created) / (1000 * 60 * 60 * 24)); return Math.max(0, NOVELTY_WINDOW_DAYS - elapsed);
  ```
- **calculateMatchScore(source: Product, candidate: Product)** — `recovery/src-legacy/src/hooks/useProductMatch.ts`
  ```
  score: number; reasons: string[]
  ```
- **calculateNextRun(frequency: ReportFrequency)** — `recovery/src-legacy/src/hooks/useScheduledReports.ts`
  ```
  const now = new Date(); switch (frequency) { case 'daily': return new Date(now.getTime() + 24 * 60 * 60 * 1000); case 'weekly': return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); case 'monthly': { const next = new Date(now); next.setMonth(next.getMonth() + 1); return next; } }
  ```
- **calculateNameSimilarity(name1: string, name2: string)** — `recovery/src-legacy/src/hooks/useSupplierComparison.ts`
  ```
  if (!name1?.trim() || !name2?.trim()) return 0; const words1 = name1.toLowerCase().split(/\s+/).filter(w => w.length >= 3 && !STOP_WORDS.has(w)); const words2 = name2.toLowerCase().split(/\s+/).filter(w => w.length >= 3 && !STOP_WORDS.has(w)); if (words1.length === 0 || words2.length === 0) return 0; const commonWords = words1.filter((word) => words2.some((w) => w.includes(word) || word.includes(w)) ); return commonWords.length / Math.max(words1.length, words2.length);
  ```
- **fetchPriceOptions()** — `recovery/src-legacy/src/hooks/useTechniquePricing.ts`
  ```
  setIsLoading(true); setError(null); try { // Buscar todas as tabelas que contêm o código da técnica const { data, error: invokeError } = await supabase.functions.invoke('external-db-bridge', { body: { table: 'customization_price_tables', operation: 'select', select: 'id,table_code,table_code_option,table_fullcode,customization_type_name,max_colors,max_area_width_cm,max_area_height_cm,price_by_color,price_by_area,setup_price,handling_price', filters: { is_active: true }, limit: 100, }, }); if (in …
  ```
- **calculateRecommendationScore(technique: Technique, keywords: string[],)** — `recovery/src-legacy/src/hooks/useTechniqueRecommendations.ts`
  ```
  score: number; matchedKeywords: string[]; reason: string
  ```
- **extractPriceTiers(table: CustomizationPriceTable)** — `recovery/src-legacy/src/hooks/useTecnicasUnificadas.ts`
  ```
  const tiers: PriceTier[] = []; for (let i = 1; i <= 15; i++) { const minQty = table[`min_qty_${i}`] as number | undefined; const price = table[`price_${i}`] as number | undefined; const sla = table[`sla_${i}`] as number | undefined; if (minQty !== undefined && minQty !== null && price !== undefined && price !== null) { const nextMinQty = table[`min_qty_${i + 1}`] as number | undefined; const maxQty = nextMinQty ? nextMinQty - 1 : null; tiers.push({ tierIndex: i, minQuantity: minQty, maxQuantity: …
  ```
- **calculatePriceForQuantityLegacy(table: CustomizationPriceTable, quantity: number,)** — `recovery/src-legacy/src/hooks/useTecnicasUnificadas.ts`
  ```
  const tiers = extractPriceTiers(table); if (tiers.length === 0) return null; let selectedTier = tiers[0]; for (const tier of tiers) { if (quantity >= tier.minQuantity) { selectedTier = tier; } } const unitPrice = selectedTier.unitPrice; const totalPrice = unitPrice * quantity; const setupPrice = table.setup_price || 0; const handlingPrice = table.handling_price || 0; const grandTotal = totalPrice + setupPrice + handlingPrice; const minTierPrice = tiers[0].unitPrice; const savingsPerUnit = minTie …
  ```
- **calculateColorSummary(variants: VariantWithStock[], stockEntries: StockEntry[])** — `recovery/src-legacy/src/hooks/useVariantSupplierSources.ts`
  ```
  const colorMap = new Map<string, ColorSummary>(); // Agregar estoque atual por cor for (const v of variants) { const name = v.color_name || 'Sem cor'; const existing = colorMap.get(name); if (existing) { existing.currentStock += v.stock_quantity || 0; } else { colorMap.set(name, { name, hex: v.color_hex, thumbnail: v.selected_thumbnail, currentStock: v.stock_quantity || 0, incomingTotal: 0, incomingCount: 0, }); } } // Agregar previsões de reposição por cor for (const entry of stockEntries) { co …
  ```
- **generateSlug(nome: string)** — `recovery/src-legacy/src/hooks/gravacao/useVariantesGravacao.ts`
  ```
  return nome .toLowerCase() .normalize('NFD') .replace(/[\u0300-\u036f]/g, '') .replace(/[^a-z0-9]+/g, '-') .replace(/(^-|-$)/g, '');
  ```
- **generateKitOgImage(input: KitOgInput)** — `recovery/src-legacy/src/lib/kit-og-image.ts`
  ```
  if (typeof document === "undefined") return null; try { const canvas = document.createElement("canvas"); canvas.width = 1200; canvas.height = 630; const ctx = canvas.getContext("2d"); if (!ctx) return null; const color = input.color && /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : "#3B82F6"; // Background gradient diagonal const grad = ctx.createLinearGradient(0, 0, 1200, 630); grad.addColorStop(0, color); grad.addColorStop(1, shade(color, -30)); ctx.fillStyle = grad; ctx.fillRect(0, 0, 12 …
  ```
- **validateAndRedirect(userId: string, email: string)** — `recovery/src-legacy/src/pages/Auth.tsx`
  ```
  try { const ipValidation = await validateIPForAuthenticatedUser(userId); if (!ipValidation.isAllowed && ipValidation.hasRestrictions) { await signOut(); const reason = ipValidation.reason || 'access_blocked'; await logLoginAttempt(email, userId, false, `${reason}: ${ipValidation.error}`); setIpBlocked(true); setBlockedIP(ipValidation.currentIP); toast({ variant: 'destructive', title: 'Acesso Bloqueado', description: ipValidation.error || `Seu IP (${ipValidation.currentIP}) não está autorizado.`, …
  ```
- **formatCurrency(value: number)** — `recovery/src-legacy/src/pages/ComparePage.tsx`
  ```
  
  ```
- **PriceSimulatorPage()** — `recovery/src-legacy/src/pages/PriceSimulatorPage.tsx`
  ```
  return ( <MainLayout> <PageSEO title="Simulador de Preços" description="Simule preços de brindes com personalização, quantidades e custos." path="/simulador-precos" /> <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8"> {/* Hero Header — #1 */} <div className="flex flex-col gap-1"> <h1 data-testid="page-title-simulador-precos" className="font-display text-2xl font-bold tracking-tight text-foreground sm:tex …
  ```
- **formatCurrency(value: number)** — `recovery/src-legacy/src/pages/QuotesListPage.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', }).format(value);
  ```
- **formatPrice(price: number)** — `recovery/src-legacy/src/pages/product-detail/ProductDetailHero.tsx`
  ```
  
  ```
- **formatPrice(value: number)** — `recovery/src-legacy/src/pages/product-match/MatchCards.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **formatPrice(value: number)** — `recovery/src-legacy/src/pages/product-match/ProductSearchPanel.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **formatCurrency(value: number)** — `recovery/src-legacy/src/pages/quote-view/QuoteActionHandlers.ts`
  ```
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  ```
- **calcPersTotal(totalCost: number, qty: number)** — `recovery/src-legacy/src/pages/quote-view/QuoteActionHandlers.ts`
  ```
  if (qty <= 0) return totalCost; const roundedUnit = Math.round((totalCost / qty) * 100) / 100; return Math.round(roundedUnit * qty * 100) / 100;
  ```
- **formatCurrency(value: number)** — `recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **drawPriceBreakdown(doc: jsPDF, kitState: KitState, kitQuantity: number, y: number,)** — `recovery/src-legacy/src/utils/kitPdfGenerator.ts`
  ```
  const { box, items, personalization } = kitState; const breakdown = generatePriceBreakdown(box, items, personalization, kitQuantity); const pricing = calculateTotalKitPrice(box, items, personalization, kitQuantity); y = drawSectionTitle(doc, 'Detalhamento de Preços', y); const rows = breakdown.map((item) => [ item.isPersonalization ? ` ↳ ${item.label}` : item.label, item.quantity ? String(item.quantity) : '-', formatCurrency(item.unitPrice), formatCurrency(item.totalPrice), ]); autoTable(doc, { …
  ```
- **generateKitPDF(options: KitPdfOptions)** — `recovery/src-legacy/src/utils/kitPdfGenerator.ts`
  ```
  const { kitState, kitQuantity, kitName } = options; const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }); let y = drawHeader(doc, kitName, 0, options.orgName, options.orgLogoUrl, kitState.identity); // KPI cards y = drawKpiCards(doc, kitState, kitQuantity, y); // Composition section y = drawSectionTitle(doc, 'Composição do Kit', y); y = drawCompositionTable(doc, kitState, y); // Box info line if (kitState.box) { doc.setFontSize(7); doc.setFont('helvetica', 'normal'); doc. …
  ```
- **validateImportedTemplates(data: unknown)** — `recovery/src-legacy/src/utils/templateExport.ts`
  ```
  if (!data || typeof data !== 'object') return null; const obj = data as Record<string, unknown>; if (!obj.version || !obj.templates || !Array.isArray(obj.templates)) { return null; } // Validate each template has required fields for (const template of obj.templates) { if (typeof template !== 'object' || !template) return null; const t = template as Record<string, unknown>; if (!t.name || typeof t.name !== 'string') return null; } return data as ExportedTemplate;
  ```
- **DiscountApprovalAuditTrail({ requestId, defaultOpen = false }: Props)** — `src/components/admin/DiscountApprovalAuditTrail.tsx`
  ```
  const [search, setSearch] = useState(''); const { data, isLoading } = useQuery({ queryKey: ['discount-approval-audit', requestId], queryFn: async () => { const { data: rows, error } = await supabase // rls-allow: SELECT permitido a admin/supervisor/seller dono via policy daa_select_scope .from('discount_approval_audit') .select( 'id, event, actor_role, actor_id, requested_discount_percent, max_allowed_percent, real_discount_percent, admin_notes, seller_notes, created_at, actor:actor_id(full_name …
  ```
- **DiscountApprovalFilterBar({ value, onChange, sellers, totalCount, filteredCount, }: Props)** — `src/components/admin/DiscountApprovalFilterBar.tsx`
  ```
  const ids = { search: useId(), seller: useId(), status: useId(), min: useId(), max: useId(), from: useId(), to: useId(), }; const patch = (p: Partial<DiscountApprovalFilters>) => onChange({ ...value, ...p }); const isDirty = value.search !== '' || value.sellerId !== 'all' || value.status !== EMPTY_FILTERS.status || value.minPercent !== null || value.maxPercent !== null || value.dateFrom !== '' || value.dateTo !== ''; return ( <div className="space-y-3 rounded-lg border border-border/40 bg-muted/ …
  ```
- **DiscountApprovalHeaderBadge()** — `src/components/admin/DiscountApprovalHeaderBadge.tsx`
  ```
  // FIX 2026-06-18 (BUG-DAR-401): adicionado rolesLoaded para evitar race condition. // Sem rolesLoaded, isAdmin podia ser true antes do JWT estar anexado ao // supabase-js client, fazendo a query disparar com anon key → HTTP 401. // rolesLoaded=true garante que fetchUserData completou, portanto o JWT já // está no cliente e a request vai como authenticated → HTTP 200 com RLS. const { isAdmin, rolesLoaded } = useAuth(); const navigate = useNavigate(); const { data: count = 0 } = useQuery({ queryK …
  ```
- **DiscountApprovalQueue()** — `src/components/admin/DiscountApprovalQueue.tsx`
  ```
  const { isAdmin, rolesLoaded, user } = useAuth(); const qc = useQueryClient(); const [notes, setNotes] = useState<Record<string, string>>({}); const [processingId, setProcessingId] = useState<string | null>(null); const [searchParams] = useSearchParams(); const highlightedId = searchParams.get('request'); const highlightedRef = useRef<HTMLDivElement | null>(null); const [filters, setFilters] = useState<DiscountApprovalFilters>(EMPTY_FILTERS); // Paginação cursorada por created_at: cada página tr …
  ```
- **DiscountManagementPanel()** — `src/components/admin/DiscountManagementPanel.tsx`
  ```
  const navigate = useNavigate(); const { limits, isLoading: limitsLoading, fetchAllLimits, setLimit, deleteLimit, } = useSellerDiscountLimits(); const { pendingRequests, isLoading: requestsLoading, fetchPendingRequests, respondToApproval, } = useDiscountApproval(); const [sellers, setSellers] = useState<SellerProfile[]>([]); const [searchTerm, setSearchTerm] = useState(''); const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>('all'); const [editDialog, setEditDialog] = useState<{ …
  ```
- **formatCurrency(v: number)** — `src/components/admin/DiscountManagementPanel.tsx`
  ```
  
  ```
- **DiscountMarginAlert({ quoteId }: { quoteId: string })** — `src/components/admin/DiscountMarginAlert.tsx`
  ```
  const { data, isLoading, isError } = useQuery({ queryKey: ['discount-margin-alert', quoteId], retry: 0, queryFn: async () => { const { data: row, error } = await supabase.rpc('quote_margin_alert', { p_quote_id: quoteId, }); if (error) throw error; return marginAlertSchema.parse(row); }, }); if (isLoading) return <p className="text-xs text-muted-foreground">Calculando a margem…</p>; if (isError || !data?.custo_disponivel) { return ( <p className="flex items-center gap-1.5 text-xs text-muted-foreg …
  ```
- **DiscountNotificationFilterPanel()** — `src/components/admin/DiscountNotificationFilterPanel.tsx`
  ```
  const { user, isAdmin, rolesLoaded } = useAuth(); const qc = useQueryClient(); const [sellerId, setSellerId] = useState<string>('all'); const [minPct, setMinPct] = useState<string>(''); const [maxPct, setMaxPct] = useState<string>(''); const [onlyUnread, setOnlyUnread] = useState<boolean>(true); const { data, isLoading } = useQuery({ queryKey: ['discount-notifications', user?.id], queryFn: async () => { if (!user) return [] as DiscountNotification[]; const { data: rows, error } = await supabase …
  ```
- **applyRepair()** — `src/components/admin/OwnershipRepairDialog.tsx`
  ```
  if (!preview) return; setConfirmRepairOpen(true);
  ```
- **validateDefinition(values: DefinitionFormValues, opts: { isNew: boolean; takenSlugs: readonly string[] },)** — `src/components/admin/attributes-manager/attributeUtils.ts`
  ```
  const errors: FormErrors<DefinitionFormValues> = {}; if (!values.name.trim()) errors.name = 'Informe o nome'; else if (opts.isNew) { const slug = slugifyAttribute(values.name); if (!slug) errors.name = 'Use letras ou números no nome'; else if (opts.takenSlugs.some((s) => s.toLowerCase() === slug)) { errors.name = `Já existe um atributo com a chave "${slug}"`; } } if (!values.display_name.trim()) errors.display_name = 'Informe o rótulo exibido'; if (!values.group_id) errors.group_id = 'Escolha um …
  ```
- **validateGroup(values: GroupFormValues, opts: { isNew: boolean; takenSlugs: readonly string[] },)** — `src/components/admin/attributes-manager/attributeUtils.ts`
  ```
  const errors: FormErrors<GroupFormValues> = {}; if (!values.name.trim()) errors.name = 'Informe o nome'; else if (opts.isNew) { const slug = slugify(values.name); if (!slug) errors.name = 'Use letras ou números no nome'; else if (opts.takenSlugs.some((s) => s.toLowerCase() === slug)) { errors.name = `Já existe um grupo com a chave "${slug}"`; } } return errors;
  ```
- **validateAutoTagRule(form: AutoTagRuleForm, knownTagSlugs: ReadonlySet<string>,)** — `src/components/admin/auto-tag-rules/autoTagRuleModel.ts`
  ```
  const errors: AutoTagRuleErrors = {}; if (form.rule_name.trim() === '') errors.rule_name = 'Informe um nome para a regra.'; if (!OPERATORS_BY_TYPE[form.rule_type].includes(form.condition_operator)) { errors.condition_operator = 'Operador inválido para este tipo de regra.'; } if (form.tag_slug === '') errors.tag_slug = 'Escolha a tag que a regra aplica.'; else if (!knownTagSlugs.has(form.tag_slug)) errors.tag_slug = 'Essa tag não existe ou está inativa.'; const priority = parseNumber(form.priorit …
  ```
- **valorCompleto(valor: LinhaTabela[string])** — `src/components/admin/backend-data/BackendRowSheet.tsx`
  ```
  if (valor === null || valor === undefined) return '—'; if (typeof valor === 'object') return JSON.stringify(valor, null, 2); if (typeof valor === 'boolean') return valor ? 'sim' : 'não'; return String(valor);
  ```
- **invalidate()** — `src/components/admin/badges-manager/useBadgesManager.ts`
  ```
  void qc.invalidateQueries({ queryKey: QK });
  ```
- **validateSecret(name: string, value: string)** — `src/components/admin/connections/secretValidators.ts`
  ```
  const rule = SECRET_VALIDATORS[name] ?? DEFAULT_RULE; if (value.length === 0) { return { ok: false, hint: rule.hint }; } // Guarda inviolável: sufixo mascarado exige exatamente 4 caracteres. // Aplicada antes do validador específico para garantir mensagem clara // mesmo em secrets com regras customizadas. if (value.length < MIN_SUFFIX_LENGTH) { return { ok: false, message: `Valor muito curto: ${value.length} ${value.length === 1 ? 'caractere' : 'caracteres'}. O sufixo mascarado (••••XXXX) exige …
  ```
- **validateSecretName(name: string)** — `src/components/admin/connections/secretWhitelist.ts`
  ```
  const trimmed = (name ?? '').trim(); if (!trimmed) { return { ok: false, code: 'empty', message: 'Informe o nome da credencial.', }; } if (ALLOWED_SECRET_NAMES.has(trimmed)) { return { ok: true }; } // Prefix-based names still need a sane shape const matchedPrefix = ALLOWED_SECRET_PREFIXES.find((p) => trimmed.startsWith(p)); if (matchedPrefix) { if (!NAME_SHAPE.test(trimmed)) { return { ok: false, code: 'bad_shape', message: `Nomes com prefixo ${matchedPrefix} devem usar apenas A–Z, 0–9 e _ (3–6 …
  ```
- **applySweep()** — `src/components/admin/discontinued/SpotRemovedSweepPanel.tsx`
  ```
  setConfirmOpen(false); try { const res = await sweep.mutateAsync({ dryRun: false }); setSimulation(null); if (res.aborted) { toast.error('Varredura abortada', { description: sweepAbortMessage(res) }); } else { toast.success('Varredura aplicada', { description: `${res.applied_remove} variante(s) marcada(s) como removida(s); ${res.applied_restore} reativada(s).`, }); } } catch (err) { toast.error('Erro ao aplicar a varredura', { description: sanitizeError(err) }); }
  ```
- **validateFaq(form: FaqForm)** — `src/components/admin/faqs/faqModel.ts`
  ```
  const errors: FaqErrors = {}; if (form.question.trim() === '') errors.question = 'Informe a pergunta.'; if (form.answer.trim() === '') errors.answer = 'Informe a resposta.'; if (form.faq_scope === 'product' && form.product_id === '') { errors.product_id = 'Escolha o produto desta FAQ.'; } if (form.faq_scope === 'category' && form.category_id === '') { errors.category_id = 'Escolha a categoria desta FAQ.'; } const order = Number(form.display_order.trim() === '' ? '0' : form.display_order); if (!N …
  ```
- **runApply()** — `src/components/admin/products/CatalogAttributeBackfill.tsx`
  ```
  setConfirmOpen(false); try { const result = await apply.mutateAsync(); const done = `${integer.format(result.updated)} produtos completados em ${integer.format(result.batches)} lotes`; if (result.reason === 'stopped') toast.info(`Parado pela pessoa: ${done}.`); else if (result.reason === 'max-batches') toast.warning(`Limite de lotes atingido: ${done}.`); else toast.success(`Concluído: ${done}.`); } catch (err) { toast.error(`Falha ao completar pelo nome: ${toErrorMessage(err)}`); }
  ```
- **apply()** — `src/components/admin/products/CategoryMarketingSuggestions.tsx`
  ```
  setApplying(true); try { const result = await applyCategorySuggestions(productId, pending, links); const touched = SUGGESTION_KEYS.filter((k) => pending[k].length > 0); try { await onApplied(touched); } catch { // a releitura falhou: o toast abaixo já informa o resultado da gravação } if (result.failed > 0) { const reason = result.firstError instanceof Error ? result.firstError.message : 'Erro ao salvar'; toast.error(`${result.applied} aplicadas, ${result.failed} falharam: ${reason}`); } else { …
  ```
- **formatPrice(price: number)** — `src/components/admin/products/ProductPreviewPanel.tsx`
  ```
  
  ```
- **applyCategorySuggestions(productId: string, pending: Record<SuggestionKey, readonly CategorySuggestion[]>, links: Record<SuggestionKey, readonly )** — `src/components/admin/products/categoryMarketingSuggestions.ts`
  ```
  let applied = 0; let failed = 0; let firstError: unknown = null; for (const key of SUGGESTION_KEYS) { for (const suggestion of pending[key]) { const existing = links[key].find((l) => l.optionId === suggestion.optionId); try { await selectMarketingOption(productId, key, suggestion.optionId, existing); applied += 1; } catch (err) { failed += 1; firstError ??= err; } } } return { applied, failed, firstError };
  ```
- **precosParaSalvar(isEdit: boolean, custo: number | null, sugerido: number | null | undefined,)** — `src/components/admin/products/precosParaSalvar.ts`
  ```
  cost_price?: number | null; suggested_price?: number | null
  ```
- **isMissingPriceFreshnessThresholdColumn(error: unknown)** — `src/components/admin/products/priceFreshnessFallback.ts`
  ```
  const message = error instanceof Error ? error.message : String(error); return /price_freshness_threshold_days|column products\.price_freshness_threshold_days does not exist/i.test( message, );
  ```
- **withoutPriceFreshnessThreshold(data: Record<string, unknown>,)** — `src/components/admin/products/priceFreshnessFallback.ts`
  ```
  const fallbackData = { ...data }; delete fallbackData[PRICE_FRESHNESS_THRESHOLD_COLUMN]; return fallbackData;
  ```
- **formatCurrency(v: number | null)** — `src/components/admin/products/sections/ProductSupplierSection.tsx`
  ```
  
  ```
- **invalidate()** — `src/components/admin/products/sections/engraving/useEngravingWizard.ts`
  ```
  
  ```
- **validationBadgeInfo(status: string | null | undefined)** — `src/components/admin/products/video-gallery/videoValidation.ts`
  ```
  switch (status) { case 'APROVADO': return { tone: 'approved', label: 'Aprovado', className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400', }; case 'APROVADO_COM_RESSALVAS': return { tone: 'warning', label: 'Com ressalvas', className: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400', }; case 'REPROVADO': return { tone: 'rejected', label: 'Reprovado', className: 'border-destructive/40 bg-destructive/15 text-destructive', }; default: return …
  ```
- **latestValidationByVideo(rows: VideoValidation[])** — `src/components/admin/products/video-gallery/videoValidation.ts`
  ```
  const map = new Map<string, VideoValidation>(); for (const row of rows) { const current = map.get(row.video_id); const rowTime = row.validated_at ? Date.parse(row.validated_at) : 0; const currentTime = current?.validated_at ? Date.parse(current.validated_at) : 0; if (!current || rowTime > currentTime) map.set(row.video_id, row); } return map;
  ```
- **ShippingBoxFormDialog({ open, onOpenChange, box, newBoxFillFactor, newBoxSortOrder, saving, rejectedCode = null, onSave, }: ShippingBoxFormDia)** — `src/components/admin/shipping-boxes/ShippingBoxFormDialog.tsx`
  ```
  const isEdit = box !== null; const [draft, setDraft] = useState<ShippingBoxFormDraft>(EMPTY_SHIPPING_BOX_DRAFT); const [errors, setErrors] = useState<ShippingBoxFormErrors>({}); const [advancedOpen, setAdvancedOpen] = useState(false); const [failedSubmits, setFailedSubmits] = useState(0); const areaRef = useRef<HTMLDivElement>(null); // Envio em andamento: o segundo clique de um duplo clique chega antes de // `saving` virar true na tela e gravaria a caixa duas vezes. const submittingRef = useRef …
  ```
- **ShippingBoxesManager()** — `src/components/admin/shipping-boxes/ShippingBoxesManager.tsx`
  ```
  const { rows, isLoading, isError, refetch } = useShippingBoxes({ includeInactive: true }); const { create, update, softDelete, restore } = useShippingBoxMutations(); const { row: freightSettings, isLoading: settingsLoading } = useFreightSettings(); const [dialogOpen, setDialogOpen] = useState(false); const [editingBox, setEditingBox] = useState<ShippingBoxRow | null>(null); const [deleteTarget, setDeleteTarget] = useState<ShippingBoxRow | null>(null); const [rejectedCode, setRejectedCode] = useS …
  ```
- **ShippingBoxesTable({ boxes, onEdit, onToggleActive, onDelete, busy = false, }: ShippingBoxesTableProps)** — `src/components/admin/shipping-boxes/ShippingBoxesTable.tsx`
  ```
  return ( <div className="overflow-x-auto rounded-lg border" data-testid="admin-table"> <Table> <TableHeader> <TableRow> <TableHead>Código</TableHead> <TableHead className="min-w-[160px]">Nome</TableHead> <TableHead>Externa (A × L × C)</TableHead> <TableHead>Interna (A × L × C)</TableHead> <TableHead className="text-right">Peso máx.</TableHead> <TableHead className="text-center">Fator</TableHead> <TableHead className="text-center">Ordem</TableHead> <TableHead className="text-center">Ativa</TableH …
  ```
- **ShippingBoxesTrash({ onRestore, busy = false }: ShippingBoxesTrashProps)** — `src/components/admin/shipping-boxes/ShippingBoxesTrash.tsx`
  ```
  const [open, setOpen] = useState(false); const { rows, isLoading, isError, refetch } = useDeletedShippingBoxes({ enabled: open }); return ( <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border"> <CollapsibleTrigger asChild> <Button variant="ghost" className="w-full justify-between px-4 text-sm font-medium"> <span className="flex items-center gap-2"> <Trash2 className="h-4 w-4 text-muted-foreground" /> Caixas excluídas </span> <ChevronDown className={cn('h-4 w-4 transition …
  ```
- **newShippingBoxDraft(defaultFillFactor: number, sortOrder: number,)** — `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts`
  ```
  return { ...EMPTY_SHIPPING_BOX_DRAFT, fillFactor: toFactorText(defaultFillFactor), sortOrder: String(sortOrder), };
  ```
- **nextShippingBoxSortOrder(boxes: ReadonlyArray<{ sort_order: number }>)** — `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts`
  ```
  return boxes.length === 0 ? 0 : Math.max(...boxes.map((box) => box.sort_order)) + 1;
  ```
- **normalizeShippingBoxCode(text: string)** — `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts`
  ```
  return text.trim().toUpperCase();
  ```
- **computeInnerPreview(draft: ShippingBoxFormDraft)** — `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts`
  ```
  const wallMm = toNumber(draft.wallThicknessMm, INTEGER); const inner = (text: string) => positiveOrNull(innerDimensionCm(toNumber(text, DECIMAL_2), wallMm)); const heightCm = inner(draft.outerHeightCm); const widthCm = inner(draft.outerWidthCm); const lengthCm = inner(draft.outerLengthCm); const volumeL = heightCm !== null && widthCm !== null && lengthCm !== null ? round2((heightCm * widthCm * lengthCm) / 1000) : null; return { heightCm, widthCm, lengthCm, volumeL };
  ```
- **parseShippingBoxForm(draft: ShippingBoxFormDraft)** — `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts`
  ```
  const result = shippingBoxFormSchema.safeParse(draft); if (result.success) return { ok: true, values: result.data }; const errors: ShippingBoxFormErrors = {}; for (const issue of result.error.issues) { const [field] = issue.path; if (isFormField(field) && errors[field] === undefined) errors[field] = issue.message; } return { ok: false, errors };
  ```
- **toShippingBoxDraft(row: ShippingBoxRow)** — `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts`
  ```
  return { code: row.code, name: row.name, outerHeightCm: toInputText(row.outer_height_cm), outerWidthCm: toInputText(row.outer_width_cm), outerLengthCm: toInputText(row.outer_length_cm), wallThicknessMm: String(row.wall_thickness_mm), maxWeightKg: toInputText(row.max_weight_g / 1000), emptyWeightG: String(row.empty_weight_g), fillFactor: toFactorText(row.fill_factor), sortOrder: String(row.sort_order), isActive: row.is_active, };
  ```
- **buildShippingBoxPatch(row: ShippingBoxRow, values: ShippingBoxWrite,)** — `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts`
  ```
  const patch: ShippingBoxPatch = {}; if (changed(values.code, row.code)) patch.code = values.code; if (changed(values.name, row.name)) patch.name = values.name; if (changed(values.outer_height_cm, row.outer_height_cm)) { patch.outer_height_cm = values.outer_height_cm; } if (changed(values.outer_width_cm, row.outer_width_cm)) { patch.outer_width_cm = values.outer_width_cm; } if (changed(values.outer_length_cm, row.outer_length_cm)) { patch.outer_length_cm = values.outer_length_cm; } if (changed(va …
  ```
- **applyThreshold()** — `src/components/admin/telemetry/RecurringErrorsCard.tsx`
  ```
  const next = normalizeMinOccurrences(Number(input)); setInput(String(next)); setMin(next);
  ```
- **materiaisDaLinha(row: ProductCompositionRow)** — `src/components/audit/ProductCompositionAuditPanel.tsx`
  ```
  if (!Array.isArray(row.materials_detail)) return []; return row.materials_detail .map(lerMaterial) .filter((item): item is CompositionMaterial => item !== null);
  ```
- **score(r: MergedRow)** — `src/components/bi/ClientCategoryRadar.tsx`
  ```
  
  ```
- **valorOuTraco(v: number, fmt: (n: number)** — `src/components/bi/ClientOverview360.tsx`
  ```
  string) => (semFonte ? '—' : fmt(v));
  ```
- **formatPrice(value: number | null)** — `src/components/calendar/CommemorativeDateProductsPanel.tsx`
  ```
  if (value === null || value < 0.005) return 'sem preço'; return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  ```
- **formatCurrency(value: number)** — `src/components/cart/CartUtilComponents.tsx`
  ```
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  ```
- **PriceLabel({ label, value, testId, className, isPrimary }: PriceLabelProps)** — `src/components/cart/CartUtilComponents.tsx`
  ```
  return ( <div className={cn('flex flex-col space-y-0.5', className)}> <span className={cn( 'font-medium tracking-tight text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100', className?.includes('flex-row') ? 'text-[8px]' : 'text-[10px]', )} > {label} </span> <span data-testid={testId} className={cn( 'font-bold tabular-nums', className?.includes('flex-row') ? 'text-[11px]' : 'text-sm', isPrimary ? 'text-primary' : 'text-foreground', )} > {formatCurrency(value)} </span> </di …
  ```
- **priceFormatter(v: number)** — `src/components/compare/CompareTableView.tsx`
  ```
  formatProductPrice(v, formatCurrency);
  ```
- **PriceSparkline({ productId, className }: Props)** — `src/components/compare/PriceSparkline.tsx`
  ```
  const [data, setData] = useState<PricePoint[]>([]); const [loading, setLoading] = useState(true); useEffect(() => { let cancelled = false; (async () => { try { const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(); const { data: rows } = await supabase .from('price_history') .select('changed_at,new_values') .eq('variant_id', productId) .gte('changed_at', since) .order('changed_at', { ascending: true }) .limit(60); if (cancelled) return; const points = (rows ?? []).map((r) = …
  ```
- **formatCurrency(value: number)** — `src/components/compare/SupplierComparisonModal.tsx`
  ```
  
  ```
- **ScoreBreakdown({ score, breakdown, label, }: { score: number; breakdown: Record<string, number>; label?: string; })** — `src/components/compare/SupplierComparisonModal.tsx`
  ```
  return ( <Popover> <PopoverTrigger asChild> <button type="button" className="group inline-flex items-center gap-1.5"> {label ? ( <div className="flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-primary transition-all hover:bg-primary/20"> <Sparkles className="h-3.5 w-3.5" /> <span className="text-[10px] font-black uppercase tracking-widest">{label}</span> </div> ) : ( <div className="flex flex-col items-center"> <span className="text-sm font-black ta …
  ```
- **formatCurrency(value: number)** — `src/components/dashboard/QuickActionsPanel.tsx`
  ```
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  ```
- **janelaValidadeInconsistente(row: TabelaPrecoOficialRow, hoje: string)** — `src/components/engraving/OfficialPriceTablesPanel.tsx`
  ```
  if (row.validade_fim && row.validade_fim < hoje) return true; if (row.validade_inicio && row.validade_inicio > hoje) return true; return false;
  ```
- **formatCurrency(value: number)** — `src/components/engraving/PricingPanel.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', }).format(value);
  ```
- **shouldShow(id: string)** — `src/components/expert/FlowFilterPanel.tsx`
  ```
  const q = globalSearch.toLowerCase(); const match = (sId: string, label: string) => !q || label.toLowerCase().includes(q) || sId.includes(q); const optMap: Record<string, string[]> = { cores: options.colors, categorias: options.categories, materiais: options.materials, fornecedores: options.suppliers, tecnicas: options.techniques, publico: options.publicoAlvo, datas: options.datasComemorativas, endomarketing: options.endomarketing, nichos: options.nichos, tags: options.tags, }; if (optMap[id]) r …
  ```
- **PriceDropBadge({ priceDiffPct, priceAtSave, currentPrice, savedAt, threshold = 2, size = 'sm', }: Props)** — `src/components/favorites/PriceDropBadge.tsx`
  ```
  if (priceDiffPct === null || priceAtSave === null) return null; if (Math.abs(priceDiffPct) < threshold) return null; const isDrop = priceDiffPct < 0; const Icon = isDrop ? TrendingDown : TrendingUp; const label = `${isDrop ? '−' : '+'}${Math.abs(priceDiffPct).toFixed(0)}%`; const savedAtLabel = savedAt ? new Date(savedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : null; return ( <TooltipProvider> <Tooltip> <TooltipTrigger asChild> <div className={cn( 'inline-flex items-c …
  ```
- **parseValor(raw: string)** — `src/components/freight-plan/FreightQuotePanel.tsx`
  ```
  const limpo = raw.replace(/\./g, '').replace(',', '.').trim(); if (limpo.length === 0) return Number.NaN; return Number(limpo);
  ```
- **formatCurrency(value: number)** — `src/components/goals/SalesGoalsCard.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', }).format(value);
  ```
- **formatCurrency(v: number)** — `src/components/intelligence/CategoryRanking.tsx`
  ```
  
  ```
- **formatCurrency(v: number)** — `src/components/intelligence/IntelligenceKPICards.tsx`
  ```
  
  ```
- **formatCurrency(v: number | null | undefined)** — `src/components/intelligence/ProductRankingSearch.tsx`
  ```
  
  ```
- **RankingFilterToolbar({ filters, suppliers, categories, onSearchChange, onDaysChange, onLimitChange, onSupplierChange, onCategoryChange, onCle)** — `src/components/intelligence/RankingFilterToolbar.tsx`
  ```
  const [supOpen, setSupOpen] = useState(false); const [supSearch, setSupSearch] = useState(''); const [catOpen, setCatOpen] = useState(false); const [catSearch, setCatSearch] = useState(''); const [historyOpen, setHistoryOpen] = useState(false); const { history: searchHistory, addToHistory, removeFromHistory, clearHistory, } = useSearchHistory('general'); const filteredSuppliers = useMemo(() => { if (!supSearch.trim()) return suppliers; const q = supSearch.toLowerCase().trim(); return suppliers.f …
  ```
- **RankBadge({ index }: { index: number })** — `src/components/intelligence/RankingResultRow.tsx`
  ```
  if (index === 0) return ( <span className="text-base" title="1º lugar"> 🥇 </span> ); if (index === 1) return ( <span className="text-base" title="2º lugar"> 🥈 </span> ); if (index === 2) return ( <span className="text-base" title="3º lugar"> 🥉 </span> ); return ( <span className={cn( 'flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold', 'bg-muted text-muted-foreground', )} > {index + 1} </span> );
  ```
- **RankingResultRow({ product, index, topRevenue, searchQuery, formatCurrency, onClick, }: RankingResultRowProps)** — `src/components/intelligence/RankingResultRow.tsx`
  ```
  // FIX: null-guard — totalQuantity/totalRevenue podem vir null antes de estabilizar const safeQty = product.totalQuantity ?? 0; const safeRev = product.totalRevenue ?? 0; const avgUnit = safeQty > 0 ? safeRev / safeQty : 0; return ( <div className={cn( 'grid cursor-pointer items-center gap-2 px-3 py-2.5 transition-colors hover:bg-muted/20', 'grid-cols-[2rem_2.5rem_1fr_auto] sm:grid-cols-[2rem_2.5rem_1fr_4.5rem_5rem_5rem_4rem]', index < 3 && 'bg-primary/[0.02]', )} onClick={onClick} > {/* Rank */ …
  ```
- **applyView(view: SavedView)** — `src/components/intelligence/SavedViewsManager.tsx`
  ```
  const sp = new URLSearchParams(); Object.entries(view.filters).forEach(([k, v]) => sp.set(k, v)); navigate(`/tendencias?${sp.toString()}`, { replace: true }); toast({ title: 'Visão aplicada', description: view.name });
  ```
- **formatCurrency(v: number)** — `src/components/intelligence/SegmentAnalysis.tsx`
  ```
  
  ```
- **formatCurrency(v: number)** — `src/components/intelligence/SupplierSales.tsx`
  ```
  
  ```
- **formatCurrency(v: number)** — `src/components/intelligence/TopClients.tsx`
  ```
  
  ```
- **formatCurrency(v: number | null | undefined)** — `src/components/intelligence/TrendingProducts.tsx`
  ```
  
  ```
- **applyToCollection(collectionId: string, collectionName: string)** — `src/components/inventory/BulkAddToCollectionModal.tsx`
  ```
  let added = 0; let skipped = 0; try { for (const r of rows) { if (isProductInCollection(r.productId, collectionId)) { skipped++; continue; } addProductToCollection(collectionId, r.productId, r.variant); added++; } toast.success( `${added} ${added === 1 ? 'item adicionado' : 'itens adicionados'} a "${collectionName}"${skipped > 0 ? ` (${skipped} já existia${skipped > 1 ? 'm' : ''})` : ''}`, ); onApplied?.(); onOpenChange(false); } catch { toast.error('Não foi possível adicionar todos os itens. Te …
  ```
- **formatCurrencyCompact(value: number, currency: string)** — `src/components/inventory/InventoryHealthPanel.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: currency || 'BRL', notation: 'compact', maximumFractionDigits: 1, }).format(value);
  ```
- **formatCurrencyFull(value: number, currency: string)** — `src/components/inventory/InventoryHealthPanel.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: currency || 'BRL', maximumFractionDigits: 2, }).format(value);
  ```
- **calcSuggestedQty(row: RuptureAlertRow)** — `src/components/inventory/PurchaseOrderModal.tsx`
  ```
  if (!row.ema_diaria || row.ema_diaria <= 0) return 1; const gap = Math.max(0, 30 - (row.cobertura_dias ?? 0)); return Math.max(1, Math.ceil(gap * row.ema_diaria));
  ```
- **fmtScore(v: number | null)** — `src/components/inventory/supplier-reliability/SupplierDrawer.tsx`
  ```
  return v === null ? '—' : `${v}/100`;
  ```
- **shouldRenderKitStockForecast(status: KitStockStatus)** — `src/components/kit-builder/KitSummary.tsx`
  ```
  return status === 'available' || status === 'unavailable';
  ```
- **shouldVirtualizeKitItems(itemCount: number)** — `src/components/kit-builder/VirtualizedKitItemList.tsx`
  ```
  return itemCount > VIRTUALIZED_KIT_ITEM_THRESHOLD;
  ```
- **medidaValida(value: number | null | undefined)** — `src/components/kit-builder/kitMockupDimensions.ts`
  ```
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
  ```
- **apply()** — `src/components/layout/Header.tsx`
  ```
  const sidebarW = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w').trim() || '16rem'; document.documentElement.style.setProperty('--header-left', mq.matches ? sidebarW : '0px');
  ```
- **computeOpenGroups(pathname: string)** — `src/components/layout/SidebarReorganized.tsx`
  ```
  const next: Record<string, boolean> = {}; navGroups.forEach((group) => { const hasActive = group.items.some((item) => isNavItemActive(pathname, item.href, item.exact)); next[group.id] = hasActive || (group.defaultOpen ?? false); }); return next;
  ```
- **resolveScore(variation: VariationItem)** — `src/components/magic-up/MagicUpVariationComparator.tsx`
  ```
  if (typeof variation.qualityDiagnosis?.total === 'number') return variation.qualityDiagnosis.total; if (typeof variation.qualityScore === 'number') return variation.qualityScore; return null;
  ```
- **validateLogoFile(file: File)** — `src/components/mockup/AreaCard.tsx`
  ```
  const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`; if (!LOGO_ALLOWED_TYPES.includes(file.type) || !LOGO_ALLOWED_EXTENSIONS.includes(ext)) { return LOGO_FORMAT_ERROR; } if (file.size > LOGO_MAX_BYTES) return LOGO_SIZE_ERROR; return null;
  ```
- **validateArtFile(file: File)** — `src/components/mockup/ArtFileUpload.tsx`
  ```
  const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`; if (!ACCEPTED_EXTENSIONS.includes(ext)) { return `${file.name}: formato não suportado (${ACCEPTED_EXTENSIONS.join(', ')})`; } // Alguns navegadores deixam o tipo vazio para .ai/.cdr; tipo preenchido tem de estar na lista. if (file.type && !ACCEPTED_MIME.includes(file.type)) { return `${file.name}: tipo de arquivo inválido`; } if (file.size > MAX_SIZE_MB * 1024 * 1024) { return `${file.name}: excede ${MAX_SIZE_MB}MB`; } return nul …
  ```
- **hasValidSignature(file: File)** — `src/components/mockup/ArtFileUpload.tsx`
  ```
  if (!file.name.toLowerCase().endsWith('.pdf')) return true; try { const head = new Uint8Array(await file.slice(0, 4).arrayBuffer()); return String.fromCharCode(...head) === '%PDF'; } catch { return true; }
  ```
- **formatCurrency(value: number)** — `src/components/mockup/MockupProductSelector.tsx`
  ```
  
  ```
- **applyLogoToAllAreas()** — `src/components/mockup/MultiAreaManager.tsx`
  ```
  const activeArea = areas.find((a) => a.id === activeAreaId); if (!activeArea?.logoPreview) { toast.error('Selecione uma área com logo primeiro'); return; } onAreasChange( areas.map((a) => ({ ...a, logoPreview: activeArea.logoPreview, logoFile: activeArea.logoFile ?? null, })), ); toast.success(`Logo aplicado em ${areas.length} áreas`);
  ```
- **compute()** — `src/components/mockup/approval/MockupApprovalPreview.tsx`
  ```
  const el = stageRef.current; const available = (el?.clientWidth || window.innerWidth) - STAGE_GUTTER; if (available <= 0) return; setScale(Math.min(1, available / PAGE_WIDTH));
  ```
- **round2(n: number)** — `src/components/mockup/logo-editor/LogoSizeControls.tsx`
  ```
  Math.round(n * 100) / 100;
  ```
- **computeLogoBounds(input: LogoBoundsInput)** — `src/components/mockup/logo-editor/useLogoDrag.ts`
  ```
  const { containerWidth, containerHeight, logoWidthPx, logoHeightPx, rotationDeg = 0 } = input; const fallback = { minX: FALLBACK_MIN, maxX: FALLBACK_MAX, minY: FALLBACK_MIN, maxY: FALLBACK_MAX, }; if ( !(containerWidth > 0) || !(containerHeight > 0) || !logoWidthPx || !logoHeightPx || logoWidthPx <= 0 || logoHeightPx <= 0 ) { return fallback; } const rad = (rotationDeg * Math.PI) / 180; const cos = Math.abs(Math.cos(rad)); const sin = Math.abs(Math.sin(rad)); const halfW = ((logoWidthPx * cos + …
  ```
- **round1(v: number)** — `src/components/mockup/logo-editor/useLogoDrag.ts`
  ```
  Math.round(v * 10) / 10;
  ```
- **generateBreadcrumbs(pathname: string, roles: { isDev: boolean; isAdmin: boolean } = { isDev: false, isAdmin: false },)** — `src/components/navigation/Breadcrumbs.tsx`
  ```
  const segments = pathname.split('/').filter(Boolean); if (segments.length === 0) return []; const breadcrumbs: BreadcrumbItem[] = []; let currentPath = ''; for (let i = 0; i < segments.length; i++) { const segment = segments[i]; currentPath += `/${segment}`; // Skip UUIDs or numeric IDs in breadcrumbs display const isId = UUID_OR_SHORT_ID_RE.test(segment) || NUMERIC_ID_RE.test(segment); if (isId) { breadcrumbs.push({ label: `#${segment.slice(0, 8)}...`, href: i < segments.length - 1 ? currentPat …
  ```
- **TotalsSection({ data }: { data: ProposalTemplateData })** — `src/components/pdf/ProposalSections.tsx`
  ```
  const tokens = getTotalsColorTokens(); const shippingLabel = data.shippingType ? formatShipping(data.shippingType, data.shippingCost) : data.shippingCost ? fmt(data.shippingCost) : 'Cortesia'; return ( <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }} data-totals-scheme={tokens.scheme} > <div style={{ width: `${TOTALS_BLOCK_WIDTH_PX}px` }}> <div style={totalsRowStyle}> <span>Subtotal:</span> <span style={{ fontWeight: 500 }}>{fmt(data.subtotal)}</span> </div> {/* Ec …
  ```
- **boxTotalFor(code: string)** — `src/components/pdf/proposal/ProposalFreightVolumes.tsx`
  ```
  
  ```
- **formatCurrency(value: number | null)** — `src/components/personalization/TechniqueSLACard.tsx`
  ```
  if (!value) return '—'; return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **calculateTotalCost(technique: Technique, quantity: number)** — `src/components/personalization/TechniqueSLACard.tsx`
  ```
  const setup = technique.setup_cost || 0; const unit = technique.unit_cost || 0; return setup + unit * quantity;
  ```
- **formatCurrency(value: number | null)** — `src/components/personalization/TechniqueSelector.tsx`
  ```
  if (!value) return '—'; return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **calculateForConfig(config: SelectedTechniqueConfig, quantity: number)** — `src/components/pricing/calculator/QuantityComparisonTable.tsx`
  ```
  const cell = cells.get(cellKey(config, quantity)); if (cell?.status !== 'ok') return cell ?? null; // Conta do orçamento para esta técnica: quantidade × preço do produto + total_cost (= total_cobrado). const productTotal = product.price * quantity; const grandTotal = productTotal + cell.customizationTotal; return { ...cell, productTotal, grandTotal, unitTotal: grandTotal / quantity };
  ```
- **quoteTotalFor(quantity: number)** — `src/components/pricing/calculator/QuantityComparisonTable.tsx`
  ```
  const results = selectedConfigs.map((config) => calculateForConfig(config, quantity)); if (results.some((r) => r === null)) return null; const failed = results.filter((r) => r?.status === 'error' || r?.status === 'rejected').length; const withoutPrice = results.filter((r) => r?.status === 'dimension').length; const engraving = results.reduce( (sum, r) => sum + (r?.status === 'ok' ? r.customizationTotal : 0), 0, ); const grandTotal = product.price * quantity + engraving; return { failed, withoutP …
  ```
- **formatCurrency(value: number)** — `src/components/pricing/calculator/types.ts`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **calculateAll()** — `src/components/pricing/simulator/MultiEngravingResult.tsx`
  ```
  if (engravings.length === 0) { setCalculations([]); return; } setIsCalculating(true); const results = await Promise.all( engravings.map(async (engraving) => { try { // Usar ID da área da técnica selecionada // Assumindo que technique.id é o ID da área de impressão const areaId = engraving.technique.id; const priceData = await calculatePrice(areaId, quantity, engraving.colors || 1); return { engraving, priceData, loading: false, error: priceData?.success === false ? 'Erro no cálculo' : null, }; } …
  ```
- **formatCurrency(value: number)** — `src/components/pricing/simulator/utils.ts`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', }).format(value);
  ```
- **generateSuggestions(currentEngravings: ConfiguredEngraving[], availableTechniques: ProductTechnique[], quantity: number, categoryName?: stri)** — `src/components/pricing/simulator/upsell/upsell-engine.ts`
  ```
  const suggestions: UpsellSuggestion[] = []; const positionSuggestion = suggestAddPosition(currentEngravings, availableTechniques); if (positionSuggestion) suggestions.push(positionSuggestion); suggestions.push(...suggestTechniqueUpgrades(currentEngravings, availableTechniques)); const tierSuggestion = suggestQuantityTier(quantity); if (tierSuggestion) suggestions.push(tierSuggestion); const complementarySuggestion = suggestComplementary(categoryName); if (complementarySuggestion) suggestions.pus …
  ```
- **formatPrice(price: number)** — `src/components/products/BaseProductGridCard.tsx`
  ```
  return baseCardPriceFormatter.format(price);
  ```
- **extractPriceTiers(row: VariantSalePrices, basePrice: number)** — `src/components/products/InlinePriceCalculator.tsx`
  ```
  const tiers: PriceTableRow[] = []; const firstPrice = row.sale_price_1; const ratio = firstPrice && firstPrice > 0 ? basePrice / firstPrice : 1; // DD-134 (decisão do dono, 08/12/2026): só entram faixas com quantidade e preço reais; // preço sem quantidade (ex.: Só Marcas cost_price_2) não vira faixa com quantidade inventada. for (const { minQty, cost } of buildSupplierCostTiers({ cost_price_1: row.sale_price_1, cost_price_2: row.sale_price_2, cost_price_3: row.sale_price_3, cost_price_4: row.sa …
  ```
- **formatPrice(price: number)** — `src/components/products/InlinePriceCalculator.tsx`
  ```
  inlinePriceFormatter.format(price);
  ```
- **fetchPriceTiers()** — `src/components/products/InlinePriceCalculator.tsx`
  ```
  if (!productId) { setPriceTiers([]); return; } // Troca rápida de variante: só a busca mais recente pode gravar as faixas, // senão a resposta atrasada da variante anterior mostra o preço errado. const token = ++requestTokenRef.current; const isCurrent = () => requestTokenRef.current === token && mountedRef.current; setIsLoading(true); try { const variantFilters: Record<string, unknown> = { product_id: productId, is_active: true }; if (variantId) variantFilters.id = variantId; const variantRespo …
  ```
- **PriceFreshnessThresholdEditor({ productId, currentEffectiveDays }: Props)** — `src/components/products/PriceFreshnessThresholdEditor.tsx`
  ```
  const { isAdmin } = useAuth(); const [open, setOpen] = useState(false); const { data: override, isLoading } = useProductFreshnessOverride(productId); const upsert = useUpsertFreshnessOverride(); const remove = useDeleteFreshnessOverride(); // Estado local controla a seleção dentro do popover. const initial: FreshnessThreshold = (override?.threshold_days as FreshnessThreshold | undefined) ?? (ALLOWED_FRESHNESS_THRESHOLDS.includes(currentEffectiveDays as FreshnessThreshold) ? (currentEffectiveDays …
  ```
- **PriceHistoryChart({ data, title = 'Histórico de Preços' }: PriceHistoryChartProps)** — `src/components/products/PriceHistoryChart.tsx`
  ```
  if (!data?.length) { return ( <Card> <CardHeader> <CardTitle className="flex items-center gap-2 text-base"> <TrendingUp className="h-4 w-4" /> {title} </CardTitle> </CardHeader> <CardContent className="py-8 text-center text-sm text-muted-foreground"> Sem histórico de preços disponível. </CardContent> </Card> ); } return ( <Card> <CardHeader> <CardTitle className="flex items-center gap-2 text-base"> <TrendingUp className="h-4 w-4 text-primary" /> {title} </CardTitle> </CardHeader> <CardContent> < …
  ```
- **formatPrice(price: number)** — `src/components/products/ProductHoverPreview.tsx`
  ```
  priceFormatter.format(price);
  ```
- **formatPrice(price: number)** — `src/components/products/ProductListItem.tsx`
  ```
  priceFormatter.format(price);
  ```
- **formatPrice(price: number)** — `src/components/products/ProductQuickView.tsx`
  ```
  quickViewPriceFormatter.format(price);
  ```
- **formatPrice(price: number)** — `src/components/products/product-card-format.ts`
  ```
  priceFormatter.format(price);
  ```
- **PriceStatusNotices({ loading, error, aConfirmar, hasPrice, faltaDimensao, }: PriceStatusNoticesProps)** — `src/components/products/customization/PriceStatusNotices.tsx`
  ```
  if (loading) { return ( <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground"> <Loader2 className="h-3.5 w-3.5 animate-spin" /> Calculando preço... </div> ); } if (aConfirmar) { return ( <div className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[12px] text-foreground" data-testid="customization-a-confirmar" aria-live="polite" > <Info className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden /> {M …
  ```
- **PriceTiersTable({ tiers, isLoading, compact = false, formatPrice, }: PriceTiersTableProps)** — `src/components/products/inline-price/PriceTiersTable.tsx`
  ```
  if (isLoading) { return ( <div className="flex items-center justify-center py-8"> <Loader2 className={cn('animate-spin text-primary', compact ? 'h-5 w-5' : 'h-6 w-6')} /> <span className="ml-2 text-sm text-muted-foreground">Carregando preços...</span> </div> ); } if (tiers.length === 0) { return ( <div className={cn('text-center text-muted-foreground', compact ? 'py-8 text-sm' : 'py-8')}> Nenhuma tabela de preços disponível </div> ); } return ( <table className="w-full text-sm"> <thead className …
  ```
- **priceText(price: number, prefix: string, suffix = '')** — `src/components/products/share/MessageTemplates.ts`
  ```
  const text = formatProductPrice(price); return text === 'Sob consulta' ? text : `${prefix} ${text}${suffix}`;
  ```
- **generateColorMessage(product: Product, selectedColors: ProductColor[])** — `src/components/products/share/ShareAllColorsDialog.tsx`
  ```
  const colorList = selectedColors.map((c, i) => `${i + 1}. ${c.name}`).join('\n'); return `🎨 *CATÁLOGO DE CORES* 🎨 *${product.name}* SKU: ${product.sku} ${product.description || ''} 📋 *${selectedColors.length} cores selecionadas:* ${colorList} 💰 A partir de ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.price)}/un 📦 Qtd mínima: ${product.minQuantity} un ${product.stockStatus === 'in-stock' ? '✅ Pronta entrega' : '⚠️ Consultar prazo'} 👆 Cada cor acompanha f …
  ```
- **generateKitCompleteMessage(product: Product)** — `src/components/products/share/ShareKitDialog.tsx`
  ```
  const itemsList = product.kitItems ?.map((item, i) => `${i + 1}. ${item.productName} (${item.quantity} un)`) .join('\n'); return `🎁 *COMPOSIÇÃO DO KIT* 🎁 *${product.name}* SKU: ${product.sku} ${product.description || ''} 📋 *Componentes do Kit:* ${itemsList || 'Consultar itens'} 💰 Investimento: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.price)}/un 📦 Qtd mínima: ${product.minQuantity} kits ${product.stockStatus === 'in-stock' ? '✅ Pronta entrega' : '⚠️ …
  ```
- **generateItemMessage(product: Product, item: KitComponent)** — `src/components/products/share/ShareKitDialog.tsx`
  ```
  return `📦 *ITEM DO KIT* 📦 *${item.productName}* Parte do Kit: ${product.name} ${item.description || ''} ${item.material ? `🧵 Material: ${item.material}` : ''} ${item.weightG ? `⚖️ Peso: ${item.weightG}g` : ''} 💰 Kit completo a partir de ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.price)}/un 📦 Qtd mínima: ${product.minQuantity} kits Promo Brindes - Brindes com Excelência!`;
  ```
- **formatCurrency(value: number)** — `src/components/quotes/AdminTemplatesManager.tsx`
  ```
  
  ```
- **totalFormatado(template: QuoteTemplate)** — `src/components/quotes/AdminTemplatesManager.tsx`
  ```
  textoDoTotal(template, formatCurrency);
  ```
- **formatCurrency(value: number)** — `src/components/quotes/QuoteListCellRenderer.tsx`
  ```
  
  ```
- **formatCurrency(value: number)** — `src/components/quotes/QuoteTemplateForm.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', }).format(value);
  ```
- **aplicar(template: QuoteTemplate)** — `src/components/quotes/QuoteTemplateSelector.tsx`
  ```
  const r = applyTemplateToQuote(template, s); setListaAberta(false); setAConfirmar(null); if (r.itensAplicados === 0 && r.camposAplicados.length === 0) { toast.warning('Nada foi aplicado', { description: r.itensIgnorados > 0 ? `Os ${r.itensIgnorados} itens deste template não têm produto vinculado, então não podem entrar no orçamento.` : 'Este template está vazio.', }); return; } const partes = [ `${r.itensAplicados} item(ns)`, ...r.camposAplicados.filter((c) => c !== 'itens'), ]; toast.success('T …
  ```
- **formatCurrency(value: number)** — `src/components/quotes/QuoteTemplatesList.tsx`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', }).format(value);
  ```
- **aplicarTemplate(template: QuoteTemplate)** — `src/components/quotes/QuoteTemplatesList.tsx`
  ```
  if (totalDoTemplate(template) === null) { toast({ title: 'Template incompleto', description: 'Este template tem item com quantidade ou preço ilegível e não pode ser aplicado. Edite o template antes de usá-lo.', variant: 'destructive', }); return; } onApplyTemplate?.(template);
  ```
- **hasDiscountWorkflow(q: Quote)** — `src/components/quotes/QuotesStatusChips.tsx`
  ```
  
  ```
- **formatPrice(price: number)** — `src/components/replenishments/ReplenishmentCards.tsx`
  ```
  return price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  ```
- **RankBadge({ index }: { index: number })** — `src/components/search/GlobalSearchHelpers.tsx`
  ```
  if (index === 0) return ( <div className="flex h-10 w-10 shrink-0 animate-[brain-glow_3s_ease-in-out_infinite] items-center justify-center rounded-xl bg-gradient-to-br from-brand-primary via-brand-primary/80 to-brand-primary/60 shadow-md shadow-brand-primary/15 ring-1 ring-brand-primary/10"> <Trophy className="h-4 w-4 text-primary-foreground drop-shadow-sm" /> </div> ); if (index === 1) return ( <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-[inset_0 …
  ```
- **computeSpecLimits(techniques: Techniques, selectedLocation: SelectedLocation)** — `src/components/simulator/wizard/specLimits.ts`
  ```
  if (!techniques.length) { return { anyUsaDimensao: true, anyCobraPorCor: true, maxColors: 3, maxWidth: 50, maxHeight: 50, }; } const computedAnyUsaDimensao = techniques.some((t) => t.usaDimensao !== false); const computedAnyCobraPorCor = techniques.some((t) => t.cobraPorCor === true); const colorTechniques = techniques.filter((t) => t.cobraPorCor === true); const computedMaxColors = colorTechniques.length > 0 ? Math.max(...colorTechniques.map((t) => t.maxColors || 3)) : 1; const dimTechniques = …
  ```
- **round2(n: number)** — `src/components/ui/currency-input.tsx`
  ```
  Math.round((n + Number.EPSILON) * 100) / 100;
  ```
- **validateRange(n: number)** — `src/components/ui/currency-input.tsx`
  ```
  if (!allowNegative && n < 0) return 'Valores negativos não são permitidos.'; if (n < min) return `Valor mínimo é ${formatBR(min)}.`; if (typeof max === 'number' && n > max) return `Valor máximo é ${formatBR(max)}.`; return null;
  ```
- **canRun(draft: WorkflowDefinition)** — `src/components/workflows/workflowModel.ts`
  ```
  ok: boolean; reason?: string
  ```
- **calcDaysSinceReplenishment(updatedAt: string)** — `src/hooks/useReplenishments.ts`
  ```
  const updated = new Date(updatedAt).getTime(); if (Number.isNaN(updated)) return REPLENISHMENT_WINDOW_DAYS; return Math.max(0, Math.floor((Date.now() - updated) / (1000 * 60 * 60 * 24)));
  ```
- **calcDaysRemaining(updatedAt: string)** — `src/hooks/useReplenishments.ts`
  ```
  const elapsed = calcDaysSinceReplenishment(updatedAt); return Math.max(0, REPLENISHMENT_WINDOW_DAYS - elapsed);
  ```
- **validateCopywritingForm(form: CopywritingForm)** — `src/hooks/admin/useCategoryCopywriting.ts`
  ```
  if (!isTomVoz(form.tom_voz)) return 'Escolha um tom de voz válido.'; const units: Array<[string, string]> = [ ['peso', form.unidade_peso], ['capacidade', form.unidade_capacidade], ['dimensão', form.unidade_dimensao], ]; for (const [label, value] of units) { const trimmed = value.trim(); if (!trimmed) return `Informe a unidade de ${label}.`; if (trimmed.length > UNIT_MAX_LENGTH) { return `A unidade de ${label} aceita até ${UNIT_MAX_LENGTH} caracteres.`; } } return null;
  ```
- **invalidate()** — `src/hooks/admin/useCategoryMarketingLinks.ts`
  ```
  
  ```
- **invalidate()** — `src/hooks/admin/useCategoryVariationTypes.ts`
  ```
  queryClient.invalidateQueries({ queryKey: KEYS.links });
  ```
- **invalidarCreditos(queryClient: ReturnType<typeof useQueryClient>)** — `src/hooks/admin/useMockupCreditos.ts`
  ```
  queryClient.invalidateQueries({ queryKey: MOCKUP_CREDITOS_QUERY_KEY }); queryClient.invalidateQueries({ queryKey: MOCKUP_EXTRATO_QUERY_KEY });
  ```
- **reapplyAllProductTags(onProgress?: (progress: ReapplyProgress)** — `src/hooks/admin/useReapplyTags.ts`
  ```
  void,
  ```
- **computeSince(sinceParam?: string)** — `src/hooks/admin/useV4Callbacks.ts`
  ```
  if (sinceParam) return sinceParam; return new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  ```
- **canRequeue(status: OutboxStatus)** — `src/hooks/admin/useWebhookOutbox.ts`
  ```
  
  ```
- **sinaisDaLinha(linha: LinhaDeCandidato)** — `src/hooks/assistant/useSalesAssistantCandidates.ts`
  ```
  // Objeto literal em vez de acumulador com asserção: o compilador exige as 7 // chaves de ChaveDeSinal e já conhece o tipo de cada campo da linha, então o // gate de `as` (E125) fica limpo sem perder a exaustividade. return { cor: comoBooleano(linha.sinal_cor), estoque: comoBooleano(linha.sinal_estoque), giro: comoBooleano(linha.sinal_giro), gravacao: comoBooleano(linha.sinal_gravacao), novidade: comoBooleano(linha.sinal_novidade), preco: comoBooleano(linha.sinal_preco), ramo: comoBooleano(linha …
  ```
- **recencyScore(days: number | null)** — `src/hooks/bi/useClientHealthScore.ts`
  ```
  if (days === null) return 0; if (days <= 30) return 100; if (days <= 60) return 80; if (days <= 90) return 60; if (days <= 180) return 30; return 0;
  ```
- **ratioScore(client: number, industry: number)** — `src/hooks/bi/useClientHealthScore.ts`
  ```
  if (!industry || industry <= 0) return client > 0 ? 60 : 0; const ratio = client / industry; if (ratio >= 1.3) return 100; if (ratio >= 1.1) return 90; if (ratio >= 0.9) return 75; if (ratio >= 0.7) return 55; if (ratio >= 0.5) return 35; return 15;
  ```
- **invalidate()** — `src/hooks/catalog/useAttributeDefinitions.ts`
  ```
  qc.invalidateQueries({ queryKey: ATTRIBUTE_DEFINITIONS_QK }).catch(() => undefined);
  ```
- **invalidate()** — `src/hooks/catalog/useAttributeGroups.ts`
  ```
  qc.invalidateQueries({ queryKey: ATTRIBUTE_GROUPS_QK }).catch(() => undefined);
  ```
- **invalidate()** — `src/hooks/collections/useB2bCollections.ts`
  ```
  queryClient.invalidateQueries({ queryKey: [...B2B_COLLECTIONS_KEY] });
  ```
- **shouldSkipPrefetch()** — `src/hooks/common/usePrefetchOnHover.ts`
  ```
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return true; const conn = (navigator as NavigatorWithConnection).connection; if (!conn) return false; return !!(conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g');
  ```
- **mapScoreToWeights(s: ComparisonScoreWeights)** — `src/hooks/comparison/useComparisonWeights.ts`
  ```
  return { price: s.price, stock: s.stock, minQty: s.minQuantity, colors: s.colorVariety, verified: s.verifiedSupplier, leadTime: s.leadTime, };
  ```
- **usePriceTableBands(tableIds: readonly string[])** — `src/hooks/freight/usePriceTableBands.ts`
  ```
  const ids = [...new Set(tableIds)].sort(); const query = useQuery({ queryKey: FREIGHT_QUERY_KEYS.productionLeadTime.priceBands(ids), queryFn: () => productionLeadTimeService.listPriceBands(ids), staleTime: LEAD_TIME_STALE_TIME_MS, enabled: ids.length > 0, }); return query.data ?? NO_BANDS;
  ```
- **invalidate()** — `src/hooks/freight/useShippingBoxes.ts`
  ```
  void queryClient.invalidateQueries({ queryKey: FREIGHT_QUERY_KEYS.shippingBoxes.all });
  ```
- **formatPrice(value: number | null | undefined)** — `src/hooks/gravacao/gravacao-constants.ts`
  ```
  if (value === null || value === undefined) return '-'; return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **calculateTotalWithColorDiscount(basePrice: number, numCores: number, tabela: TabelaPrecoOficial,)** — `src/hooks/gravacao/gravacao-constants.ts`
  ```
  if (!tabela.cobra_por_cor || numCores <= 1) return basePrice; let discount = 0; if (numCores === 2 && tabela.desconto_segunda_cor) discount = tabela.desconto_segunda_cor; else if (numCores === 3 && tabela.desconto_terceira_cor) discount = tabela.desconto_terceira_cor; else if (numCores >= 4 && tabela.desconto_quarta_cor_mais) discount = tabela.desconto_quarta_cor_mais; return basePrice * (1 - discount) * numCores;
  ```
- **calculateSetupCost(numCores: number, tabela: TabelaPrecoOficial)** — `src/hooks/gravacao/gravacao-constants.ts`
  ```
  if (!tabela.custo_setup) return 0; return tabela.custo_setup_por_cor ? tabela.custo_setup * numCores : tabela.custo_setup;
  ```
- **findPriceTier(quantidade: number, faixas: FaixaPrecoOficial[],)** — `src/hooks/gravacao/gravacao-constants.ts`
  ```
  for (const faixa of faixas) { if ( quantidade >= faixa.quantidade_minima && (faixa.quantidade_maxima === null || quantidade <= faixa.quantidade_maxima) ) { return faixa; } } return faixas.length > 0 ? faixas[faixas.length - 1] : null;
  ```
- **calculateCustomizationTotal(quantidade: number, numCores: number, tabela: TabelaPrecoOficial, faixas: FaixaPrecoOficial[], markupPercent = 115,)** — `src/hooks/gravacao/gravacao-constants.ts`
  ```
  const faixa = findPriceTier(quantidade, faixas); const markupMultiplier = 1 + markupPercent / 100; if (!faixa) { return { faixa: null, custoUnitarioBase: 0, custoUnitarioTotal: 0, custoSetup: 0, custoManuseio: 0, custoTotalPecas: 0, precoUnitario: 0, precoMinimoUnitario: 0, subtotalPecas: 0, faturamentoMinimoGravacao: tabela.faturamento_minimo || 0, minimumApplied: false, total: 0, margemPercent: 0, prazoDias: null as number | null, }; } const custoUnitarioBase = faixa.preco_unitario; const cust …
  ```
- **calculateNextRun(frequency: ReportFrequency)** — `src/hooks/intelligence/useScheduledReports.ts`
  ```
  const now = new Date(); switch (frequency) { case 'daily': return new Date(now.getTime() + 24 * 60 * 60 * 1000); case 'weekly': return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); case 'monthly': { const next = new Date(now); next.setMonth(next.getMonth() + 1); return next; } }
  ```
- **toRanked(m: Map<string, { quotes: number; orders: number }>, nameFor: (id: string)** — `src/hooks/intelligence/useZeroResultSubstitutes.ts`
  ```
  string | undefined,
  ```
- **validateKitFitsForQuote(box: KitBox | null, items: KitItem[],)** — `src/hooks/kit-builder/useKitFitsValidation.ts`
  ```
  if (!box) return { status: 'skipped' }; if (items.length === 0) return { status: 'ok' }; let usedLiters = 0; const violations: FitViolation[] = []; for (const item of items) { try { const { data, error } = await supabase.rpc('fn_check_item_fits', { p_packaging_id: box.id, p_product_id: item.id, p_current_used_liters: usedLiters, }); const row = error ? undefined : (data as FitRow[] | null)?.[0]; if (!row) continue; const qty = Math.max(1, item.quantity ?? 1); const lineVolume = (row.product_volu …
  ```
- **validateKitMinQuantityForQuote(items: KitItem[], kitQuantity: number,)** — `src/hooks/kit-builder/useKitMinQuantityValidation.ts`
  ```
  if (items.length === 0) return { status: 'ok' }; const productIds = [...new Set(items.map((item) => item.id))]; let rows: Array<{ id: string; effective_min_quantity: number | null }>; try { const { data, error } = await supabase .from('vw_products_min_quantity') .select('id, effective_min_quantity') .in('id', productIds); if (error || !data) return { status: 'unavailable' }; rows = data.filter((r): r is { id: string; effective_min_quantity: number | null } => r.id !== null); } catch { return { s …
  ```
- **priceInCents(value: number)** — `src/hooks/kit-builder/useKitPriceValidation.ts`
  ```
  if (!Number.isFinite(value) || value < 0) return null; const scaled = value * 100; const rounded = Math.round(scaled); // Accept binary floating-point noise for prices that are actually in cents, // but fail closed on fractional-cent amounts (for example, 1.005). return Number.isSafeInteger(rounded) && Math.abs(scaled - rounded) <= 1e-7 ? rounded : null;
  ```
- **validateKitPricesForQuote(box: KitBox | null, items: KitItem[],)** — `src/hooks/kit-builder/useKitPriceValidation.ts`
  ```
  const lines = [ ...(box ? [{ id: box.id, name: box.name, price: box.price }] : []), ...items.map((item) => ({ id: item.id, name: item.name, price: item.price })), ]; if (lines.length === 0) return { status: 'unavailable' }; const productIds = [...new Set(lines.map((line) => line.id))]; let rows: ProductPriceRow[]; try { const result = await dbInvoke<ProductPriceRow>({ table: 'products', operation: 'select', select: 'id,sale_price,active', filters: { id: productIds }, limit: productIds.length, co …
  ```
- **validateKitStockForQuote(items: KitItem[], box: KitBox | null, kitQuantity: number,)** — `src/hooks/kit-builder/useKitStockValidation.ts`
  ```
  const productIds = [...new Set([...(box ? [box.id] : []), ...items.map((item) => item.id)])]; if (productIds.length === 0) { return { status: 'idle' as const, alerts: [] as StockAlert[] }; } const stockData = await fetchKitStockVariants(productIds); const evaluation = evaluateKitStock(stockData, items, box, kitQuantity); const status = resolveKitStockStatus({ hasItemsToValidate: true, isLoading: false, isError: false, hasData: true, alertsCount: evaluation.alerts.length, hasUnknownStock: evaluat …
  ```
- **canGoToStep(step: KitBuilderStep, currentStep: KitBuilderStep, completedSteps: KitBuilderStep[], flow: KitBuilderFlow,)** — `src/hooks/kit-builder/wizard-navigation.ts`
  ```
  if (step === currentStep || completedSteps.includes(step)) return true; const steps = getWizardSteps(flow); return steps.indexOf(step) < steps.indexOf(currentStep);
  ```
- **canAdvanceFromStep(step: KitBuilderStep, context: StepAdvanceContext)** — `src/hooks/kit-builder/wizard-navigation.ts`
  ```
  switch (step) { case 'box': return context.hasBox; case 'items': return ( context.selectedItemsCount > 0 && (!context.hasBox || (context.volumeUsagePercent <= 100 && !context.hasIncompatibleItem)) ); case 'personalization': // Revisar a personalização não pode exigir o nome do kit nem o preço dos // itens: nada disso se resolve nesta tela, e com a trava antiga // (`kitIsValid`) o vendedor ficava preso aqui sem conseguir revisar nada. return !context.hasPersonalizationIssue; case 'summary': retur …
  ```
- **generateMockupApi(params: GenerateMockupParams,)** — `src/hooks/mockup/mockupGenerationService.ts`
  ```
  // BUG-400d FIX (2026-06-18): only areas that actually have a logo can be // composited — a logo-less area would be sent with an empty logo and rejected // by the edge function (422/400), surfacing as a spurious "X área(s) não // puderam ser geradas" warning. Callers may pass the full area list, so filter // defensively here (single source of truth for the contract). const areasWithLogos = params.areas.filter((a) => !!a.logoPreview); if (areasWithLogos.length === 0) { throw new Error('Faça uploa …
  ```
- **validateSvgLogo(logoDataUrl: string)** — `src/hooks/mockup/mockupGenerationService.ts`
  ```
  valid: boolean; reason?: string
  ```
- **validateSortOption(s: string | null | undefined)** — `src/hooks/products/useCatalogState.helpers.ts`
  ```
  if (!s) return 'newest'; // BUG-SORT-09 FIX: normalizar alias → canonical antes de validar no SSOT. // BUG-SORT-12 FIX (prototype pollution): NAO usar o operador `in` aqui — ele // percorre a cadeia de prototipos, entao `?sort=toString`/`?sort=constructor` // resolviam para Object.prototype.toString / Object (uma FUNCAO), que vazava // para o state, URL sync e <Select value>. Object.hasOwn seria ideal mas e // ES2022 e o tsconfig.app usa lib ES2020; hasOwnProperty.call e ES5, sempre // tipado, e …
  ```
- **applyColorEnrichment(rawPaginatedProducts: Product[], catalogColorEnrichmentMap: Map<string, ColorEnrichmentData> | undefined, hasColorFilter)** — `src/hooks/products/useCatalogState.helpers.ts`
  ```
  if (!catalogColorEnrichmentMap || catalogColorEnrichmentMap.size === 0 || !hasColorFilterActive) return rawPaginatedProducts; return rawPaginatedProducts.map((product) => { const enrichment = catalogColorEnrichmentMap.get(product.id); if (!enrichment) return product; return { ...product, ...(enrichment.image ? { og_image_url: enrichment.image, images: [ enrichment.image, ...product.images.filter((img: string) => img !== enrichment.image), ], } : {}), stock: enrichment.stock, stockStatus: enrichm …
  ```
- **applyNoveltyQualityFilters(query: NoveltyQuery)** — `src/hooks/products/useNovelties.helpers.ts`
  ```
  
  ```
- **applyNoveltyPredicate(query: NoveltyQuery, nowIso: string)** — `src/hooks/products/useNovelties.helpers.ts`
  ```
  
  ```
- **calcDaysRemaining(expiresAt: string | null | undefined)** — `src/hooks/products/useNovelties.helpers.ts`
  ```
  if (!expiresAt) return 0; const exp = new Date(expiresAt).getTime(); if (Number.isNaN(exp)) return 0; const ms = exp - Date.now(); if (ms <= 0) return 0; return Math.ceil(ms / MS_PER_DAY);
  ```
- **calcDaysAsNovelty(detectedAt: string | null | undefined)** — `src/hooks/products/useNovelties.helpers.ts`
  ```
  if (!detectedAt) return 0; const det = new Date(detectedAt).getTime(); if (Number.isNaN(det)) return 0; const elapsed = Math.floor((Date.now() - det) / MS_PER_DAY); return elapsed < 0 ? 0 : elapsed;
  ```
- **checkIsProductNovelty(productId: string,)** — `src/hooks/products/useNovelties.helpers.ts`
  ```
  isNovelty: boolean; daysRemaining: number | null
  ```
- **extractPrice(newValues: unknown)** — `src/hooks/products/usePriceHistory.ts`
  ```
  if (!newValues || typeof newValues !== 'object') return null; const rec = newValues; const raw = 'price' in rec ? rec.price : 'sale_price' in rec ? rec.sale_price : 'cost_1' in rec ? rec.cost_1 : undefined; const n = typeof raw === 'number' ? raw : Number(raw); return Number.isFinite(n) && n > 0 ? n : null;
  ```
- **usePriceHistory(variantId: string | null | undefined)** — `src/hooks/products/usePriceHistory.ts`
  ```
  return useQuery<PriceHistoryResult>({ queryKey: ['price-history', variantId], queryFn: async () => { const { data, error } = await supabase .from('price_history') .select('changed_at,new_values,change_type') .eq('variant_id', variantId!) .order('changed_at', { ascending: false }) .limit(MAX_POINTS); if (error) throw error; const rows = (data ?? []) .map((r) => ({ date: r.changed_at ?? '', price: extractPrice(r.new_values), changeType: r.change_type, })) .filter((r): r is { date: string; price: n …
  ```
- **calculateMatchScore(source: Product, candidate: Product, precomputedComplements?: string[],)** — `src/hooks/products/useProductMatch.ts`
  ```
  score: number; reasons: string[]; hasComplementary: boolean
  ```
- **rank(c: string)** — `src/hooks/products/useProductProperties.ts`
  ```
  const i = CATEGORY_ORDER.indexOf(c); return i === -1 ? CATEGORY_ORDER.length : i;
  ```
- **applyCartUpdate(update: SellerCartUpdateBuilder, cartId: string)** — `src/hooks/products/useSellerCarts.ts`
  ```
  const expected = (cartsQuery.data ?? []).find((c) => c.id === cartId)?.version; if (typeof expected !== 'number') { const { error } = await update.eq('id', cartId); if (error) throw error; return; } const { data, error } = await update.eq('id', cartId).eq('version', expected).select('id'); if (error) throw error; if (!data?.length) { await queryClient.invalidateQueries({ queryKey: [QUERY_KEY, userId] }); throw new CartVersionConflictError(); }
  ```
- **computeScore(input: ScoreInput)** — `src/hooks/products/useSupplierComparison.ts`
  ```
  // Preço: -50% diff = 1.0 ; +50% diff = 0.0 const priceComponent = clamp01(0.5 - input.priceDiffPercent / 100); // Estoque relativo ao maior estoque visto const stockComponent = input.highestStock > 0 ? clamp01(input.stock / input.highestStock) : 0; // Cores em comum normalizadas const colorsComponent = input.maxCommonColors > 0 ? clamp01(input.commonColors / input.maxCommonColors) : 0; // Lead time: 0 dias = 1.0, maior lead = 0.0 const leadComponent = typeof input.leadTimeDays === 'number' && i …
  ```
- **validMultiplier(value: number | null | undefined)** — `src/hooks/products/useVariantSaleMultiplier.ts`
  ```
  return typeof value === 'number' && Number.isInteger(value) && value > 1 ? value : null;
  ```
- **toPrices(row: SalePriceRow | undefined)** — `src/hooks/products/useVariantSalePrices.ts`
  ```
  if (!row) return EMPTY; // A view exp?e sale_price_N (pre?o) e min_qty_N (tiragem); buildSupplierCostTiers // l? o par (cost_price_N, min_qty_N), ent?o remapeamos pre?o -> cost na entrada. const asTiers: SupplierTierSource = { cost_price_1: row.sale_price_1, cost_price_2: row.sale_price_2, cost_price_3: row.sale_price_3, cost_price_4: row.sale_price_4, cost_price_5: row.sale_price_5, min_qty_1: row.min_qty_1, min_qty_2: row.min_qty_2, min_qty_3: row.min_qty_3, min_qty_4: row.min_qty_4, min_qty_5 …
  ```
- **calculateColorSummary(variants: VariantWithStock[], stockEntries: StockEntry[],)** — `src/hooks/products/useVariantSupplierSources.ts`
  ```
  const colorMap = new Map<string, ColorSummary>(); // Agregar estoque atual por cor for (const v of variants) { const name = v.color_name || 'Sem cor'; const existing = colorMap.get(name); if (existing) { existing.currentStock += v.stock_quantity || 0; } else { colorMap.set(name, { name, hex: v.color_hex, thumbnail: v.selected_thumbnail, currentStock: v.stock_quantity || 0, incomingTotal: 0, incomingCount: 0, }); } } // Agregar previsões de reposição por cor for (const entry of stockEntries) { co …
  ```
- **invalidateQuoteCaches(queryClient: QueryInvalidator)** — `src/hooks/quotes/quoteCacheInvalidation.ts`
  ```
  for (const queryKey of QUOTE_DEPENDENT_QUERY_KEYS) { void queryClient.invalidateQueries({ queryKey }); }
  ```
- **applyDraftToBuilder(draft: RecoveredQuoteDraft, s: QuoteDraftApplyTarget)** — `src/hooks/quotes/quoteDraftApply.ts`
  ```
  if (draft.clientId) s.setClientId(draft.clientId); if (draft.contactId) s.setContactId(draft.contactId); if (draft.companyInfo) s.setCompanyInfo(draft.companyInfo); if (draft.contactInfo) s.setContactInfo(draft.contactInfo); if (draft.items) s.setItems(draft.items); if (draft.discountType) s.setDiscountType(draft.discountType); if (typeof draft.discountValue === 'number') s.setDiscountValue(draft.discountValue); if (typeof draft.negotiationMarkup === 'number' && draft.negotiationMarkup > 0) { s. …
  ```
- **round2(n: number | null | undefined)** — `src/hooks/quotes/quoteHelpers.ts`
  ```
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0; return Math.round((v + Number.EPSILON) * 100) / 100;
  ```
- **validateDiscount(quote: Partial<Quote>, totals: { subtotal: number; discountAmount: number },)** — `src/hooks/quotes/quoteHelpers.ts`
  ```
  if (quote.discount_percent && (quote.discount_percent < 0 || quote.discount_percent > 100)) { throw new Error('Desconto em porcentagem deve estar entre 0% e 100%'); } // BUG-008: NaN comparisons always return false, so a NaN discountAmount would // silently pass the checks below and be persisted as NaN. Guard first. if (!Number.isFinite(totals.discountAmount)) { throw new Error( `Valor de desconto inválido: ${totals.discountAmount}. Recarregue a página e tente novamente.`, ); } if (totals.discou …
  ```
- **calculateItemDiscount(item: QuoteItem, base: number)** — `src/hooks/quotes/quoteHelpers.ts`
  ```
  if (!Number.isFinite(base)) return 0; const percent = Math.max(0, Math.min(100, item.discount_percentage || 0)); if (percent > 0) return Math.min(round2(base), discountAmountFor(base, percent)); const amount = Math.max(0, item.discount_amount || 0); return round2(Math.min(base, amount));
  ```
- **calculateMarkedSubtotal(items: QuoteItem[], markupPercent: number)** — `src/hooks/quotes/quoteHelpers.ts`
  ```
  const factor = 1 + Math.max(0, Math.min(MARKUP_MAX_PERCENT, markupPercent || 0)) / 100; return sumMoney( items.map((item) => { const unit = roundMoney((item.unit_price || 0) * factor); const pers = (item.personalizations || []).reduce( (pSum, p) => pSum + roundMoney((p.total_cost || 0) * factor), 0, ); const bruto = unit * item.quantity + pers; const desconto = calculateItemDiscount(item, bruto); return round2(bruto - desconto); }), );
  ```
- **calculateQuoteTotals(quote: Partial<Quote>, items: QuoteItem[])** — `src/hooks/quotes/quoteHelpers.ts`
  ```
  // O desconto da linha entra no subtotal: o total do orçamento é sempre a soma // do que cada linha vale (fn_quote_items_calc_subtotal), nunca um bruto à parte. let lineDiscount = 0; const realSubtotal = items.reduce((sum, item) => { const baseTotal = item.quantity * item.unit_price; const persTotal = (item.personalizations || []).reduce( (pSum, p) => pSum + (p.total_cost || 0), 0, ); const bruto = baseTotal + persTotal; const desconto = calculateItemDiscount(item, bruto); lineDiscount += descon …
  ```
- **applyNegotiationMarkup(items: QuoteItem[], markupPercent?: number | null,)** — `src/hooks/quotes/quoteMarkup.ts`
  ```
  const factor = negotiationMarkupFactor(markupPercent); if (factor === 1) return items; return items.map((item) => ({ ...item, unit_price: roundMoney((item.unit_price || 0) * factor), subtotal: typeof item.subtotal === 'number' ? roundMoney(item.subtotal * factor) : item.subtotal, personalizations: item.personalizations?.map((p) => ({ ...p, setup_cost: typeof p.setup_cost === 'number' ? roundMoney(p.setup_cost * factor) : p.setup_cost, unit_cost: typeof p.unit_cost === 'number' ? roundMoney(p.uni …
  ```
- **validateTemplateItems(value: unknown)** — `src/hooks/quotes/quoteTemplateItemGuard.ts`
  ```
  if (!Array.isArray(value)) { return { items_data: null, items_error: 'Os itens deste template precisam de revisão. Os dados originais foram preservados.', }; } const items: QuoteTemplateItem[] = []; for (const [index, entry] of value.entries()) { if (!isQuoteTemplateItem(entry)) { return { items_data: null, items_error: `O item ${index + 1} contém dados incompletos ou inválidos. Os dados originais foram preservados.`, }; } items.push(entry); } return { items_data: items, items_error: null };
  ```
- **invalidate()** — `src/hooks/quotes/useFollowUpReminders.ts`
  ```
  queryClient.invalidateQueries({ queryKey: FOLLOW_UP_QUERY_KEY });
  ```
- **applyLoadedQuote(quote: Quote, s: LoadedQuoteSetters)** — `src/hooks/quotes/useQuoteBuilderState.helpers.ts`
  ```
  s.setClientId(quote.client_id || ''); s.setContactId(quote.contact_id || ''); s.setValidUntil(quote.valid_until || defaultQuoteValidUntil()); // BUG-007 FIX: sync validityDays Select ao carregar quote existente if (quote.valid_until) { s.setValidityDays(syncValidityDaysFromDate(quote.valid_until)); } s.setNotes(quote.notes || ''); s.setQuoteNumber(quote.quote_number || ''); s.setCurrentStatus(quote.status); if (quote.client_name) { s.setContactInfo({ id: '', name: quote.client_name, email: quote …
  ```
- **validityOptions(maxDays: number)** — `src/hooks/quotes/useQuoteBuilderState.validity.ts`
  ```
  return [...new Set([...VALIDITY_PRESETS.filter((d) => d < maxDays), maxDays])];
  ```
- **syncValidityDaysFromDate(dateStr: string, maxDays: number = DEFAULT_QUOTE_VALIDITY_DAYS,)** — `src/hooks/quotes/useQuoteBuilderState.validity.ts`
  ```
  try { const daysFromNow = Math.round( (new Date(dateStr).getTime() - startOfDay(new Date()).getTime()) / (1000 * 60 * 60 * 24), ); if (daysFromNow > maxDays) return String(maxDays); return validityOptions(maxDays).includes(daysFromNow) ? String(daysFromNow) : ''; } catch { return ''; }
  ```
- **canCancelQuoteStatus(status: string | null | undefined)** — `src/hooks/quotes/useQuoteLifecycle.ts`
  ```
  return isQuoteStatus(status) && isValidQuoteTransition(status, 'cancelled');
  ```
- **canConvertQuote(input: { status: string | null | undefined; hasOrder: boolean; userId: string | null | undefined; sellerId: string | nul)** — `src/hooks/quotes/useQuoteLifecycle.ts`
  ```
  if (input.status !== 'approved' || input.hasOrder) return false; if (input.isCoordOrAbove) return true; return !!input.userId && input.userId === input.sellerId;
  ```
- **invalidateAll()** — `src/hooks/quotes/useQuotes.ts`
  ```
  invalidateQuoteCaches(queryClient);
  ```
- **mapPriceResponseToFlat(resp: Record<string, unknown>)** — `src/hooks/simulation/useGravacaoPriceV2.ts`
  ```
  return adaptPriceResponse(resp);
  ```
- **calculateCustomizationPrice(params: CalculatePriceParams,)** — `src/hooks/simulation/useGravacaoPriceV2.ts`
  ```
  const result = await invokeExternalRpc<CustomizationPriceResponse>('fn_get_customization_price', { p_area_id: params.areaId, p_quantidade: params.quantidade, p_num_cores: params.numCores ?? 1, p_largura_cm: params.larguraCm ?? null, p_altura_cm: params.alturaCm ?? null, }); return adaptPriceResponse(result);
  ```
- **fetchPriceOptions()** — `src/hooks/simulation/useTechniquePricing.ts`
  ```
  setIsLoading(true); setError(null); try { /** * FIX 2026-06-01: 'customization_price_tables' does not exist in Supabase. * It was a virtual alias only valid inside postgrest.ts / rest-native.ts. * Direct supabase.from() calls must use the real table with PT column names. * * Real table: tabela_preco_gravacao_oficial * Column mapping used here: * is_active -> ativo * table_code -> codigo_tabela * table_code_option -> codigo_curto * table_fullcode -> codigo_tabela (no separate fullcode col) * cust …
  ```
- **calculateRecommendationScore(technique: Technique, keywords: string[],)** — `src/hooks/simulation/useTechniqueRecommendations.ts`
  ```
  score: number; matchedKeywords: string[]; reason: string
  ```
- **extractPriceTiers(table: CustomizationPriceTable)** — `src/hooks/simulation/useTecnicasUnificadas.ts`
  ```
  const tiers: PriceTier[] = []; for (let i = 1; i <= 15; i++) { const minQty = table[`min_qty_${i}`] as number | undefined; const price = table[`price_${i}`] as number | undefined; const sla = table[`sla_${i}`] as number | undefined; if (minQty !== undefined && minQty !== null && price !== undefined && price !== null) { const nextMinQty = table[`min_qty_${i + 1}`] as number | undefined; const maxQty = nextMinQty ? nextMinQty - 1 : null; tiers.push({ tierIndex: i, minQuantity: minQty, maxQuantity: …
  ```
- **calculatePriceForQuantityLegacy(table: CustomizationPriceTable, quantity: number,)** — `src/hooks/simulation/useTecnicasUnificadas.ts`
  ```
  const tiers = extractPriceTiers(table); if (tiers.length === 0) return null; let selectedTier = tiers[0]; for (const tier of tiers) { if (quantity >= tier.minQuantity) { selectedTier = tier; } } const unitPrice = selectedTier.unitPrice; const totalPrice = unitPrice * quantity; const setupPrice = table.setup_price || 0; const handlingPrice = table.handling_price || 0; const grandTotal = totalPrice + setupPrice + handlingPrice; const minTierPrice = tiers[0].unitPrice; const savingsPerUnit = minTie …
  ```
- **generateStockAlerts(products: ProductStockSummary[])** — `src/hooks/stock/stockAlerts.ts`
  ```
  const alerts: StockAlert[] = []; products.forEach((product) => { product.variants.forEach((variant) => { const baseAlert = { productId: product.productId, productName: product.productName, productSku: product.productSku, variantId: variant.variantId, colorName: variant.colorName, currentStock: variant.currentStock, threshold: variant.minStock, createdAt: new Date().toISOString(), }; if (variant.status === 'out_of_stock') { alerts.push({ id: `alert-${variant.id}-out`, type: 'out_of_stock', severi …
  ```
- **totalsByLevel(rows: PurchasePlanRow[])** — `src/hooks/stock/useRupturePurchasePlan.ts`
  ```
  const mapa = new Map<string, LevelTotal>(); for (const r of rows) { const atual = mapa.get(r.nivel) ?? { nivel: r.nivel, valorCompra: 0, totalSkus: 0, totalGapUnidades: 0, fornecedores: 0, temSinalDeDemanda: r.nivel !== 'RUPTURA', }; atual.valorCompra += r.valorCompra; atual.totalSkus += r.totalSkus; atual.totalGapUnidades += r.totalGapUnidades; atual.fornecedores += 1; mapa.set(r.nivel, atual); } const ordem = ['CRÍTICO', 'ALERTA', 'ATENÇÃO', 'RUPTURA', 'OK']; return [...mapa.values()].sort((a, …
  ```
- **supplierRanking(rows: PurchasePlanRow[])** — `src/hooks/stock/useRupturePurchasePlan.ts`
  ```
  return [...rows].sort((a, b) => { if (a.nivel === 'RUPTURA' && b.nivel !== 'RUPTURA') return 1; if (b.nivel === 'RUPTURA' && a.nivel !== 'RUPTURA') return -1; return b.valorCompra - a.valorCompra; });
  ```
- **invalidate()** — `src/hooks/stock/useSavedStockViews.ts`
  ```
  qc.invalidateQueries({ queryKey: QUERY_KEY });
  ```
- **invalidate()** — `src/hooks/stock/useStockNotes.ts`
  ```
  void qc.invalidateQueries({ queryKey: [NOTES_KEY, variantId] });
  ```
- **calcularPreco(tabela: TabelaPrecoTecnica, quantidade: number, numeroCores?: number,)** — `src/hooks/tecnicas/usePrecoCalculation.ts`
  ```
  const faixas = tabela.faixas; if (!faixas.length) { throw new Error('Tabela de preço sem faixas configuradas'); } // Binary search for faster faixa lookup on large quantity arrays let low = 0; let high = faixas.length - 1; let foundIdx = 0; while (low <= high) { const mid = (low + high) >>> 1; if (quantidade >= faixas[mid].quantidadeMinima) { foundIdx = mid; low = mid + 1; } else { high = mid - 1; } } const faixaUtilizada = faixas[foundIdx]; let precoUnitario = faixaUtilizada.precoUnitario; if ( …
  ```
- **extractPriceTiersFromTabela(tabela: TabelaPrecoTecnica)** — `src/hooks/tecnicas/usePrecoCalculation.ts`
  ```
  return tabela.faixas.map((f, idx, arr) => ({ tierIndex: f.faixa, minQuantity: f.quantidadeMinima, maxQuantity: arr[idx + 1] ? arr[idx + 1].quantidadeMinima - 1 : null, unitPrice: f.precoUnitario, slaDays: f.slaDias, }));
  ```
- **calculatePriceForQuantity(tabela: TabelaPrecoTecnica, quantity: number,)** — `src/hooks/tecnicas/usePrecoCalculation.ts`
  ```
  if (tabela.faixas.length === 0) return null; let selectedFaixa = tabela.faixas[0]; for (const faixa of tabela.faixas) { if (quantity >= faixa.quantidadeMinima) { selectedFaixa = faixa; } } const unitPrice = selectedFaixa.precoUnitario; const totalPrice = unitPrice * quantity; const grandTotal = totalPrice + tabela.precoSetup + tabela.precoManuseio; const minPrice = tabela.faixas[0].precoUnitario; const savingsPerUnit = minPrice - unitPrice; const percentageOff = minPrice > 0 ? ((minPrice - unitP …
  ```
- **usePriceSimulator(productBasePrice = 0)** — `src/hooks/tecnicas/usePrecoCalculation.ts`
  ```
  const { tabelas: _tabelas, isLoading, error, calculateAllPrices } = usePrecoCalculation(); const [quantity, setQuantity] = useState(100); const [selectedTechniqueCode, setSelectedTechniqueCode] = useState<string | null>(null); const calculations = useMemo(() => { return calculateAllPrices(quantity); }, [calculateAllPrices, quantity]); const selectedCalculation = useMemo(() => { if (!selectedTechniqueCode) return calculations[0] || null; return calculations.find((c) => c.techniqueCode === selecte …
  ```
- **invalidate()** — `src/hooks/tecnicas/useTecnicaMutations.ts`
  ```
  queryClient.invalidateQueries({ queryKey: TECNICAS_QUERY_KEYS.all });
  ```
- **validateAction(action: VoiceAgentAction)** — `src/hooks/voice/processTranscript.ts`
  ```
  if (!action?.action || !action?.response) { return { action: 'answer', response: action?.response || 'Desculpe, não entendi. Pode repetir?', data: {}, }; } return action;
  ```
- **invalidateScribeTokenCache()** — `src/hooks/voice/scribeTokenCache.ts`
  ```
  cachedToken = null; cachedAt = 0;
  ```
- **validateEnv()** — `src/integrations/supabase/client.ts`
  ```
  if (!envUrl) { log.warn('missing_env_url', { fallback: CURRENT_PROJECT_ID }); return true; } const isLocal = envUrl.includes('localhost') || envUrl.includes('127.0.0.1'); const isPlaceholder = envUrl.includes('placeholder'); if (!isLocal && !isPlaceholder && !envUrl.includes(CURRENT_PROJECT_ID)) { // Severidade: WARN (não ERROR) — o guard SSOT já neutralizou o impacto aplicando // o fallback canônico. ERROR ficava ruidoso a cada reload sempre que o Lovable // reescrevia o .env, poluindo dashboar …
  ```
- **validateSupabaseConfig()** — `src/integrations/supabase/runtime-validator.ts`
  ```
  const currentUrl = SUPABASE_URL; const isLocal = currentUrl.includes('localhost') || currentUrl.includes('127.0.0.1'); const isPlaceholder = currentUrl.includes('placeholder'); if (isLocal || isPlaceholder) return; if (!currentUrl.includes(CANONICAL_PROJECT_ID)) { const errorMsg = `CRITICAL CONFIG ERROR: Supabase URL points to an unauthorized project. Current: ${currentUrl} Expected project: ${CANONICAL_PROJECT_ID}`; console.error(errorMsg); // Em produção, queremos que o app falhe visivelmente …
  ```
- **invalidateCloudStatus()** — `src/lib/cloud-status.ts`
  ```
  cached = null;
  ```
- **shouldSilence(args: unknown[])** — `src/lib/console-filter.ts`
  ```
  try { const first = args[0]; const msg = typeof first === 'string' ? first : JSON.stringify(first); return SILENCED_PATTERNS.some((pattern) => msg?.includes(pattern)); } catch { return false; }
  ```
- **assertDiscountApprovalTransition(from: DiscountApprovalStatus, to: DiscountApprovalStatus,)** — `src/lib/discount-approval-status-config.ts`
  ```
  if (from !== to && !isValidDiscountApprovalTransition(from, to)) { const fromLabel = STATUS_LABEL[from] ?? from; const toLabel = STATUS_LABEL[to] ?? to; throw new Error(`Transição de status inválida: "${fromLabel}" → "${toLabel}"`); }
  ```
- **formatCurrency(value: number)** — `src/lib/format.ts`
  ```
  return BRL_FORMATTER.format(value);
  ```
- **formatCurrencyCompact(value: number)** — `src/lib/format.ts`
  ```
  return BRL_COMPACT_FORMATTER.format(value);
  ```
- **round2(n: number | null | undefined)** — `src/lib/format.ts`
  ```
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0; return Math.round((v + Number.EPSILON) * 100) / 100;
  ```
- **convertToPng(file: File)** — `src/lib/image-converter.ts`
  ```
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => { const img = new Image(); img.onload = () => { const canvas = document.createElement('canvas'); // Use a reasonable max size to avoid memory issues const maxDim = 2048; let width = img.naturalWidth || img.width; let height = img.naturalHeight || img.height; // For SVGs with no intrinsic size, default to 512 if (width === 0 || height === 0) { width = 512; height = 512; } // Scale down if too large if …
  ```
- **roundMoney(value: number)** — `src/lib/money.ts`
  ```
  return fromCents(toCents(value));
  ```
- **discountAmountFor(subtotal: number, percent: number)** — `src/lib/money.ts`
  ```
  return roundMoney((subtotal * percent) / 100);
  ```
- **countTotalAreas(groups: GroupedPrintArea[])** — `src/lib/print-area-grouping.ts`
  ```
  let count = 0; for (const g of groups) { for (const loc of g.locations) { count += loc.techniques.length; } } return count;
  ```
- **countTotalLocations(groups: GroupedPrintArea[])** — `src/lib/print-area-grouping.ts`
  ```
  let count = 0; for (const g of groups) { count += g.locations.length; } return count;
  ```
- **countTotalComponents(groups: GroupedPrintArea[])** — `src/lib/print-area-grouping.ts`
  ```
  return groups.length;
  ```
- **shouldLoadSentry()** — `src/lib/sentry.ts`
  ```
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined; const status = getSentryConfigStatus(); if (!dsn) { // Produção sem DSN = monitoramento cego. Antes isso era silencioso. if (import.meta.env.PROD) { logger.error( '[sentry] VITE_SENTRY_DSN ausente em produção — erros do app não serão monitorados.', ); } return false; } if (!status.configured) { if (import.meta.env.DEV) { logger.warn( '[sentry] VITE_SENTRY_DSN tem formato inválido — Sentry não será inicializado. ' + 'Formato esper …
  ```
- **mascararValor(valor: unknown, profundidade = 0)** — `src/lib/sentryPrivacidade.ts`
  ```
  if (typeof valor === 'string') return mascararTexto(valor); if (valor === null || typeof valor !== 'object') return valor; if (profundidade >= PROFUNDIDADE_MAXIMA) return '[cortado]'; if (Array.isArray(valor)) return valor.map((item) => mascararValor(item, profundidade + 1)); const saida: Record<string, unknown> = {}; for (const [chave, item] of Object.entries(valor)) { saida[chave] = mascararValor(item, profundidade + 1); } return saida;
  ```
- **safePriceChanges(velocityData: unknown)** — `src/lib/stock-chart-utils.ts`
  ```
  if (velocityData === null || typeof velocityData !== 'object') return 0; const record = velocityData as Record<string, unknown>; const val = record.price_changes_30d; if (typeof val === 'number' && Number.isFinite(val)) return val; return 0;
  ```
- **applyGxDarkSurfaces(preset: ThemePreset)** — `src/lib/theme-presets.ts`
  ```
  const d = preset.dark; // Fundo roxo escuro #251F33 (hue 265) - paridade canônica Zapp Web d.background = '265 22% 8%'; d.card = '265 22% 12%'; d['card-elevated'] = '265 18% 17%'; d.popover = '265 22% 14%'; d.muted = '265 18% 17%'; d.input = '265 18% 17%'; d.border = '265 18% 22%'; d.secondary = '265 18% 17%'; d.accent = '265 18% 17%'; // Tokens específicos mantendo a coesão visual e legibilidade d.surface = '265 22% 10%'; d['surface-hover'] = '265 18% 17%'; d.divider = '265 18% 22%'; d['sidebar …
  ```
- **applyGxNeonGlow(preset: ThemePreset)** — `src/lib/theme-presets.ts`
  ```
  const { light, dark } = preset; light['shadow-glow-primary'] = boostGlowAlpha(light['shadow-glow-primary'], 0.45); light['shadow-glow-secondary'] = boostGlowAlpha(light['shadow-glow-secondary'], 0.4); light['shadow-glow'] = boostGlowAlpha(light['shadow-glow'], 0.45); dark['shadow-glow-primary'] = boostGlowAlpha(dark['shadow-glow-primary'], 0.7); dark['shadow-glow-secondary'] = boostGlowAlpha(dark['shadow-glow-secondary'], 0.65); dark['shadow-glow'] = boostGlowAlpha(dark['shadow-glow'], 0.7); ret …
  ```
- **applyGxGlass(preset: ThemePreset, h: number, s: number, l: number)** — `src/lib/theme-presets.ts`
  ```
  preset.light['glass-bg'] = '0 0% 100% / 0.55'; preset.light['glass-bg-strong'] = '0 0% 100% / 0.7'; preset.light['glass-bg-subtle'] = '0 0% 100% / 0.4'; preset.light['glass-border'] = `${h} ${s}% ${l}% / 0.35`; preset.light['glass-border-strong'] = `${h} ${s}% ${l}% / 0.55`; preset.dark['glass-bg'] = '265 22% 12% / 0.55'; preset.dark['glass-bg-strong'] = '265 22% 10% / 0.75'; preset.dark['glass-bg-subtle'] = '265 22% 14% / 0.4'; preset.dark['glass-border'] = `${h} ${Math.min(100, s + 5)}% ${l}% …
  ```
- **applyThemePreset(presetId: string, mode: 'auto' | 'dark' | 'light' = 'auto')** — `src/lib/theme-presets.ts`
  ```
  const actualMode = mode === 'auto' ? window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' : mode; const preset = THEME_PRESETS.find((p) => p.id === presetId); if (!preset) { return; } const root = document.documentElement; // Enable smooth transition for all elements root.classList.add('theme-transitioning'); // Stamp the active preset id so components can react to specific skins // (e.g. AppLogo rainbow gradient for diversity skin). root.dataset.presetId = presetId; cons …
  ```
- **applyRadius(px: number)** — `src/lib/theme-presets.ts`
  ```
  const safe = isFinite(px) ? Math.max(0, Math.min(20, px)) : 14; document.documentElement.style.setProperty('--radius', `${safe / 16}rem`);
  ```
- **calculateTrendingScore({ recentCount, baselineCount, recentDays, baselineDays, totalVolume = 0, }: TrendingScoreInput)** — `src/lib/trending-score.ts`
  ```
  // Taxa diária para normalizar janelas de tamanhos diferentes const recentDaily = recentDays > 0 ? recentCount / recentDays : 0; const baselineDaily = baselineDays > 0 ? baselineCount / baselineDays : 0; // Produto novo: nunca apareceu no baseline if (baselineDaily === 0 && recentDaily > 0) { // Score alto, mas amortecido pelo volume mínimo const volumeWeight = Math.min(totalVolume / 5, 1); // 5+ vendas = peso cheio return { score: 2.0 + volumeWeight, growthPercent: Infinity, classification: 'ne …
  ```
- **calculateDelta(current: number, previous: number,)** — `src/lib/trending-score.ts`
  ```
  delta: number; direction: 'down' | 'neutral' | 'up'; isSignificant: boolean;
  ```
- **shouldDrop(key: string)** — `src/lib/access/dev-route-telemetry.ts`
  ```
  const now = Date.now(); const last = recent.get(key); if (last && now - last < COALESCE_MS) return true; recent.set(key, now); // GC simples if (recent.size > 64) { for (const [k, v] of recent) { if (now - v > COALESCE_MS * 4) recent.delete(k); } } return false;
  ```
- **generateSecurityHash(input: string)** — `src/lib/access/security-utils.ts`
  ```
  let hash = 0; for (let i = 0; i < input.length; i++) { const char = input.charCodeAt(i); hash = (hash << 5) - hash + char; hash &= hash; // Converte para inteiro de 32 bits } // Retorna hash curta em base36 (alfanumérico) e maiúsculas return Math.abs(hash).toString(36).substring(0, 6).toUpperCase();
  ```
- **generateSecurityId(prefix: 'AUTH' | 'REQ', path: string)** — `src/lib/access/security-utils.ts`
  ```
  return `${prefix}-${generateSecurityHash(path)}`;
  ```
- **parseApplyResult(data: unknown)** — `src/lib/admin/classificationAudit.ts`
  ```
  if (!Array.isArray(data)) return []; const rows: ClassificationApplyRow[] = []; for (const item of data) { if (!isRecord(item)) continue; const acao = asText(item.acao).toUpperCase(); rows.push({ acao: isApplyOutcome(acao) ? acao : 'APLICADO', productId: asText(item.product_id), sku: asText(item.sku), produto: asText(item.produto), categoria: asText(item.categoria), matches: asNumber(item.matches), score: asNumber(item.score), }); } return rows;
  ```
- **describeApplyOutcome(rows: ClassificationApplyRow[])** — `src/lib/admin/classificationAudit.ts`
  ```
  if (rows.length === 0) return 'Nenhuma sugestão atingiu o mínimo de matches informado.'; const acao = rows[0].acao; if (acao === 'DRY-RUN') { return `${rows.length} sugestão(ões) seriam aplicadas. Nada foi gravado.`; } if (acao === 'SEM MUDANCA') { return `${rows.length} sugestão(ões) avaliadas, mas nenhuma atribuição nova foi criada.`; } return `${rows.length} atribuição(ões) de categoria criadas e registradas na auditoria.`;
  ```
- **trechoPreco(dados: DadosDoProduto)** — `src/lib/assistant/buildReason.ts`
  ```
  const min = ehNumeroUtil(dados.faixaMin) ? dados.faixaMin : null; const max = ehNumeroUtil(dados.faixaMax) ? dados.faixaMax : null; if (min !== null && max !== null) { return `cabe em R$ ${formatarReal(min)}–${formatarReal(max)}`; } if (max !== null) return `cabe até R$ ${formatarReal(max)}`; if (min !== null) return `cabe acima de R$ ${formatarReal(min)}`; return 'cabe na faixa de preço do cliente';
  ```
- **shouldShortCircuitForSelf(scope: SalesScope, userId: string | null | undefined,)** — `src/lib/auth/apply-seller-scope.ts`
  ```
  return scope === 'self' && !userId;
  ```
- **breakerIsOpen(op: string)** — `src/lib/auth/safeAuthCall.ts`
  ```
  const s = getBreaker(op); if (s.openedAt === null) return false; if (Date.now() - s.openedAt > BREAKER_COOLDOWN_MS) { s.failures = 0; s.openedAt = null; return false; } return true;
  ```
- **revalidate(reason: string)** — `src/lib/auth/session-recovery.ts`
  ```
  if (revalidating) return; revalidating = true; try { const { data: sessionData } = await supabase.auth.getSession(); // BUG-FIX: Se detectarmos que não há sessão mas o localStorage tem resquícios, // ou se o token atual falhar na validação getUser(), forçamos recuperação. if (!sessionData?.session) { // Se houver flags de autenticação no cache mas sem sessão real, pode ser um estado zumbi return; } const { error } = await supabase.auth.getUser(); if (isBadJwtError(error)) { await recoverSession( …
  ```
- **generateBIDossierPDF(data: DossierData)** — `src/lib/bi/dossierPdfGenerator.ts`
  ```
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }); const W = doc.internal.pageSize.getWidth(); const generatedAt = new Date().toLocaleString('pt-BR'); // ============ CAPA ============ doc.setFillColor(...PRIMARY); doc.rect(0, 0, W, 55, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(255, 255, 255); doc.text('PROMO GIFTS', 14, 18); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text('Inteligência Comercial · Business Analyti …
  ```
- **generateBIPptx({ clientName, ramoAtividade, health, bi, affinity, trends, seasonality, vs, categorySection, }: Args)** — `src/lib/bi/pptxGenerator.ts`
  ```
  const pptx = new PptxGenJS(); pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 pptx.title = `Briefing BI — ${clientName}`; pptx.company = 'Promo Gifts'; // ====================== SLIDE 1 — CAPA / HERO ====================== const s1 = pptx.addSlide(); s1.background = { color: C.bg }; // Faixa de cor à esquerda s1.addShape('rect', { x: 0, y: 0, w: 0.5, h: 7.5, fill: { color: C.primary } }); s1.addText('BUSINESS ANALYTIC', { x: 0.8, y: 0.4, w: 8, h: 0.4, fontSize: 11, fontFace: 'Calibri', color: C.acce …
  ```
- **ordemValida(valor: string)** — `src/lib/crm/ramos-catalogo.ts`
  ```
  const texto = normalizarTexto(valor); if (!texto) return 0; const numero = Number.parseInt(texto, 10); if (!Number.isInteger(numero) || numero < 0) return null; return numero;
  ```
- **validarRamo(valores: RamoFormValues, contexto: ContextoValidacaoRamo,)** — `src/lib/crm/ramos-catalogo.ts`
  ```
  const erros: RamoErros = {}; const nome = normalizarTexto(valores.nome); if (!nome) { erros.nome = 'Informe o nome do ramo.'; } else if (nome.length > RAMO_NOME_MAX) { erros.nome = `O nome aceita no máximo ${RAMO_NOME_MAX} caracteres.`; } const slug = normalizarTexto(valores.slug).toLowerCase() || slugify(nome); if (!slug) { erros.slug = 'Informe o identificador (slug) do ramo.'; } else if (slug.length > RAMO_SLUG_MAX) { erros.slug = `O identificador aceita no máximo ${RAMO_SLUG_MAX} caracteres. …
  ```
- **validarSegmento(valores: SegmentoFormValues, contexto: ContextoValidacaoSegmento,)** — `src/lib/crm/ramos-catalogo.ts`
  ```
  const erros: SegmentoErros = {}; const ramoId = normalizarTexto(valores.ramoId); if (!ramoId) { erros.ramoId = 'Escolha o ramo ao qual o segmento pertence.'; } else if (!contexto.ramosConhecidos.includes(ramoId)) { erros.ramoId = 'Ramo não encontrado na lista. Recarregue a tela.'; } const nome = normalizarTexto(valores.nome); if (!nome) { erros.nome = 'Informe o nome do segmento.'; } else if (nome.length > SEGMENTO_NOME_MAX) { erros.nome = `O nome aceita no máximo ${SEGMENTO_NOME_MAX} caracteres …
  ```
- **valoresIniciaisRamo(ramo: RamoAtividade | undefined, ordemSugerida: number,)** — `src/lib/crm/ramos-catalogo.ts`
  ```
  return { nome: ramo?.nome ?? '', slug: ramo?.slug ?? '', descricao: ramo?.descricao ?? '', icone: ramo?.icone ?? RAMO_ICONE_PADRAO, cor: ramo?.cor ?? RAMO_COR_PADRAO, ativo: ramo?.ativo ?? true, ordem: String(ramo ? ramo.ordem : ordemSugerida), };
  ```
- **valoresIniciaisSegmento(ramoId: string, segmento: RamoAtividadeFilho | undefined, ordemSugerida: number,)** — `src/lib/crm/ramos-catalogo.ts`
  ```
  return { ramoId: segmento?.ramo_atividade_id ?? ramoId, nome: segmento?.nome ?? '', slug: segmento?.slug ?? '', descricao: segmento?.descricao ?? '', icone: segmento?.icone ?? '', ativo: segmento?.ativo ?? true, ordem: String(segmento ? segmento.ordem : ordemSugerida), };
  ```
- **validateLinkInput(email: string, sellerIdInput: string)** — `src/lib/crm/seller-links.ts`
  ```
  const normalizedEmail = email.trim().toLowerCase(); if (normalizedEmail === '') { return { ok: false, error: 'Informe o e-mail do usuário do sistema.' }; } if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) { return { ok: false, error: 'E-mail inválido.' }; } const sellerId = toSellerId(sellerIdInput.trim()); if (sellerId === null) { return { ok: false, error: 'O id do vendedor no CRM deve ser um inteiro positivo.' }; } return { ok: true, email: normalizedEmail, sellerId };
  ```
- **shouldRetry(failureCount: number, error: unknown)** — `src/lib/db/postgrest.ts`
  ```
  if (failureCount >= 2) return false; const status = (error as { status?: number })?.status; if (typeof status === 'number' && status < 500) return false; return true;
  ```
- **applyScope(builder: WriteBuilder)** — `src/lib/db/postgrest.ts`
  ```
  let scoped = builder; if (options.id) scoped = scoped.eq('id', options.id); if (options.filters) { for (const [key, value] of Object.entries(remapFilters(table, options.filters))) { if (Array.isArray(value)) scoped = scoped.in(key, value); else if (value === null) scoped = scoped.is(key, null); else scoped = scoped.eq(key, value); } } return scoped;
  ```
- **generateDeviceFingerprint()** — `src/lib/device/deviceInfo.ts`
  ```
  const navigatorComMemoria: NavigatorComMemoria = navigator; const components = [ navigator.userAgent, navigator.language, navigator.platform, screen.width, screen.height, screen.colorDepth, new Date().getTimezoneOffset(), navigator.hardwareConcurrency || 'unknown', navigatorComMemoria.deviceMemory || 'unknown', ]; const fingerprint = components.join('|'); // Simple hash function let hash = 0; for (let i = 0; i < fingerprint.length; i++) { const char = fingerprint.charCodeAt(i); hash = (hash << 5 …
  ```
- **computeBottleneckScore(s: InvokeFnSummary)** — `src/lib/edge/invokeBottlenecks.ts`
  ```
  score: number; reason: string
  ```
- **rankBottlenecks(summary: InvokeGlobalSummary, opts: { limit?: number; minTotal?: number } = {},)** — `src/lib/edge/invokeBottlenecks.ts`
  ```
  const limit = opts.limit ?? 10; const minTotal = opts.minTotal ?? 1; const rows: EndpointBottleneck[] = summary.fns .filter((s) => s.total >= minTotal || s.breakerOpen > 0) .map((s) => { const { score, reason } = computeBottleneckScore(s); return { ...s, category: categorizeFn(s.fn), score, reason }; }); rows.sort((a, b) => b.score - a.score || b.failed - a.failed); return rows.slice(0, limit);
  ```
- **generateErrorReportCSV(errors: BatchImportResult['errors'], failedRows?: Array<{ row: number; sku: string; name: string; errors: string[] }>,)** — `src/lib/external-db/batch-import.ts`
  ```
  const BOM = '\uFEFF'; const lines = ['Linha;SKU;Nome;Erro']; if (failedRows?.length) { for (const r of failedRows) { lines.push(`${r.row};${r.sku || ''};${r.name || ''};${r.errors.join(' | ')}`); } } if (errors.length) { for (const e of errors) { lines.push(`${e.startRow}-${e.endRow};;Chunk;${e.message}`); } } return BOM + lines.join('\n');
  ```
- **invalidateBridgeReadyCache()** — `src/lib/external-db/health-check.ts`
  ```
  // no-op: sem estado a limpar após aposentadoria da bridge.
  ```
- **invalidateImmutableCache(entity?: Entity)** — `src/lib/external-db/immutableCache.ts`
  ```
  if (entity) STORE[entity].clear(); else { STORE.categories.clear(); STORE.suppliers.clear(); STORE.material_types.clear(); }
  ```
- **generateUUID()** — `src/lib/external-db/kill-switch-client.ts`
  ```
  if ( typeof crypto !== 'undefined' && typeof (crypto as { randomUUID?: () => string }).randomUUID === 'function' ) { try { return (crypto as { randomUUID: () => string }).randomUUID(); } catch { // Fallback se randomUUID falhar (ex.: contexto não-seguro em HTTP) } } // Fallback: Date.now() + entropia de Math.random() — suficiente para bucket key return ( Date.now().toString(36) + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) );
  ```
- **invalidateKillSwitchCache(switchName: string)** — `src/lib/external-db/kill-switch-client.ts`
  ```
  memoryCache.delete(switchName); if (typeof window !== 'undefined' && window.localStorage) { try { window.localStorage.removeItem(STORAGE_KEY_PREFIX + switchName); } catch { // ignore } }
  ```
- **computeKitCoverage(rows: ReadonlyArray<Record<string, unknown>>,)** — `src/lib/external-db/kit-coverage.ts`
  ```
  const coverage = {} as Record<KitAuditedField, FieldCoverage>; const fullyNullFields: KitAuditedField[] = []; if (rows.length === 0) { for (const field of KIT_AUDITED_FIELDS) { coverage[field] = { filled: 0, total: 0, pct: 0 }; } return { rows: 0, coverage, fullyNullFields: [], avgPct: 0 }; } let sumPct = 0; for (const field of KIT_AUDITED_FIELDS) { const filled = rows.filter((r) => isFieldFilled(r[field])).length; const pct = Math.round((filled / rows.length) * 100); coverage[field] = { filled, …
  ```
- **shouldFallbackSelect(err: unknown)** — `src/lib/external-db/product-types.ts`
  ```
  const msg = toErrorMessage(err); return /(sale_price|base_price|image_url|supplier_name|category_name|product_videos|selected_images|gender|price_updated_at|price_freshness_threshold_days|does not exist|não existe|undefined column|column .+ does not exist|could not identify an ordering operator|order by)/i.test( msg, );
  ```
- **fallbackPriceOrder(orderBy: { column: string; ascending?: boolean }, error: unknown,)** — `src/lib/external-db/products.ts`
  ```
  column: string; ascending?: boolean
  ```
- **isRestNativeEligible(options: InvokeOptions)** — `src/lib/external-db/rest-native.ts`
  ```
  if (options.operation !== 'select') return false; const resolvedTable = TABLE_ALIASES[options.table] ?? options.table; return REST_NATIVE_SAFE_TABLES.has(options.table) || REST_NATIVE_SAFE_TABLES.has(resolvedTable);
  ```
- **applyFilters(query: RestQuery, filters?: Record<string, unknown>)** — `src/lib/external-db/rest-native.ts`
  ```
  if (!filters) return query; for (const [col, val] of Object.entries(filters)) { if (val === null) { query = query.is(col, null); continue; } if (Array.isArray(val)) { query = val.length === 0 ? query.in(col, ['__no_match__']) : query.in(col, val); continue; } if (typeof val === 'object' && val !== null) { const op = (val as { op?: string }).op; const opVal = (val as { value?: unknown }).value; if (op === 'gte') query = query.gte(col, opVal); else if (op === 'lte') query = query.lte(col, opVal); …
  ```
- **isRestNativeWriteEligible(options: InvokeOptions)** — `src/lib/external-db/rest-native.ts`
  ```
  return REST_WRITE_OPS.has(options.operation) && REST_NATIVE_WRITE_TABLES.has(options.table);
  ```
- **applyVoiceFilterPatch(previous: FilterState, filters: VoiceFilters)** — `src/lib/filters/voiceFilterPatch.ts`
  ```
  const next = { ...previous }; if (filters.color) next.colors = append(previous.colors, filters.color); if (filters.category) next.categories = append(previous.categories, filters.category); if (filters.material) next.materiais = append(previous.materiais, filters.material); if (filters.gender) next.gender = append(previous.gender, filters.gender); if (filters.publicoAlvo) next.publicoAlvo = append(previous.publicoAlvo, filters.publicoAlvo); // Preço ditado por voz: min e max entram juntos; NaN/I …
  ```
- **computeVolumeTotals(draft: VolumeDraft, settings: FreightSettings)** — `src/lib/freight/computeVolumeTotals.ts`
  ```
  const { box, contents } = draft; const pesoItensG = contents.reduce( (total, { item, quantity }) => total + item.weightG * quantity, 0, ); const grossWeightG = roundDecimal(box.emptyWeightG + pesoItensG, 2); const outerVolumeCm3 = volumeCm3(box.outer); const cubicWeightG: CubicWeightG = { correios: cubicWeight(outerVolumeCm3, settings.cubicDivisorCorreios), rodoviario: cubicWeight(outerVolumeCm3, settings.cubicDivisorRodoviario), }; const fator = isKnownMeasure(box.fillFactor) && box.fillFactor …
  ```
- **toShippingBox(row: ShippingBoxSource)** — `src/lib/freight/fromDatabase.ts`
  ```
  const { inner_height_cm, inner_width_cm, inner_length_cm } = row; if ( !isKnownMeasure(inner_height_cm) || !isKnownMeasure(inner_width_cm) || !isKnownMeasure(inner_length_cm) ) { return null; } return { id: row.id, code: row.code, name: row.name, inner: { heightCm: inner_height_cm, widthCm: inner_width_cm, lengthCm: inner_length_cm, }, outer: { heightCm: row.outer_height_cm, widthCm: row.outer_width_cm, lengthCm: row.outer_length_cm, }, emptyWeightG: row.empty_weight_g, maxWeightG: row.max_weigh …
  ```
- **totaisVazios()** — `src/lib/freight/planFreight.ts`
  ```
  return { boxesByCode: {}, grossWeightG: 0, volumeM3: 0, cubicWeightG: { correios: 0, rodoviario: 0 }, };
  ```
- **computeItemsHash(items: ReadonlyArray<{ productId: string; quantity: number }>,)** — `src/lib/freight/planFreight.ts`
  ```
  const canonico = [...items] .map(({ productId, quantity }) => `${productId}:${quantity}`) .sort() .join('|'); let hash = 0x811c9dc5; for (let i = 0; i < canonico.length; i += 1) { hash ^= canonico.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; } return hash.toString(16).padStart(8, '0');
  ```
- **byPriceThenTransit(a: RankedQuote, b: RankedQuote)** — `src/lib/freight/rankQuotes.ts`
  ```
  return ( a.option.price_brl - b.option.price_brl || a.option.transit_business_days - b.option.transit_business_days );
  ```
- **rankQuotes(options: readonly QuoteOption[], params: RankQuotesParams,)** — `src/lib/freight/rankQuotes.ts`
  ```
  if (options.length === 0) { return { status: 'error', code: 'no_options', message: 'A cotação não trouxe nenhuma opção de frete.', }; } const negativa = options.find((option) => option.transit_business_days < 0); if (negativa) { return { status: 'error', code: 'invalid_input', message: `Prazo negativo na opção ${negativa.option_id}: ${negativa.transit_business_days} dias úteis.`, }; } const requestedDate = params.requestedDate ?? null; if (requestedDate !== null) { // Prazo 0 não anda: serve só …
  ```
- **roundDecimal(value: number, decimals: number)** — `src/lib/freight/units.ts`
  ```
  const shifted = Number(`${value}e${decimals}`); if (!Number.isFinite(shifted)) return Number(value.toFixed(decimals)); const rounded = Math.round(shifted); // A partir de 1e21 o JavaScript imprime o inteiro em notação exponencial // (`'1e+21'`), e `'1e+21e-2'` não é número: sairia `NaN`. Nessa escala o // valor já não tem casa além das pedidas — com 2 casas o limite é 1e19, onde // os números representáveis andam de 2.048 em 2.048; com 6 casas é 1e15, // onde andam de 0,125 em 0,125 (3 casas) —, …
  ```
- **round1(value: MaybeNumber)** — `src/lib/freight/units.ts`
  ```
  if (!isUsable(value)) return null; return roundDecimal(value, 1);
  ```
- **round2(value: MaybeNumber)** — `src/lib/freight/units.ts`
  ```
  if (!isUsable(value)) return null; return roundDecimal(value, 2);
  ```
- **validateConfig(boxes: unknown, settings: unknown)** — `src/lib/freight/validateConfig.ts`
  ```
  const problemas = problemasDosParametros(settings); if (!Array.isArray(boxes)) { problemas.push('Caixas de transporte inválidas: a lista de caixas não veio.'); return problemas; } // `Array.isArray` estreita `unknown` para `any[]`; cada caixa continua sendo // conferida como `unknown`. const caixas: readonly unknown[] = boxes; const idsVistos = new Set<string>(); return [ ...problemas, ...caixas.flatMap((box, indice) => problemasDaCaixa(box, indice + 1, idsVistos)), ];
  ```
- **validateEntrada(inputs: unknown, options: unknown)** — `src/lib/freight/validateConfig.ts`
  ```
  const problemas: string[] = []; if (!ehRegistro(options)) { problemas.push('Opções do plano inválidas: as opções do cálculo não vieram.'); } if (!Array.isArray(inputs)) { problemas.push('Itens do plano inválidos: a lista de itens não veio.'); return problemas; } const linhas: readonly unknown[] = inputs; linhas.forEach((linha, indice) => { if (!ehRegistro(linha)) { problemas.push(`Item nº ${indice + 1} inválido: os dados do item não vieram.`); } else if (!ehRegistro(linha.row)) { problemas.push( …
  ```
- **computeFutureStockStats(entries: FutureStockEntry[])** — `src/lib/inventory/future-stock-stats.ts`
  ```
  const unique = dedupeFutureEntries(entries); let totalUnits = 0; let confirmedUnits = 0; let inTransitUnits = 0; let pendingUnits = 0; let partialUnits = 0; let completedUnits = 0; let cancelledUnits = 0; let overdueCount = 0; let nextDate: string | null = null; const productIds = new Set<string>(); for (const e of unique) { const qty = safeQty(e.expectedQuantity); totalUnits += qty; switch (e.status) { case 'confirmed': confirmedUnits += qty; break; case 'in_transit': inTransitUnits += qty; bre …
  ```
- **calcHealthScore({ productsInStock, totalProducts }: HealthScoreInput)** — `src/lib/inventory/health-score.ts`
  ```
  // Defesa contra NaN/Infinity/negativos vindos de agregações tortas. if (!Number.isFinite(productsInStock) || !Number.isFinite(totalProducts)) return 0; if (totalProducts <= 0) return 100; const safeIn = Math.max(0, productsInStock); const ratio = safeIn / totalProducts; return Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  ```
- **computeRuptureRisk({ current, avgDailyDepletion, targetQty, horizonDays, }: RuptureRiskInput)** — `src/lib/inventory/rupture-risk.ts`
  ```
  // Pré-condições básicas: current precisa ser numérico finito ≥ 0. if (!Number.isFinite(current) || current < 0) { return { atRisk: false, projectedStock: null, daysToTarget: null }; } // Fallback crítico: SKU já esgotada (current === 0) é risco máximo // independentemente de média/alvo/horizonte. Sem isso, milhares de // SKUs sem estoque ficavam fora do KPI "Risco de Ruptura". if (current === 0) { return { atRisk: true, projectedStock: 0, daysToTarget: 0 }; } if (!isPositiveFinite(avgDailyDeple …
  ```
- **applyStockFilters(products: ProductStockSummary[], filters: StockFilters, alerts: StockAlert[], indexes?: StockIndexes,)** — `src/lib/inventory/stock-filter.ts`
  ```
  const ctx = buildFilterContext(filters); const idx = indexes ?? buildStockIndexes(products); // Janela do filtro "incoming" — fixa em INCOMING_WINDOW_DAYS para casar com // o card "Estoque Futuro (30d)". Calculada uma única vez por execução. const incomingNowMs = Date.now(); const incomingCutoffMs = incomingNowMs + INCOMING_WINDOW_DAYS * 86_400_000; // Construído de forma lazy — só paga o custo de Map<productId> quando o filtro está ativo. const alertProductIds = filters.showOnlyWithAlerts ? new …
  ```
- **computeWindow(matches: readonly ReplenishmentMatch[], config: Partial<ReliabilityConfig> = {},)** — `src/lib/inventory/supplier-reliability/score.ts`
  ```
  const cfg = { ...DEFAULT_RELIABILITY_CONFIG, ...config }; if (matches.length === 0) { return { score: null, matchedCount: 0, pontualityScore: null, fulfillmentScore: null, avgDelayDays: null, }; } let pSum = 0; let fSum = 0; let delaySum = 0; let delayCount = 0; for (const m of matches) { const delayPositive = Math.max(0, m.delayDays); const pontuality = Math.max(0, 1 - delayPositive / cfg.pontualityZeroAtDays); pSum += pontuality; fSum += Math.max(0, Math.min(1, m.fulfillmentRatio)); if (m.dela …
  ```
- **candidateScore(item: KitItem, keywords: string[])** — `src/lib/kit-builder/ai-composition.ts`
  ```
  const haystack = normalizeSearch( [item.name, item.sku, item.category, item.material].filter(Boolean).join(' '), ); return keywords.reduce((score, keyword) => { const words = normalizeSearch(keyword) .split(/\s+/) .filter((word) => word.length > 2); return score + words.reduce((sum, word) => sum + (haystack.includes(word) ? 3 : 0), 0); }, 0);
  ```
- **boxScore(box: KitBox, keywords: string[])** — `src/lib/kit-builder/ai-composition.ts`
  ```
  const haystack = normalizeSearch( [box.name, box.sku, box.material, box.boxType, box.color].filter(Boolean).join(' '), ); return keywords.reduce( (score, keyword) => score + (haystack.includes(normalizeSearch(keyword)) ? 4 : 0), 0, );
  ```
- **rankBoxesForItems(boxes: KitBox[], items: KitItem[])** — `src/lib/kit-builder/box-recommendations.ts`
  ```
  const itemsWeightGrams = items.reduce( (total, item) => total + (item.weight ?? 0) * (item.quantity ?? 1), 0, ); const weightRank = (box: KitBox): number => { if (!Number.isFinite(box.maxWeight) || (box.maxWeight ?? 0) <= 0) return 1; return itemsWeightGrams <= box.maxWeight! ? 0 : 2; }; return boxes .map((box) => evaluateBoxForItems(box, items)) .sort((left, right) => { const statusDifference = STATUS_RANK[left.status] - STATUS_RANK[right.status]; if (statusDifference !== 0) return statusDiffer …
  ```
- **weightRank(box: KitBox)** — `src/lib/kit-builder/box-recommendations.ts`
  ```
  if (!Number.isFinite(box.maxWeight) || (box.maxWeight ?? 0) <= 0) return 1; return itemsWeightGrams <= box.maxWeight! ? 0 : 2;
  ```
- **personalizationTotal(personalization: KitPersonalization['box'] | null | undefined, quantity: number,)** — `src/lib/kit-builder/price-calculator.ts`
  ```
  // Rascunho persistido pode trazer `personalization.box` nulo: `useKitBuilder` // só aplica o default quando `data.personalization` inteiro e ausente // (useKitBuilder.ts:517), entao um snapshot com `{ box: null }` chegava aqui // e derrubava a renderizacao do Kit Builder. if (!personalization?.enabled || quantity <= 0) return 0; if ( personalization.pricedQuantity === quantity && Number.isFinite(personalization.totalPrice) && (personalization.totalPrice ?? -1) >= 0 ) { return personalization.to …
  ```
- **isKitPersonalizationPriced(personalization: KitPersonalization, items: KitItem[], quantity = 1,)** — `src/lib/kit-builder/price-calculator.ts`
  ```
  if (isPersonalizationUnpriced(personalization.box, quantity)) return false; return !items.some((item) => isPersonalizationUnpriced( personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id], item.quantity * quantity, ), );
  ```
- **calculateBoxPrice(box: KitBox | null, quantity = 1)** — `src/lib/kit-builder/price-calculator.ts`
  ```
  if (!box) return 0; return fromCents(lineCents(box.price * quantity));
  ```
- **calculateItemsPrice(items: KitItem[], kitQuantity = 1)** — `src/lib/kit-builder/price-calculator.ts`
  ```
  const cents = items.reduce((total, item) => { return total + lineCents(item.price * (item.quantity * kitQuantity)); }, 0); return fromCents(cents);
  ```
- **calculatePersonalizationPrice(personalization: KitPersonalization, items: KitItem[], quantity = 1,)** — `src/lib/kit-builder/price-calculator.ts`
  ```
  // Cada linha de personalização é arredondada ao centavo antes da soma, como o // servidor faz com `personalization_cost`. let total = 0; // Personalização da caixa total += lineCents(personalizationTotal(personalization.box, quantity)); // Personalização dos itens items.forEach((item) => { const itemPersonalization = personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id]; if (itemPersonalization) total += lineCents(personalizationTotal(itemPersonalization, item.quantity …
  ```
- **calculateTotalKitPrice(box: KitBox | null, items: KitItem[], personalization: KitPersonalization, kitQuantity = 1,)** — `src/lib/kit-builder/price-calculator.ts`
  ```
  boxPrice: number; itemsPrice: number; /** Caixa + itens, sem personalizacao. E o valor da linha "Produtos". */ productsPrice: number; personalizationPrice: number; /** Falso quando há personalização habilitada sem preço: os totais não são firmes. */ personalizationPriced: boolean; /** Inclui a personalizacao — e o que o banco grava em quotes.subtotal. */ subtotal: number; total: number; unitPrice: number;
  ```
- **calculateSavings(kitPrice: number, individualItemsPrice: number,)** — `src/lib/kit-builder/price-calculator.ts`
  ```
  amount: number; percent: number;
  ```
- **generatePriceBreakdown(box: KitBox | null, items: KitItem[], personalization: KitPersonalization, kitQuantity = 1,)** — `src/lib/kit-builder/price-calculator.ts`
  ```
  const breakdown: PriceBreakdownItem[] = []; // Caixa if (box) { breakdown.push({ label: `Caixa: ${box.name}`, quantity: kitQuantity, unitPrice: box.price, totalPrice: calculateBoxPrice(box, kitQuantity), }); // Personalização da caixa const boxPersonalizationTotal = personalizationTotal(personalization.box, kitQuantity); if (boxPersonalizationTotal > 0) { breakdown.push({ label: `↳ Gravação: ${personalization.box.techniqueName || 'Personalização'}`, quantity: kitQuantity, unitPrice: personalizat …
  ```
- **canFitInSpace(item: Dimensions, space: Dimensions)** — `src/lib/kit-builder/volume-calculator.ts`
  ```
  const itemSides = [item.width, item.height, item.depth].sort((a, b) => a - b); const spaceSides = [space.width, space.height, space.depth].sort((a, b) => a - b); return itemSides.every((side, index) => side <= spaceSides[index]);
  ```
- **canConstructPlacement(items: KitItem[], box: KitBox)** — `src/lib/kit-builder/volume-calculator.ts`
  ```
  const units = items .flatMap((item) => Array.from({ length: item.quantity }, () => ({ width: item.width, height: item.height, depth: item.depth, volume: item.volume, })), ) .sort((left, right) => right.volume - left.volume); const spaces: FreeSpace[] = [ { x: 0, y: 0, z: 0, width: box.internalWidth, height: box.internalHeight, depth: box.internalDepth, }, ]; for (const unit of units) { const spaceIndex = spaces.findIndex((space) => canFitInSpace(unit, space)); if (spaceIndex === -1) return false …
  ```
- **calculateVolume(width: number, height: number, depth: number)** — `src/lib/kit-builder/volume-calculator.ts`
  ```
  return width * height * depth;
  ```
- **calculateUsableVolume(box: KitBox)** — `src/lib/kit-builder/volume-calculator.ts`
  ```
  return box.internalVolume * PACKING_EFFICIENCY;
  ```
- **calculateTotalItemsVolume(items: KitItem[])** — `src/lib/kit-builder/volume-calculator.ts`
  ```
  return items.reduce((total, item) => total + item.volume * item.quantity, 0);
  ```
- **calculateVolumeUsagePercent(itemsVolume: number, boxVolume: number)** — `src/lib/kit-builder/volume-calculator.ts`
  ```
  if (boxVolume === 0) return 0; const usableVolume = boxVolume * PACKING_EFFICIENCY; return (itemsVolume / usableVolume) * 100;
  ```
- **convert(value: string)** — `src/lib/kit-builder/volume-calculator.ts`
  ```
  const parsed = Number.parseFloat(value.replace(',', '.')); return unit === 'mm' ? parsed / 10 : parsed;
  ```
- **invalid(message: string)** — `src/lib/lead-time/businessDays.ts`
  ```
  ok: false; issue: LeadTimeIssue
  ```
- **computeProductionLeadTime(quote: QuoteLeadTimeInput, settings: ProductionLeadSettings, holidays: readonly IsoDate[], today: IsoDate,)** — `src/lib/lead-time/productionLeadTime.ts`
  ```
  if ( quote === null || quote === undefined || !Array.isArray(quote.items) || settings === null || settings === undefined || quote.items.some((item) => item === null || item === undefined) ) { return blocked( [ { code: 'invalid_input', message: 'O orçamento, os itens e a configuração do prazo são obrigatórios.', productId: null, }, ], [], ); } if (quote.items.length === 0) { return blocked( [ { code: 'invalid_input', message: 'O orçamento não tem itens para calcular o prazo.', productId: null, }, …
  ```
- **validarAjuste(row: Pick<MockupCreditoRow, 'balance'>, delta: number,)** — `src/lib/mockup/creditos.ts`
  ```
  if (!Number.isFinite(delta) || delta === 0) { return 'Informe um valor diferente de zero.'; } if (row.balance + delta < 0) { return `O ajuste deixaria o saldo negativo (saldo atual ${formatarReais(row.balance)}).`; } return null;
  ```
- **validarLimites(diario: number, mensal: number)** — `src/lib/mockup/creditos.ts`
  ```
  if (!Number.isFinite(diario) || !Number.isFinite(mensal)) { return 'Informe os dois limites em numeros.'; } if (diario < 0 || mensal < 0) return 'Limite nao pode ser negativo.'; if (mensal > 0 && diario > mensal) { return 'O limite diario nao pode ser maior que o mensal.'; } return null;
  ```
- **canNavigateTo(pathname: string, opts: { isDev: boolean; isAdmin: boolean },)** — `src/lib/navigation/restricted-routes.ts`
  ```
  if (isDevOnlyPath(pathname)) return opts.isDev; if (isAdminOnlyPath(pathname)) return opts.isAdmin || opts.isDev; return true;
  ```
- **ingestionFeedStatus(row: IngestionFeedRow)** — `src/lib/ops/infra-diagnostics.ts`
  ```
  const age = ingestionAgeStatus(row.idade_horas); const run = ingestionRunStatus(row.ultimo_status); return RANK[age] >= RANK[run] ? age : run;
  ```
- **wraparoundStatus(row: OpsWraparoundRow)** — `src/lib/ops/infra-telemetry.ts`
  ```
  const pct = row.value_pct; if (pct !== null && pct !== undefined && Number.isFinite(pct)) { if (pct >= PCT_CRITICAL) return 'critical'; if (pct >= PCT_WARN) return 'warn'; return 'ok'; } const bytes = row.value_numeric; if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return 'unknown'; if (row.unit === 'bytes' || row.metric === 'replication_slot_retained_bytes') { if (bytes >= RETAINED_CRITICAL_BYTES) return 'critical'; if (bytes >= RETAINED_WARN_BYTES) return 'warn'; return …
  ```
- **round(value: number, digits: number)** — `src/lib/ops/infra-telemetry.ts`
  ```
  const factor = 10 ** digits; return Math.round(value * factor) / factor;
  ```
- **spotScoreSeries(rowsNewestFirst: SpotHealthRow[])** — `src/lib/ops/spot-health.ts`
  ```
  return [...rowsNewestFirst] .reverse() .map((row) => row.health_score_pct) .filter((score): score is number => typeof score === 'number' && Number.isFinite(score));
  ```
- **totalsSchemeMarker(scheme: TotalsColorScheme)** — `src/lib/pdf/totalsColorScheme.ts`
  ```
  return { 'data-totals-scheme': scheme };
  ```
- **calculatePrice(table: PriceTableInput, params: PriceCalculationParams,)** — `src/lib/personalization/calculators.ts`
  ```
  const { quantity, colors, widthCm, heightCm } = params; // 1. Encontrar a faixa de preço correta const tier = findPriceTier(table.tiers, quantity); if (!tier) { throw new Error(`Nenhuma faixa de preço encontrada para quantidade ${quantity}`); } // 2. Calcular preço unitário base let unitPrice = tier.unitPrice; // 3. Ajustar por número de cores (se aplicável) if (table.priceByColor && colors && table.maxColors) { unitPrice = adjustPriceByColors(unitPrice, colors, table.maxColors); } // 4. Ajustar …
  ```
- **findPriceTier(tiers: PriceTier[], quantity: number)** — `src/lib/personalization/calculators.ts`
  ```
  if (tiers.length === 0) return null; // Ordenar por quantidade mínima const sortedTiers = [...tiers].sort((a, b) => a.minQuantity - b.minQuantity); // Encontrar a maior faixa que a quantidade atinge let selectedTier = sortedTiers[0]; for (const tier of sortedTiers) { if (quantity >= tier.minQuantity) { selectedTier = tier; } else { break; } } return selectedTier;
  ```
- **adjustPriceByColors(basePrice: number, requestedColors: number, tableMaxColors: number,)** — `src/lib/personalization/calculators.ts`
  ```
  if (requestedColors <= tableMaxColors) { return basePrice; } // Preço proporcional para cores extras const colorFactor = requestedColors / tableMaxColors; return basePrice * colorFactor;
  ```
- **adjustPriceByArea(basePrice: number, requestedWidth: number, requestedHeight: number, maxWidth: number | null, maxHeight: number | null,)** — `src/lib/personalization/calculators.ts`
  ```
  if (!maxWidth || !maxHeight) return basePrice; const requestedArea = requestedWidth * requestedHeight; const maxArea = maxWidth * maxHeight; if (requestedArea <= maxArea) { return basePrice; } // Preço proporcional para área extra const areaFactor = requestedArea / maxArea; return basePrice * areaFactor;
  ```
- **calculateTierSavings(tiers: PriceTier[], currentTier: PriceTier, currentUnitPrice: number, quantity: number,)** — `src/lib/personalization/calculators.ts`
  ```
  if (tiers.length === 0) return undefined; const firstTier = [...tiers].sort((a, b) => a.minQuantity - b.minQuantity)[0]; const firstTierPrice = firstTier.unitPrice; const savingsPerUnit = firstTierPrice - currentUnitPrice; if (savingsPerUnit <= 0) return undefined; const totalSavings = savingsPerUnit * quantity; const percentOff = (savingsPerUnit / firstTierPrice) * 100; return { perUnit: savingsPerUnit, total: totalSavings, percentOff: Math.round(percentOff), };
  ```
- **calculateSavings(originalUnitPrice: number, discountedUnitPrice: number, quantity: number,)** — `src/lib/personalization/calculators.ts`
  ```
  perUnit: number; total: number; percentOff: number
  ```
- **calculateMultiTechniquePrice(calculations: PriceCalculationResult[])** — `src/lib/personalization/calculators.ts`
  ```
  subtotal: number; totalSetup: number; totalHandling: number; grandTotal: number; totalSavings: number;
  ```
- **validateRpcPayload(contract: RpcContract, payload: unknown)** — `src/lib/personalization/rpc-validator.ts`
  ```
  const missing: string[] = []; const resolvedAliases: Record<string, string> = {}; for (const field of contract.requiredFields) { const found = findFieldName(payload, field, contract.aliasMap); if (!found) { missing.push(field); } else if (found !== field) { resolvedAliases[field] = found; } } // Extras: chaves top-level desconhecidas const known = knownTopLevel(contract); const extras = topLevelKeys(payload).filter((k) => !known.has(k)); const ok = missing.length === 0; // Telemetria if (!ok) { …
  ```
- **calculateTableScore(table: PriceTableInput, criteria: TableSelectionCriteria,)** — `src/lib/personalization/selectors.ts`
  ```
  let score = 0; // Base: tabela ativa if (table.isActive) score += 100; // Match por nome if (criteria.techniqueName) { const nameMatch = table.techniqueName .toLowerCase() .includes(criteria.techniqueName.toLowerCase()); if (nameMatch) score += 50; } // Match por código if (criteria.techniqueCode) { const codeMatch = table.tableCode.toLowerCase().includes(criteria.techniqueCode.toLowerCase()); if (codeMatch) score += 50; } // Match por cores if (criteria.colors && table.maxColors !== null) { if …
  ```
- **rankTablesByCriteria(tables: PriceTableInput[], criteria: TableSelectionCriteria,)** — `src/lib/personalization/selectors.ts`
  ```
  return [...tables].sort((a, b) => { const scoreA = calculateTableScore(a, criteria); const scoreB = calculateTableScore(b, criteria); return scoreB - scoreA; });
  ```
- **validarSublimacaoEmPecaBranca(tecnica: TecnicaSublimacaoRef | null | undefined, colorName: string | null | undefined,)** — `src/lib/personalization/sublimacao-so-branca.ts`
  ```
  if (!isTecnicaSublimacao(tecnica)) return { permitido: true }; if (isPecaBranca(colorName)) return { permitido: true }; return { permitido: false, motivo: MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA };
  ```
- **formatPrice(value: number, currency = 'BRL')** — `src/lib/personalization/transformers.ts`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency, }).format(value);
  ```
- **validateTableForParams(table: PriceTableInput, params: PriceCalculationParams,)** — `src/lib/personalization/validators.ts`
  ```
  const errors: ValidationError[] = []; const warnings: ValidationWarning[] = []; const { quantity, colors, widthCm, heightCm } = params; // Validar quantidade if (quantity <= 0) { errors.push({ code: 'INVALID_QUANTITY', field: 'quantity', message: 'Quantidade deve ser maior que zero', }); } // Validar quantidade mínima const minQuantity = table.tiers.length > 0 ? Math.min(...table.tiers.map((t) => t.minQuantity)) : 1; if (quantity < minQuantity) { errors.push({ code: 'BELOW_MIN_QUANTITY', field: …
  ```
- **validateTechniqueForParams(technique: TechniqueInput, params: PriceCalculationParams,)** — `src/lib/personalization/validators.ts`
  ```
  const errors: ValidationError[] = []; const warnings: ValidationWarning[] = []; const { colors, widthCm, heightCm } = params; // Validar status if (!technique.isActive) { errors.push({ code: 'TECHNIQUE_INACTIVE', field: 'technique', message: 'Técnica não está ativa', }); } // Validar cores if (technique.requiresColors) { if (colors === undefined || colors === null) { errors.push({ code: 'COLORS_REQUIRED', field: 'colors', message: 'Esta técnica requer especificação de cores', }); } else { if (co …
  ```
- **validateQuantityRange(quantity: number, minQuantity: number, maxQuantity?: number | null,)** — `src/lib/personalization/validators.ts`
  ```
  const errors: ValidationError[] = []; const warnings: ValidationWarning[] = []; if (quantity <= 0) { errors.push({ code: 'INVALID_QUANTITY', field: 'quantity', message: 'Quantidade deve ser maior que zero', }); } if (quantity < minQuantity) { errors.push({ code: 'BELOW_MIN_QUANTITY', field: 'quantity', message: `Quantidade mínima é ${minQuantity}`, }); } if (maxQuantity && quantity > maxQuantity) { warnings.push({ code: 'EXCEEDS_MAX_QUANTITY', field: 'quantity', message: `Quantidade (${quantity} …
  ```
- **validateQuantity(quantity: number)** — `src/lib/personalization/validators.ts`
  ```
  return validateQuantityRange(quantity, 1);
  ```
- **validateColors(colors: number, maxColors?: number)** — `src/lib/personalization/validators.ts`
  ```
  const errors: ValidationError[] = []; const warnings: ValidationWarning[] = []; if (colors <= 0) { errors.push({ code: 'INVALID_COLORS', field: 'colors', message: 'Número de cores deve ser maior que zero', }); } if (maxColors && colors > maxColors) { warnings.push({ code: 'EXCEEDS_MAX_COLORS', field: 'colors', message: `Número de cores (${colors}) excede máximo (${maxColors})`, }); } return { isValid: errors.length === 0, errors, warnings, };
  ```
- **validateArea(widthCm: number, heightCm: number, maxWidthCm?: number, maxHeightCm?: number,)** — `src/lib/personalization/validators.ts`
  ```
  const errors: ValidationError[] = []; const warnings: ValidationWarning[] = []; if (widthCm <= 0) { errors.push({ code: 'INVALID_WIDTH', field: 'widthCm', message: 'Largura deve ser maior que zero', }); } if (heightCm <= 0) { errors.push({ code: 'INVALID_HEIGHT', field: 'heightCm', message: 'Altura deve ser maior que zero', }); } if (maxWidthCm && widthCm > maxWidthCm) { warnings.push({ code: 'EXCEEDS_MAX_WIDTH', field: 'widthCm', message: `Largura (${widthCm}cm) excede máximo (${maxWidthCm}cm)` …
  ```
- **calculateHandlingCost(baseHandling: number, positions: number, isFragile: boolean,)** — `src/lib/personalization/validators.ts`
  ```
  let cost = baseHandling; // Múltiplas posições aumenta manuseio if (positions > 1) { cost *= 1 + (positions - 1) * 0.25; // +25% por posição adicional } // Produtos frágeis dobram manuseio if (isFragile) { cost *= 2; } return Math.round(cost * 100) / 100;
  ```
- **adaptPriceResponseWithMeta(resp: Record<string, unknown> | null | undefined,)** — `src/lib/personalization/adapters/price-response.adapter.ts`
  ```
  if (!resp) { return { flat: parseFlat({}), schemaVersion: 'unknown' }; } // Validação observacional do payload bruto (apenas formatos não-nested) if (!('area' in resp)) { validateRpcPayload(PRICE_CONTRACT, resp); } const version = detectPriceSchema(resp); switch (version) { case 'v5.9-nested': return { flat: parseNested(resp as AnyRec), schemaVersion: version }; case 'v6.x-flat': return { flat: parseFlat(resp as AnyRec), schemaVersion: version }; case 'v7-new': return { flat: parseFlat(normalize …
  ```
- **adaptPriceResponse(resp: unknown)** — `src/lib/personalization/adapters/price-response.adapter.ts`
  ```
  return adaptPriceResponseWithMeta(resp as Record<string, unknown> | null | undefined).flat;
  ```
- **detectPriceSchema(resp: Record<string, unknown> | null | undefined,)** — `src/lib/personalization/adapters/schema-detection.ts`
  ```
  if (!resp || !isObject(resp)) { bumpStat('unknown'); return 'unknown'; } // v5.9-nested: campo `area` é um objeto com `id` if (isObject(resp.area) && 'id' in resp.area) { bumpStat('v5.9-nested'); return 'v5.9-nested'; } // v6.x-flat: campos em PT direto na raiz if ('preco_unitario' in resp || 'valor_gravacao' in resp || 'total_cobrado' in resp) { bumpStat('v6.x-flat'); return 'v6.x-flat'; } // v7-new (hipotético): nomes em inglês na raiz if ('unit_price' in resp && ('subtotal_pieces' in resp || …
  ```
- **calculatePricing(request: PricingRequest)** — `src/lib/personalization/services/pricing.service.ts`
  ```
  const { techniqueName, quantity, colors, widthCm, heightCm } = request; // Validações const validation = validateRequest(quantity, colors, widthCm, heightCm); if (!validation.isValid) { return { success: false, validation, error: validation.errors[0]?.message }; } // Buscar tabela adequada const table = await PriceTableRepository.findBestMatch({ techniqueName, colors, widthCm, heightCm, }); if (!table) { return { success: false, validation, error: `Nenhuma tabela encontrada para técnica: ${techn …
  ```
- **calculateBatchPricing(request: BatchPricingRequest,)** — `src/lib/personalization/services/pricing.service.ts`
  ```
  const { techniqueName, quantities, colors } = request; const table = await PriceTableRepository.findBestMatch({ techniqueName, colors, }); const calculations = quantities.map((quantity) => { if (!table) { return { quantity, result: null }; } const result = calculatePriceFromTable(table, { quantity, colors }); return { quantity, result }; }); return { techniqueName, table, calculations, };
  ```
- **calculateQuantitySavings(params: { techniqueName: string; currentQuantity: number; targetQuantity: number; colors?: number; })** — `src/lib/personalization/services/pricing.service.ts`
  ```
  currentPrice: PriceCalculationResult; targetPrice: PriceCalculationResult; savings: { perUnit: number; total: number; percentOff: number; };
  ```
- **validateRequest(quantity: number, colors?: number, widthCm?: number, heightCm?: number,)** — `src/lib/personalization/services/pricing.service.ts`
  ```
  const errors: ValidationResult['errors'] = []; const warnings: ValidationResult['warnings'] = []; // Validar quantidade const qtyValidation = validateQuantity(quantity); errors.push(...qtyValidation.errors); warnings.push(...qtyValidation.warnings); // Validar cores if (colors !== undefined) { const colorValidation = validateColors(colors); errors.push(...colorValidation.errors); warnings.push(...colorValidation.warnings); } // Validar área if (widthCm !== undefined && heightCm !== undefined) { …
  ```
- **calculatePriceFromTable(table: TabelaPrecoTecnica, params: PriceCalculationParams,)** — `src/lib/personalization/services/pricing.service.ts`
  ```
  const { quantity, colors } = params; // Encontrar faixa adequada let tierUsed = table.faixas[0]; for (const faixa of table.faixas) { if (quantity >= faixa.quantidadeMinima) { tierUsed = faixa; } else { break; } } let unitPrice = tierUsed.precoUnitario; // Ajustar por cores se aplicável if (table.precoPorCor && colors && table.maxCores) { if (colors > table.maxCores) { const fatorCor = colors / table.maxCores; unitPrice *= fatorCor; } } const subtotal = unitPrice * quantity; const grandTotal = su …
  ```
- **applyRestoredDraft(saved: RestoredQuoteDraft, s: RestoredDraftSetters)** — `src/lib/quotes/applyRestoredDraft.ts`
  ```
  if (saved.clientId) s.setClientId(saved.clientId); if (saved.contactId) s.setContactId(saved.contactId); if (saved.companyInfo) s.setCompanyInfo(saved.companyInfo); if (saved.contactInfo) s.setContactInfo(saved.contactInfo); if (saved.items) s.setItems(saved.items); if (saved.discountType) s.setDiscountType(saved.discountType); if (typeof saved.discountValue === 'number') s.setDiscountValue(saved.discountValue); if (typeof saved.negotiationMarkup === 'number' && saved.negotiationMarkup > 0) s.se …
  ```
- **applyTemplateToQuote(template: QuoteTemplate, s: ApplyTemplateTarget,)** — `src/lib/quotes/applyTemplateToQuote.ts`
  ```
  const doTemplate = Array.isArray(template.items) ? template.items : []; const itens = fromTemplateItems(doTemplate); s.setItems(itens); const camposAplicados: string[] = []; if (itens.length > 0) camposAplicados.push('itens'); // Decisão 4: percentual tem precedência quando os dois vêm preenchidos, // porque é a forma que o limite do vendedor usa. const percentual = numeroFinitoPositivo(template.discount_percent); const valor = numeroFinitoPositivo(template.discount_amount); if (percentual !== n …
  ```
- **parseValidUntil(raw: string)** — `src/lib/quotes/expiration.ts`
  ```
  const m = DATE_ONLY_RE.exec(raw.trim()); if (m) { const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]); if (mo < 1 || mo > 12 || d < 1 || d > 31) return null; const dt = new Date(y, mo - 1, d); if ( Number.isNaN(dt.getTime()) || dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d ) { return null; } return dt; } const dt = new Date(raw); return Number.isNaN(dt.getTime()) ? null : dt;
  ```
- **buildDiscountAuditPdfPlan(ctx: DiscountAuditPdfContext)** — `src/lib/quotes/exportDiscountAuditPdf.ts`
  ```
  const header: string[] = [`Solicitação: ${ctx.requestId}`]; if (ctx.quoteNumber) header.push(`Orçamento: ${ctx.quoteNumber}`); if (ctx.clientName) header.push(`Cliente: ${ctx.clientName}`); if (ctx.sellerName) header.push(`Vendedor: ${ctx.sellerName}`); header.push(`Gerado em: ${new Date().toLocaleString('pt-BR')}`); const events = ctx.rows.map((row, idx) => ({ index: idx + 1, title: EVENT_LABEL[row.event] ?? row.event, timestamp: fmtDate(row.created_at), actor: row.actor_name || row.actor_email …
  ```
- **exportDiscountAuditPdf(ctx: DiscountAuditPdfContext)** — `src/lib/quotes/exportDiscountAuditPdf.ts`
  ```
  const plan = buildDiscountAuditPdfPlan(ctx); const { jsPDF } = await import('jspdf'); const doc = new jsPDF({ unit: 'pt', format: 'a4' }); const pageWidth = doc.internal.pageSize.getWidth(); const marginX = 40; let y = 50; doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(plan.title, marginX, y); y += 22; doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90); plan.header.forEach((line) => { doc.text(line, marginX, y); y += 14; }); y += 8; doc.setDrawColor(22 …
  ```
- **parseConvertedOrder(data: unknown)** — `src/lib/quotes/quote-lifecycle-errors.ts`
  ```
  const row: Record<string, unknown> = isRecord(data) ? data : {}; if (typeof row.id !== 'string') throw new Error('Resposta inválida da conversão em pedido.'); return { id: row.id, order_number: typeof row.order_number === 'string' ? row.order_number : null, status: typeof row.status === 'string' ? row.status : null, };
  ```
- **calcPersonalizationTotalCost(p: { unitCost?: number | null; setupCost?: number | null }, qty: number,)** — `src/lib/quotes/templateTotal.ts`
  ```
  const unit = typeof p.unitCost === 'number' && Number.isFinite(p.unitCost) ? p.unitCost : 0; const setup = typeof p.setupCost === 'number' && Number.isFinite(p.setupCost) ? p.setupCost : 0; return unit * qty + setup;
  ```
- **totalDoTemplate(template: EntradaDeTotal)** — `src/lib/quotes/templateTotal.ts`
  ```
  const itens = Array.isArray(template.items) ? template.items : []; if (itens.some((item) => !itemTemplateEhCalculavel(item))) return null; const itemsTotal = itens.reduce((sum, item) => { const personalizationCost = item.personalizations?.reduce( (pSum, p) => pSum + (numeroUsavel(p.unitCost) ? p.unitCost : 0) * item.quantity + (numeroUsavel(p.setupCost) ? p.setupCost : 0), 0, ) ?? 0; return sum + item.quantity * item.unitPrice + personalizationCost; }, 0); const percentual = numeroUsavel(templat …
  ```
- **severidadeRank(severidade: string)** — `src/lib/security/anonAccessAudit.ts`
  ```
  return PESO[severidade.toUpperCase()] ?? 0;
  ```
- **validateFile(file: File, options: ValidationOptions = {},)** — `src/lib/security/file-validation.ts`
  ```
  const { maxSizeMb = 5, allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'], allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], } = options; // 1. Validação de Tamanho const maxBytes = maxSizeMb * 1024 * 1024; if (file.size > maxBytes) { return { valid: false, error: `Arquivo excede o limite de ${maxSizeMb}MB.` }; } // 2. Validação de Extensão const extension = `.${file.name.split('.').pop()?.toLowerCase()}`; if (!allowedExtensions.includes(extension)) { r …
  ```
- **validarImagem(file: File, maxSizeMb: number, override: ImagemOverride = {},)** — `src/lib/security/file-validation.ts`
  ```
  return validateFile(file, { maxSizeMb, allowedExtensions: override.allowedExtensions ?? IMAGEM_EXTENSOES_PADRAO, allowedMimeTypes: override.allowedMimeTypes ?? IMAGEM_MIMES_PADRAO, });
  ```
- **validateBranding(branding: Partial<MagazineClientBranding> | null | undefined,)** — `src/lib/security/magazine-guard.ts`
  ```
  // RESGATE (PR #1726, F-005): array passa pelo teste `typeof x === 'object'`. if (!branding || typeof branding !== 'object' || Array.isArray(branding)) { return { isValid: false, errors: ['Configuração de branding inválida'], sanitized: {} }; } const errors: string[] = []; const sanitized: Partial<MagazineClientBranding> = {}; // clientLogoUrl: must be https:// URL or null if (branding.clientLogoUrl !== undefined) { const safe = sanitizeUrl(branding.clientLogoUrl, { httpsOnly: true }); if (brand …
  ```
- **validateTitle(title: string | null | undefined)** — `src/lib/security/magazine-guard.ts`
  ```
  isValid: boolean; sanitized: string; error?: string;
  ```
- **shouldShowRaw()** — `src/lib/security/safeToast.ts`
  ```
  try { return devInfraGate.shouldShow(currentRoles); } catch { return false; // fail-closed: esconde técnico em caso de erro do gate }
  ```
- **validateSavedStockViewName(raw: string, existing: readonly SavedStockViewRow[],)** — `src/lib/stock/saved-views.ts`
  ```
  const value = normalizeViewName(raw); if (value === '') return { ok: false, error: 'Informe um nome para a view.' }; if (value.length < STOCK_VIEW_NAME_MIN_LENGTH) { return { ok: false, error: `O nome precisa ter pelo menos ${STOCK_VIEW_NAME_MIN_LENGTH} caracteres.` }; } if (value.length > STOCK_VIEW_NAME_MAX_LENGTH) { return { ok: false, error: `O nome pode ter no máximo ${STOCK_VIEW_NAME_MAX_LENGTH} caracteres.` }; } const duplicate = existing.some( (view) => view.name.localeCompare(value, 'pt …
  ```
- **validateStockNote(note: string)** — `src/lib/stock/stock-notes.ts`
  ```
  const value = note.trim(); if (value.length === 0) { return { ok: false, value, message: 'Escreva a nota antes de salvar.' }; } if (value.length < STOCK_NOTE_MIN_LENGTH) { return { ok: false, value, message: `A nota precisa de pelo menos ${STOCK_NOTE_MIN_LENGTH} caracteres.`, }; } if (value.length > STOCK_NOTE_MAX_LENGTH) { return { ok: false, value, message: `A nota passa do limite de ${STOCK_NOTE_MAX_LENGTH} caracteres.`, }; } return { ok: true, value, message: null };
  ```
- **invalidateSignedUrl(bucket: string, path: string)** — `src/lib/storage/signed-url.ts`
  ```
  cache.delete(`${bucket}/${path}`);
  ```
- **validateRLSPolicies()** — `src/lib/supabase/rls-validator.ts`
  ```
  const log = createClientLogger('rls.validator'); const errors: string[] = []; const warnings: string[] = []; const checks: RLSCheck[] = []; let isHealthy = true; try { const session = await supabase.auth.getSession(); if (!session.data.session) { log.debug('rls_check_skipped_no_session'); return { isHealthy: true, // Not authenticated yet; can't check checks: [], warnings: ['RLS validation deferred (not authenticated)'], errors: [], appliedAt: new Date(), }; } // Test each critical table for (co …
  ```
- **canAccessTable(table: string,)** — `src/lib/supabase/rls-validator.ts`
  ```
  canAccess: boolean; reason?: string
  ```
- **shouldShowDevInfraMessages(isDev: boolean)** — `src/lib/system/dev-infra-messages.ts`
  ```
  const roles: AppRole[] = isDev ? ['dev'] : []; return devInfraGate.shouldShow(roles);
  ```
- **rank(c: string)** — `src/lib/system/media-health.ts`
  ```
  const i = CATEGORY_ORDER.indexOf(c); return i === -1 ? CATEGORY_ORDER.length : i;
  ```
- **rank(s: string)** — `src/lib/system/pipeline-observability.ts`
  ```
  (s === 'CRITICAL' ? 0 : s === 'WARNING' ? 1 : 2);
  ```
- **shouldShow(userRoles: AppRole[])** — `src/lib/system/dev-gate/DevInfraGate.ts`
  ```
  if (!this.hasAccess(userRoles)) return false; const cacheKey = this.generateCacheKey(userRoles); const cachedResult = this.cache.get(cacheKey); if (cachedResult !== undefined) return cachedResult; const finalResult = this.evaluateProviders(); // Cache limitado para evitar crescimento infinito do Map se roles variarem muito (leak prevention) if (this.cache.size > 100) this.cache.clear(); this.cache.set(cacheKey, finalResult); return finalResult;
  ```
- **generateCacheKey(roles: AppRole[])** — `src/lib/system/dev-gate/DevInfraGate.ts`
  ```
  const len = roles.length; if (len === 0) return ''; if (len === 1) return roles[0]; // Otimização: Evitar sort se o array já estiver ordenado (caso comum em orquestração de roles) // Se precisarmos ordenar, fazemos uma cópia para não mutar o input let isSorted = true; for (let i = 0; i < len - 1; i++) { if (roles[i] > roles[i + 1]) { isSorted = false; break; } } return isSorted ? roles.join(',') : [...roles].sort().join(',');
  ```
- **validateRestoreEvent(event: RestoreEventName, fields: Record<string, unknown>,)** — `src/lib/telemetry/restoreEventSchema.ts`
  ```
  const violations: SchemaViolation[] = []; // 1. correlation_id — obrigatório e string não-vazia em TODOS os eventos. const cid = fields.correlation_id; if (typeof cid !== 'string' || cid.trim().length === 0) { violations.push({ field: 'correlation_id', reason: 'expected non-empty string', got: cid, }); } // 2. duration_ms — obrigatório em ok/failed/skipped; opcional em start. // Quando presente em start, ainda precisa ser válido. const dur = fields.duration_ms; const requiresDuration = event !== …
  ```
- **rank(name: string)** — `src/lib/telemetry/webVitalsView.ts`
  ```
  const index = ORDER.indexOf(name); return index === -1 ? ORDER.length : index;
  ```
- **validateQuoteForm(data: { clientId: string; contactId: string; paymentMethod: string; paymentTerms: string; deliveryTime: string; shipping)** — `src/lib/validations/quoteSchema.ts`
  ```
  const errors: string[] = []; const result = quoteFormSchema.safeParse({ clientId: data.clientId, contactId: data.contactId, paymentMethod: data.paymentMethod, paymentTerms: data.paymentTerms, deliveryTime: data.deliveryTime, shippingType: data.shippingType, shippingCost: data.shippingCost, }); if (!result.success) { for (const issue of result.error.issues) { const field = issue.path[0] as string; const key = QUOTE_FIELD_NAMES[field] || field; if (!errors.includes(key)) errors.push(key); } } if ( …
  ```
- **round2(n: number | null | undefined)** — `src/logic/quotes/calculations.ts`
  ```
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0; return Math.round((v + Number.EPSILON) * 100) / 100;
  ```
- **calculateItemPersonalizationTotal(item: Pick<QuoteItemCalculationParams, 'personalizations'>,)** — `src/logic/quotes/calculations.ts`
  ```
  return (item.personalizations || []).reduce((sum, p) => sum + (p.total_cost || 0), 0);
  ```
- **calculateItemTotal(item: QuoteItemCalculationParams)** — `src/logic/quotes/calculations.ts`
  ```
  const bruto = round2(item.quantity * item.unitPrice + calculateItemPersonalizationTotal(item)); const percent = Math.max(0, Math.min(100, item.discountPercentage || 0)); const desconto = percent > 0 ? Math.min(bruto, discountAmountFor(bruto, percent)) : round2(Math.min(bruto, Math.max(0, item.discountAmount || 0))); return round2(bruto - desconto);
  ```
- **calculateSubtotal(items: QuoteItemCalculationParams[])** — `src/logic/quotes/calculations.ts`
  ```
  if (!items || !Array.isArray(items)) return 0; return round2(items.reduce((sum, item) => sum + calculateItemTotal(item), 0));
  ```
- **calculateRealMarginPercent(items: Array<{ quantity: number; revenue: number; productCost?: number | null; personalizationCost?: number | null; pack)** — `src/logic/quotes/calculations.ts`
  ```
  if (!Array.isArray(items)) return null; let revenue = 0; let cost = 0; for (const item of items) { const productCost = Number(item.productCost) || 0; if (productCost <= 0) return null; revenue += Number(item.revenue) || 0; cost += productCost * (Number(item.quantity) || 0) + (Number(item.personalizationCost) || 0) + (Number(item.packagingCost) || 0); } return revenue > 0 ? round2(((revenue - cost) / revenue) * 100) : null;
  ```
- **applyMarkup(baseValue: number, markupPercent: number)** — `src/logic/quotes/calculations.ts`
  ```
  const safeMarkup = Math.min(50, Math.max(0, markupPercent || 0)); if (safeMarkup <= 0) return round2(baseValue); return round2(baseValue * (1 + safeMarkup / 100));
  ```
- **calculateDiscountAmount(subtotal: number, discountType: 'amount' | 'percent', discountValue: number,)** — `src/logic/quotes/calculations.ts`
  ```
  const safeValue = Math.max(0, discountValue || 0); const safeSubtotal = Math.max(0, subtotal || 0); if (discountType === 'percent') { if (!Number.isFinite(safeSubtotal)) return 0; return discountAmountFor(safeSubtotal, Math.min(100, safeValue)); } return round2(Math.min(safeSubtotal, safeValue));
  ```
- **calculateRealDiscountPercent(realSubtotal: number, presentedSubtotal: number, discountAmount: number,)** — `src/logic/quotes/calculations.ts`
  ```
  if (realSubtotal <= 0) return 0; const finalBeforeShipping = Math.max(0, presentedSubtotal - discountAmount); // SSOT: Arredondamento para 2 casas decimais no percentual; Math.max(0,...) evita negativo quando markup > desconto return round2(Math.max(0, ((realSubtotal - finalBeforeShipping) / realSubtotal) * 100));
  ```
- **formatCurrency(val: number)** — `src/pages/admin/AdminAiUsagePage.tsx`
  ```
  `$${val.toFixed(4)}`;
  ```
- **computeStats(images: CfImage[])** — `src/pages/admin/AdminCloudflareImagesPage.tsx`
  ```
  const stats: CfStats = { total: images.length, verified: 0, pending: 0, syncing: 0, failed: 0, missing: 0, noStatus: 0, }; for (const img of images) { switch (img.cf_sync_status) { case 'verified': stats.verified++; break; case 'pending': stats.pending++; break; case 'uploading': case 'uploaded': stats.syncing++; break; case 'failed': stats.failed++; break; case 'missing': case 'orphaned': stats.missing++; break; default: stats.noStatus++; } } return stats;
  ```
- **applySearch()** — `src/pages/admin/AdminDescontinuadosPage.tsx`
  ```
  setSearch(searchInput); setPage(0);
  ```
- **aplicarBusca()** — `src/pages/admin/AdminNovidadesPipelinePage.tsx`
  ```
  setBuscaAplicada(busca.trim() === '' ? null : busca.trim()); setPage(0);
  ```
- **scoreTone(score: number)** — `src/pages/admin/AdminSeoCatalogoPage.tsx`
  ```
  if (score >= 80) return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'; if (score >= 60) return 'bg-amber-500/10 text-amber-700 dark:text-amber-400'; if (score >= 45) return 'bg-orange-500/10 text-orange-700 dark:text-orange-400'; return 'bg-red-500/10 text-red-700 dark:text-red-400';
  ```
- **aplicarFiltro(code: SeoStatusCode | null)** — `src/pages/admin/AdminSeoCatalogoPage.tsx`
  ```
  setStatus(code); setPage(0);
  ```
- **recalcular(id: string)** — `src/pages/admin/AdminSeoCatalogoPage.tsx`
  ```
  recalc.mutate(id, { onSuccess: (data) => { toast.success( data?.seo_score === undefined ? 'Nota recalculada.' : `Nota recalculada: ${data.seo_score}.`, ); }, onError: (e: unknown) => { toast.error('Não foi possível recalcular.', { description: sanitizeError(e) }); }, });
  ```
- **DiscountApprovalsPage()** — `src/pages/admin/DiscountApprovalsPage.tsx`
  ```
  return ( <> <PageSEO title="Aprovações de desconto" description="Fila de solicitações de desconto." /> <div className="mx-auto w-full max-w-5xl space-y-4 p-4"> <div className="flex flex-wrap items-center justify-between gap-2"> <div> <h1 className="text-xl font-semibold">Aprovações de desconto</h1> <p className="text-sm text-muted-foreground"> Solicitações que excedem o limite do vendedor aguardando decisão. </p> </div> <Link to="/admin/limites-desconto" className="inline-flex items-center gap-1 …
  ```
- **DiscountRequestDetailPage()** — `src/pages/admin/DiscountRequestDetailPage.tsx`
  ```
  const { id } = useParams<{ id: string }>(); const navigate = useNavigate(); const { isAdmin, rolesLoaded } = useAuth(); const qc = useQueryClient(); const [adminNotes, setAdminNotes] = useState(''); const { data, isLoading } = useQuery({ queryKey: ['discount-approval-detail', id], queryFn: async () => { if (!id) return null; const { data: row, error } = await supabase // rls-allow: admin via has_role; RLS filtra .from('discount_approval_requests') .select( '*, quotes:quote_id(quote_number, clien …
  ```
- **PriceFreshnessSettings()** — `src/pages/admin/PriceFreshnessSettings.tsx`
  ```
  const { data: overrides, isLoading } = useAllFreshnessOverrides(); const remove = useDeleteFreshnessOverride(); const [filter, setFilter] = useState<'30' | '60' | '90' | 'all'>('all'); const { getSetting, updateSetting, isLoading: isSettingsLoading } = useSystemSettings(); const globalDefault = getSetting('default_price_freshness_threshold', '60'); const filtered = useMemo(() => { if (!overrides) return []; if (filter === 'all') return overrides; return overrides.filter((o) => String(o.threshold …
  ```
- **formatCurrency(val: number)** — `src/pages/admin/ai-usage/AiTables.tsx`
  ```
  `$${val.toFixed(4)}`;
  ```
- **formatCurrency(value: number)** — `src/pages/advanced-price-search/types.ts`
  ```
  
  ```
- **validateAndRedirect(userId: string, email: string, ipChecked = false)** — `src/pages/auth/postLoginGuards.ts`
  ```
  try { if (!ipChecked && !(await ensureIPAllowed(userId, email))) return false; // A linha success em login_attempts é escrita pelo caller após o // gate de IP passar (com prova de sessão → verified=true). Escrever // aqui gerava linha duplicada por login. setLoginStatus('success'); toast({ title: 'Bem-vindo!', description: 'Login realizado com sucesso', }); // Aguarda o feedback visual de sucesso antes de navegar setTimeout(() => { navigate(resolveRedirectTarget(), { replace: true }); }, 600); r …
  ```
- **applySubstitute(key: FilterKey, value: { id: string; name: string })** — `src/pages/bi/CommercialIntelligencePage.tsx`
  ```
  captureUndoSnapshot(); beginPendingAction('apply_substitute', key); setFilters((prev) => { if (key === 'category') return { ...prev, categoryId: value.id, categoryName: value.name }; if (key === 'supplier') return { ...prev, supplierId: value.id, supplierName: value.name }; return { ...prev, productId: value.id, productName: value.name }; });
  ```
- **applyProductFilters(realProducts: Product[], filters: FilterState, sortBy: string, ctx: ProductFilterContext,)** — `src/pages/filters/applyProductFilters.ts`
  ```
  const { hasFuzzySearch, fuzzySearchResults, techniquesDataAvailable, hasColorFilter, colorFilteredProductIds, isLoadingColorFilter, colorFilterError, hasCategoryFilter, categoryFilteredProductIds, isLoadingCategoryFilter, categoryFilterError, hasMaterialFilter, materialFilteredProductIds, isLoadingMaterialFilter, materialFilterError, hasSizeFilter, sizeFilteredProductIds, isLoadingSizeFilter, sizeFilterError, hasMetadataFilter, metadataFilteredProductIds, isLoadingMetadataFilter, metadataFilterE …
  ```
- **cancelTimer()** — `src/pages/magazine/editorPersistence.ts`
  ```
  if (this.timer !== null) clearTimeout(this.timer); this.timer = null;
  ```
- **validPatch(value: unknown)** — `src/pages/magazine/editorRecovery.ts`
  ```
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false; const patch = value as Record<string, unknown>; const allowed = new Set(['branding', 'content', 'pageOrder', 'subtitle', 'templateId', 'title']); if (Object.keys(patch).some((field) => !allowed.has(field))) return false; if ('title' in patch && (typeof patch.title !== 'string' || patch.title.length > 200)) return false; if ('subtitle' in patch && (typeof patch.subtitle !== 'string' || patch.subtitle.length > 300)) ret …
  ```
- **productPrice(p: Product)** — `src/pages/magazine/components/steps/ProductsStep.tsx`
  ```
  return p.sale_price ?? p.price;
  ```
- **validateRegistry()** — `src/pages/magazine/components/templates/TemplateRegistry.ts`
  ```
  for (const [id, entry] of Object.entries(TEMPLATE_REGISTRY)) { if (!Number.isInteger(entry.productsPerPage) || entry.productsPerPage <= 0) { const msg = `[TemplateRegistry] template "${id}" tem productsPerPage inválido ` + `(${entry.productsPerPage}). Deve ser inteiro > 0. Corrija em TEMPLATE_REGISTRY.`; if (import.meta.env?.DEV) throw new Error(msg); // prod: log estruturado, mas não quebra // eslint-disable-next-line no-console -- diagnóstico crítico único console.error(msg); } if (!entry.Comp …
  ```
- **PriceTag({ value, size = 'md', variant = 'flat', }: { value: string; size?: 'lg' | 'md' | 'sm' | 'xl'; variant?: 'chip' | 'flat' )** — `src/pages/magazine/components/templates/chrome.tsx`
  ```
  const [currency, ...rest] = value.split(' '); const amount = rest.join(' ') || value; const sizeMap = { sm: 'text-2xl', md: 'text-4xl', lg: 'text-5xl', xl: 'text-7xl' } as const; if (variant === 'chip') { return ( <span className={`inline-flex items-baseline gap-2 rounded-md px-3 py-1 font-bold text-white ${sizeMap[size]}`} style={{ background: 'var(--mag-secondary)', fontFamily: 'var(--mag-heading)' }} > <span className="text-[0.5em] opacity-80">{currency}</span> {amount} </span> ); } if (varia …
  ```
- **formatPrice(value: number | undefined)** — `src/pages/magazine/components/templates/shared.ts`
  ```
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) { return 'Sob consulta'; } return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2, });
  ```
- **itemPrice(item: MagazineItem)** — `src/pages/magazine/components/templates/shared.ts`
  ```
  return item.productSnapshot.sale_price ?? item.productSnapshot.price;
  ```
- **invalidate()** — `src/pages/magazine/hooks/useMagazineUserTemplates.ts`
  ```
  queryClient.invalidateQueries({ queryKey });
  ```
- **compute()** — `src/pages/magazine/templates-gallery/TemplatePreviewDialog.tsx`
  ```
  const el = stageRef.current; const w = el?.clientWidth || Math.min(window.innerWidth - 96, 1400); const h = el?.clientHeight || window.innerHeight - 200; const s = Math.min((w - STAGE_PADDING) / PAGE_W, (h - STAGE_PADDING) / PAGE_H); setFit(Math.max(0.1, s));
  ```
- **validateStep(step: StepId, m: Magazine)** — `src/pages/magazine/utils/stepValidation.ts`
  ```
  const blocks: string[] = []; const warnings: string[] = []; if (step === 'identity') { // FIX: null-safe title access — legacy rows may have null title const title = (m.title ?? '').trim(); if (!title) blocks.push('Defina um título para a revista.'); // FIX: optional chaining on branding — schema migration may leave branding null const logoUrl = m.branding?.clientLogoUrl; if (logoUrl && !/^https?:\/\//.test(logoUrl)) { warnings.push('URL do logo do cliente parece inválida.'); } } if (step === 'p …
  ```
- **canPublish(m: Magazine)** — `src/pages/magazine/utils/stepValidation.ts`
  ```
  // FIX: null-safe title + items — prevents crash when magazine is partially hydrated const hasTitle = (m.title ?? '').trim().length > 0; const hasProducts = (m.items ?? []).length > 0; return hasTitle && hasProducts;
  ```
- **GenerateButton({ m }: { m: MagicUpStateReturn })** — `src/pages/magic-up/MagicUpConfigPanel.tsx`
  ```
  return ( <div className="space-y-2"> {/* Toggle Modo Rápido (Nano Banana / Gemini 2.5 Flash Image) Desativado: usa Gemini 3 Pro (qualidade máxima, mais lento e caro). Ativado: usa Gemini 2.5 Flash Image ("nano-banana"), ideal para iterações e refinamentos baratos antes de gerar a versão final. */} <label className={cn( 'flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors', m.fastMode ? 'border-warning/60 bg-warning/10' : 'border-border bg-muted/30 …
  ```
- **ShippingDeadlinePicker({ id = 'cart-shipping-deadline', 'data-testid': dataTestId = 'cart-shipping-deadline-input', 'aria-invalid': ariaInvalid)** — `src/pages/products/SellerCartsPage.tsx`
  ```
  const today = React.useMemo(() => startOfDay(new Date()), []); return ( <DatePickerField id={id} data-testid={dataTestId} variant="compact" className={className} aria-label="Prazo para envio" aria-invalid={ariaInvalidProp ?? (hasError || undefined)} aria-describedby={ ariaDescribedbyProp ?? (hasError ? 'cart-shipping-deadline-error' : undefined) } value={value ?? ''} onChange={(next) => onChange(next === '' ? null : next)} minDate={today} placeholder="dd/mm/aaaa" /> );
  ```
- **applyVoiceFilters(prev: FilterState, f: VoiceFilters)** — `src/pages/products/applyVoiceFilters.ts`
  ```
  const next = { ...prev }; if (f.color) next.colors = [...new Set([...prev.colors, f.color])]; if (f.category) next.categories = [...new Set([...prev.categories, f.category])]; if (f.material) next.materiais = [...new Set([...prev.materiais, f.material])]; // BUG-VOZ-PRICE FIX: apply min AND max atomically so both survive in a single command. // FIX-11: clamp to ≥0 — voice agent may produce negative values from misrecognition. // FIX-14: use Number.isFinite() — typeof NaN === 'number' would corru …
  ```
- **formatPrice(value: number)** — `src/pages/products/product-match/MatchCards.tsx`
  ```
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 'Sob consulta'; return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **formatCurrency(value: number)** — `src/pages/quotes/quote-view/QuoteActionHandlers.ts`
  ```
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  ```
- **calcPersTotal(totalCost: number, _qty?: number)** — `src/pages/quotes/quote-view/QuoteActionHandlers.ts`
  ```
  return totalCost;
  ```
- **formatCurrency(value: number)** — `src/pages/quotes/quotes-dashboard/useQuotesDashboard.ts`
  ```
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  ```
- **ValidationRow({ test }: { test: TestCase })** — `src/pages/tools/OptimizedImageDemo.tsx`
  ```
  const [detectedRule, setDetectedRule] = useState<string>('detecting...'); return ( <tr className="hover:bg-muted/30" data-testid={`row-${test.expected}`}> <td className="border p-2 font-medium">{test.name}</td> <td className="max-w-[200px] truncate border p-2" title={test.url}> {test.url} </td> <td className="border p-2"> <div className="flex items-center gap-2"> <OptimizedImage src={test.url} alt="test" containerClassName="hidden" onDetection={(rule) => setDetectedRule(rule)} /> <code className …
  ```
- **PriceSimulatorPage()** — `src/pages/tools/PriceSimulatorPage.tsx`
  ```
  return ( <> <PageSEO title="Simulador de Preços" description="Simule preços de brindes com personalização, quantidades e custos." path="/simulador-precos" /> <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8"> {/* Hero Header — #1 */} <div className="flex flex-col gap-1"> <h1 data-testid="page-title-simulador-precos" className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl" > S …
  ```
- **shouldSkipPrefetch()** — `src/routes/RoutePrefetcher.tsx`
  ```
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return true; const conn = (navigator as NavigatorWithConnection).connection; if (!conn) return false; return !!(conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g');
  ```
- **ValidProductIdRoute({ children }: { children: ReactElement })** — `src/routes/guards/ValidProductIdRoute.tsx`
  ```
  const { id } = useParams<{ id: string }>(); const isValid = !!id && id !== 'undefined' && id !== 'null' && UUID_RE.test(id); if (!isValid) return <Navigate to="/produtos" replace />; return children;
  ```
- **ValidQuoteIdRoute({ children }: { children: ReactElement })** — `src/routes/guards/ValidQuoteIdRoute.tsx`
  ```
  const { id } = useParams<{ id: string }>(); const isValid = !!id && id !== 'undefined' && id !== 'null' && UUID_RE.test(id); if (!isValid) return <Navigate to="/orcamentos" replace />; return children;
  ```
- **cancelQuote(quoteId: string)** — `src/services/quoteLifecycleService.ts`
  ```
  const { error } = await supabase.rpc('soft_delete_quote', { _quote_id: quoteId }); if (error) throw new RlsDeniedError(mapQuoteCancelError(error));
  ```
- **shouldSample(eventType: TelemetryEventType)** — `src/services/telemetryService.ts`
  ```
  const rate = SAMPLE_RATE[eventType] ?? 1.0; if (rate >= 1) return true; return crypto.getRandomValues(new Uint32Array(1))[0] / 0x100000000 < rate;
  ```
- **applyState(next: CompareItem[])** — `src/stores/useComparisonStore.ts`
  ```
  return { compareItems: next, compareIds: next.map((i) => i.productId), compareCount: next.length, canAddMore: next.length < MAX_COMPARE_ITEMS, };
  ```
- **calculateStockStatus(current: number, _min: number, max?: number, inTransit?: number,)** — `src/types/stock.ts`
  ```
  // NOTA: a régua histórica baseada em `min` (low_stock/critical) foi // descontinuada na UI por gerar confusão. O parâmetro é mantido por // compatibilidade de contrato. O nível "Risco de Ruptura" agora é // calculado exclusivamente pela camada preditiva (rupture-risk.ts), // que usa média de baixa real × horizonte × alvo do vendedor. if (current <= 0) { if (inTransit && inTransit > 0) return 'incoming'; return 'out_of_stock'; } if (max && current > max * 1.5) return 'overstocked'; return 'in_st …
  ```
- **calculateDaysUntilStockout(currentStock: number, avgDailySales = 2,)** — `src/types/stock.ts`
  ```
  // Guarda defensiva: NaN, Infinity, negativos e zero → indefinido. if (!Number.isFinite(currentStock) || !Number.isFinite(avgDailySales)) return undefined; if (avgDailySales <= 0 || currentStock <= 0) return undefined; return Math.floor(currentStock / avgDailySales);
  ```
- **calculateAvailableStock(currentStock: number, reservedStock = 0)** — `src/types/stock.ts`
  ```
  return Math.max(0, currentStock - reservedStock);
  ```
- **canNavigateToStep(targetStep: WizardStep, state: SimulatorWizardState)** — `src/types/domain/simulator-wizard.ts`
  ```
  const targetIndex = getStepIndex(targetStep); const currentIndex = getStepIndex(state.currentStep); // Sempre pode voltar if (targetIndex <= currentIndex) return true; // Se já tem personalizações, pode ir direto ao comparativo (resumo) if (targetStep === 'comparison' && state.personalizations.length > 0) return true; for (let i = 0; i < targetIndex; i++) { if (!isStepComplete(WIZARD_STEPS[i], state)) { return false; } } return true;
  ```
- **drawPriceBreakdown(doc: jsPDF, kitState: KitState, kitQuantity: number, y: number,)** — `src/utils/kitPdfGenerator.ts`
  ```
  const { box, items, personalization } = kitState; y = drawSectionTitle(doc, 'Detalhamento de Preços', y); // A single unavailable catalog price makes every total below it fiction — // the screen hides the numbers (KitPricingCard) and so does the PDF. if (!hasKnownKitPrices(kitState)) { doc.setFontSize(8); doc.setFont('helvetica', 'normal'); setText(doc, GRAY_500); const lines: string[] = doc.splitTextToSize(KIT_UNKNOWN_PRICE_MESSAGE, 182); doc.text(lines, 14, y); return y + lines.length * 4 + 6; …
  ```
- **generateKitPDF(options: KitPdfOptions)** — `src/utils/kitPdfGenerator.ts`
  ```
  const { kitState, kitQuantity } = options; const kitName = options.kitName?.trim() || kitState.name.trim() || 'Kit Personalizado'; const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }); let y = drawHeader(doc, kitName, options.orgName, kitState.identity, options.cliente); // KPI cards y = drawKpiCards(doc, kitState, kitQuantity, y); // Composition section y = drawSectionTitle(doc, 'Composição do Kit', y); y = drawCompositionTable(doc, kitState, y); // Box info line if (kit …
  ```
- **validateCnpj(value: string)** — `src/utils/masks.ts`
  ```
  const chars = normalizeCnpj(value); if (chars.length !== 14) return false; if (/^([0-9A-Z])\1{13}$/.test(chars)) return false; // Os 2 DVs continuam numéricos; letra ali é erro de digitação. if (!/^[0-9]{2}$/.test(chars.slice(12))) return false; const calc = (slice: string, weights: number[]) => weights.reduce((sum, w, i) => sum + cnpjCharValue(slice[i]) * w, 0); const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; let remainder = calc(chars, w1) % …
  ```
- **calc(slice: string, weights: number[])** — `src/utils/masks.ts`
  ```
  
  ```
- **validateCpf(value: string)** — `src/utils/masks.ts`
  ```
  const digits = value.replace(/\D/g, ''); if (digits.length !== 11) return false; if (/^(\d)\1{10}$/.test(digits)) return false; let sum = 0; for (let i = 0; i < 9; i++) sum += parseInt(digits.charAt(i)) * (10 - i); let d = (sum * 10) % 11; if (d === 10) d = 0; if (parseInt(digits.charAt(9)) !== d) return false; sum = 0; for (let i = 0; i < 10; i++) sum += parseInt(digits.charAt(i)) * (11 - i); d = (sum * 10) % 11; if (d === 10) d = 0; return parseInt(digits.charAt(10)) === d;
  ```
- **validateCep(value: string)** — `src/utils/masks.ts`
  ```
  const digits = value.replace(/\D/g, ''); if (digits.length !== 8) return false; if (/^(\d)\1{7}$/.test(digits)) return false; return true;
  ```
- **validatePhoneBr(value: string)** — `src/utils/masks.ts`
  ```
  const digits = value.replace(/\D/g, ''); if (digits.length !== 10 && digits.length !== 11) return false; const ddd = parseInt(digits.slice(0, 2), 10); if (ddd < 11 || ddd > 99) return false; if (/^(\d)\1{9,10}$/.test(digits)) return false; if (digits.length === 11 && digits[2] !== '9') return false; if (digits.length === 10 && !/^[2-5]/.test(digits.slice(2))) return false; return true;
  ```
- **applyPixMask(value: string, tipo: string)** — `src/utils/pixMask.ts`
  ```
  const digits = value.replace(/\D/g, ''); switch (tipo) { case 'CPF': // 000.000.000-00 return digits .slice(0, 11) .replace(/(\d{3})(\d)/, '$1.$2') .replace(/(\d{3})(\d)/, '$1.$2') .replace(/(\d{3})(\d{1,2})$/, '$1-$2'); case 'CNPJ': // 00.000.000/0000-00 — mesmo formato do CNPJ alfanumérico (jul/2026). return maskCnpj(value); case 'Telefone': // (00) 00000-0000 or (00) 0000-0000 if (digits.length <= 10) { return digits .slice(0, 10) .replace(/(\d{2})(\d)/, '($1) $2') .replace(/(\d{4})(\d{1,4})$ …
  ```
- **validateCpfDigits(value: string)** — `src/utils/pixMask.ts`
  ```
  const digits = value.replace(/\D/g, ''); if (digits.length !== 11) return false; if (/^(\d)\1{10}$/.test(digits)) return false; // todos iguais let sum = 0; for (let i = 0; i < 9; i++) sum += parseInt(digits[i]) * (10 - i); let check = 11 - (sum % 11); if (check >= 10) check = 0; if (parseInt(digits[9]) !== check) return false; sum = 0; for (let i = 0; i < 10; i++) sum += parseInt(digits[i]) * (11 - i); check = 11 - (sum % 11); if (check >= 10) check = 0; return parseInt(digits[10]) === check;
  ```
- **validateCnpjDigits(value: string)** — `src/utils/pixMask.ts`
  ```
  return validateCnpj(value);
  ```
- **validatePixKey(chave: string, tipo: string)** — `src/utils/pixMask.ts`
  ```
  const raw = tipo === 'CNPJ' ? normalizeCnpj(chave) : chave.replace(/\D/g, ''); switch (tipo) { case 'CPF': if (raw.length < 11) return null; // ainda digitando return validateCpfDigits(raw) ? null : 'CPF inválido (dígitos verificadores)'; case 'CNPJ': if (raw.length < 14) return null; return validateCnpjDigits(raw) ? null : 'CNPJ inválido (dígitos verificadores)'; default: return null; }
  ```
- **formatPriceDateShort(date: Date)** — `src/utils/price-freshness.ts`
  ```
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', }).format(date);
  ```
- **formatPriceDateLong(date: Date)** — `src/utils/price-freshness.ts`
  ```
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', }).format(date);
  ```
- **getPriceFreshness(priceUpdatedAt: Date | string | null | undefined, thresholdDays: number | null | undefined,)** — `src/utils/price-freshness.ts`
  ```
  const threshold = typeof thresholdDays === 'number' && thresholdDays > 0 ? Math.floor(thresholdDays) : DEFAULT_PRICE_FRESHNESS_THRESHOLD_DAYS; if (!priceUpdatedAt) { return { status: 'unknown', daysSinceUpdate: null, thresholdDays: threshold, label: 'Data de atualização não informada', tooltip: 'O fornecedor não informou quando este preço foi atualizado pela última vez. Confirme o valor diretamente com o fornecedor antes de enviar o orçamento ao cliente.', shouldWarn: false, isStale: false, }; } …
  ```
- **formatCurrency(value: number | null | undefined)** — `src/utils/productPdfExport.ts`
  ```
  
  ```
- **generateProposalPDFv2(data: ProposalTemplateData, options?: { isDraft?: boolean },)** — `src/utils/proposalPdfReactGenerator.ts`
  ```
  const [jsPDF, html2canvas] = await Promise.all([getJsPDF(), getHtml2Canvas()]); const container = document.createElement('div'); container.style.position = 'fixed'; container.style.top = '-10000px'; container.style.left = '-10000px'; container.style.zIndex = '-9999'; container.style.pointerEvents = 'none'; document.body.appendChild(container); // FIX #1: declarar root fora do try para garantir unmount no finally externo let root: ReturnType<typeof ReactDOM.createRoot> | null = null; try { root = …
  ```
- **validateImportedTemplates(data: unknown)** — `src/utils/templateExport.ts`
  ```
  return isExportedTemplate(data) ? data : null;
  ```
- **arredondar(n: number)** — `supabase/functions/_shared/ci-vitality.ts`
  ```
  return Math.round(n * 100) / 100;
  ```
- **computeCiVitality(input: { runs: CiRun[]; successRuns: CiRun[]; now: Date }, thresholds: Partial<CiVitalityThresholds> = {},)** — `supabase/functions/_shared/ci-vitality.ts`
  ```
  const t: CiVitalityThresholds = { ...DEFAULT_THRESHOLDS, ...thresholds }; const { runs, successRuns, now } = input; const emFila = runs.filter((r) => r.status === 'queued' || r.status === 'pending'); const filaAntiga = emFila.filter((r) => { const horas = horasDesde(r.created_at, now); return horas !== null && horas > t.maxHorasNaFila; }); const startupFailures = runs.filter((r) => r.conclusion === 'startup_failure'); const ultimoSucesso = successRuns.length > 0 ? horasDesde(successRuns[0].updat …
  ```
- **canRequest()** — `supabase/functions/_shared/circuit-breaker.ts`
  ```
  const now = Date.now(); if (this.state === "OPEN") { if (now - this.openedAt >= this.cfg.openDurationMs) { this.state = "HALF_OPEN"; // fall through to HALF_OPEN gate } else { return false; } } if (this.state === "HALF_OPEN") { if (this.probeInFlight) return false; this.probeInFlight = true; return true; } return true;
  ```
- **validateUrlFormat(url: string, type: ConnectionType)** — `supabase/functions/_shared/connection-test-runner.ts`
  ```
  if (!url || typeof url !== "string") { return "URL_MALFORMED: valor vazio"; } const trimmed = url.trim(); if (trimmed !== url) { return "URL_MALFORMED: whitespace no início/fim"; } if (type === "supabase") { // Anti-padrão #1 do POP: colaram a URL do Dashboard if (/^https:\/\/supabase\.com\/dashboard/i.test(url)) { return `URL_MALFORMED: URL do Dashboard recebida — esperado https://<project_ref>.supabase.co`; } if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/i.test(url)) { return `URL_MALFORMED: es …
  ```
- **invalidateCredentialCache(name?: string)** — `supabase/functions/_shared/credentials.ts`
  ```
  if (name) { CACHE.delete(name); METRICS.invalidations_single += 1; for (const [canonical] of Object.entries(ALIASES)) { if (canonical === name) CACHE.delete(canonical); } } else { CACHE.clear(); METRICS.invalidations_full += 1; }
  ```
- **mascararValorEdge(valor: unknown, profundidade = 0)** — `supabase/functions/_shared/error-reporter.ts`
  ```
  if (typeof valor === "string") return mascararTextoEdge(valor); if (valor === null || typeof valor !== "object") return valor; if (profundidade >= PROFUNDIDADE_MAXIMA) return "[cortado]"; if (Array.isArray(valor)) return valor.map((item) => mascararValorEdge(item, profundidade + 1)); const saida: Record<string, unknown> = {}; for (const [chave, item] of Object.entries(valor)) { saida[chave] = mascararValorEdge(item, profundidade + 1); } return saida;
  ```
- **isCustomizationPriceTablesAlias(table: string)** — `supabase/functions/_shared/external-db-aliases.ts`
  ```
  return table === 'customization_price_tables' || table === 'customization_price_tiers';
  ```
- **mapPriceTableFiltersToExternal(filters: Record<string, unknown> | undefined)** — `supabase/functions/_shared/external-db-aliases.ts`
  ```
  if (!filters) return undefined; const out: Record<string, unknown> = { ...filters }; if ('table_code' in out) { out.tecnica_codigo = out.table_code; delete out.table_code; } if ('table_code_option' in out) { out.table_code = out.table_code_option; delete out.table_code_option; } if ('table_fullcode' in out) { out.table_code = out.table_fullcode; delete out.table_fullcode; } if ('technique_id' in out) { delete out.technique_id; } if ('customization_type_name' in out) { out.tecnica_codigo = out.cu …
  ```
- **mapPriceTableOrderByToExternal(orderBy: { column: string; ascending?: boolean } | undefined)** — `supabase/functions/_shared/external-db-aliases.ts`
  ```
  if (!orderBy) return { column: 'table_code', ascending: true }; const columnMap: Record<string, string> = { 'table_code': 'table_code', 'table_code_option': 'table_code', 'customization_type_name': 'tecnica_codigo', 'max_colors': 'max_colors', 'display_order': 'table_code', 'is_active': 'is_active', }; return { column: columnMap[orderBy.column] || 'table_code', ascending: orderBy.ascending ?? true };
  ```
- **mapPriceTableRowToLegacyShape(row: Record<string, unknown>)** — `supabase/functions/_shared/external-db-aliases.ts`
  ```
  return { ...row, id: row.id, table_code: row.table_code, table_code_option: row.table_code, table_fullcode: row.table_code, customization_type_name: row.tecnica_codigo, tecnica_codigo: row.tecnica_codigo, max_colors: row.max_colors, max_area_width_cm: row.max_area_width_cm, max_area_height_cm: row.max_area_height_cm, price_by_color: row.price_by_color ?? false, price_by_area: row.price_by_area ?? false, setup_price: row.setup_price ?? 0, handling_price: 0, is_active: row.is_active ?? true, min_q …
  ```
- **applyRateLimit(req: Request, limiter: RateLimiter, getIdentifier: (req: Request)** — `supabase/functions/_shared/rate-limiter.ts`
  ```
  string = (r) => r.headers.get('x-forwarded-for') || 'anonymous'
  ```
- **roleRank(role: string | null | undefined)** — `supabase/functions/_shared/roles.ts`
  ```
  return role != null && (APP_ROLES as readonly string[]).includes(role) ? ROLE_RANK[role as AppRole] : 0;
  ```
- **validateCsrfToken(req: Request, userId?: string)** — `supabase/functions/_shared/security.ts`
  ```
  const cookies = req.headers.get('Cookie'); if (!cookies || (!cookies.includes('sb-access-token') && !cookies.includes('sb-refresh-token'))) { return; // Not cookie-based — CSRF not required (Bearer header flow) } const csrfToken = req.headers.get('X-CSRF-Token'); if (!csrfToken) { throw { status: 403, message: 'CSRF token ausente em requisição baseada em cookie' }; } const parts = csrfToken.split('.'); if (parts.length !== 2) { throw { status: 403, message: 'CSRF token malformado' }; } const [ts …
  ```
- **generateCsrfToken(userId: string)** — `supabase/functions/_shared/security.ts`
  ```
  const ts = Date.now().toString(); const secret = Deno.env.get('CSRF_SECRET') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (!secret) { throw new Error('CSRF_SECRET not configured'); } const message = `${userId}:${ts}`; const hmac = await hmacSign(secret, message); return `${ts}.${hmac}`;
  ```
- **validateExternalUrl(rawUrl: string)** — `supabase/functions/_shared/url-allowlist.ts`
  ```
  if (!rawUrl || typeof rawUrl !== 'string') { return { ok: false, reason: 'URL vazia ou inválida' }; } let parsed: URL; try { parsed = new URL(rawUrl); } catch { return { ok: false, reason: 'URL malformada' }; } // Protocolo: apenas https e http if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') { return { ok: false, reason: `Protocolo não permitido: ${parsed.protocol}` }; } const host = parsed.hostname.toLowerCase(); // Bloqueio defensivo: IPs privados/loopback if (isPrivateOrReser …
  ```
- **validateRequired(body: Record<string, unknown> | null, fields: string[])** — `supabase/functions/_shared/validate.ts`
  ```
  if (!body) return 'Request body is required'; const missing = fields.filter(f => { const val = body[f]; return val === undefined || val === null || val === ''; }); if (missing.length > 0) { return `Missing required fields: ${missing.join(', ')}`; } return null;
  ```
- **validationError(message: string, headers: Record<string, string> = {})** — `supabase/functions/_shared/validate.ts`
  ```
  return new Response( JSON.stringify({ error: message }), { status: 400, headers: { 'Content-Type': 'application/json', ...headers }, } );
  ```
- **invalidJsonResponse(opts: ResponseOptions = {})** — `supabase/functions/_shared/contracts/errors.ts`
  ```
  return buildResponse(400, { code: "invalid_json", message: "Request body is not valid JSON.", fields: [], version: opts.version, request_id: opts.requestId, }, opts);
  ```
- **validationErrorResponse(fields: FieldIssue[], opts: ResponseOptions = {},)** — `supabase/functions/_shared/contracts/errors.ts`
  ```
  return buildResponse(422, { code: "validation_failed", message: "One or more fields are invalid.", fields, version: opts.version, request_id: opts.requestId, }, opts);
  ```
- **zodValidationErrorResponse(err: z.ZodError, opts: ResponseOptions = {},)** — `supabase/functions/_shared/contracts/errors.ts`
  ```
  return validationErrorResponse(zodErrorToFieldIssues(err), opts);
  ```
- **iguaisEmTempoConstante(a: string, b: string)** — `supabase/functions/_shared/promo-tarefas/assinatura.ts`
  ```
  if (a.length !== b.length) return false; let diferenca = 0; for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i); return diferenca === 0;
  ```
- **validarContrato(tipo: string, versao: number, payload: unknown)** — `supabase/functions/_shared/promo-tarefas/contrato.ts`
  ```
  const esquema = ESQUEMAS[chaveDoContrato(tipo, versao)] as Esquema | undefined; if (!esquema) throw new Error(`contrato_nao_registrado: ${tipo} v${versao}`); const erros: string[] = []; conferir(esquema, payload, 'payload', erros); return { ok: erros.length === 0, erros };
  ```
- **generatePassword(opts: Required<Pick<BulkRequest, "length" | "includeUpper" | "includeLower" | "includeDigits" | "includeSymbols">>)** — `supabase/functions/bulk-random-passwords/index.ts`
  ```
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"; const lower = "abcdefghijkmnopqrstuvwxyz"; const digits = "23456789"; const symbols = "!@#$%^&*-_=+?"; const sets: string[] = []; if (opts.includeUpper) sets.push(upper); if (opts.includeLower) sets.push(lower); if (opts.includeDigits) sets.push(digits); if (opts.includeSymbols) sets.push(symbols); if (sets.length === 0) throw new Error("At least one charset must be enabled"); if (opts.length < sets.length) throw new Error("Password length must be >= num …
  ```
- **countTotalIssues(audit: AuditResult)** — `supabase/functions/cors-audit/index.ts`
  ```
  return Object.values(audit.missing_in_inline).reduce((acc, list) => acc + list.length, 0) + Object.values(audit.extra_in_inline).reduce((acc, list) => acc + list.length, 0);
  ```
- **applyFilters(query: any, filters: Record<string, unknown>, prefix?: string)** — `supabase/functions/crm-db-bridge/index.ts`
  ```
  for (const [key, value] of Object.entries(filters)) { const column = prefix ? `${prefix}.${key}` : key; if (value === null) { query = query.is(column, null); } else if (typeof value === "object" && value !== null) { const f = value as Record<string, unknown>; if ("in" in f) query = query.in(column, f.in as unknown[]); // E084: escapar metacaracteres do ilike if ("ilike" in f) query = query.ilike(column, `%${escapeLikePattern(String(f.ilike))}%`); if ("eq" in f) query = query.eq(column, f.eq); if …
  ```
- **applyOrdering(query: any, orderBy: CrmOrderBy | CrmOrderBy[])** — `supabase/functions/crm-db-bridge/index.ts`
  ```
  const clauses = Array.isArray(orderBy) ? orderBy : [orderBy]; return clauses.reduce((current, clause) => { if (typeof clause === "string") { const [column, direction] = clause.trim().split(/\s+/); return current.order(column, { ascending: direction?.toLowerCase() !== "desc" }); } return current.order(clause.column, { ascending: clause.ascending ?? true }); }, query);
  ```
- **validateSelect(select: string | undefined, table: CrmTable)** — `supabase/functions/crm-db-bridge/query-policy.ts`
  ```
  if (!select || select.trim() === '*') return null; const fields = select.split(',').map((field) => field.trim()); if (fields.some((field) => !field || field === '*')) { return "Campo 'select' inválido"; } const invalid = fields.find((field) => !COLUMN_SETS[table].has(field)); return invalid ? `Coluna '${invalid}' não existe em '${table}'` : null;
  ```
- **validateFilters(filters: Record<string, unknown> | undefined, table: CrmTable,)** — `supabase/functions/crm-db-bridge/query-policy.ts`
  ```
  if (!filters) return null; for (const [column, value] of Object.entries(filters)) { const isRelatedCompanyFilter = table === 'companies' && RELATED_COMPANY_FILTERS.has(column); if (!COLUMN_SETS[table].has(column) && !isRelatedCompanyFilter) { return `Coluna '${column}' não é filtrável em '${table}'`; } if (Array.isArray(value)) return `Valor de filtro inválido para '${column}'`; if (typeof value === 'number' && !Number.isFinite(value)) { return `Valor de filtro inválido para '${column}'`; } if ( …
  ```
- **validateQueryColumns(input: QueryColumnsInput, table: CrmTable)** — `supabase/functions/crm-db-bridge/query-policy.ts`
  ```
  const selectError = validateSelect(input.select, table); if (selectError) return selectError; const returningError = validateSelect(input.returning, table); if (returningError) return returningError; const filterError = validateFilters(input.filters, table); if (filterError) return filterError; if (input.search && !COLUMN_SETS[table].has(input.search.column)) { return `Coluna '${input.search.column}' não existe em '${table}'`; } const clauses = input.orderBy ? Array.isArray(input.orderBy) ? inpu …
  ```
- **applyProductFilters(products: any[], filters: { categoryFilters: string[]; materialFilters: string[]; colorFilters: string[]; genderFilters:)** — `supabase/functions/expert-chat/index.ts`
  ```
  return products.filter((product: any) => { if (!matchesListFilter(product.materials, filters.materialFilters)) return false; if (!matchesListFilter(product.colors, filters.colorFilters)) return false; if (!matchesTextFilter(product.gender, filters.genderFilters)) return false; if (!matchesTagFilter(product.tags, ['publicoAlvo', 'publico_alvo'], filters.publicoFilters)) return false; if ( !matchesTagFilter( product.tags, ['datasComemorativas', 'datas_comemorativas'], filters.dataComemorativaFilte …
  ```
- **scoreProductRelevance(product: any, expansion: SemanticExpansion, categoryMap: Record<string, string>,)** — `supabase/functions/expert-chat/index.ts`
  ```
  let score = 0; const name = (product.name || '').toLowerCase(); const description = (product.description || '').toLowerCase(); const catName = (categoryMap[product.category_id] || '').toLowerCase(); const materials = normalizeValueList(product.materials) .map((m) => m.toLowerCase()) .join(' '); const tagsText = JSON.stringify(product.tags || {}).toLowerCase(); const allText = `${name} ${description} ${materials} ${tagsText} ${catName}`; for (const term of expansion.searchTerms) { const t = term. …
  ```
- **computeBlurhash(img: ImgRow)** — `supabase/functions/generate-blurhashes/index.ts`
  ```
  id: string; blurhash: string
  ```
- **calcMetrics(quotes: { data: any[] | null }, orders: { data: any[] | null })** — `supabase/functions/market-intelligence-insights/index.ts`
  ```
  const qData = quotes.data ?? []; const oData = orders.data ?? []; const revenue = oData.reduce((s, o) => s + (Number(o.total) || 0), 0); const orderCount = oData.length; const quoteCount = qData.length; const avg_ticket = orderCount > 0 ? revenue / orderCount : 0; const conversion_rate = quoteCount > 0 ? Number(((orderCount / quoteCount) * 100).toFixed(1)) : 0; return { revenue, orders: orderCount, quotes: quoteCount, avg_ticket, conversion_rate };
  ```
- **generateKey()** — `supabase/functions/mcp-keys-issue/index.ts`
  ```
  plain: string; hash: string; prefix: string
  ```
- **generateKey()** — `supabase/functions/mcp-keys-rotate/index.ts`
  ```
  const bytes = new Uint8Array(32); crypto.getRandomValues(bytes); const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join(""); const plain = `mcp_${hex}`; const hashBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(plain)); const hash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join(""); return { plain, hash, prefix: plain.slice(0, 12) };
  ```
- **calculateNextRun(frequency: string)** — `supabase/functions/process-scheduled-reports/index.ts`
  ```
  const next = new Date(); switch (frequency) { case "daily": next.setDate(next.getDate() + 1); break; case "weekly": next.setDate(next.getDate() + 7); break; case "monthly": next.setMonth(next.getMonth() + 1); break; default: next.setDate(next.getDate() + 7); } next.setHours(8, 0, 0, 0); // Always at 8am return next;
  ```
- **formatCurrency(value: number)** — `supabase/functions/process-scheduled-reports/index.ts`
  ```
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  ```
- **generateEmailHtml(reportName: string, data: any)** — `supabase/functions/process-scheduled-reports/index.ts`
  ```
  const summaryRows = Object.entries(data.summary || {}) .map(([key, val]) => `<tr><td style="padding:8px;border-bottom:1px solid #eee;font-weight:600">${key.replace(/_/g, " ")}</td><td style="padding:8px;border-bottom:1px solid #eee">${val}</td></tr>`) .join(""); return ` <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px"> <h2 style="color:#7c3aed">📊 ${reportName}</h2> <p style="color:#666">Período: ${data.period} | Tipo: ${data.type}</p> <table style="width:100% …
  ```
- **computeImageHash(imageBytes: Uint8Array)** — `supabase/functions/product-visual-search/index.ts`
  ```
  // Uint8Array.from creates an ArrayBuffer-backed view accepted by the Web Crypto // BufferSource type in Deno 2, even when the source view is ArrayBufferLike. const digestInput = Uint8Array.from(imageBytes); const hashBuffer = await crypto.subtle.digest('SHA-256', digestInput); return Array.from(new Uint8Array(hashBuffer)) .map(b => b.toString(16).padStart(2, '0')) .join('');
  ```
- **round2(n: number)** — `supabase/functions/quote-sync-promo-champions/index.ts`
  ```
  return Math.round((n + Number.EPSILON) * 100) / 100;
  ```
- **round4(n: number)** — `supabase/functions/quote-sync-promo-champions/index.ts`
  ```
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
  ```
- **applyContext(prompt: string, context: string)** — `supabase/functions/run-workflow/index.ts`
  ```
  const safeContext = context.trim() || '(sem resultado anterior)'; if (prompt.includes('{{contexto}}')) return prompt.split('{{contexto}}').join(safeContext); return `${prompt}\n\n---\nResultado das etapas anteriores:\n${safeContext}`;
  ```
- **scanMet(a)** — `supabase/functions/secure-upload/index.ts`
  ```
  file_name: string; file_size: number | null; mime_type: string | null
  ```
- **rerankProducts(query: string, products: Array<{ id: string; name?: string; description?: string; tags?: string[]; category?: string }>,)** — `supabase/functions/semantic-search/index.ts`
  ```
  try { const url = Deno.env.get("SUPABASE_URL"); const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (!url || !serviceKey) return []; const client = createClient(url, serviceKey); const { data, error } = await castRpcResult<{ data: RankResult[] | null; error: { message: string } | null; }>(client.rpc("search_products_semantic", { _query: query, _products: products, _limit: limit, })); if (error) { console.warn("[rerank] RPC error:", error.message); return []; } return data ?? []; } c …
  ```
- **generateKey(query: string)** — `supabase/functions/semantic-search/index.ts`
  ```
  const normalized = query.toLowerCase().trim(); const encoder = new TextEncoder(); const data = encoder.encode(normalized); let hash = 0; for (let i = 0; i < data.length; i++) { const char = data[i]; hash = ((hash << 5) - hash) + char; hash = hash & hash; } return `search:${hash.toString(16)}`;
  ```
- **generateReportData(supabase: any, report: any)** — `supabase/functions/send-scheduled-reports/index.ts`
  ```
  const { report_type, user_id } = report; let html = `<h2>${report.report_name}</h2><p>Gerado em ${new Date().toLocaleDateString("pt-BR")}</p>`; switch (report_type) { case "quotes": { const { data, count } = await supabase .from("quotes") .select("id, quote_number, client_name, status, total, created_at", { count: "exact" }) .eq("seller_id", user_id) .order("created_at", { ascending: false }) .limit(20); html += `<p><strong>Total de orçamentos:</strong> ${count || 0}</p>`; html += "<table border …
  ```
- **calculateNextRun(frequency: string)** — `supabase/functions/send-scheduled-reports/index.ts`
  ```
  const now = new Date(); switch (frequency) { case "daily": return new Date(now.getTime() + 24 * 60 * 60 * 1000); case "weekly": return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); case "monthly": { const next = new Date(now); next.setMonth(next.getMonth() + 1); return next; } default: return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); }
  ```
- **validateResult(result: VoiceCommandResult)** — `supabase/functions/voice-agent/parseAiResponse.ts`
  ```
  if (!result.action || !result.response) { return { action: 'answer', response: result.response || 'Desculpe, ocorreu um erro.', data: result.data || {}, }; } return result;
  ```
- **validLength(value: string)** — `supabase/functions/webhook-inbound/index.ts`
  ```
  
  ```

### G.4 Percentuais e multiplicadores no código

| Trecho | Arquivo |
|---|---|
| `* - Amarelo (warning): falhas dentro do esperado (<2% taxa).` | `recovery/src-legacy/src/components/admin/telemetry/PlatformFailureCards.tsx` |
| `* - Vermelho (destructive): pico de falhas (>2% taxa) ou delta crescente.` | `recovery/src-legacy/src/components/admin/telemetry/PlatformFailureCards.tsx` |
| `transition={{ delay: idx * 0.05 }}` | `recovery/src-legacy/src/components/cart/CartHealthChecklist.tsx` |
| `const imgH = cellH * 0.55;` | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| `doc.text(formatCurrency(p.price ?? 0), x + 4, y + cellH * 0.6 + 22);` | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| `doc.text(name, x + 4, y + cellH * 0.6 + 4);` | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| `doc.text(noteLines, x + 4, y + cellH * 0.6 + 33);` | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| `doc.text(p.sku ?? "—", x + 4, y + cellH * 0.6 + 14);` | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| `if (variant) doc.text(`Cor: ${variant}`, x + 4, y + cellH * 0.6 + 28);` | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| `transition={{ delay: index * 0.05 }}` | `recovery/src-legacy/src/components/navigation/DynamicBreadcrumbs.tsx` |
| `transition={{ delay: index * 0.05 }}` | `recovery/src-legacy/src/components/search/SmartSuggestions.tsx` |
| `* useNoveltiesSelectionMode and useReplenishmentsSelectionMode were 95%` | `recovery/src-legacy/src/hooks/useEntitySelectionMode.ts` |
| `/** Margem de negociação interna 0–50%. Default 0 (desligado). */` | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| `score += popularityScore * 0.3; // 30% do peso para popularidade` | `recovery/src-legacy/src/hooks/useTechniqueRecommendations.ts` |
| `const aScore = a.count * 0.7 + aRecency * 10 * 0.3;` | `recovery/src-legacy/src/hooks/useVoiceCommandHistory.ts` |
| `const bScore = b.count * 0.7 + bRecency * 10 * 0.3;` | `recovery/src-legacy/src/hooks/useVoiceCommandHistory.ts` |
| `transition={{ delay: idx * 0.08, type: "spring", stiffness: 400, damping: 25 }}` | `recovery/src-legacy/src/pages/CollectionsPage.tsx` |
| `radial-gradient(ellipse 60% 40% at 100% 100%, hsl(var(--primary) / 0.04), transparent),` | `recovery/src-legacy/src/pages/KitBuilderPage.tsx` |
| `radial-gradient(ellipse 80% 50% at 50% -20%, hsl(var(--primary) / 0.08), transparent),` | `recovery/src-legacy/src/pages/KitBuilderPage.tsx` |
| `<SelectItem value="50_50">50% entrada / 50% após entrega</SelectItem>` | `recovery/src-legacy/src/pages/QuoteBuilderPage.tsx` |
| `<span>0%</span>` | `src/components/admin/DiscountManagementPanel.tsx` |
| `<span>100%</span>` | `src/components/admin/DiscountManagementPanel.tsx` |
| `transition={{ delay: idx * 0.02 }}` | `src/components/admin/DiscountManagementPanel.tsx` |
| `transition={{ delay: idx * 0.03 }}` | `src/components/admin/DiscountManagementPanel.tsx` |
| `transition={{ duration: 0.35, delay: i * 0.08, ease: 'easeOut' }}` | `src/components/admin/ProductsManager.tsx` |
| `// P0: conexões em falha + webhooks auto-disabled + 24h <70%` | `src/components/admin/connections/HeaderSeveritySummary.tsx` |
| `A chave será exibida apenas uma vez. Geração e validação ocorrem 100% no` | `src/components/admin/connections/McpTab.tsx` |
| `const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));` | `src/components/admin/connections/useIncidentDetails.ts` |
| `* OU sucesso 24h < 70%.` | `src/components/admin/connections/usePulseBarStatus.ts` |
| `* ou sucesso 24h entre 70% e 95%,` | `src/components/admin/connections/usePulseBarStatus.ts` |
| `Uso de conexões nas últimas 3 horas — atenção a partir de 50%, crítico a partir de 75%` | `src/components/admin/ops/ConnectionHealthCard.tsx` |
| `/** Abaixo de 80% a lacuna já atrapalha operação (frete, fiscal, vitrine). */` | `src/components/admin/products/CatalogQualityPanel.tsx` |
| `* 13% do catálogo invisível para quem filtra por característica.` | `src/components/admin/products/ProductPropertiesGapPanel.tsx` |
| `A chave será exibida apenas uma vez. Geração 100% server-side com validação de` | `src/components/admin/security/keys/McpKeysList.tsx` |
| `return values[Math.floor(values.length * 0.5)] ?? null;` | `src/components/admin/telemetry/EdgeInvokeLivePanel.tsx` |
| `* - Amarelo (warning): falhas dentro do esperado (<2% taxa).` | `src/components/admin/telemetry/PlatformFailureCards.tsx` |
| `* - Vermelho (destructive): pico de falhas (>2% taxa) ou delta crescente.` | `src/components/admin/telemetry/PlatformFailureCards.tsx` |
| `Medido nos navegadores de quem usa o sistema, em amostra de 10% e só com a instrumentação` | `src/components/admin/telemetry/WebVitalsCard.tsx` |
| `transition={{ delay: idx * 0.05 }}` | `src/components/ai/AIMockupAssistant.tsx` |
| `* no `src/`. Composição que não fecha 100% é rótulo errado — o painel lista` | `src/components/audit/ProductCompositionAuditPanel.tsx` |
| `Fecham 100%` | `src/components/audit/ProductCompositionAuditPanel.tsx` |
| `a soma dos materiais de cada produto precisa fechar 100%` | `src/components/audit/ProductCompositionAuditPanel.tsx` |
| `mas representa &lt;5% das compras do cliente — oportunidade clara.` | `src/components/bi/ClientCategoryRadar.tsx` |
| `priceFrom: Math.round(t.avgPrice * 0.9),` | `src/components/bi/ClientHealthHero.tsx` |
| `* Heurística: empresas do mesmo ramo + (LTV agregado de quotes ±30% do cliente atual)` | `src/components/bi/ClientLookalikes.tsx` |
| `// Heurística: cliente / (cliente + 1.5 × média setor) — capped 5..95%` | `src/components/bi/ClientVsIndustryComparison.tsx` |
| `transition={{ delay: idx * 0.05 }}` | `src/components/cart/CartHealthChecklist.tsx` |
| `* - `SmartSuggestions` continua fora: o arquivo recuperado era 100% mock` | `src/components/cart/CartUtilComponents.tsx` |
| `* Evita a imagem gigante quando a coluna ocupa 100% da largura da página.` | `src/components/cart/SortableCartItem.tsx` |
| `transition={{ delay: index * 0.03 }}` | `src/components/cart/SortableCartItem.tsx` |
| `delay: idx * 0.03,` | `src/components/collections/AddToCollectionModal.tsx` |
| `transition={{ delay: index * 0.035, type: 'spring', stiffness: 380, damping: 28 }}` | `src/components/collections/CollectionGridCard.tsx` |
| `transition={{ delay: index * 0.03 }}` | `src/components/collections/CollectionListItem.tsx` |
| `transition={{ delay: index * 0.03 }}` | `src/components/collections/CollectionTableView.tsx` |
| `const imgH = cellH * 0.55;` | `src/components/collections/ExportCollectionButton.tsx` |
| `doc.text(formatProductPrice(p.price), x + 4, y + cellH * 0.6 + 22);` | `src/components/collections/ExportCollectionButton.tsx` |
| `doc.text(name, x + 4, y + cellH * 0.6 + 4);` | `src/components/collections/ExportCollectionButton.tsx` |
| `doc.text(noteLines, x + 4, y + cellH * 0.6 + 33);` | `src/components/collections/ExportCollectionButton.tsx` |
| `doc.text(p.sku ?? '—', x + 4, y + cellH * 0.6 + 14);` | `src/components/collections/ExportCollectionButton.tsx` |
| `if (v?.color_name) doc.text(`Cor: ${v.color_name}`, x + 4, y + cellH * 0.6 + 28);` | `src/components/collections/ExportCollectionButton.tsx` |
| `transition={{ delay: index * 0.03 }}` | `src/components/collections/ExternalCollectionCard.tsx` |
| `transition={{ delay: index * 0.05, type: 'spring', stiffness: 400, damping: 25 }}` | `src/components/collections/ExternalCollectionCard.tsx` |
| `transition={{ delay: idx * 0.03 }}` | `src/components/collections/ExternalCollectionTableView.tsx` |
| `* Mesma categoria + faixa de preço ±20% dos produtos já em comparação.` | `src/components/compare/SimilarProductsRail.tsx` |
| `const minP = avgPrice * 0.8;` | `src/components/compare/SimilarProductsRail.tsx` |
| `delay: Math.random() * 0.2,` | `src/components/effects/MiniConfetti.tsx` |
| `delay: 0.5 + i * 0.05,` | `src/components/effects/SuccessCelebration.tsx` |
| `delay: i * 0.3,` | `src/components/effects/SuccessCelebration.tsx` |
| `delay: i * 0.2,` | `src/components/expert/chat/ChatMessageList.tsx` |
| `const imgH = cellH * 0.55;` | `src/components/favorites/ExportFavoritesButton.tsx` |
| `doc.text(formatProductPrice(p.price), x + 4, y + cellH * 0.6 + 22);` | `src/components/favorites/ExportFavoritesButton.tsx` |
| `doc.text(name, x + 4, y + cellH * 0.6 + 4);` | `src/components/favorites/ExportFavoritesButton.tsx` |
| `doc.text(noteLines, x + 4, y + cellH * 0.6 + 33);` | `src/components/favorites/ExportFavoritesButton.tsx` |
| `doc.text(p.sku ?? '—', x + 4, y + cellH * 0.6 + 14);` | `src/components/favorites/ExportFavoritesButton.tsx` |
| `if (variant) doc.text(`Cor: ${variant}`, x + 4, y + cellH * 0.6 + 28);` | `src/components/favorites/ExportFavoritesButton.tsx` |
| `/** Em volume de uma peça só a ocupação pode passar de 100% (ver `PackVolume.fillRatio`); a tela trava em 100%. */` | `src/components/freight-plan/FreightPlanPanel.tsx` |
| `const getBarOpacity = (i: number) => Math.max(1 - i * 0.06, 0.35);` | `src/components/intelligence/CategoryRanking.tsx` |
| `* conversão abaixo de 60%, ordenado por `opportunityScore` (quanto menor a conversão e` | `src/components/intelligence/Opportunities.tsx` |
| `/** Conversão de 0% é o caso mais grave; acima de 20% ainda é só "abaixo da média". */` | `src/components/intelligence/Opportunities.tsx` |
| `const getOpacity = (i: number) => Math.max(1 - i * 0.08, 0.4);` | `src/components/intelligence/SegmentAnalysis.tsx` |
| `const getBarOpacity = (i: number) => Math.max(1 - i * 0.07, 0.4);` | `src/components/intelligence/SupplierSales.tsx` |
| `baselineViews: Math.round(c.views * 0.58),` | `src/components/intelligence/TopCategoriesCard.tsx` |
| `recentViews: Math.round(c.views * 0.42),` | `src/components/intelligence/TopCategoriesCard.tsx` |
| `trendingScore: 2 + (MOCK_TOP_CATEGORIES.length - idx) * 0.3,` | `src/components/intelligence/TopCategoriesCard.tsx` |
| `backgroundColor: `hsl(var(--primary) / ${0.15 + intensity * 0.85})`,` | `src/components/intelligence/TrendsHeatmap.tsx` |
| `* semelhantes ao kit atual (overlap >=30% por SKU).` | `src/components/kit-builder/SimilarKitsWidget.tsx` |
| `transition={{ delay: index * 0.05 }}` | `src/components/mobile/SmartMobileNav.tsx` |
| `// A divisória fica entre 2% e 98% para o puxador não sair do quadro.` | `src/components/mockup/MockupBeforeAfter.tsx` |
| `* caber, sem nunca ampliar acima de 100%.` | `src/components/mockup/approval/MockupApprovalPreview.tsx` |
| `Resetar 100%` | `src/components/mockup/logo-editor/LogoSizeControls.tsx` |
| `* visual entre as duas variações. Valor atual reflete redução de 20%` | `src/components/pdf/ProposalStyles.ts` |
| `/** Limiar alto: se faltar ≤15%, prioridade alta */` | `src/components/pricing/simulator/upsell/upsell-engine.ts` |
| `/** Limiar: só sugere próxima faixa se faltar ≤30% da quantidade atual */` | `src/components/pricing/simulator/upsell/upsell-engine.ts` |
| `transition: { delay: i * 0.04, type: 'spring', stiffness: 500, damping: 30 },` | `src/components/products/BulkActionBar.tsx` |
| `* o sufixo poluiria a UI de >99% do catálogo que ainda não tem o campo.` | `src/components/products/PriceFreshnessBadge.tsx` |
| `transition={{ delay: idx * 0.03 }}` | `src/components/products/RecentlyViewedBar.tsx` |
| `// ao banco em ~99% e melhora muito a fluidez do scroll.` | `src/components/products/VirtualizedProductGrid.tsx` |
| `// Seção de informações (texto e preços) — paddings compactados (~20% menor)` | `src/components/products/product-card-styles.ts` |
| `{/* max-w-[44.8rem] = 70% de max-w-5xl (64rem) → redução de 30% proporcional AxL */}` | `src/components/products/gallery/GalleryVideoPlayer.tsx` |
| `transition={{ delay: spot.id * 0.2 }}` | `src/components/products/gallery/PromoFlixPlayer.tsx` |
| `* qualquer uso do componente pesado lança erro, mantendo a migração 100%.` | `src/components/providers/MotionProvider.tsx` |
| `* - 0–50% de markup` | `src/components/quotes/NegotiationMarkupCard.tsx` |
| `<span>0%</span>` | `src/components/quotes/NegotiationMarkupCard.tsx` |
| `/* v3 — Minimalista denso: card compacto ~50% menor, anel duplo,` | `src/components/quotes/PdfGenerationDialog.tsx` |
| `0%, 100% { box-shadow: 0 0 0 0 hsl(var(--warning) / 0.0), 0 0 12px 0 hsl(var(--warning) / 0.25); }` | `src/components/quotes/PdfGenerationDialog.tsx` |
| `50% { box-shadow: 0 0 0 3px hsl(var(--warning) / 0.12), 0 0 22px 2px hsl(var(--warning) / 0.45); }` | `src/components/quotes/PdfGenerationDialog.tsx` |
| `Anel estático com Check, barra 100% + 3 tracks todos concluídos,` | `src/components/quotes/PdfGenerationDialog.tsx` |
| `{/* Progress 100% + 3 micro-steps concluídos (espelha o generating) */}` | `src/components/quotes/PdfGenerationDialog.tsx` |
| `* Todos os valores refletem a escala +20% acordada com o PO.` | `src/components/quotes/ProductThumb.tsx` |
| `transition={{ delay: index * 0.05 }}` | `src/components/quotes/QuickQuoteFAB.tsx` |
| `- lg (≥1024px): max-w-[33.6rem] (~537px, exatamente –20% de 42rem)` | `src/components/quotes/QuoteBuilderProductSearch.tsx` |
| `- sm (≥640px): max-w-[28rem] (~448px, –22% vs 36rem original do sm)` | `src/components/quotes/QuoteBuilderProductSearch.tsx` |
| `Larguras responsivas — redução de ~20% vs. o `max-w-2xl` original (42rem).` | `src/components/quotes/QuoteBuilderProductSearch.tsx` |
| `5 = 5%.` | `src/components/quotes/QuoteBuilderSummaryPricing.tsx` |
| `transition={{ duration: 0.15, delay: 0.2 + i * 0.04 }}` | `src/components/search/GlobalSearchIdleState.tsx` |
| `transition={{ duration: 0.15, delay: 0.28 + i * 0.03 }}` | `src/components/search/GlobalSearchIdleState.tsx` |
| `const lineAlpha = (1 - dist / CONNECTION_DIST) * Math.min(alphas[i], alphas[j]) * 0.6;` | `src/components/search/voice/FloatingParticles.tsx` |
| `const speed = (Math.random() * 0.5 + 0.5) * cfg.speed;` | `src/components/search/voice/FloatingParticles.tsx` |
| `ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);` | `src/components/search/voice/FloatingParticles.tsx` |
| `p.vx += (Math.random() - 0.5) * 0.02;` | `src/components/search/voice/FloatingParticles.tsx` |
| `p.vy += (Math.random() - 0.5) * 0.02;` | `src/components/search/voice/FloatingParticles.tsx` |
| `? 0.55 + barOffsets[i] * 0.5 // Speaking: slower, wave-like` | `src/components/search/voice/VoiceVisualEffects.tsx` |
| `const waveOffset = Math.sin(angle * (3 + w) + w * 1.5) * amplitude * (1 + w * 0.25);` | `src/components/search/voice/VoiceVisualEffects.tsx` |
| `delay: i * 0.12,` | `src/components/search/voice/VoiceVisualEffects.tsx` |
| `delay: isSpeaking ? i * 0.08 : i * 0.05, // Speaking: staggered wave effect` | `src/components/search/voice/VoiceVisualEffects.tsx` |
| `dist: radius * 0.4 + rand() * radius * 0.65,` | `src/components/search/voice/VoiceVisualEffects.tsx` |
| `duration: 1.2 + (i % 4) * 0.3,` | `src/components/search/voice/VoiceVisualEffects.tsx` |
| `return Array.from({ length: barCount }).map(() => rand() * 0.25);` | `src/components/search/voice/VoiceVisualEffects.tsx` |
| `transition={{ duration: 2.5 + w * 0.6, repeat: Infinity, ease: 'easeInOut' }}` | `src/components/search/voice/VoiceVisualEffects.tsx` |
| `transition={{ duration: 0.2, delay: i * 0.03 }}` | `src/components/settings/theme/PresetCard.tsx` |
| `transition={{ delay: idx * 0.08 }}` | `src/components/simulator/wizard/StepComparison.tsx` |
| `transition={{ delay: idx * 0.04 }}` | `src/components/simulator/wizard/StepLocation.tsx` |
| `* they cover >=90% of the viewport, have a transparent background, and contain` | `src/components/system/RootInteractivityGuard.tsx` |
| `[w * 0.25, h * 0.35],` | `src/components/system/RootInteractivityGuard.tsx` |
| `[w * 0.75, h * 0.65],` | `src/components/system/RootInteractivityGuard.tsx` |
| `const COVERAGE = 0.9; // element must span >=90% of the viewport in both axes` | `src/components/system/RootInteractivityGuard.tsx` |
| `* A match por identidade de objeto (match === t) é O(1) e 100% confiável —` | `src/components/ui/alert-dialog.tsx` |
| `// (match por identidade de objeto, 100% robusto, independe de displayName).` | `src/components/ui/alert-dialog.tsx` |
| `* A varredura ABORTA (sem alterar nada) com lista vazia ou cobertura < 80% das variantes ativas.` | `src/hooks/admin/useSpotRemovedSweep.ts` |
| `const p95Index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);` | `src/hooks/auth/useAuthHydrationMetrics.ts` |
| `priceFrom: Math.round(Number(p.avg_unit_price) * 0.85) \|\| 0,` | `src/hooks/bi/useClientAffinity.ts` |
| `const recentBias = 0.55 + ((i % 3) - 1) * 0.12; // 0.43, 0.55, 0.67` | `src/hooks/bi/useClientCategoryAffinity.ts` |
| `* - Crescimento trim. 15% (compara últimos 3m vs 3m anteriores via sazonalidade)` | `src/hooks/bi/useClientHealthScore.ts` |
| `* - Frequência 25% (vs média do setor)` | `src/hooks/bi/useClientHealthScore.ts` |
| `* - Recência 30% (≤30d=100, ≤60d=80, ≤90d=60, ≤180d=30, >180d=0)` | `src/hooks/bi/useClientHealthScore.ts` |
| `* - Share-of-wallet 10% (estimativa)` | `src/hooks/bi/useClientHealthScore.ts` |
| `* - Ticket vs setor 20%` | `src/hooks/bi/useClientHealthScore.ts` |
| `const growthScore = Math.max(0, Math.min(100, 50 + growthPct)); // -50%→0, 0%→50, +50%→100` | `src/hooks/bi/useClientHealthScore.ts` |
| `recScore * 0.3 + freqScore * 0.25 + ticketScore * 0.2 + growthScore * 0.15 + shareScore * 0.1,` | `src/hooks/bi/useClientHealthScore.ts` |
| `const THRESHOLD = 15; // ±15% = "na média"` | `src/hooks/bi/useClientVsIndustry.ts` |
| `* useNoveltiesSelectionMode and useReplenishmentsSelectionMode were 95%` | `src/hooks/common/useEntitySelectionMode.ts` |
| `* Com 200+ cards, usar um observer compartilhado reduz overhead em ~60%.` | `src/hooks/common/useIntersectionObserver.ts` |
| `const aScore = a.count * 0.7 + aRecency * 10 * 0.3;` | `src/hooks/intelligence/useVoiceCommandHistory.ts` |
| `const bScore = b.count * 0.7 + bRecency * 10 * 0.3;` | `src/hooks/intelligence/useVoiceCommandHistory.ts` |
| `* templates de kit curados: 0% de cobertura no catálogo ativo (ver` | `src/hooks/kit-builder/useKitBuilderQueries.ts` |
| `// A implementação anterior usava `created_at + 30d`, o que: (1) ocultava ~16%` | `src/hooks/products/useNovelties.helpers.ts` |
| `* em produção ~10% dessas fotos estão ligadas à variação de outra cor (medido em 16/12/2026).` | `src/hooks/products/usePrintPositionPhotos.ts` |
| `* fecha 100% — é materializado, do desvio maior para o menor.` | `src/hooks/products/useProductCompositions.ts` |
| `/** Produtos com material cadastrado cuja soma não fecha 100%. */` | `src/hooks/products/useProductCompositions.ts` |
| `/** Produtos cuja composição fecha exatamente 100%. */` | `src/hooks/products/useProductCompositions.ts` |
| `// Hierarquia P1→P4, 7.153 produtos, 16.631 swatches, 97,4% CF CDN.` | `src/hooks/products/useProductsLightweight.ts` |
| `// Preço: -50% diff = 1.0 ; +50% diff = 0.0` | `src/hooks/products/useSupplierComparison.ts` |
| `// `round2(realSubtotal * fator)` divergia em centavos (1,01×7 @13% → 7,99` | `src/hooks/quotes/quoteHelpers.ts` |
| `// values above 50% without any feedback to the user. Now throws explicitly` | `src/hooks/quotes/quoteHelpers.ts` |
| `/** Margem de negociação interna 0–50% (default 0). Infla o subtotal apresentado para criar margem psicológica de desconto. NUNCA exposto ao cliente. */` | `src/hooks/quotes/quoteTypes.ts` |
| `score += popularityScore * 0.3; // 30% do peso para popularidade` | `src/hooks/simulation/useTechniqueRecommendations.ts` |
| `* Esta shim preserva 100% da API antiga e redireciona para `sonner.toast`,` | `src/hooks/ui/use-toast.ts` |
| `// Remover validateEnv() ou CURRENT_PROJECT_ID derruba 100% dos builds da main no Vercel.` | `src/integrations/supabase/client.ts` |
| `* - 16.631 swatches, 97,4% com CF CDN (imagedelivery.net)` | `src/lib/feature-flags.ts` |
| `* - 7.153 produtos com color_swatches preenchidos (100% de cobertura)` | `src/lib/feature-flags.ts` |
| `// 7.153 produtos / 16.631 swatches / 97,4% CF CDN / triggers ativos` | `src/lib/feature-flags.ts` |
| `* Projeta `forecastDays` à frente. Usa intervalo de confiança ~95% (1.96 * residualStd).` | `src/lib/forecast.ts` |
| `const physW = prodW \|\| (prodH ? prodH * 0.4 : maxW ? maxW * 2 : 8);` | `src/lib/mockup-geometry.ts` |
| `/** Mais perto que 90% das cores conseguem chegar (medido: p10 = 12,74). */` | `src/lib/assistant/logoColorToGroups.ts` |
| `// ±25% jitter` | `src/lib/auth/safeAuthCall.ts` |
| `return Math.round(base * (0.75 + Math.random() * 0.5));` | `src/lib/auth/safeAuthCall.ts` |
| `y: 2.1 + i * 0.85,` | `src/lib/bi/pptxGenerator.ts` |
| `y: 2.2 + i * 0.85,` | `src/lib/bi/pptxGenerator.ts` |
| `y: 2.25 + i * 0.85,` | `src/lib/bi/pptxGenerator.ts` |
| `y: 2.3 + i * 0.85,` | `src/lib/bi/pptxGenerator.ts` |
| `y: 2.5 + i * 0.85,` | `src/lib/bi/pptxGenerator.ts` |
| `* Puro / síncrono / sem I/O — 100% testável.` | `src/lib/edge/invokeBottlenecks.ts` |
| `* errorPenalty = errorRatio * 100 → 1 ponto por 1% de erro` | `src/lib/edge/invokeBottlenecks.ts` |
| `* Kill-switch: enabled=false, rollout=100 → 100% REST native.` | `src/lib/external-db/bridge.ts` |
| `// Se shouldApply não foi calculado (cache antigo pré-rollout), assume 100% (= aplica)` | `src/lib/external-db/kill-switch-client.ts` |
| `// invisíveis na PDP. Max real observado no catálogo = 100. Margem 20% = 120.` | `src/lib/external-db/products-detail.ts` |
| `// 7.153 produtos / 16.631 swatches / 97,4% CF CDN. Consumido por ColorSwatchPicker.` | `src/lib/external-db/products-lightweight.ts` |
| `* `shipping_length_cm` — 100% vazias nos 7.951 produtos ativos.` | `src/lib/freight/columns.ts` |
| `// por ocupar mais de 90% dela.` | `src/lib/freight/fitCount.ts` |
| `* despachar uma GG com 10% de ocupação.` | `src/lib/freight/packSingleProduct.ts` |
| `* - baixo: min * 0.25 < current ≤ min` | `src/lib/inventory/health-score.ts` |
| `* - crítico: current ≤ min * 0.25` | `src/lib/inventory/health-score.ts` |
| `* o hit ratio é ~100%, eliminando .toLowerCase()+NFD+replace+trim redundantes).` | `src/lib/inventory/stock-filter.ts` |
| `* - fulfillment > 100% → cap em 100% (não premia excesso)` | `src/lib/inventory/supplier-reliability/score.ts` |
| `// Fator de folga para empacotamento (itens não ocupam 100% do volume)` | `src/lib/kit-builder/volume-calculator.ts` |
| `const VOLUME_WARNING_THRESHOLD = 0.85; // 85%` | `src/lib/kit-builder/volume-calculator.ts` |
| `export const PACKING_EFFICIENCY = 0.75; // 75% de eficiência` | `src/lib/kit-builder/volume-calculator.ts` |
| `* concluída" mesmo com 100% das imagens falhando.` | `src/lib/magic-up/batch-outcome.ts` |
| `/** Fração de tuplas mortas: > 20% atenção, > 50% crítico (regra do cron vacuum-high-dead-tuples). */` | `src/lib/ops/infra-telemetry.ts` |
| `/** Percentual de consumo de uma métrica: >= 90% crítico, >= 75% atenção. */` | `src/lib/ops/infra-telemetry.ts` |
| `cost *= 1 + (positions - 1) * 0.25; // +25% por posição adicional` | `src/lib/personalization/validators.ts` |
| `realDiscountPercent > maxDiscountPercent * 0.7 &&` | `src/lib/quotes/discount-validation-messages.ts` |
| `* E745 — aviso ao vendedor quando a gravação do item passa de 50% do valor dele.` | `src/lib/quotes/engravingRatio.ts` |
| `* Sample rate: 10% (configurável via VITE_NAV_METRICS_SAMPLE_RATE).` | `src/lib/telemetry/navigationMetrics.ts` |
| `Item <strong>hover</strong>: fundo accent ~70% + texto mais forte (sem brilho).` | `src/pages/SidebarQAPage.tsx` |
| `)}) — atenção a partir de 75% do limite, crítico a partir de 90%`}` | `src/pages/admin/AdminInfraOpsPage.tsx` |
| `// Evita PGRST204/23502/23514 que tornavam o formulário 100% inoperante.` | `src/pages/admin/AdminProductFormPage.tsx` |
| `custom={2.5 + i * 0.05}` | `src/pages/admin/AdminTemasPage.tsx` |
| `custom={3 + i * 0.05}` | `src/pages/admin/AdminTemasPage.tsx` |
| `transition: { delay: i * 0.08, duration: 0.4, ease: 'easeOut' },` | `src/pages/admin/AdminTemasPage.tsx` |
| `// nunca batia, forçando totalRegens=0 e cacheHitRate=100% sempre.` | `src/pages/admin/ai-usage/MarketIntelInsightsUsagePanel.tsx` |
| `* - Mínimo de chamadas na janela (`minSamples`) evita disparos com 1/2 = 50%.` | `src/pages/admin/telemetry/usePlatformFailureAlert.ts` |
| `* - Threshold por tipo (default: 5% para 503, 10% para cold-start) configurável` | `src/pages/admin/telemetry/usePlatformFailureAlert.ts` |
| `/** Variação percentual da média atual vs baseline. Ex: 0.32 = +32%. */` | `src/pages/admin/telemetry/useProductsListingLatencyAlert.ts` |
| `const REGRESSION_RATIO = 1.5; // 50% mais lento que o baseline = regressão` | `src/pages/admin/telemetry/useProductsListingLatencyAlert.ts` |
| `* - 'regression' → piora crítica (P95 >50%, error +5pp ou very_slow 2x)` | `src/pages/admin/telemetry/useRegressionGuardrail.ts` |
| `* - 'warning' → piora moderada (P95 >25% ou error +2pp)` | `src/pages/admin/telemetry/useRegressionGuardrail.ts` |
| `transition={{ delay: index * 0.05 }}` | `src/pages/advanced-price-search/ResultViews.tsx` |
| `(0.12 + a.depth * 0.2) * config.depthProfile * (a.individualOpacity ?? 1.0);` | `src/pages/auth/AuthBranding.tsx` |
| `breathingDelay: (i % 4) * 0.05,` | `src/pages/auth/AuthBranding.tsx` |
| `size: 0.8 + (i % 3) * 0.4,` | `src/pages/auth/AuthBranding.tsx` |
| `depth: 0.1 + Math.random() * 0.9,` | `src/pages/auth/StarfieldCanvas.tsx` |
| `transition={{ delay: idx * 0.08, type: 'spring', stiffness: 400, damping: 25 }}` | `src/pages/collections/CollectionsPage.tsx` |
| `* para manter o snapshot 100% determinístico entre CI e local.` | `src/pages/dev/MagazineRingHarness.tsx` |
| `// filtrada 100% client-side via categoryFilteredProductIds (mesmo padrao de cor/material).` | `src/pages/filters/useFiltersPageState.ts` |
| `// grade zerada (perda 75-100% em 14+ categorias-pai). A categoria passa a ser` | `src/pages/filters/useFiltersPageState.ts` |
| `radial-gradient(ellipse 60% 40% at 100% 100%, hsl(var(--primary) / 0.04), transparent),` | `src/pages/kit-builder/KitBuilderPage.tsx` |
| `radial-gradient(ellipse 80% 50% at 50% -20%, hsl(var(--primary) / 0.08), transparent),` | `src/pages/kit-builder/KitBuilderPage.tsx` |
| `// templateId só conta se a revista já tem título — evita 20% para revista vazia` | `src/pages/magazine/utils/stepValidation.ts` |
| `{/* Cabeçalho — 15% menor que o original */}` | `src/pages/products/NoveltiesPage.tsx` |
| `50/50 \| 50% entrada / 50% após entrega` | `src/pages/quotes/QuoteBuilderPage.tsx` |
| `Pistas extras aumentam em até 40% a precisão` | `src/pages/tools/VisualSearchPage.tsx` |
| `transition={{ delay: 0.2 + i * 0.05 }}` | `src/pages/tools/VisualSearchPage.tsx` |
| `transition={{ delay: 0.5 + idx * 0.1 }}` | `src/pages/tools/VisualSearchPage.tsx` |
| `transition={{ delay: i * 0.15 }}` | `src/pages/tools/VisualSearchPage.tsx` |
| `transition={{ delay: idx * 0.04, duration: 0.4 }}` | `src/pages/tools/VisualSearchPage.tsx` |
| `transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.3 }}` | `src/pages/tools/VisualSearchPage.tsx` |
| `else if (hour >= 14 && hour <= 18) hourWeight = 0.7 + Math.random() * 0.3;` | `src/pages/trends/trends-mock.ts` |
| `if (hour >= 9 && hour <= 12) hourWeight = 0.9 + Math.random() * 0.1;` | `src/pages/trends/trends-mock.ts` |
| `api_fail: 1.0, // 100% — falhas de API são críticas` | `src/services/telemetryService.ts` |
| `error: 1.0, // 100% — todo erro importa` | `src/services/telemetryService.ts` |
| `performance: 0.1, // 10% — performance é estatística` | `src/services/telemetryService.ts` |
| `ux_action: 0.2, // 20% — ações de UX são frequentes mas amostradas` | `src/services/telemetryService.ts` |
| `* 7.153 produtos, 16.631 swatches, 97,4% CF CDN.` | `src/types/product.ts` |
| `\| 'critical' // Crítico (< 25% do mínimo)` | `src/types/stock.ts` |
| `* Cobertura total: 99.98% das imagens com url_original` | `src/utils/imageProxy.ts` |
| `* cdn.xbzbrindes.com.br 67.96% (40.708 imgs) ← XBZ imagem CDN (CORRIGIDO)` | `src/utils/imageProxy.ts` |
| `* cdndeprodutos.azureedge.net 5.38% (3.225 imgs) ← Azure CDN genérico` | `src/utils/imageProxy.ts` |
| `* media.asiaimport.com.br 8.96% (5.370 imgs) ← Asia Import media (CORRIGIDO)` | `src/utils/imageProxy.ts` |
| `* somarcascdn.azureedge.net 2.38% (1.428 imgs) ← Só Marcas Azure CDN (CORRIGIDO)` | `src/utils/imageProxy.ts` |
| `* www.spotgifts.com.br 15.30% (9.167 imgs) ← SPOT` | `src/utils/imageProxy.ts` |
| `// Asia Import — 8.96% — subdomínio media (não apex)` | `src/utils/imageProxy.ts` |
| `// Azure CDN genérico (mixed suppliers) — 5.38%` | `src/utils/imageProxy.ts` |
| `// SPOT (Stricker) — 15.30%` | `src/utils/imageProxy.ts` |
| `// Só Marcas — 2.38% — Azure CDN próprio` | `src/utils/imageProxy.ts` |
| `// XBZ Brindes — 67.96% (maior supplier) — CDN de imagens` | `src/utils/imageProxy.ts` |
| `data[i + 3] = 255; // Solid — 100% monochromatic per color` | `src/utils/laser-logo-processor.ts` |
| `// (~0,08% dos produtos hoje — registros antigos sem trigger disparado).` | `src/utils/product-mapper.ts` |
| `return Math.round(base * (0.75 + Math.random() * 0.5));` | `supabase/functions/_shared/external-fetch.ts` |
| `// if the user reached 80% of the limit very fast (e.g. in less than 10% of the window)` | `supabase/functions/_shared/rate-limiter.ts` |
| `* Aceita qualquer Database / SchemaName, com default "public" — cobre 100%` | `supabase/functions/_shared/supabase-client-adapter.ts` |
| `* v1: preserva 100% do schema atual em produção. Aceito por padrão.` | `supabase/functions/_shared/contracts/schemas/product-webhook.ts` |
| `* por visibilitychange/pagehide, já amostrado em 10% no cliente (navigationMetrics). Aqui só validamos` | `supabase/functions/app-vitals-ingest/index.ts` |
| `// vazavam nos resultados (696 casos = 2.49% dos assignments).` | `supabase/functions/categories-api/index.ts` |
| `* Cruza user_comparisons ativas com price_history; se houve queda > 5% nos` | `supabase/functions/comparison-price-watcher/index.ts` |
| `// Coverage: JPEG+PNG+WebP+GIF ≈ 99.9% of all verified product images.` | `supabase/functions/generate-blurhashes/index.ts` |
| `* - não há teto de 98% do quadro (o `MAX_LOGO_CANVAS_FRACTION` anterior): o canvas` | `supabase/functions/generate-mockup/geometry.ts` |
| `const physW = prodW ?? (prodH ? prodH * 0.4 : 8);` | `supabase/functions/generate-mockup/geometry.ts` |
| `'cdn.xbzbrindes.com.br', // XBZ CDN de imagens — 67.96% product_images` | `supabase/functions/image-proxy/index.ts` |
| `'cdndeprodutos.azureedge.net', // XBZ Azure CDN — 4.5% product_images` | `supabase/functions/image-proxy/index.ts` |
| `'media.asiaimport.com.br', // Asia Import CDN — 8.96% product_images` | `supabase/functions/image-proxy/index.ts` |
| `'somarcascdn.azureedge.net', // Só Marcas Azure CDN — 2.38% product_images` | `supabase/functions/image-proxy/index.ts` |
| `const p95Latency = sortedLatencies.length > 0 ? sortedLatencies[Math.floor(sortedLatencies.length * 0.95)] : 0;` | `supabase/functions/load-test/index.ts` |
| `const p99Latency = sortedLatencies.length > 0 ? sortedLatencies[Math.floor(sortedLatencies.length * 0.99)] : 0;` | `supabase/functions/load-test/index.ts` |
| `// Retenção LGPD (~1% das chamadas): apaga tentativas com mais de` | `supabase/functions/log-login-attempt/index.ts` |
| `// Add exact hash matches first (100% relevance)` | `supabase/functions/product-visual-search/index.ts` |
| `// callEdge) + 20% de margem — um valor fixo menor que esse budget corta a` | `tests/edge-functions/live/_live-suite.ts` |
| `capacidade útil = volume interno * 0.75 e o item precisa caber nas dimensões em alguma` | `tests/sql/kit-fit-parity/run-tests.py` |
| `# Cenario real: vendedor digita 10% de desconto e adiciona as linhas.` | `tests/sql/quote-discount-invariant/run-tests.py` |
| `# 1. Item 50% no orcamento de 400 + aprovacao na mesma transacao (mesma porta do Champions):` | `tests/sql/quote-total-linha/run-tests.py` |
| `# 2. Desconto so no item passa pela trava do vendedor: limite 10%. O desconto efetivo e calculado pela` | `tests/sql/quote-total-linha/run-tests.py` |
| `# 5. Duas gravacoes de R$ 0,335 com acrescimo 10%: a soma gravada e a do total (1,49), nao o arredondado de fora.` | `tests/sql/quote-total-linha/run-tests.py` |
| `# 6b. Gestor aprova 15% e a decisao fica gravada; editar depois mantem aprovado.` | `tests/sql/quote-total-linha/run-tests.py` |
| `# 6d. Subtotal 100 com acrescimo de 20% e desconto de 15%: o desconto cabe no acrescimo, efetivo 0, sem pending.` | `tests/sql/quote-total-linha/run-tests.py` |
| `# 6f. Duas gravacoes de 10,06 com acrescimo de 10%: cada uma arredonda com o acrescimo (11,07 + 11,07 = 22,14).` | `tests/sql/quote-total-linha/run-tests.py` |
| `# 6h. Criar sem itens com acrescimo de 20%, subtotal 1.200 e desconto de R$ 180: o real e 1.000, o efetivo` | `tests/sql/quote-total-linha/run-tests.py` |
| `# nao e comparado com o primeiro item e a gravacao inteira sai com 7,5% e total 1.850, sem pending.` | `tests/sql/quote-total-linha/run-tests.py` |

## H. Parâmetros de negócio (constantes, prazos, limites)

### H.1 Constantes

| Constante | Valor | Arquivo |
|---|---|---|
| `SECURITY_WINDOW_DAYS` | `30` | `_resgate/2026-12-14/useSecurityLevels.ts` |
| `MIN_DETECTIONS` | `10` | `_resgate/2026-12-14/useSecurityLevels.ts` |
| `REPEAT_FAILURE_THRESHOLD` | `5` | `_resgate/2026-12-14/useSecurityLevels.ts` |
| `SECURITY_ROW_LIMIT` | `5000` | `_resgate/2026-12-14/useSecurityLevels.ts` |
| `SECURITY_WINDOW_DAYS` | `30` | `_resgate/2026-12-14/useSecurityLevels2.ts` |
| `MIN_DETECTIONS` | `10` | `_resgate/2026-12-14/useSecurityLevels2.ts` |
| `REPEAT_FAILURE_THRESHOLD` | `5` | `_resgate/2026-12-14/useSecurityLevels2.ts` |
| `SECURITY_ROW_LIMIT` | `5000` | `_resgate/2026-12-14/useSecurityLevels2.ts` |
| `MAX_BODY_BYTES` | `20` | `api/monitoring.ts` |
| `PROBE_TIMEOUT_MS` | `3` | `api/ready.ts` |
| `PAGE_SIZE` | `1000` | `api/sitemap.ts` |
| `CACHE_VERSION` | `'v19'` | `public/sw.js` |
| `IMAGE_CACHE_MAX` | `500` | `public/sw.js` |
| `IMAGE_CACHE_TTL` | `90` | `public/sw.js` |
| `STALE_BUST_WINDOW_MS` | `120000` | `public/sw.js` |
| `RECENT_LIMIT` | `20` | `recovery/src-legacy/src/components/admin/telemetry/BridgesLiveCard.tsx` |
| `MOBILE_BREAKPOINT` | `768` | `recovery/src-legacy/src/hooks/use-mobile.tsx` |
| `TOAST_LIMIT` | `1` | `recovery/src-legacy/src/hooks/use-toast.ts` |
| `TOAST_REMOVE_DELAY` | `1000000` | `recovery/src-legacy/src/hooks/use-toast.ts` |
| `MAX_RETRIES` | `2` | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| `INITIAL_BACKOFF_MS` | `500` | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| `AUTOSAVE_SCHEMA_VERSION` | `2` | `recovery/src-legacy/src/hooks/useAutoSaveQuote.ts` |
| `ITEMS_PER_PAGE` | `36` | `recovery/src-legacy/src/hooks/useCatalogState.ts` |
| `HEALTHY_INTERVAL` | `60` | `recovery/src-legacy/src/hooks/useCloudStatus.ts` |
| `DOWN_AUTO_STOP_MS` | `30` | `recovery/src-legacy/src/hooks/useCloudStatus.ts` |
| `CHUNK` | `80` | `recovery/src-legacy/src/hooks/useColorEnrichment.ts` |
| `MAX_COMPARE_ITEMS` | `4` | `recovery/src-legacy/src/hooks/useComparison.ts` |
| `AUTO_SAVE_DELAY_MS` | `5000` | `recovery/src-legacy/src/hooks/useKitAutoSave.ts` |
| `BUFFER_DAYS` | `3` | `recovery/src-legacy/src/hooks/useKitStockForecast.ts` |
| `MAX_HISTORY` | `30` | `recovery/src-legacy/src/hooks/useKitUndoRedo.ts` |
| `MAX_ATTEMPTS` | `5` | `recovery/src-legacy/src/hooks/useLoginRateLimit.ts` |
| `LOCKOUT_MS` | `5` | `recovery/src-legacy/src/hooks/useLoginRateLimit.ts` |
| `MAX_SIZE` | `200` | `recovery/src-legacy/src/hooks/useLogoColorAnalysis.ts` |
| `AUTO_SAVE_DELAY` | `2000` | `recovery/src-legacy/src/hooks/useMockupDraft.ts` |
| `NOVELTY_WINDOW_DAYS` | `30` | `recovery/src-legacy/src/hooks/useNovelties.ts` |
| `BRIDGE_TABLE` | `'variant_supplier_sources'` | `recovery/src-legacy/src/hooks/useProductSupplierSources.ts` |
| `CHUNK` | `50` | `recovery/src-legacy/src/hooks/useProductsByColor.ts` |
| `CATALOG_PAGE_SIZE` | `500` | `recovery/src-legacy/src/hooks/useProductsLightweight.ts` |
| `CATALOG_BATCH_PAGES` | `4` | `recovery/src-legacy/src/hooks/useProductsLightweight.ts` |
| `MAX_RECENT_PRODUCTS` | `5` | `recovery/src-legacy/src/hooks/useRecentProducts.ts` |
| `MAX_ITEMS` | `10` | `recovery/src-legacy/src/hooks/useRecentlyViewed.ts` |
| `DEFAULT_MS` | `3000` | `recovery/src-legacy/src/hooks/useRetestCooldownSetting.ts` |
| `MAX_HISTORY` | `10` | `recovery/src-legacy/src/hooks/useSearchHistory.ts` |
| `BATCH_SIZE` | `50` | `recovery/src-legacy/src/hooks/useSparklineSales.tsx` |
| `MAX_STACK` | `10` | `recovery/src-legacy/src/hooks/useUndoStack.ts` |
| `TTL_MS` | `30` | `recovery/src-legacy/src/hooks/useUndoStack.ts` |
| `ERROR_RESET_DELAY_MS` | `5000` | `recovery/src-legacy/src/hooks/useVoiceAgent.ts` |
| `PROCESSING_ERROR_RESET_DELAY_MS` | `3000` | `recovery/src-legacy/src/hooks/useVoiceAgent.ts` |
| `SESSION_START_TIMEOUT_MS` | `4000` | `recovery/src-legacy/src/hooks/useVoiceAgent.ts` |
| `MAX_HISTORY` | `100` | `recovery/src-legacy/src/hooks/useVoiceCommandHistory.ts` |
| `RECENT_LIMIT` | `5` | `recovery/src-legacy/src/hooks/useVoiceCommandHistory.ts` |
| `FREQUENT_LIMIT` | `6` | `recovery/src-legacy/src/hooks/useVoiceCommandHistory.ts` |
| `CACHE_TTL_MS` | `60` | `recovery/src-legacy/src/hooks/useWorkspaceNotifications.tsx` |
| `PREFETCH_MIN_INTERVAL_MS` | `5` | `recovery/src-legacy/src/hooks/useWorkspaceNotifications.tsx` |
| `THROTTLE_MS` | `4000` | `recovery/src-legacy/src/lib/external-db/bridge-telemetry-client.ts` |
| `MAX_INCIDENTS` | `25` | `recovery/src-legacy/src/lib/external-db/cold-start-recorder.ts` |
| `MAX_CLIENTS` | `3` | `recovery/src-legacy/src/pages/ClientComparatorPage.tsx` |
| `DEPLOY_VERSION` | `'2026.07.06.1220'` | `src/deploy-version.ts` |
| `PDF_LAYOUT_MILESTONE` | `'pdf-layout-v1-2026-07-06'` | `src/deploy-version.ts` |
| `MESSAGE_ROTATION_MS` | `2500` | `src/components/LoadingScreen.tsx` |
| `LIMITE_ABSURDO_CM` | `200` | `src/components/admin/DimensionQualityPanel.tsx` |
| `PAGE_SIZE` | `50` | `src/components/admin/DiscountApprovalQueue.tsx` |
| `POR_PAGINA` | `25` | `src/components/admin/backend-data/BackendDataTableView.tsx` |
| `COLUNAS_NA_GRADE` | `8` | `src/components/admin/backend-data/BackendDataTableView.tsx` |
| `DESCRIPTION_MAX` | `120` | `src/components/admin/business-calendar/BusinessCalendarManager.tsx` |
| `FIRST_YEAR` | `2020` | `src/components/admin/business-calendar/BusinessCalendarManager.tsx` |
| `LAST_YEAR` | `2100` | `src/components/admin/business-calendar/BusinessCalendarManager.tsx` |
| `ROOT` | `'__none__'` | `src/components/admin/categories-manager/CategoriesManager.tsx` |
| `LIMITE_PREVIA` | `50` | `src/components/admin/classification-audit/ClassificationApplyDialog.tsx` |
| `PREVIEW_LIMIT` | `8` | `src/components/admin/connections/ConnectionTestDetailsDialog.tsx` |
| `DEFAULT_PREVIEW_SIZE` | `5` | `src/components/admin/connections/ConnectionTestHistoryPanel.tsx` |
| `POLL_MS` | `60` | `src/components/admin/connections/CredentialsChangedBanner.tsx` |
| `TOOLTIP_LIMIT` | `12` | `src/components/admin/connections/CredentialsSourceIndicator.tsx` |
| `PAGE_SIZE` | `25` | `src/components/admin/connections/FailedDeliveriesPanel.tsx` |
| `MAX_NOTES` | `200` | `src/components/admin/connections/RotateSecretConfirmDialog.tsx` |
| `MAX_RECENT` | `8` | `src/components/admin/connections/SecretsManagerHealthPanel.tsx` |
| `TTL_MS` | `30` | `src/components/admin/connections/useFocusContext.ts` |
| `WINDOW_MS` | `72` | `src/components/admin/connections/useIncidentTimeline72h.ts` |
| `SNOOZE_MS` | `60` | `src/components/admin/connections/useSeverityChangeNotifier.ts` |
| `LIMITE_LINHAS` | `50` | `src/components/admin/diagnostics/BackendDiagnosticCard.tsx` |
| `ALL_SUPPLIERS` | `'all'` | `src/components/admin/freight/FreightReadinessReport.tsx` |
| `PAGE_STEP` | `200` | `src/components/admin/freight/FreightReadinessReport.tsx` |
| `NO_SUPPLIER_LABEL` | `'Sem fornecedor'` | `src/components/admin/freight/freightReadinessRows.ts` |
| `NO_SUPPLIER_FILTER` | `'none'` | `src/components/admin/freight/freightReadinessRows.ts` |
| `FILL_FACTOR_MIN` | `0.5` | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| `FILL_FACTOR_MAX` | `1` | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| `DIVISOR_MIN` | `1000` | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| `DIVISOR_MAX` | `10000` | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| `BUFFER_DAYS_MAX` | `60` | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| `BUFFER_FORMAT_MESSAGE` | `'Use só algarismos, sem ponto nem vírgula (ex.: 2).'` | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| `FACTOR_MESSAGE` | `'Use um valor entre 0,50 e 1,00, com até duas casas decimais.'` | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| `MAX_LISTADAS` | `50` | `src/components/admin/packaging/PackagingLinkDialog.tsx` |
| `COVERAGE_WARN` | `80` | `src/components/admin/products/CatalogQualityPanel.tsx` |
| `DEBOUNCE_MS` | `700` | `src/components/admin/products/CategorySuggestionChip.tsx` |
| `MIN_CHARS` | `2` | `src/components/admin/products/ProductSearchPicker.tsx` |
| `RELEVANCE_DEFAULT` | `5` | `src/components/admin/products/categoryMarketingSuggestions.ts` |
| `PRICE_FRESHNESS_THRESHOLD_COLUMN` | `'price_freshness_threshold_days'` | `src/components/admin/products/priceFreshnessFallback.ts` |
| `PERMISSION_DENIED_MESSAGE` | `'Sem permissão para editar marketing deste produto'` | `src/components/admin/products/productMarketingData.ts` |
| `DELETE_BUTTON_DEACTIVATION_REASON` | `'Pedido pelo botão "` | `src/components/admin/products/useProductDeactivationRequest.ts` |
| `MAX_ROWS` | `10` | `src/components/admin/products/bulk-import/types.ts` |
| `NO_TYPE` | `'__none__'` | `src/components/admin/products/kit-components/ComponentForm.tsx` |
| `PRODUCTION_DAYS_MAX` | `365` | `src/components/admin/products/sections/engraving/productionDays.ts` |
| `MAX_FILE_SIZE` | `100` | `src/components/admin/products/video-gallery/types.ts` |
| `MAX_VIOLACOES_RENDERIZADAS` | `200` | `src/components/admin/security/AnonExposureTab.tsx` |
| `MAX_ROWS_RENDERED` | `200` | `src/components/admin/security/BlockedAccessLogTab.tsx` |
| `ALL_CREATORS` | `'__all__'` | `src/components/admin/security/keys/McpKeysFilters.tsx` |
| `PAGE_SIZE` | `50` | `src/components/admin/security/keys/audit/useMcpAuditFeed.ts` |
| `VIOLATIONS_PAGE_SIZE` | `50` | `src/components/admin/security/keys/audit/useMcpViolations.ts` |
| `NOISE_REASON` | `'validation_failed'` | `src/components/admin/security/keys/audit/useMcpViolations.ts` |
| `STEP_UP_VERIFICATIONS_LIMIT` | `100` | `src/components/admin/security/keys/audit/useStepUpVerifications.ts` |
| `SHIPPING_BOX_COLUMN_FILL_FACTOR` | `0.9` | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| `SHIPPING_BOX_CODE_MAX_LENGTH` | `6` | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| `MIN_OUTER_CM` | `0.01` | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| `MAX_OUTER_CM` | `300` | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| `MAX_WEIGHT_G` | `100` | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| `MAX_INT4` | `2` | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| `NO_VALUE` | `'—'` | `src/components/admin/shipping-boxes/shippingBoxFormat.ts` |
| `POLL_MS` | `15` | `src/components/admin/telemetry/BreakerStatusCard.tsx` |
| `RECENT_LIMIT` | `20` | `src/components/admin/telemetry/BridgesLiveCard.tsx` |
| `POLL_MS` | `30` | `src/components/admin/telemetry/ColdVsWarmCrmCard.tsx` |
| `VISIBLE` | `12` | `src/components/admin/telemetry/LongTaskWatchdogCard.tsx` |
| `TITULO_DO_CARD` | `'Encaixe do Cliente'` | `src/components/assistant/SalesAssistantCard.tsx` |
| `ID_DO_TITULO` | `'encaixe-do-cliente-titulo'` | `src/components/assistant/SalesAssistantCard.tsx` |
| `SCORE_MAXIMO` | `110` | `src/components/assistant/SalesAssistantProductRow.tsx` |
| `SEM_PRECO` | `'Preço sob consulta'` | `src/components/assistant/SalesAssistantProductRow.tsx` |
| `LINHAS_DO_ESQUELETO` | `3` | `src/components/assistant/SalesAssistantStates.tsx` |
| `SLOW_REDIRECT_MS` | `6000` | `src/components/auth/SocialLoginButtons.tsx` |
| `REDIRECT_TIMEOUT_MS` | `15000` | `src/components/auth/SocialLoginButtons.tsx` |
| `MAX_RECENT` | `5` | `src/components/cart/CartCompanyPickerDialog.tsx` |
| `MIN_QTY` | `1` | `src/components/cart/PopoverQtyInput.tsx` |
| `MAX_QTY` | `999` | `src/components/cart/PopoverQtyInput.tsx` |
| `FEEDBACK_TIMEOUT_MS` | `700` | `src/components/cart/PopoverQtyInput.tsx` |
| `BOM` | `'\uFEFF'` | `src/components/cart/cart-utils/CartExport.ts` |
| `CACHE_TTL_MS` | `30` | `src/components/compare/AIComparisonAdvisor.tsx` |
| `PAGE_SIZE` | `100` | `src/components/dashboard/MyClientsWidget.tsx` |
| `PAGE_SIZE` | `20` | `src/components/dashboard/MyDiscountRequestsWidget.tsx` |
| `PAGE_SIZE` | `20` | `src/components/dashboard/MyRecentQuotesWidget.tsx` |
| `MAX_TEXTO` | `160` | `src/components/engraving/EngravingAuditLogPanel.tsx` |
| `MAX_AUTO_RETRIES` | `2` | `src/components/errors/EnhancedErrorBoundary.tsx` |
| `AUTO_RECOVERY_WATCHDOG_MS` | `10` | `src/components/errors/EnhancedErrorBoundary.tsx` |
| `PRICE_PRESETS_COUNT` | `4` | `src/components/expert/FlowFilterPanel.tsx` |
| `TAG_DISPLAY_LIMIT` | `50` | `src/components/filters/filter-panel/sections/SimpleFilters.tsx` |
| `VOLUMES_COLLAPSE_THRESHOLD` | `5` | `src/components/freight-plan/FreightPlanPanel.tsx` |
| `WINDOW_MS` | `5` | `src/components/intelligence/RealtimeBadge.tsx` |
| `FUTURE_STOCK_WINDOW_DAYS` | `30` | `src/components/inventory/StockDashboard.tsx` |
| `NO_SUPPLIER` | `'__none__'` | `src/components/inventory/VariantStockNotesDialog.tsx` |
| `TOLERANCIA` | `6` | `src/components/kit-builder/ArtPositionPicker.tsx` |
| `ECONOMY_FREIGHT_LIMIT_G` | `5000` | `src/components/kit-builder/KitConflictAlerts.tsx` |
| `NOTES_MAX_LENGTH` | `500` | `src/components/kit-builder/KitSummary.tsx` |
| `VIRTUALIZED_KIT_ITEM_THRESHOLD` | `48` | `src/components/kit-builder/VirtualizedKitItemList.tsx` |
| `DEFAULT_ART_POSITION_PERCENT` | `50` | `src/components/kit-builder/kitMockupDimensions.ts` |
| `MAX_KITS` | `3` | `src/components/kit-library/KitCompareBar.tsx` |
| `WINDOW_MS` | `60` | `src/components/layout/DevRoute.tsx` |
| `LOGO_MAX_MB` | `10` | `src/components/mockup/AreaCard.tsx` |
| `LOGO_FORMAT_ERROR` | `'Formato não suportado. Use JPG, PNG ou WebP.'` | `src/components/mockup/AreaCard.tsx` |
| `LOGO_SIZE_ERROR` | `'Arquivo muito grande. Tamanho máximo: 10 MB.'` | `src/components/mockup/AreaCard.tsx` |
| `MAX_SIZE_MB` | `25` | `src/components/mockup/ArtFileUpload.tsx` |
| `MIN_POSITION` | `2` | `src/components/mockup/MockupBeforeAfter.tsx` |
| `MAX_POSITION` | `98` | `src/components/mockup/MockupBeforeAfter.tsx` |
| `CATALOG_LOAD_ERROR_FALLBACK` | `'Não foi possível carregar o catálogo de produtos agora.'` | `src/components/mockup/MockupCatalogStates.tsx` |
| `SEARCH_MIN_CHARS` | `2` | `src/components/mockup/MockupClientSelector.tsx` |
| `SEARCH_DEBOUNCE_MS` | `300` | `src/components/mockup/MockupClientSelector.tsx` |
| `ITEMS_PER_PAGE` | `12` | `src/components/mockup/MockupHistoryPanel.tsx` |
| `MOCKUP_GRID_BREAKPOINT_SM` | `640` | `src/components/mockup/MockupProductSelector.tsx` |
| `MOCKUP_GRID_BREAKPOINT_LG` | `1024` | `src/components/mockup/MockupProductSelector.tsx` |
| `MAX_SIZE_BYTES` | `10` | `src/components/mockup/MultiAreaManager.tsx` |
| `PAGE_WIDTH` | `794` | `src/components/mockup/approval/MockupApprovalPreview.tsx` |
| `PAGE_HEIGHT` | `1123` | `src/components/mockup/approval/MockupApprovalPreview.tsx` |
| `STAGE_GUTTER` | `32` | `src/components/mockup/approval/MockupApprovalPreview.tsx` |
| `CANVAS_SIZE` | `1024` | `src/components/mockup/approval/MockupLayoutButtons.tsx` |
| `CLIP_TOLERANCE_PX` | `0.5` | `src/components/mockup/logo-editor/LogoPreviewCanvas.tsx` |
| `FALLBACK_MIN` | `5` | `src/components/mockup/logo-editor/useLogoDrag.ts` |
| `FALLBACK_MAX` | `95` | `src/components/mockup/logo-editor/useLogoDrag.ts` |
| `MAX_PROCESSING_DIMENSION` | `2048` | `src/components/mockup/logo-editor/useLogoProcessing.ts` |
| `DEFAULT_PREFETCH_DEBOUNCE_MS` | `200` | `src/components/notifications/NotificationDrawer.tsx` |
| `SPARK_W` | `160` | `src/components/notifications/NotificationsBadgeStatsPanel.tsx` |
| `SPARK_H` | `24` | `src/components/notifications/NotificationsBadgeStatsPanel.tsx` |
| `SPARK_WINDOW_SECONDS` | `60` | `src/components/notifications/badge-stats/useNotificationsMetricsPanel.ts` |
| `SUSPICIOUS_RATIO_THRESHOLD` | `0.7` | `src/components/notifications/badge-stats/useNotificationsMetricsPanel.ts` |
| `SUSPICIOUS_STREAK_SECONDS` | `10` | `src/components/notifications/badge-stats/useNotificationsMetricsPanel.ts` |
| `CARD_MIN_HEIGHT_PX` | `420` | `src/components/novelties/NoveltyProductGrid.tsx` |
| `SKELETON_GRID_ROWS` | `3` | `src/components/novelties/NoveltyProductGrid.tsx` |
| `SKELETON_LIST_MIN_H` | `600` | `src/components/novelties/NoveltyProductGrid.tsx` |
| `GREEN` | `'#00c853'` | `src/components/pdf/ProposalStyles.ts` |
| `GREEN_DARK` | `'#009e41'` | `src/components/pdf/ProposalStyles.ts` |
| `DARK` | `'#333333'` | `src/components/pdf/ProposalStyles.ts` |
| `BLUE` | `'#0085ca'` | `src/components/pdf/ProposalStyles.ts` |
| `TOTALS_BLOCK_WIDTH_PX` | `276` | `src/components/pdf/ProposalStyles.ts` |
| `PAGE_W` | `794` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `PAGE_H` | `1123` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `FIRST_HEADER_H` | `128` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `CONT_HEADER_H` | `60` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `CLIENT_BAR_H` | `90` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `CONT_CLIENT_H` | `60` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `TABLE_HEADER_H` | `38` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `SIMPLE_FOOTER_H` | `30` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `CONTENT_PAD` | `36` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `ROW_H` | `100` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `NOTES_H` | `300` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `HINT_H` | `28` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `TOTALS_H` | `180` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `FREIGHT_H` | `140` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `SIGNATURE_H` | `120` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `SAFETY` | `24` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `IMG` | `92` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `BREATH` | `4` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `DESC_LH` | `15.4` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `DESC_MB` | `4` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `GRAV_H` | `25` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `DESC_CPL` | `58` | `src/components/pdf/PropostaComercialTailwind.tsx` |
| `WATERMARK_TEXT` | `'RASCUNHO'` | `src/components/pdf/watermarkTokens.ts` |
| `WATERMARK_ALPHA` | `0.0805` | `src/components/pdf/watermarkTokens.ts` |
| `GREEN` | `'#00c853'` | `src/components/pdf/proposal/ProposalFreightVolumes.tsx` |
| `MAX_ENGRAVINGS` | `5` | `src/components/pricing/ProductPriceSimulator.tsx` |
| `TIER_PROXIMITY_THRESHOLD` | `0.3` | `src/components/pricing/simulator/upsell/upsell-engine.ts` |
| `TIER_HIGH_PRIORITY_THRESHOLD` | `0.15` | `src/components/pricing/simulator/upsell/upsell-engine.ts` |
| `CONFIRM_PHRASE` | `'EXCLUIR MINHA CONTA'` | `src/components/privacy/AnonymizeAccountDialog.tsx` |
| `SWATCH_SIZE_VAR` | `'--swatch-size'` | `src/components/products/swatchSizing.ts` |
| `DRAFT_TTL_MS` | `1000` | `src/components/products/customization/LocationPanel.tsx` |
| `MANUAL_PHONE_PLACEHOLDER` | `'(11) 91234-5678'` | `src/components/products/gallery/VideoShareWhatsAppDialog.tsx` |
| `PRICE_TO_CONFIRM_LABEL` | `'Preço a confirmar'` | `src/components/products/inline-price/QuantityCalculator.tsx` |
| `TEMPLATE_SEM_VENDEDOR` | `'__sistema__'` | `src/components/quotes/AdminTemplatesManager.tsx` |
| `MAX_MARKUP` | `50` | `src/components/quotes/NegotiationMarkupCard.tsx` |
| `MAX_VERSIONS` | `5` | `src/components/quotes/QuoteAutoSave.tsx` |
| `NONE_VALUE` | `'__none__'` | `src/components/quotes/QuoteIssuerCompanySelect.tsx` |
| `MAX_ITENS_NA_MENSAGEM` | `15` | `src/components/quotes/QuoteSendToClientButton.tsx` |
| `PAGE_SIZE` | `25` | `src/components/quotes/QuotesConfigurableList.tsx` |
| `FORBIDDEN_AUTOSAVE_TEXT` | `'Salvo automaticamente'` | `src/components/quotes/quoteAutoSaveStatus.ts` |
| `QUOTE_AUTOSAVE_ARIA_LABEL` | `'Status de salvamento do orçamento'` | `src/components/quotes/quoteAutoSaveStatus.ts` |
| `BUCKET_UNCAT` | `'__uncategorized__'` | `src/components/quotes/useQuoteSummaryState.ts` |
| `MAX_ENTRIES` | `50` | `src/components/search/searchCache.ts` |
| `TTL_MS` | `60` | `src/components/search/searchCache.ts` |
| `MAX_QUICK_SUGGESTIONS` | `6` | `src/components/search/useQuickSuggestions.ts` |
| `ATRASO_MS` | `500` | `src/components/search/voiceFilterDispatch.ts` |
| `CONNECTION_DIST` | `120` | `src/components/search/voice/FloatingParticles.tsx` |
| `SIZE` | `220` | `src/components/search/voice/VoiceOrb.tsx` |
| `LOW_STOCK_THRESHOLD` | `100` | `src/components/simulator/StockAlert.tsx` |
| `ITEM_HEIGHT` | `100` | `src/components/simulator/wizard/StepProduct.tsx` |
| `ROW_GAP` | `12` | `src/components/simulator/wizard/StepProduct.tsx` |
| `COLUMNS` | `3` | `src/components/simulator/wizard/StepProduct.tsx` |
| `COVERAGE` | `0.9` | `src/components/system/RootInteractivityGuard.tsx` |
| `GHOST_MARK` | `'data-interactivity-ghost'` | `src/components/system/RootInteractivityGuard.tsx` |
| `SIDEBAR_COOKIE_MAX_AGE` | `60` | `src/components/ui/sidebar.tsx` |
| `SIDEBAR_WIDTH` | `'16rem'` | `src/components/ui/sidebar.tsx` |
| `SIDEBAR_WIDTH_MOBILE` | `'18rem'` | `src/components/ui/sidebar.tsx` |
| `LINE_HEIGHT` | `16` | `src/hooks/useHorizontalScroll.ts` |
| `QUOTE_COMMENT_MAX_LENGTH` | `5000` | `src/hooks/useQuoteComments.ts` |
| `REPLENISHMENT_WINDOW_DAYS` | `30` | `src/hooks/useReplenishments.ts` |
| `MIN_REPLENISHMENT_DELTA_MS` | `86` | `src/hooks/useReplenishments.ts` |
| `AI_QUOTA_SUMMARY_LIMIT` | `200` | `src/hooks/admin/useAiQuotaSummary.ts` |
| `PAGE` | `1000` | `src/hooks/admin/useCatalogUsageAnalytics.ts` |
| `MAX_PAGES` | `12` | `src/hooks/admin/useCatalogUsageAnalytics.ts` |
| `UNIT_MAX_LENGTH` | `5` | `src/hooks/admin/useCategoryCopywriting.ts` |
| `RELEVANCE_MIN` | `1` | `src/hooks/admin/useCategoryMarketingLinks.ts` |
| `RELEVANCE_MAX` | `10` | `src/hooks/admin/useCategoryMarketingLinks.ts` |
| `RELEVANCE_DEFAULT` | `5` | `src/hooks/admin/useCategoryMarketingLinks.ts` |
| `MAX_DEPTH` | `10` | `src/hooks/admin/useCategoryVariationTypes.ts` |
| `CHAMPIONS_PAGE_SIZE` | `20` | `src/hooks/admin/useChampionsDeliveries.ts` |
| `CHAMPIONS_STATS_WINDOW_HOURS` | `72` | `src/hooks/admin/useChampionsDeliveries.ts` |
| `STATS_ROW_CAP` | `2000` | `src/hooks/admin/useChampionsDeliveries.ts` |
| `SNAPSHOT_LIMIT` | `24` | `src/hooks/admin/useCiVitality.ts` |
| `MISSING_SETTING_MESSAGE` | `'A configuracao "` | `src/hooks/admin/useGeoBlocking.ts` |
| `WINDOW_DAYS` | `30` | `src/hooks/admin/useImageCoverageTrend.ts` |
| `REFRESH_INTERVAL_MS` | `30` | `src/hooks/admin/useKillSwitchObservability.ts` |
| `MOCKUP_CREDITOS_LIMIT` | `100` | `src/hooks/admin/useMockupCreditos.ts` |
| `MOCKUP_LISTA_LIMIT` | `25` | `src/hooks/admin/useMockupCreditos.ts` |
| `NAVIGATION_LOW_EVENTS_THRESHOLD` | `100` | `src/hooks/admin/useNavigationPatterns.ts` |
| `NOVELTIES_PAGE_SIZE` | `50` | `src/hooks/admin/useNoveltiesPipeline.ts` |
| `HISTORY_LIMIT` | `42` | `src/hooks/admin/usePipelineHealthHistory.ts` |
| `MAX_BASE64_CHARS` | `10` | `src/hooks/admin/useProductVisualSearch.ts` |
| `MAX_FILE_MB` | `7.15` | `src/hooks/admin/useProductVisualSearch.ts` |
| `REAPPLY_BATCH_SIZE` | `500` | `src/hooks/admin/useReapplyTags.ts` |
| `REAPPLY_MAX_BATCHES` | `200` | `src/hooks/admin/useReapplyTags.ts` |
| `REPROCESS_DEFAULT_BATCH` | `100` | `src/hooks/admin/useReprocessCatalog.ts` |
| `REPROCESS_MAX_BATCH` | `500` | `src/hooks/admin/useReprocessCatalog.ts` |
| `DEFAULT_MS` | `3000` | `src/hooks/admin/useRetestCooldownSetting.ts` |
| `SEO_PAGE_SIZE` | `50` | `src/hooks/admin/useSeoCatalog.ts` |
| `SPOT_CUSTOMIZATION_STALE_DAYS` | `14` | `src/hooks/admin/useSpotCustomizationStatus.ts` |
| `DEFAULT_LIMIT` | `1000` | `src/hooks/admin/useV4Callbacks.ts` |
| `DEFAULT_VIDEO_QUEUE_SUPPLIER` | `'SPOT'` | `src/hooks/admin/useVideoQueueStats.ts` |
| `PROFUNDIDADE_MAXIMA` | `3` | `src/hooks/assistant/useClientBrandSignals.ts` |
| `MAXIMO_DE_HEXES` | `8` | `src/hooks/assistant/useClientBrandSignals.ts` |
| `MAXIMO_DE_GRUPOS_DE_COR` | `3` | `src/hooks/assistant/useClientBrandSignals.ts` |
| `RPC_DE_CANDIDATOS` | `'rpc_sales_assistant_candidates'` | `src/hooks/assistant/useSalesAssistantCandidates.ts` |
| `CODIGO_FUNCAO_INEXISTENTE` | `'PGRST202'` | `src/hooks/assistant/useSalesAssistantCandidates.ts` |
| `LIMITE_DE_CANDIDATOS` | `8` | `src/hooks/assistant/useSalesAssistantCandidates.ts` |
| `SCORE_MINIMO` | `50` | `src/hooks/assistant/useSalesAssistantCandidates.ts` |
| `MAXIMO_POR_CATEGORIA` | `2` | `src/hooks/assistant/useSalesAssistantCandidates.ts` |
| `SLOW_HYDRATION_THRESHOLD_MS` | `2` | `src/hooks/auth/useAuthHydrationMetrics.ts` |
| `MAX_SAMPLES` | `20` | `src/hooks/auth/useAuthHydrationMetrics.ts` |
| `HYDRATION_TIMEOUT_MS` | `7` | `src/hooks/auth/useProfileRoles.ts` |
| `HYDRATION_MAX_RETRIES` | `2` | `src/hooks/auth/useProfileRoles.ts` |
| `HYDRATION_RETRY_DELAY_MS` | `500` | `src/hooks/auth/useProfileRoles.ts` |
| `DAY_MS` | `86400000` | `src/hooks/bi/useClientBI.ts` |
| `NINETY_DAYS` | `90` | `src/hooks/bi/useClientCategoryAffinity.ts` |
| `WINDOW_MONTHS` | `24` | `src/hooks/bi/useClientSeasonality.ts` |
| `THRESHOLD` | `15` | `src/hooks/bi/useClientVsIndustry.ts` |
| `MIN_SAMPLE` | `3` | `src/hooks/bi/useClientVsIndustry.ts` |
| `DAYS_WINDOW` | `180` | `src/hooks/bi/useClientVsIndustry.ts` |
| `DATE_PAGE_SIZE` | `48` | `src/hooks/calendar/useCommemorativeCalendar.ts` |
| … +644 linhas — lista completa em `context.json` | | |

### H.2 Prazos, expirações e janelas de tempo

| Trecho | Arquivo |
|---|---|
| `timeout: 120 * 1000,` | `playwright.config.ts` |
| `timeout: 15 * 1000,` | `playwright.config.ts` |
| `const since = new Date(Date.now() - SECURITY_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();` | `_resgate/2026-12-14/useSecurityLevels.ts` |
| `staleTime: 5 * 60 * 1000,` | `_resgate/2026-12-14/useSecurityLevels.ts` |
| `const since = new Date(Date.now() - SECURITY_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();` | `_resgate/2026-12-14/useSecurityLevels2.ts` |
| `staleTime: 5 * 60 * 1000,` | `_resgate/2026-12-14/useSecurityLevels2.ts` |
| `-- WHERE created > now() - interval '7 days';` | `auditoria-supabase/propostas/P16_net001_pg_net_failure_monitoring.sql` |
| `WHERE created > now() - interval '7 days'` | `auditoria-supabase/propostas/P16_net001_pg_net_failure_monitoring.sql` |
| `await new Promise((r) => setTimeout(r, 1000));` | `public/sw.js` |
| `const IMAGE_CACHE_TTL = 90 * 24 * 60 * 60 * 1000;` | `public/sw.js` |
| `AND created_at > now() - interval '1 hour'` | `recovery/block04_functions.sql` |
| `AND created_at > now() - interval '1 hour';` | `recovery/block04_functions.sql` |
| `AND created_at > now() - interval '1 minute';` | `recovery/block04_functions.sql` |
| `AND created_at > now() - interval '20 hours'` | `recovery/block04_functions.sql` |
| `AND cth.tested_at > now() - interval '7 days'` | `recovery/block04_functions.sql` |
| `DELETE FROM public.step_up_challenges WHERE expires_at < (now() - interval '1 day');` | `recovery/block04_functions.sql` |
| `DELETE FROM public.step_up_tokens WHERE expires_at < (now() - interval '1 day');` | `recovery/block04_functions.sql` |
| `WHERE blocked = true AND created_at > now() - interval '1 hour' AND ip_address IS NOT NULL` | `recovery/block04_functions.sql` |
| `WHERE created_at > now() - interval '1 hour' AND ip_address IS NOT NULL` | `recovery/block04_functions.sql` |
| `WHERE d.delivered_at > now() - interval '1 hour'` | `recovery/block04_functions.sql` |
| `WHERE delivered_at < now() - interval '90 days'` | `recovery/block04_functions.sql` |
| `WHERE occurred_at < now() - interval '90 days'` | `recovery/block04_functions.sql` |
| `WHERE received_at < now() - interval '90 days'` | `recovery/block04_functions.sql` |
| `WHERE success = false AND created_at > now() - interval '1 hour' AND ip_address IS NOT NULL AND ip_address <> 'unknown'` | `recovery/block04_functions.sql` |
| `WHERE updated_at > now() - interval '30 days'` | `recovery/block04_functions.sql` |
| `WHERE user_id = _uid AND created_at > (now() - interval '1 hour');` | `recovery/block04_functions.sql` |
| `_exp := now() + interval '5 minutes';` | `recovery/block04_functions.sql` |
| `_expires timestamptz := now() + interval '6 hours';` | `recovery/block04_functions.sql` |
| `baseline_window_end timestamptz := now() - interval '24 hours';` | `recovery/block04_functions.sql` |
| `baseline_window_start timestamptz := now() - interval '26 hours';` | `recovery/block04_functions.sql` |
| `AND d.start_time > now() - interval '24 hours'` | `recovery/block11_cron_status_report.sql` |
| `AND created_at > now() - interval '1 hour'` | `recovery/full-public-schema.sql` |
| `AND created_at > now() - interval '1 hour';` | `recovery/full-public-schema.sql` |
| `AND created_at > now() - interval '1 minute';` | `recovery/full-public-schema.sql` |
| `AND created_at > now() - interval '20 hours'` | `recovery/full-public-schema.sql` |
| `AND cth.tested_at > now() - interval '7 days'` | `recovery/full-public-schema.sql` |
| `DELETE FROM public.step_up_challenges WHERE expires_at < (now() - interval '1 day');` | `recovery/full-public-schema.sql` |
| `DELETE FROM public.step_up_tokens WHERE expires_at < (now() - interval '1 day');` | `recovery/full-public-schema.sql` |
| `SET idle_in_transaction_session_timeout = 0;` | `recovery/full-public-schema.sql` |
| `SET lock_timeout = 0;` | `recovery/full-public-schema.sql` |
| `SET statement_timeout = 0;` | `recovery/full-public-schema.sql` |
| `SET transaction_timeout = 0;` | `recovery/full-public-schema.sql` |
| `WHERE blocked = true AND created_at > now() - interval '1 hour' AND ip_address IS NOT NULL` | `recovery/full-public-schema.sql` |
| `WHERE created_at > now() - interval '1 hour' AND ip_address IS NOT NULL` | `recovery/full-public-schema.sql` |
| `WHERE d.delivered_at > now() - interval '1 hour'` | `recovery/full-public-schema.sql` |
| `WHERE delivered_at < now() - interval '90 days'` | `recovery/full-public-schema.sql` |
| `WHERE occurred_at < now() - interval '90 days'` | `recovery/full-public-schema.sql` |
| `WHERE received_at < now() - interval '90 days'` | `recovery/full-public-schema.sql` |
| `WHERE success = false AND created_at > now() - interval '1 hour' AND ip_address IS NOT NULL AND ip_address <> 'unknown'` | `recovery/full-public-schema.sql` |
| `WHERE updated_at > now() - interval '30 days'` | `recovery/full-public-schema.sql` |
| `WHERE user_id = _uid AND created_at > (now() - interval '1 hour');` | `recovery/full-public-schema.sql` |
| `AND cth.tested_at > now() - interval '7 days'` | `recovery/patches/D1.2_optimization_queue/patch.sql` |
| `WHERE updated_at > now() - interval '30 days'` | `recovery/patches/D1.5_dashboard_widgets/patch.sql` |
| `WHERE d.delivered_at > now() - interval '1 hour'` | `recovery/patches/D2.2_webhooks_extra/functions.sql` |
| `WHERE delivered_at < now() - interval '90 days'` | `recovery/patches/D2.2_webhooks_extra/functions.sql` |
| `WHERE occurred_at < now() - interval '90 days'` | `recovery/patches/D2.2_webhooks_extra/functions.sql` |
| `WHERE received_at < now() - interval '90 days'` | `recovery/patches/D2.2_webhooks_extra/functions.sql` |
| `next_month DATE := date_trunc('month', now() + interval '1 month');` | `recovery/patches/D2.2_webhooks_extra/functions.sql` |
| `next_month_end DATE := date_trunc('month', now() + interval '2 month');` | `recovery/patches/D2.2_webhooks_extra/functions.sql` |
| `AND created_at > now() - interval '1 minute';` | `recovery/patches/D2.5_telemetry/patch.sql` |
| `baseline_window_end timestamptz := now() - interval '24 hours';` | `recovery/patches/D2.5_telemetry/patch.sql` |
| `baseline_window_start timestamptz := now() - interval '26 hours';` | `recovery/patches/D2.5_telemetry/patch.sql` |
| `current_window_start timestamptz := now() - interval '2 hours';` | `recovery/patches/D2.5_telemetry/patch.sql` |
| `AND created_at > now() - interval '1 hour';` | `recovery/patches/D4.1_step_up_mfa/functions.sql` |
| `DELETE FROM public.step_up_challenges WHERE expires_at < (now() - interval '1 day');` | `recovery/patches/D4.1_step_up_mfa/functions.sql` |
| `DELETE FROM public.step_up_tokens WHERE expires_at < (now() - interval '1 day');` | `recovery/patches/D4.1_step_up_mfa/functions.sql` |
| `WHERE user_id = _uid AND created_at > (now() - interval '1 hour');` | `recovery/patches/D4.1_step_up_mfa/functions.sql` |
| `_exp := now() + interval '5 minutes';` | `recovery/patches/D4.1_step_up_mfa/functions.sql` |
| `AND created_at > now() - interval '1 hour'` | `recovery/patches/D4.6_security_auth/functions.sql` |
| `AND created_at > now() - interval '20 hours'` | `recovery/patches/D4.6_security_auth/functions.sql` |
| `WHERE blocked = true AND created_at > now() - interval '1 hour' AND ip_address IS NOT NULL` | `recovery/patches/D4.6_security_auth/functions.sql` |
| `WHERE created_at > now() - interval '1 hour' AND ip_address IS NOT NULL` | `recovery/patches/D4.6_security_auth/functions.sql` |
| `WHERE success = false AND created_at > now() - interval '1 hour' AND ip_address IS NOT NULL AND ip_address <> 'unknown'` | `recovery/patches/D4.6_security_auth/functions.sql` |
| `_expires timestamptz := now() + interval '6 hours';` | `recovery/patches/D4.6_security_auth/functions.sql` |
| `WHERE delivered_at < now() - interval '90 days'` | `recovery/patches/D6_advisor_fixes/patch.sql` |
| `WHERE occurred_at < now() - interval '90 days'` | `recovery/patches/D6_advisor_fixes/patch.sql` |
| `WHERE received_at < now() - interval '90 days'` | `recovery/patches/D6_advisor_fixes/patch.sql` |
| `setTimeout(() => setCopied(null), 1500);` | `recovery/src-legacy/src/components/admin/telemetry/BridgeCallDetailDrawer.tsx` |
| `setTimeout(() => setCopied(false), 2500);` | `recovery/src-legacy/src/components/compare/ShareComparisonDialog.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `recovery/src-legacy/src/components/favorites/ShareListDialog.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `recovery/src-legacy/src/components/pricing/simulator/PriceResultV51.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `recovery/src-legacy/src/components/pricing/simulator/QuantityAndResult.tsx` |
| `staleTime: 30 * 60 * 1000, // Matching useProductsCatalog staleTime` | `recovery/src-legacy/src/hooks/useCatalogPrefetch.ts` |
| `gcTime: 60 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useCatalogRealStats.ts` |
| `staleTime: 30 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useCatalogRealStats.ts` |
| `setTimeout(() => fetchNextPage(), 1000);` | `recovery/src-legacy/src/hooks/useCatalogState.ts` |
| `staleTime: 30 * 60 * 1000, // 30 min (dados estáveis)` | `recovery/src-legacy/src/hooks/useCategories.ts` |
| `staleTime: 30 * 60 * 1000, // 30 min (dados estáveis)` | `recovery/src-legacy/src/hooks/useCategoryIcons.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useClientTopProducts.ts` |
| `gcTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useColorEnrichment.ts` |
| `gcTime: 24 * 60 * 60 * 1000, // 24 horas` | `recovery/src-legacy/src/hooks/useColorSystem.ts` |
| `staleTime: 60 * 60 * 1000, // 1 hora` | `recovery/src-legacy/src/hooks/useColorSystem.ts` |
| `gcTime: 1000 * 60 * 60, // 1 hora` | `recovery/src-legacy/src/hooks/useCommemorativeDates.ts` |
| `"24h": 24 * 60 * 60_000,` | `recovery/src-legacy/src/hooks/useConnectionsOverviewFilters.ts` |
| `"7d": 7 * 24 * 60 * 60_000,` | `recovery/src-legacy/src/hooks/useConnectionsOverviewFilters.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useCrmCompanies.ts` |
| `staleTime: 15 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useCrmCompanies.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useCrmCompanies.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useExternalCollections.ts` |
| `staleTime: 5 * 60 * 1000, // 5 minutos` | `recovery/src-legacy/src/hooks/useExternalCollections.ts` |
| `gcTime: 60 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useExternalVariantStock.ts` |
| `staleTime: 15 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useExternalVariantStock.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useGravacaoPriceV2.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useGravacaoV2.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useKitBuilderQueries.ts` |
| `staleTime: 2 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useKitStockForecast.ts` |
| `const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();` | `recovery/src-legacy/src/hooks/useLoginAttempts.ts` |
| `const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();` | `recovery/src-legacy/src/hooks/useLoginAttempts.ts` |
| `const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes` | `recovery/src-legacy/src/hooks/useLoginRateLimit.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useMarketIntelligenceMacro.ts` |
| `gcTime: 30 * 60 * 1000, // 30 minutos` | `recovery/src-legacy/src/hooks/useMaterialGroups.ts` |
| `staleTime: 5 * 60 * 1000, // 5 minutos` | `recovery/src-legacy/src/hooks/useMaterialGroups.ts` |
| `gcTime: 30 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useMaterialTypes.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useMaterialTypes.ts` |
| `setTimeout(() => setShowDraftRestoredNotice(false), 5000);` | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useMockupTechniques.ts` |
| `const elapsed = Math.floor((now - created) / (1000 * 60 * 60 * 24));` | `recovery/src-legacy/src/hooks/useNovelties.ts` |
| `staleTime: 2 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useNovelties.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useNovelties.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/usePrintAreas.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/usePrintAreas.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProductCustomizationOptions.ts` |
| `staleTime: 15 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProductImages.ts` |
| `staleTime: 15 * 60 * 1000, // Aumentado para 15 min (dados estáveis)` | `recovery/src-legacy/src/hooks/useProductImages.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProductInsights.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProductRecommendations.ts` |
| `staleTime: 15 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProductRecommendations.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProductRecommendations.ts` |
| `gcTime: 30 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProducts.ts` |
| `gcTime: 60 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProducts.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProducts.ts` |
| `staleTime: 15 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProducts.ts` |
| `gcTime: 10 * 60 * 1000, // 10 minutos` | `recovery/src-legacy/src/hooks/useProductsByMaterial.ts` |
| `staleTime: 2 * 60 * 1000, // 2 minutos` | `recovery/src-legacy/src/hooks/useProductsByMaterial.ts` |
| `gcTime: 120 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProductsLightweight.ts` |
| `staleTime: 30 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProductsLightweight.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useProdutoRamoAtividade.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/usePromoSalesRanking.ts` |
| `const [validUntil, setValidUntil] = useState(format(addDays(new Date(), 7), 'yyyy-MM-dd'));` | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| `setValidUntil(quote.valid_until \|\| format(addDays(new Date(), 30), 'yyyy-MM-dd'));` | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| `return sum + (end - start) / (1000 * 60 * 60 * 24);` | `recovery/src-legacy/src/hooks/useQuoteFunnel.ts` |
| `gcTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useRBAC.tsx` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useRBAC.tsx` |
| `setTimeout(() => { if (lastAddedRef.current === productId) { lastAddedRef.current = null; } }, 1000);` | `recovery/src-legacy/src/hooks/useRecentlyViewed.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useSalesHistory.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useSalesHistoryMacro.ts` |
| `return new Date(now.getTime() + 24 * 60 * 60 * 1000);` | `recovery/src-legacy/src/hooks/useScheduledReports.ts` |
| `return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);` | `recovery/src-legacy/src/hooks/useScheduledReports.ts` |
| `gcTime: 30 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useSimilarProducts.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useSimilarProducts.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| `setTimeout(() => { saveToCloudMutation.mutate(updated); }, 2000);` | `recovery/src-legacy/src/hooks/useSimulatorPreferences.ts` |
| `staleTime: 5 * 60 * 1000, // 5 minutes` | `recovery/src-legacy/src/hooks/useSimulatorPreferences.ts` |
| `gcTime: 120 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useSparklineSales.tsx` |
| `staleTime: 60 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useSparklineSales.tsx` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useStockHistory.ts` |
| `staleTime: 30 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useStockHistory.ts` |
| `{ enabled: !!product && !!categoryName, staleTime: 10 * 60 * 1000 }` | `recovery/src-legacy/src/hooks/useSupplierComparison.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useSupplierFiscalData.ts` |
| `staleTime: 60 * 60 * 1000, // 1h cache — supplier names rarely change` | `recovery/src-legacy/src/hooks/useSupplierNames.ts` |
| `staleTime: 10 * 60 * 1000, // 10 min cache` | `recovery/src-legacy/src/hooks/useSupplierSalesRanking.ts` |
| `staleTime: 10 * 60 * 1000, // 10 min cache` | `recovery/src-legacy/src/hooks/useSupplierTrust.ts` |
| `gcTime: 30 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useVariantStock.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useVariantStock.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/useVariantSupplierSources.ts` |
| `const aRecency = 1 / (1 + (now - a.lastUsed.getTime()) / (1000 * 60 * 60 * 24));` | `recovery/src-legacy/src/hooks/useVoiceCommandHistory.ts` |
| `const bRecency = 1 / (1 + (now - b.lastUsed.getTime()) / (1000 * 60 * 60 * 24));` | `recovery/src-legacy/src/hooks/useVoiceCommandHistory.ts` |
| `staleTime: 10 * 60 * 1000,` | `recovery/src-legacy/src/hooks/gravacao/useFornecedoresGravacao.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/hooks/gravacao/useVariantesGravacao.ts` |
| `staleTime: 5 * 60 * 1000,` | `recovery/src-legacy/src/pages/ProductDetail.tsx` |
| `s.setValidUntil(data.validUntil \|\| format(addDays(new Date(), 30), 'yyyy-MM-dd'));` | `recovery/src-legacy/src/pages/QuoteBuilderPage.tsx` |
| `setTimeout(() => { navigate('/'); }, 3000);` | `recovery/src-legacy/src/pages/ResetPassword.tsx` |
| `startDate = subMonths(startOfMonth(now), 11);` | `recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts` |
| `startDate = subMonths(startOfMonth(now), 2);` | `recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts` |
| `const timer = setTimeout(() => setAnnouncement(null), 1000);` | `src/components/a11y/AccessibilityProvider.tsx` |
| `const timer = setTimeout(() => setAssertiveMessage(''), 1000);` | `src/components/a11y/AriaLive.tsx` |
| `const timer = setTimeout(() => setPoliteMessage(''), 1000);` | `src/components/a11y/AriaLive.tsx` |
| `const timer = setTimeout(() => setProgressMessage(''), 1500);` | `src/components/a11y/AriaLive.tsx` |
| `const timer = setTimeout(() => setStatusMessage(''), 1000);` | `src/components/a11y/AriaLive.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/access/DevAccessDeniedPage.tsx` |
| `const t = setTimeout(() => setHighlightId(null), 2500);` | `src/components/admin/connections/ConnectionTestHistoryPanel.tsx` |
| `const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;` | `src/components/admin/connections/ConnectionTimelineDrawer.tsx` |
| `setTimeout(() => setCopied(false), 1500);` | `src/components/admin/connections/FieldSourceDrillDownDialog.tsx` |
| `const dayMs = 24 * 60 * 60 * 1000;` | `src/components/admin/connections/InboundEventsPanel.tsx` |
| `const since = new Date(Date.now() - PERIOD_HOURS[period] * 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/InboundEventsPanel.tsx` |
| `const maxMs = FULL_SCOPE_MAX_TTL_DAYS * 24 * 60 * 60 * 1000;` | `src/components/admin/connections/IssueMcpKeyForm.tsx` |
| `const days = Math.floor(ms / (24 * 60 * 60 * 1000));` | `src/components/admin/connections/McpTab.tsx` |
| `const t = window.setTimeout(() => { ping(); }, 1200);` | `src/components/admin/connections/SecretsManagerHealthPanel.tsx` |
| `const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/pendingDestructiveCounts.ts` |
| `const sinceLastHour = new Date(Date.now() - 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/pendingDestructiveCounts.ts` |
| `const TTL_MS = 30 * 60 * 1000; // 30 minutos` | `src/components/admin/connections/useFocusContext.ts` |
| `const WINDOW_MS = 72 * 60 * 60 * 1000;` | `src/components/admin/connections/useIncidentTimeline72h.ts` |
| `const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/useIntegrationsHealthCard.ts` |
| `const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/useIntegrationsHealthCard.ts` |
| `const sinceLastHour = new Date(Date.now() - 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/useIntegrationsHealthCard.ts` |
| `const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/usePulseBarStatus.ts` |
| `const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/usePulseBarStatus.ts` |
| `const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/connections/useRecentIncidents.ts` |
| `normTimerRef.current = setTimeout(() => setLastNormalization(null), 4000);` | `src/components/admin/connections/useSecretField.ts` |
| `const SNOOZE_MS = 60 * 60 * 1000; // 1h` | `src/components/admin/connections/useSeverityChangeNotifier.ts` |
| `staleTime: 10 * 60 * 1000,` | `src/components/admin/personalization/usePersonalizationData.ts` |
| `staleTime: 10 * 60 * 1000,` | `src/components/admin/personalization-manager/usePersonalizationManager.ts` |
| `staleTime: 10 * 60 * 1000,` | `src/components/admin/product-groups/useProductGroups.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/ProductMaterialsSection.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/ProductRamosSection.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/ProductTagsSection.tsx` |
| `staleTime: 2 * 60 * 1000,` | `src/components/admin/products/ProductVariationAxesConfig.tsx` |
| `staleTime: 2 * 60 * 1000,` | `src/components/admin/products/useProductVariants.ts` |
| `Date.now() - draft.savedAt > 24 * 60 * 60 * 1000 \|\|` | `src/components/admin/products/hooks/useProductFormDraft.ts` |
| `staleTime: 2 * 60 * 1000,` | `src/components/admin/products/image-gallery/useProductImageGallery.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/image-gallery/useProductImageGallery.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/kit-components/ComponentMediaManager.tsx` |
| `gcTime: 15 * 60 * 1000,` | `src/components/admin/products/kit-components/PrintAreasManager.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/kit-components/PrintAreasManager.tsx` |
| `gcTime: 15 * 60 * 1000,` | `src/components/admin/products/kit-components/ProductKitComponentsSection.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/kit-components/ProductKitComponentsSection.tsx` |
| `const diff = Math.round((new Date(expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24));` | `src/components/admin/products/sections/ProductFlagsSection.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/admin/products/sections/engraving/useEngravingWizard.ts` |
| `setTimeout(() => { cleanup(); resolve(null); }, 10000);` | `src/components/admin/products/video-gallery/types.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/video-gallery/useProductVideoGallery.ts` |
| `staleTime: 2 * 60 * 1000,` | `src/components/admin/products/video-gallery/useVideoGalleryLookups.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/products/video-gallery/useVideoGalleryLookups.ts` |
| `const next = new Date(base.getTime() + 24 * 60 * 60 * 1000);` | `src/components/admin/security/ActiveIpsList.tsx` |
| `const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/security/AnomalyCards.tsx` |
| `const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/security/AutoDefenseTab.tsx` |
| `const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/security/HardeningTrendChart.tsx` |
| `const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/security/TopOffenderIpsCard.tsx` |
| `const days = Math.floor(ms / (24 * 60 * 60 * 1000));` | `src/components/admin/security/keys/McpKeyRow.tsx` |
| `const maxMs = FULL_SCOPE_MAX_TTL_DAYS * 24 * 60 * 60 * 1000;` | `src/components/admin/security/keys/UpdateMcpKeyDialog.tsx` |
| `setTimeout(() => setCopied(null), 1500);` | `src/components/admin/telemetry/BridgeCallDetailDrawer.tsx` |
| `c1h: countInWindow(rows, source, 60 * 60 * 1000),` | `src/components/admin/telemetry/QuoteBuilderHandoffCard.tsx` |
| `c24h: countInWindow(rows, source, 24 * 60 * 60 * 1000),` | `src/components/admin/telemetry/QuoteBuilderHandoffCard.tsx` |
| `c7d: countInWindow(rows, source, 7 * 24 * 60 * 60 * 1000),` | `src/components/admin/telemetry/QuoteBuilderHandoffCard.tsx` |
| `const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();` | `src/components/admin/telemetry/QuoteBuilderHandoffCard.tsx` |
| `'1h': 5 * 60 * 1000,` | `src/components/admin/telemetry/TelemetryCharts.tsx` |
| `'24h': 60 * 60 * 1000,` | `src/components/admin/telemetry/TelemetryCharts.tsx` |
| `'6h': 30 * 60 * 1000,` | `src/components/admin/telemetry/TelemetryCharts.tsx` |
| `'7d': 6 * 60 * 60 * 1000,` | `src/components/admin/telemetry/TelemetryCharts.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/bi/BundleSuggestions.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/bi/ClientLookalikes.tsx` |
| `staleTime: 15 * 60 * 1000,` | `src/components/cart/CartCompanyPicker.tsx` |
| `staleTime: 15 * 60 * 1000,` | `src/components/cart/CartCompanyPickerDialog.tsx` |
| `closeTimerRef.current = setTimeout(() => { if (mountedRef.current) { onOpenChange(false); onDone?.(); } }, 1000);` | `src/components/catalog/BulkAddToCartModal.tsx` |
| `staleTime: 30 * 60 * 1000,` | `src/components/collections/CollectionsEmptyStateSmart.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/collections/CollectionsHeatmap.tsx` |
| `days === 0 ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();` | `src/components/collections/ShareCollectionPublicDialog.tsx` |
| `window.setTimeout(() => setCopied(false), 2000);` | `src/components/collections/ShareCollectionPublicDialog.tsx` |
| `const CACHE_TTL_MS = 30 * 60 * 1000;` | `src/components/compare/AIComparisonAdvisor.tsx` |
| `const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();` | `src/components/compare/PriceSparkline.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/compare/SimilarProductsRail.tsx` |
| `this.copyTimer = setTimeout(() => { this.copyTimer = null; this.setState({ copied: false }); }, 2000);` | `src/components/errors/EnhancedErrorBoundary.tsx` |
| `setTimeout(() => setCopiedId(null), 2000);` | `src/components/expert/chat/useExpertChat.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/components/favorites/FavoritesClientPicker.tsx` |
| `staleTime: 30 * 60 * 1000,` | `src/components/favorites/FavoritesEmptyStateSmart.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/favorites/FavoritesHeatmap.tsx` |
| `const WINDOW_MS = 5 * 60 * 1000;` | `src/components/intelligence/RealtimeBadge.tsx` |
| `const horizon = now + FUTURE_STOCK_WINDOW_DAYS * 24 * 60 * 60 * 1000;` | `src/components/inventory/StockDashboard.tsx` |
| `setTimeout(() => setLastError(null), 3000);` | `src/components/kit-builder/ItemSelector.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/kit-builder/KitMakerLanding.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/kit-builder/VariantSelector.tsx` |
| `staleTime: 2 * 60 * 1000,` | `src/components/mockup/MockupClientSelector.tsx` |
| `(Date.now() - new Date(mockup.created_at).getTime()) / (1000 * 60 * 60 * 24);` | `src/components/mockup/MockupHistoryPanel.tsx` |
| `const timer = setTimeout(() => setShowSuccess(false), 2400);` | `src/components/mockup/MockupResultCard.tsx` |
| `.createSignedUrl(storagePath, 7 * 24 * 60 * 60);` | `src/components/mockup/approval/OffscreenLayoutCapture.tsx` |
| `setTimeout(resolve, 8000);` | `src/components/mockup/approval/OffscreenLayoutCapture.tsx` |
| `const timer = setTimeout(() => setShouldShake(false), 1000);` | `src/components/notifications/NotificationDrawer.tsx` |
| `window.setTimeout(() => el.removeAttribute('data-jump-flash'), 1500);` | `src/components/notifications/NotificationsBadgeStatsPanel.tsx` |
| `setTimeout(() => URL.revokeObjectURL(url), 1000);` | `src/components/notifications/badge-stats/utils.ts` |
| `staleTime: 10 * 60 * 1000, // 10 minutos` | `src/components/personalization/TechniqueSelector.tsx` |
| `cursorTimer.current = setTimeout(() => setCursorHidden(true), 3000);` | `src/components/presentation/PresentationMode.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/pricing/ProductPriceSimulator.tsx` |
| `setTimeout(() => setCopied(null), 2000);` | `src/components/pricing/simulator/MultiEngravingResult.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/products/CloseoutBadge.tsx` |
| `(1000 * 60 * 60 * 24),` | `src/components/products/FutureStockModal.tsx` |
| `return !isBefore(entryDate, todayStart) && isBefore(entryDate, addDays(todayStart, 31));` | `src/components/products/FutureStockModal.tsx` |
| `return !isBefore(entryDate, todayStart) && isBefore(entryDate, addDays(todayStart, 8));` | `src/components/products/FutureStockModal.tsx` |
| `return !isBefore(entryDate, todayStart) && isBefore(entryDate, addDays(todayStart, 91));` | `src/components/products/FutureStockModal.tsx` |
| `setTimeout(() => { setIsAdded(false); setIsOpen(false); setQuantity(minQuantity); setSelectedVariant(undefined); setCreatingNewCart(false); }, 1200);` | `src/components/products/QuickAddToQuote.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/products/RelatedProducts.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/products/ShareActions.tsx` |
| `const DRAFT_TTL_MS = 1000 * 60 * 60 * 24; // 24h` | `src/components/products/customization/LocationPanel.tsx` |
| `controlsTimeoutRef.current = window.setTimeout(() => { if (isPlaying) setShowControls(false); }, 2800);` | `src/components/products/gallery/usePromoFlixPlayer.ts` |
| `setTimeout(() => setCopied(false), 1500);` | `src/components/products/kit-composition/KitComponentCard.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/quotes/CompanyContactSelector.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/quotes/CompanyContactSelector.tsx` |
| `setTimeout(() => triggerPrint('watchdog'), 3000);` | `src/components/quotes/PdfGenerationDialog.tsx` |
| `idleTimerRef.current = setTimeout(() => { if (mountedRef.current) setStatus('idle'); }, 2000);` | `src/components/quotes/QuoteAutoSave.tsx` |
| `staleTime: 15 * 60 * 1000,` | `src/components/quotes/company-contact/CompanySearchDropdown.tsx` |
| `staleTime: 2 * 60 * 1000,` | `src/components/quotes/company-contact/CompanySearchDropdown.tsx` |
| `const timer = setTimeout(() => setBootingTimedOut(true), 10000);` | `src/components/search/VoiceSearchOverlay.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/security/TwoFactorSetup.tsx` |
| `const buffer = 5 * 60 * 1000;` | `src/contexts/AuthContext.tsx` |
| `const warningTime = timeToExpiry - 2 * 60 * 1000;` | `src/contexts/AuthContext.tsx` |
| `return Math.max(0, Math.floor((Date.now() - updated) / (1000 * 60 * 60 * 24)));` | `src/hooks/useReplenishments.ts` |
| `staleTime: 2 * 60 * 1000,` | `src/hooks/useReplenishments.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/useReplenishments.ts` |
| `gcTime: 15 * 60 * 1000,` | `src/hooks/admin/useBackendDiagnostic.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/admin/useBackendDiagnostic.ts` |
| `staleTime: 30 * 60 * 1000,` | `src/hooks/admin/useBackendTable.ts` |
| … +639 linhas — lista completa em `context.json` | |

### H.3 Limites de paginação

| Limite | Arquivo |
|---|---|
| 50 | `recovery/RealtimeMessagesExample.tsx` |
| 50 | `recovery/src-legacy/src/components/admin/CatalogQualityDashboard.tsx` |
| 1 | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| 50 | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| 1 | `recovery/src-legacy/src/hooks/useCollections.ts` |
| 1 | `recovery/src-legacy/src/hooks/useComparisonSync.ts` |
| 1 | `recovery/src-legacy/src/hooks/useDevAccessAudit.ts` |
| 1 | `recovery/src-legacy/src/hooks/useDiscountApproval.ts` |
| 50 | `recovery/src-legacy/src/hooks/useDuplicateKitDetector.ts` |
| 1 | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| 30 | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| 50 | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| 3 | `recovery/src-legacy/src/hooks/useProductInsights.ts` |
| 20 | `recovery/src-legacy/src/hooks/useProductRecommendations.ts` |
| 200 | `recovery/src-legacy/src/hooks/useQuoteHistory.ts` |
| 200 | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| 500 | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| 1 | `recovery/src-legacy/src/hooks/useQuoteVersions.ts` |
| 500 | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| 50 | `recovery/src-legacy/src/hooks/useRoleMigration.ts` |
| 5000 | `recovery/src-legacy/src/hooks/useSalesHistory.ts` |
| 2000 | `recovery/src-legacy/src/hooks/useSalesHistoryMacro.ts` |
| 5000 | `recovery/src-legacy/src/hooks/useSalesHistoryMacro.ts` |
| 50 | `recovery/src-legacy/src/hooks/useSimilarKits.ts` |
| 50 | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| 50 | `recovery/src-legacy/src/hooks/useWorkspaceNotifications.tsx` |
| 100 | `recovery/src-legacy/src/pages/RateLimitDashboardPage.tsx` |
| 1 | `recovery/src-legacy/src/pages/SystemStatusPage.tsx` |
| 1 | `src/components/admin/DiscountApprovalHeaderBadge.tsx` |
| 100 | `src/components/admin/DiscountNotificationFilterPanel.tsx` |
| 100 | `src/components/admin/MockupPromptManager.tsx` |
| 1 | `src/components/admin/connections/ConnectionErrorDetailsDialog.tsx` |
| 50 | `src/components/admin/connections/ConnectionTimelineDrawer.tsx` |
| 20 | `src/components/admin/connections/ExternalConnectionsSyncLogPanel.tsx` |
| 500 | `src/components/admin/connections/InboundEventsPanel.tsx` |
| 1 | `src/components/admin/connections/LastSyncRunPanel.tsx` |
| 200 | `src/components/admin/connections/useIncidentDetails.ts` |
| 80 | `src/components/admin/connections/useIncidentTimeline72h.ts` |
| 1 | `src/components/admin/connections/useIntegrationsHealthCard.ts` |
| 1 | `src/components/admin/connections/usePulseBarStatus.ts` |
| 15 | `src/components/admin/connections/useRecentIncidents.ts` |
| 20 | `src/components/admin/connections/useRecentIncidents.ts` |
| 20 | `src/components/admin/products/ProductSearchPicker.tsx` |
| 1 | `src/components/admin/products/new-supplier/useNewSupplierForm.ts` |
| 500 | `src/components/admin/security/ActiveIpsList.tsx` |
| 1000 | `src/components/admin/security/AnomalyCards.tsx` |
| 20 | `src/components/admin/security/AutoDefenseTab.tsx` |
| 50 | `src/components/admin/security/RecentAuditTable.tsx` |
| 20 | `src/components/admin/security/SecureUploadManager.tsx` |
| 2000 | `src/components/admin/security/TopOffenderIpsCard.tsx` |
| 50 | `src/components/admin/security/keys/McpKeyDetailsDrawer.tsx` |
| 200 | `src/components/admin/security/keys/audit/useAutoRevocations.ts` |
| 5000 | `src/components/admin/security/keys/audit/useMcpViolations.ts` |
| 200 | `src/components/admin/security/keys/audit/useStepUpAttempts.ts` |
| 5 | `src/components/admin/suppliers-manager/useSuppliersManager.ts` |
| 500 | `src/components/admin/telemetry/QuoteBuilderHandoffCard.tsx` |
| 200 | `src/components/admin/users/RoleAuditLogPanel.tsx` |
| 500 | `src/components/collections/CollectionsTrashView.tsx` |
| 5 | `src/components/compare/HistoricalPriceOverlay.tsx` |
| 60 | `src/components/compare/PriceSparkline.tsx` |
| 5 | `src/components/dashboard/RecentKitsWidget.tsx` |
| 2000 | `src/components/intelligence/HotSearchesCard.tsx` |
| 50 | `src/components/kit-builder/DiscontinuedItemsAlert.tsx` |
| 100 | `src/components/kit-builder/KitSmartSuggestions.tsx` |
| 1 | `src/components/layout/SidebarReorganized.tsx` |
| 1 | `src/components/products/ProductPersonalizationRules.tsx` |
| 50 | `src/components/quotes/MarginInsightBadge.tsx` |
| 5 | `src/components/search/useGlobalSearch.ts` |
| 10 | `src/components/security/useSecurityData.ts` |
| 20 | `src/components/security/useSecurityData.ts` |
| 1 | `src/hooks/admin/useBackendTable.ts` |
| 1 | `src/hooks/admin/useDevAccessAudit.ts` |
| 200 | `src/hooks/admin/useDeviceDetection.ts` |
| 800 | `src/hooks/admin/useImageCoverageTrend.ts` |
| 100 | `src/hooks/admin/useKillSwitchObservability.ts` |
| 50 | `src/hooks/admin/useRoleMigration.ts` |
| 30 | `src/hooks/admin/useSpotHealthLog.ts` |
| 10 | `src/hooks/admin/useWorkflows.ts` |
| 1 | `src/hooks/auth/useAccessSecurity.ts` |
| 50 | `src/hooks/auth/useAccessSecurity.ts` |
| 1 | `src/hooks/collections/useB2bCollections.ts` |
| 1 | `src/hooks/collections/useCollections.ts` |
| 100 | `src/hooks/collections/useExternalCollections.ts` |
| 500 | `src/hooks/collections/useExternalCollections.ts` |
| 5000 | `src/hooks/collections/useExternalCollections.ts` |
| 1 | `src/hooks/comparison/useComparisonSync.ts` |
| 500 | `src/hooks/crm/useCrmDeals.ts` |
| 1 | `src/hooks/intelligence/useContextualSuggestions.ts` |
| 1 | `src/hooks/intelligence/useGoldSyncStatus.ts` |
| 30 | `src/hooks/intelligence/useMagicUpState.helpers.ts` |
| 50 | `src/hooks/intelligence/useMagicUpState.helpers.ts` |
| 5000 | `src/hooks/intelligence/useSalesHistory.ts` |
| 2000 | `src/hooks/intelligence/useSalesHistoryMacro.ts` |
| 5000 | `src/hooks/intelligence/useSalesHistoryMacro.ts` |
| 50 | `src/hooks/kit-builder/useDuplicateKitDetector.ts` |
| 50 | `src/hooks/kit-builder/useSimilarKits.ts` |
| 1 | `src/hooks/mockup/mockupGenerationService.ts` |
| 20 | `src/hooks/mockup/mockupGenerationService.ts` |
| 0 | `src/hooks/products/useNovelties.helpers.ts` |
| 50 | `src/hooks/products/usePackagingCoverage.ts` |
| 1000 | `src/hooks/products/usePrintPositionPhotos.ts` |
| 1000 | `src/hooks/products/useProductFaqs.ts` |
| 50 | `src/hooks/products/useProductFaqs.ts` |
| 3 | `src/hooks/products/useProductInsights.ts` |
| 20 | `src/hooks/products/useProductRecommendations.ts` |
| 0 | `src/hooks/products/useProductsColorsBatch.ts` |
| 1 | `src/hooks/products/useSeoAuditSnapshot.ts` |
| 50 | `src/hooks/products/useSimilarProducts.ts` |
| 1000 | `src/hooks/products/useSimilarityGroups.ts` |
| 8 | `src/hooks/products/useSimilarityGroups.ts` |
| 1 | `src/hooks/products/useSupplierFiscalData.ts` |
| 200 | `src/hooks/products/useSupplierFiscalData.ts` |
| 5 | `src/hooks/products/useSupplierFiscalData.ts` |
| 1000 | `src/hooks/products/useSupplierPropertyMappings.ts` |
| 200 | `src/hooks/products/useVariantSupplierSources.ts` |
| 1 | `src/hooks/quotes/useDiscountApproval.ts` |
| 50 | `src/hooks/quotes/useNextQuoteNumberPreview.ts` |
| 200 | `src/hooks/quotes/useQuoteHistory.ts` |
| 200 | `src/hooks/quotes/useQuoteTemplates.ts` |
| 500 | `src/hooks/quotes/useQuoteTemplates.ts` |
| 1 | `src/hooks/quotes/useQuoteVersions.ts` |
| 1 | `src/hooks/simulation/useGravacaoV2.ts` |
| 100 | `src/hooks/simulation/useGravacaoV2.ts` |
| 1 | `src/hooks/simulation/usePrintAreas.ts` |
| 100 | `src/hooks/simulation/usePrintAreas.ts` |
| 50 | `src/hooks/simulation/usePrintAreas.ts` |
| 50 | `src/hooks/simulation/useSimulation.ts` |
| 100 | `src/hooks/simulation/useTechniquePricing.ts` |
| 20 | `src/hooks/simulator/useWizardDrafts.ts` |
| 200 | `src/hooks/stock/useStockNotes.ts` |
| 0 | `src/hooks/ui/useWorkspaceNotifications.tsx` |
| 1 | `src/lib/cloud-status.ts` |
| 1 | `src/lib/crm-db.ts` |
| 1 | `src/lib/external-db-prewarm.ts` |
| 1 | `src/lib/external-db/rpc-native.ts` |
| 0 | `src/lib/supabase/rls-validator.ts` |
| 1 | `src/lib/supabase/rls-validator.ts` |
| 2000 | `src/pages/admin/AdminCloudflareImagesPage.tsx` |
| 100 | `src/pages/admin/AdminSegurancaAcessoPage.tsx` |
| 200 | `src/pages/admin/AdminSegurancaAcessoPage.tsx` |
| 1000 | `src/pages/admin/KitTemplatesMetricsPage.tsx` |
| 50 | `src/pages/admin/OwnershipAuditAdminPage.tsx` |
| 500 | `src/pages/admin/RlsDenialsAdminPage.tsx` |
| 1 | `src/pages/admin/RolePermissionsPage.tsx` |
| 20 | `src/pages/admin/SellerDiscountLimitsAdminPage.tsx` |
| 2000 | `src/pages/admin/ai-usage/MarketIntelInsightsUsagePanel.tsx` |
| 10 | `src/pages/admin/telemetry/useHighLimitTelemetry.ts` |
| 1000 | `src/pages/admin/telemetry/useOptimizationMetrics.ts` |
| 2000 | `src/pages/admin/telemetry/useProductsListingLatencyAlert.ts` |
| 5000 | `src/pages/admin/telemetry/useResolveProductsSelectComparison.ts` |
| 500 | `src/pages/admin/telemetry/useTelemetryData.ts` |
| 100 | `src/pages/system/RateLimitDashboardPage.tsx` |
| 1 | `src/pages/system/SystemStatusPage.tsx` |
| 20 | `src/pages/system/SystemStatusPage.tsx` |
| 200 | `src/services/magazineUserTemplatesService.ts` |
| 500 | `src/services/quoteService.ts` |
| 1 | `supabase/functions/_shared/crm-seller-identity.ts` |
| 2 | `supabase/functions/_shared/crm-seller-identity.ts` |
| 1000 | `supabase/functions/anonymize-user/index.ts` |
| 1 | `supabase/functions/audit-suite/index.ts` |
| 1 | `supabase/functions/collections-watcher/index.ts` |
| 500 | `supabase/functions/comparison-price-watcher/index.ts` |
| 1 | `supabase/functions/connection-tester/index.ts` |
| 50 | `supabase/functions/connection-tester/index.ts` |
| 1 | `supabase/functions/connections-health-check/index.ts` |
| 1 | `supabase/functions/connections-hub-audit/index.ts` |
| 1 | `supabase/functions/crm-db-bridge/index.ts` |
| 2 | `supabase/functions/crm-db-bridge/index.ts` |
| 1 | `supabase/functions/detect-new-device/index.ts` |
| 1000 | `supabase/functions/e2e-cleanup/index.ts` |
| 10 | `supabase/functions/expert-chat/index.ts` |
| 1000 | `supabase/functions/expert-chat/index.ts` |
| 120 | `supabase/functions/expert-chat/index.ts` |
| 15 | `supabase/functions/expert-chat/index.ts` |
| 200 | `supabase/functions/expert-chat/index.ts` |
| 1 | `supabase/functions/external-db-inspect/index.ts` |
| 1 | `supabase/functions/favorites-watcher/index.ts` |
| 1 | `supabase/functions/health-check/index.ts` |
| 2000 | `supabase/functions/market-intelligence-insights/index.ts` |
| 100 | `supabase/functions/process-scheduled-reports/index.ts` |
| 500 | `supabase/functions/quote-followup-reminders/index.ts` |
| 1 | `supabase/functions/rls-integration-tests/index.ts` |
| 100 | `supabase/functions/secrets-manager/index.ts` |
| 500 | `supabase/functions/send-digest/index.ts` |
| 20 | `supabase/functions/send-scheduled-reports/index.ts` |
| 1000 | `supabase/functions/sync-external-db/index.ts` |
| 1 | `supabase/functions/validate-access/index.ts` |
| 50 | `supabase/functions/visual-search/index.ts` |
| 0 | `supabase/migrations/20260618154428_fix_a_fn_get_product_intelligence_all.sql` |
| 0 | `supabase/migrations/20261209220000_comentarios_catalogo_orfaos.sql` |

## I. Regras implícitas em mensagens de erro/validação

| Mensagem | Arquivo |
|---|---|
|  className= | `_resgate/2026-12-14/SecurityLevelsCard.tsx` |
|  className= | `_resgate/2026-12-14/SecurityLevelsCard2.tsx` |
| dsn_nao_permitido | `api/monitoring.ts` |
| envelope_vazio | `api/monitoring.ts` |
| method_not_allowed | `api/monitoring.ts` |
|              className= | `docs/agentes/resgates/quote-comments/codigo/QuoteCommentsSection.tsx` |
| Comment insert returned no row | `docs/agentes/resgates/quote-comments/codigo/useQuoteComments.ts` |
| Comment not found or delete not permitted | `docs/agentes/resgates/quote-comments/codigo/useQuoteComments.ts` |
| Comment not found or update not permitted | `docs/agentes/resgates/quote-comments/codigo/useQuoteComments.ts` |
| Cannot verify disposable-container ownership; no container was removed. | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| Could not start the disposable PostgreSQL 17 container:  | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| Disposable PostgreSQL did not become ready within 30 seconds. | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| Disposable-container label mismatch; no container was removed. | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| Failed to remove the owned disposable PostgreSQL container:  | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| Local Docker daemon is unavailable:  | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| concurrent delete did not reach synchronization marker | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| concurrent delete failed:  | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| concurrent insert did not reach synchronization marker | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| concurrent insert failed:  | `docs/agentes/resgates/quote-comments/testes-sql/run-tests.py` |
| [auth.setup] E21 — login falhou em CI: ${reason} | `e2e/fixtures/auth.setup.ts` |
| [auth.setup] E21 — modo estrito: E2E_USER_EMAIL/E2E_USER_PASSWORD ausentes em CI.\n | `e2e/fixtures/auth.setup.ts` |
| Test failed due to console errors:\n${allErrors.join( | `e2e/fixtures/test-base.ts` |
| Test failed due to critical console warnings:\n${criticalWarnings.join( | `e2e/fixtures/test-base.ts` |
| [requireAuth] E21 — modo estrito: ${reason} em CI. | `e2e/fixtures/test-base.ts` |
| [requireAuth] sessão canônica ausente, inválida ou expirada após auth.setup em CI. | `e2e/fixtures/test-base.ts` |
| [requireLiveDatabaseAuth] ${reason}:  | `e2e/fixtures/test-base.ts` |
| E2E_TEST_PREFIX não permite escopo canônico: ${JSON.stringify(scoped)} | `e2e/fixtures/test-user.ts` |
| E2E_USER_EMAIL não definido — defina nas envs antes de rodar specs autenticados. | `e2e/fixtures/test-user.ts` |
| E2E_USER_PASSWORD não definido. | `e2e/fixtures/test-user.ts` |
| Não foi possível resolver o user_id do usuário de teste — confirme que o storageState autenticado foi carregado e que a página está na origin do app. | `e2e/fixtures/test-user.ts` |
| [loginAs] E21 — modo estrito: E2E_${role.toUpperCase()}_EMAIL/PASSWORD ausentes em CI. | `e2e/helpers/auth.ts` |
| [loginViaUI] Timeout aguardando redirect pós-login.\n | `e2e/helpers/auth.ts` |
| setupAuthedWithCarts:  | `e2e/helpers/cart-setup.ts` |
| Duplicate request detected for ${url} within ${window}ms | `e2e/helpers/consistency.ts` |
| [e2e-resources] ${context} name= | `e2e/helpers/e2e-resources.ts` |
| Nenhum dos seletores visível: ${selectors.join( | `e2e/helpers/forms.ts` |
| [magazine-cleanup] não excluiu a revista ${magazineId}: ${lastError} | `e2e/helpers/magazine-cleanup.ts` |
| [E193] ${violations.length} requisi??o(?es) ao Supabase de produ??o em E2E_MOCK_AUTH:  | `e2e/helpers/mock-auth.ts` |
| Console errors detected:\n${errors.map((e) => e.text).join( | `e2e/helpers/nav.ts` |
| [quotes-layout mirror] divergente do SSOT em  | `e2e/helpers/quotes-layout.ts` |
| JWT expirado | `e2e/helpers/quotes-status-seed.ts` |
| JWT issuer inválido: esperado ${expectedIssuer} | `e2e/helpers/quotes-status-seed.ts` |
| JWT malformado | `e2e/helpers/quotes-status-seed.ts` |
| JWT sem audience authenticated | `e2e/helpers/quotes-status-seed.ts` |
| JWT sem issuer | `e2e/helpers/quotes-status-seed.ts` |
| JWT sub diverge do usuário da sessão | `e2e/helpers/quotes-status-seed.ts` |
| formato desconhecido | `e2e/helpers/quotes-status-seed.ts` |
| role=${payload.role ??  | `e2e/helpers/quotes-status-seed.ts` |
| seed auth falhou: ${detail} | `e2e/helpers/quotes-status-seed.ts` |
| seed auth falhou: anon key ausente | `e2e/helpers/quotes-status-seed.ts` |
| seed auth falhou: organização do usuário não encontrada | `e2e/helpers/quotes-status-seed.ts` |
| seed auth falhou: publishable/anon key inválida (${detail}) | `e2e/helpers/quotes-status-seed.ts` |
| seed auth falhou: sb_secret não pode ser usada no browser | `e2e/helpers/quotes-status-seed.ts` |
| seed auth falhou: sessão canônica ausente em ${storageKey} | `e2e/helpers/quotes-status-seed.ts` |
| seed insert em lote falhou (${insertResp.status}): ${errBody.slice(0, 160)} | `e2e/helpers/quotes-status-seed.ts` |
| seed lookup atingiu o limite de ${maxRows} quotes E2E; execute o cleanup antes de continuar | `e2e/helpers/quotes-status-seed.ts` |
| seed lookup falhou (${response.status}): ${detail.slice(0, 160)} | `e2e/helpers/quotes-status-seed.ts` |
| seed recusou E2E_TEST_PREFIX inseguro: ${JSON.stringify(testPrefix)} | `e2e/helpers/quotes-status-seed.ts` |
| sessão mock não pode acessar o PostgREST real | `e2e/helpers/quotes-status-seed.ts` |
| [e2e] ${envVar} não definida. Este spec fala direto com o banco e NUNCA deve  | `e2e/helpers/require-env-base-url.ts` |
| [e2e] VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY não definida.  | `e2e/helpers/require-env-base-url.ts` |
| [totp] segredo base32 inválido | `e2e/helpers/totp.ts` |
| [gotoWithRetry] falhou ao navegar para  | `e2e/helpers/waits.ts` |
| [pollUntil] condição não satisfeita em ${timeout}ms | `e2e/helpers/waits.ts` |
| [retry] falhou após ${attempts} tentativas | `e2e/helpers/waits.ts` |
| [waitForTestIdHidden] testid= | `e2e/helpers/waits.ts` |
| [waitForTestIdVisible] testid= | `e2e/helpers/waits.ts` |
| ).or(page.getByText(/erro\|indispon\|tente novamente/i)).first()).toBeVisible({           timeout: 10_000,         });       }     });      test(label( | `e2e/routes/_factories.ts` |
| ).or(page.getByText(/inválid\|erro\|falhou/i)).first().isVisible({ timeout: 8000 }).catch(() => false);       expect(ok).toBe(true);     });      test(label( | `e2e/routes/_factories.ts` |
| ❌ Erro crítico: Rotas não resolvidas detectadas para o papel [${role}]: ${unresolved.join( | `e2e/scripts/generate-fixtures.ts` |
| Não foi possível copiar | `recovery/src-legacy/src/components/admin/telemetry/BridgeCallDetailDrawer.tsx` |
| Falha ao copiar | `recovery/src-legacy/src/components/admin/telemetry/EdgeFunctionLogsPanel.tsx` |
| ; import { Badge } from  | `recovery/src-legacy/src/components/admin/telemetry/PlatformFailureAlertBanner.tsx` |
| Erro ao gerar link: ${(e as Error).message} | `recovery/src-legacy/src/components/collections/ShareCollectionDialog.tsx` |
| Erro ao revogar: ${(e as Error).message} | `recovery/src-legacy/src/components/collections/ShareCollectionDialog.tsx` |
| Erro ao gerar link | `recovery/src-legacy/src/components/compare/ShareComparisonDialog.tsx` |
| Falha ao gerar link público | `recovery/src-legacy/src/components/compare/ShareComparisonDialog.tsx` |
| Faça login para compartilhar | `recovery/src-legacy/src/components/compare/ShareComparisonDialog.tsx` |
| Erro ao exportar CSV: ${(e as Error).message} | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| Erro ao exportar JSON: ${(e as Error).message} | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| Erro ao exportar PDF: ${(e as Error).message} | `recovery/src-legacy/src/components/favorites/ExportFavoritesButton.tsx` |
| Falha ao copiar link | `recovery/src-legacy/src/components/quotes/QuoteRowQuickActions.tsx` |
| Créditos de IA esgotados. Contate o administrador. | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| Erro ao gerar recomendações: ${response.status} ${errText} | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| Limite de requisições excedido. Tente novamente em alguns minutos. | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| Nome do cliente é obrigatório | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| Usuário não autenticado | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| É necessário fornecer pelo menos um produto | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| Cidade já cadastrada | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| Erro ao adicionar IP | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| Erro ao adicionar cidade | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| Erro ao atualizar IP | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| Erro ao atualizar cidade | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| Erro ao atualizar configurações | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| Erro ao remover IP | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| Erro ao remover cidade | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| IP já cadastrado | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| Erro ao remover | `recovery/src-legacy/src/hooks/useAdminKitTemplates.ts` |
| Erro: ${err.message} | `recovery/src-legacy/src/hooks/useAdminKitTemplates.ts` |
| Erro ao atualizar modelo | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Erro ao atualizar provider | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Erro ao atualizar roteamento | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Erro ao criar modelo | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Erro ao criar provider | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Erro ao criar roteamento | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Erro ao remover modelo | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Erro ao remover provider | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Erro ao remover roteamento | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| Not authenticated | `recovery/src-legacy/src/hooks/useAiUsage.ts` |
| Não autenticado | `recovery/src-legacy/src/hooks/useCartTemplates.ts` |
| Failed to fetch category icons: ${error.message} | `recovery/src-legacy/src/hooks/useCategoryIcons.ts` |
| Erro ao buscar grupos de cores: ${groupsResponse.error.message} | `recovery/src-legacy/src/hooks/useColorSystem.ts` |
| Erro ao buscar variações de cores: ${variationsResponse.error.message} | `recovery/src-legacy/src/hooks/useColorSystem.ts` |
| Usuário não autenticado | `recovery/src-legacy/src/hooks/useCommemorativeDates.ts` |
| Erro ao testar conexão | `recovery/src-legacy/src/hooks/useConnectionTester.ts` |
| Não foi possível carregar a lista de empresas. | `recovery/src-legacy/src/hooks/useCrmCompanies.ts` |
| Erro ao alterar destaque | `recovery/src-legacy/src/hooks/useCustomKitPersistence.ts` |
| Erro ao remover: ${err.message} | `recovery/src-legacy/src/hooks/useCustomKitPersistence.ts` |
| Erro ao salvar kit: ${err.message} | `recovery/src-legacy/src/hooks/useCustomKitPersistence.ts` |
| Usuário não autenticado | `recovery/src-legacy/src/hooks/useCustomKitPersistence.ts` |
| Erro ao responder solicitação | `recovery/src-legacy/src/hooks/useDiscountApproval.ts` |
| Erro ao solicitar aprovação | `recovery/src-legacy/src/hooks/useDiscountApproval.ts` |
| Erro Dropbox | `recovery/src-legacy/src/hooks/useDropboxFiles.ts` |
| Erro inesperado. Tente recarregar a página. | `recovery/src-legacy/src/hooks/useErrorHandler.ts` |
| Erro ao criar conversa | `recovery/src-legacy/src/hooks/useExpertConversations.tsx` |
| Erro ao excluir conversa | `recovery/src-legacy/src/hooks/useExpertConversations.tsx` |
| Erro ao atualizar: ${error.message} | `recovery/src-legacy/src/hooks/useExternalCollections.ts` |
| Erro ao criar coleção: ${error.message} | `recovery/src-legacy/src/hooks/useExternalCollections.ts` |
| Erro ao excluir: ${error.message} | `recovery/src-legacy/src/hooks/useExternalCollections.ts` |
| Erro: ${error.message} | `recovery/src-legacy/src/hooks/useExternalCollections.ts` |
| Erro ao inspecionar banco externo | `recovery/src-legacy/src/hooks/useExternalDbInspect.ts` |
| Erro ao atualizar lista: ${e.message} | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| Erro ao criar lista: ${e.message} | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| Erro ao mover: ${e.message} | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| Erro ao salvar: ${e.message} | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| Item não encontrado na lixeira | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| Nada para desfazer | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| Não é possível excluir a lista padrão | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| not-authenticated | `recovery/src-legacy/src/hooks/useFavoriteLists.ts` |
| Volume excedido | `recovery/src-legacy/src/hooks/useKitBuilder.ts` |
| Kit não definido | `recovery/src-legacy/src/hooks/useKitCollaboration.ts` |
| Kit ou usuário inválido | `recovery/src-legacy/src/hooks/useKitCollaboration.ts` |
| Usuário não encontrado para esse email | `recovery/src-legacy/src/hooks/useKitCollaboration.ts` |
| Sugestão incompleta | `recovery/src-legacy/src/hooks/useKitIdentitySuggestion.ts` |
| Erro ao clonar: ${err.message} | `recovery/src-legacy/src/hooks/useKitTemplates.ts` |
| Usuário não autenticado | `recovery/src-legacy/src/hooks/useKitTemplates.ts` |
| Erro: ${e.message} | `recovery/src-legacy/src/hooks/useKitVariants.ts` |
| Kit master não definido | `recovery/src-legacy/src/hooks/useKitVariants.ts` |
| Erro ao baixar imagem | `recovery/src-legacy/src/hooks/useMagicUpGeneration.ts` |
| Imagem gerada, mas não foi salva no histórico. | `recovery/src-legacy/src/hooks/useMagicUpGeneration.ts` |
| Erro ao carregar logo | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| Erro ao carregar produtos | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| Erro ao salvar Brand Kit | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| Erro ao salvar campanha | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| Faça login para salvar Brand Kit | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| Faça login para salvar campanhas | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| Imagem muito grande (máx. 10MB) | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| Selecione uma empresa para salvar o Brand Kit | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| Selecione uma imagem válida | `recovery/src-legacy/src/hooks/useMagicUpState.ts` |
| A imagem deve ter no máximo 5MB | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| Erro ao carregar dados. Tente novamente. | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| Erro ao carregar técnicas. Tente recarregar a página. | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| Erro ao converter imagem. Tente usar PNG ou JPG. | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| Erro ao excluir mockup | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| O produto selecionado não possui imagem | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| Por favor, selecione uma imagem válida | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| Selecione empresa, produto, técnica e faça upload de pelo menos um logo | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| Erro ao verificar senha | `recovery/src-legacy/src/hooks/usePasswordBreachCheck.tsx` |
| Solicitação não encontrada | `recovery/src-legacy/src/hooks/usePasswordResetRequests.ts` |
| Validade inválida — use 30, 60 ou 90 dias. | `recovery/src-legacy/src/hooks/useProductFreshnessOverride.ts` |
| Preencha o nome do produto antes de gerar. | `recovery/src-legacy/src/hooks/useProductSeoAI.ts` |
| Erro ao adicionar fonte | `recovery/src-legacy/src/hooks/useProductSupplierSources.ts` |
| Erro ao atualizar fonte | `recovery/src-legacy/src/hooks/useProductSupplierSources.ts` |
| Erro ao definir preferencial | `recovery/src-legacy/src/hooks/useProductSupplierSources.ts` |
| Erro ao remover fonte | `recovery/src-legacy/src/hooks/useProductSupplierSources.ts` |
| ,         requireInteraction: type ===  | `recovery/src-legacy/src/hooks/usePushNotifications.tsx` |
| Confirme os preços defasados antes de fechar o orçamento | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| Preencha os campos obrigatórios: ${missing} | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| Selecione uma empresa para salvar o rascunho. | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| Erro ao adicionar comentário | `recovery/src-legacy/src/hooks/useQuoteComments.ts` |
| Erro ao atualizar comentário | `recovery/src-legacy/src/hooks/useQuoteComments.ts` |
| Erro ao remover comentário | `recovery/src-legacy/src/hooks/useQuoteComments.ts` |
| Apenas administradores podem clonar templates entre vendedores | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| Não foi possível atualizar o template | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| Não foi possível clonar o template | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| Não foi possível criar o template | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| Não foi possível excluir o template | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| Template não encontrado | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| Você precisa estar logado para criar templates | `recovery/src-legacy/src/hooks/useQuoteTemplates.ts` |
| Erro ao criar nova versão | `recovery/src-legacy/src/hooks/useQuoteVersions.ts` |
| Orçamento não encontrado | `recovery/src-legacy/src/hooks/useQuoteVersions.ts` |
| Usuário não autenticado | `recovery/src-legacy/src/hooks/useQuoteVersions.ts` |
| Erro ao atualizar orçamento | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao atualizar status | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao carregar orçamento | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao carregar orçamentos | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao criar orçamento | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao duplicar | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao excluir orçamento | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao sincronizar | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao testar webhook | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Falha ao inserir orçamento | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Falha na conexão com N8N | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Orçamento não encontrado | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Usuário não autenticado | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| Erro ao atualizar: ${error.message} | `recovery/src-legacy/src/hooks/useRamoAtividade.ts` |
| Erro ao criar: ${error.message} | `recovery/src-legacy/src/hooks/useRamoAtividade.ts` |
| Erro ao remover: ${error.message} | `recovery/src-legacy/src/hooks/useRamoAtividade.ts` |
| Erro ao atualizar: ${error.message} | `recovery/src-legacy/src/hooks/useRamoAtividadeFilho.ts` |
| Erro ao criar: ${error.message} | `recovery/src-legacy/src/hooks/useRamoAtividadeFilho.ts` |
| Erro ao remover: ${error.message} | `recovery/src-legacy/src/hooks/useRamoAtividadeFilho.ts` |
| Não foi possível salvar o cooldown | `recovery/src-legacy/src/hooks/useRetestCooldownSetting.ts` |
| Erro ao atualizar progresso | `recovery/src-legacy/src/hooks/useSalesGoals.ts` |
| Erro ao criar meta | `recovery/src-legacy/src/hooks/useSalesGoals.ts` |
| Not authenticated | `recovery/src-legacy/src/hooks/useSalesGoals.ts` |
| Erro ao agendar relatório | `recovery/src-legacy/src/hooks/useScheduledReports.ts` |
| Erro ao atualizar relatório | `recovery/src-legacy/src/hooks/useScheduledReports.ts` |
| Erro ao excluir relatório | `recovery/src-legacy/src/hooks/useScheduledReports.ts` |
| Usuário não autenticado | `recovery/src-legacy/src/hooks/useScheduledReports.ts` |
| Erro ao listar credenciais | `recovery/src-legacy/src/hooks/useSecretsManager.ts` |
| Falha ao carregar histórico | `recovery/src-legacy/src/hooks/useSecretsManager.ts` |
| Carrinho não encontrado | `recovery/src-legacy/src/hooks/useSellerCarts.ts` |
| Item não encontrado | `recovery/src-legacy/src/hooks/useSellerCarts.ts` |
| Não autenticado | `recovery/src-legacy/src/hooks/useSellerCarts.ts` |
| Você já tem 3 carrinhos ativos. Finalize ou exclua um antes de criar outro. | `recovery/src-legacy/src/hooks/useSellerCarts.ts` |
| Erro ao definir limite de desconto | `recovery/src-legacy/src/hooks/useSellerDiscountLimits.ts` |
| Erro ao remover limite | `recovery/src-legacy/src/hooks/useSellerDiscountLimits.ts` |
| No valid group IDs | `recovery/src-legacy/src/hooks/useSimilarProducts.ts` |
| Cálculo oficial indisponível para ${fallback} técnica(s). Os valores marcados são estimativas — revise antes de fechar. | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| Dados incompletos | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| Erro ao calcular simulação | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| Erro ao excluir simulação | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| Erro ao salvar simulação | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| Nenhuma simulação para salvar | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| Selecione um produto e pelo menos uma técnica | `recovery/src-legacy/src/hooks/useSimulation.ts` |
| Erro ao salvar template: ${err.message} | `recovery/src-legacy/src/hooks/useTemplateSnapshot.ts` |
| Erro ao remover vínculo | `recovery/src-legacy/src/hooks/useVideoVariantLinks.ts` |
| Erro ao vincular vídeo | `recovery/src-legacy/src/hooks/useVideoVariantLinks.ts` |
|                        data-testid= | `recovery/src-legacy/src/pages/Auth.tsx` |
| Não foi possível restaurar | `recovery/src-legacy/src/pages/CollectionDetailPage.tsx` |
| Erro ao duplicar | `recovery/src-legacy/src/pages/KitLibraryPage.tsx` |
| Erro ao excluir | `recovery/src-legacy/src/pages/KitLibraryPage.tsx` |
| Não autenticado | `recovery/src-legacy/src/pages/KitLibraryPage.tsx` |
| ; import { Badge } from  | `recovery/src-legacy/src/pages/MockupGenerator.tsx` |
| Não foi possível excluir o mockup. Tente novamente. | `recovery/src-legacy/src/pages/MockupGenerator.tsx` |
| Erro ao remover mockup | `recovery/src-legacy/src/pages/MockupHistoryPage.tsx` |
| Erro ao cancelar | `recovery/src-legacy/src/pages/QuoteViewPage.tsx` |
| Erro ao carregar dados | `recovery/src-legacy/src/pages/RolePermissionsPage.tsx` |
| Erro ao salvar | `recovery/src-legacy/src/pages/RolePermissionsPage.tsx` |
| Limite de 3 carrinhos atingido | `recovery/src-legacy/src/pages/SellerCartsPage.tsx` |
| Sem dados | `recovery/src-legacy/src/pages/TrendsPage.tsx` |
| ${itemsSemBitrixId.length} produto(s) excluído(s) da sincronização | `recovery/src-legacy/src/pages/quote-view/QuoteActionHandlers.ts` |
| Empresa sem ID Bitrix24 | `recovery/src-legacy/src/pages/quote-view/QuoteActionHandlers.ts` |
| Nenhum produto com ID Bitrix24 | `recovery/src-legacy/src/pages/quote-view/QuoteActionHandlers.ts` |
| ${itemsSemBitrixId.length} produto(s) excluído(s) da sincronização | `recovery/src-legacy/src/pages/quote-view/QuoteBitrixSync.ts` |
| Empresa sem ID Bitrix24 | `recovery/src-legacy/src/pages/quote-view/QuoteBitrixSync.ts` |
| Nenhum produto com ID Bitrix24 | `recovery/src-legacy/src/pages/quote-view/QuoteBitrixSync.ts` |
| Erro ao gerar PDF | `recovery/src-legacy/src/pages/quote-view/useQuoteViewData.ts` |
| Erro ao sincronizar | `recovery/src-legacy/src/pages/quote-view/useQuoteViewData.ts` |
| --slug=<slug> é obrigatório. | `scripts/append-edge-deploy-receipt.mjs` |
| Opção desconhecida: ${arg}. | `scripts/append-edge-deploy-receipt.mjs` |
| nenhuma tabela Markdown encontrada na seção  | `scripts/append-edge-deploy-receipt.mjs` |
| seção  | `scripts/append-edge-deploy-receipt.mjs` |
| --version=<version> é obrigatório. | `scripts/append-migration-receipt.mjs` |
| Opção desconhecida: ${arg}. | `scripts/append-migration-receipt.mjs` |
| nenhuma tabela Markdown encontrada na seção  | `scripts/append-migration-receipt.mjs` |
| seção  | `scripts/append-migration-receipt.mjs` |
| falha fixture | `scripts/automation.unit.mjs` |
| Manifestos de entrada não possuem o formato esperado | `scripts/build-migration-ledger-manifest.mjs` |
| GET ${pathname} → HTTP ${res.status} ${body.slice(0, 200)} | `scripts/check-actions-policy.mjs` |
| functions não é array | `scripts/check-edge-zod-ratchet.mjs` |
| public/_headers: linha Content-Security-Policy não encontrada | `scripts/check-headers-mirror.mjs` |
| vercel.json: bloco Content-Security-Policy sem  | `scripts/check-headers-mirror.mjs` |
| vercel.json: nenhum bloco com Content-Security-Policy | `scripts/check-headers-mirror.mjs` |
| [ledger-statements] cutoffVersion inválido em ${path}:  | `scripts/check-ledger-statements-gate.mjs` |
| ${argument} exige um caminho. | `scripts/check-migration-filename-contract.mjs` |
| Baseline de migrations inválida: entries não contém migrations. | `scripts/check-migration-filename-contract.mjs` |
| Baseline de migrations inválida: file_count=${document.file_count} difere de entries=${document.entries.length}. | `scripts/check-migration-filename-contract.mjs` |
| Baseline de migrations inválida: path duplicado: ${path}. | `scripts/check-migration-filename-contract.mjs` |
| Baseline de migrations inválida: path inseguro ou fora do diretório: ${String(path)}. | `scripts/check-migration-filename-contract.mjs` |
| Baseline de migrations inválida: schema_version 2 é obrigatório. | `scripts/check-migration-filename-contract.mjs` |
| Baseline reconciliada inválida: path duplicado: ${path}. | `scripts/check-migration-filename-contract.mjs` |
| Baseline reconciliada inválida: path inseguro ou fora do diretório: ${String(path)}. | `scripts/check-migration-filename-contract.mjs` |
| Baseline reconciliada inválida: schema_version 1 e entries são obrigatórios. | `scripts/check-migration-filename-contract.mjs` |
| Baseline reconciliada inválida: sha256 ausente ou inválido para ${path}. | `scripts/check-migration-filename-contract.mjs` |
| Diretório de migrations não encontrado: ${normalizedPath(migrationsDir)}. | `scripts/check-migration-filename-contract.mjs` |
| Não foi possível ler a baseline de migrations em ${normalizedPath(baselinePath)}: ${error.message} | `scripts/check-migration-filename-contract.mjs` |
| Não foi possível ler a baseline reconciliada em ${normalizedPath(reconciledBaselinePath)}: ${error.message} | `scripts/check-migration-filename-contract.mjs` |
| Opção desconhecida: ${argument}. | `scripts/check-migration-filename-contract.mjs` |
| --base exige um valor. | `scripts/check-migrations-sync-log-gate.mjs` |
| Opção desconhecida: ${argument}. | `scripts/check-migrations-sync-log-gate.mjs` |
| String não terminada | `scripts/check-package-duplicate-scripts.mjs` |
| fixture precisa conter um array rows | `scripts/check-quote-rpc-canonical-readiness.mjs` |
| arquivo esperado nao existe: ${rel} | `scripts/check-rbac-route-matrix.mjs` |
| Não consegui extrair ${label} | `scripts/check-schema-reference-drift.mjs` |
| ${relative(process.cwd(), path)} ilegivel: ${error.message} | `scripts/check-service-role-rpc-consumers.mjs` |
| baseline do schema nao encontrado (esperado supabase/baseline/<versao>_baseline_schema.sql) | `scripts/check-service-role-rpc-consumers.mjs` |
| --summary exige um caminho de saída. | `scripts/check-supabase-migration-ledger.mjs` |
| Argumento inválido: ${arg} | `scripts/check-supabase-migration-ledger.mjs` |
| Uso: node scripts/check-supabase-migration-ledger.mjs <ledger.json> [--summary <saida.json>] | `scripts/check-supabase-migration-ledger.mjs` |
| … +1614 linhas — lista completa em `context.json` | |

## J. Controle de acesso no código (checagens de perfil/permissão)

| Valor comparado | Arquivo |
|---|---|
| `admin` | `recovery/block04_functions.sql` |
| `dev` | `recovery/block04_functions.sql` |
| `manager` | `recovery/block04_functions.sql` |
| `vendedor` | `recovery/block04_functions.sql` |
| `admin` | `recovery/block16_auth_hooks_validation.sql` |
| `admin` | `recovery/full-public-schema.sql` |
| `dev` | `recovery/full-public-schema.sql` |
| `manager` | `recovery/full-public-schema.sql` |
| `vendedor` | `recovery/full-public-schema.sql` |
| `admin` | `recovery/patches/D4.3_ownership_audit/functions.sql` |
| `dev` | `recovery/patches/D4.3_ownership_audit/functions.sql` |
| `vendedor` | `recovery/patches/D5_misc_cross_cutting/functions.sql` |
| `granted` | `recovery/src-legacy/src/hooks/usePushNotifications.tsx` |
| `dev` | `recovery/src-legacy/src/hooks/useRBAC.tsx` |
| `roleName` | `recovery/src-legacy/src/hooks/useRBAC.tsx` |
| `supervisor` | `recovery/src-legacy/src/hooks/useRBAC.tsx` |
| `perm` | `recovery/src-legacy/src/pages/RolePermissionsPage.tsx` |
| `permissionId` | `recovery/src-legacy/src/pages/RolePermissionsPage.tsx` |
| `role` | `recovery/src-legacy/src/pages/RolePermissionsPage.tsx` |
| `agent` | `src/components/access/DevAccessDeniedPage.tsx` |
| `agente` | `src/components/access/DevAccessDeniedPage.tsx` |
| `string` | `src/components/access/DevAccessDeniedPage.tsx` |
| `supervisor` | `src/components/access/DevAccessDeniedPage.tsx` |
| `vendedor` | `src/components/access/DevAccessDeniedPage.tsx` |
| `vendedor` | `src/components/admin/users/PromotionDialog.tsx` |
| `vendedor` | `src/components/admin/users/UserTable.tsx` |
| `user` | `src/components/ai/AIChat.tsx` |
| `user` | `src/components/ai/AIMockupAssistant.tsx` |
| `assistant` | `src/components/bi/BIAiCopilot.tsx` |
| `user` | `src/components/bi/BIAiCopilot.tsx` |
| `assistant` | `src/components/expert/chat/ChatMessageList.tsx` |
| `user` | `src/components/expert/chat/ChatMessageList.tsx` |
| `assistant` | `src/components/expert/chat/useExpertChat.ts` |
| `user` | `src/components/expert/chat/useExpertChat.ts` |
| `coordenador` | `src/components/layout/SidebarReorganized.tsx` |
| `denied` | `src/components/security/PushNotificationSettings.tsx` |
| `admin` | `src/components/security/SecurityDashboard.tsx` |
| `dev` | `src/components/security/SecurityDashboard.tsx` |
| `dev` | `src/hooks/auth/useRBAC.tsx` |
| `roleName` | `src/hooks/auth/useRBAC.tsx` |
| `supervisor` | `src/hooks/auth/useRBAC.tsx` |
| `function` | `src/hooks/intelligence/useMagicUpGeneration.ts` |
| `granted` | `src/hooks/ui/usePushNotifications.tsx` |
| `denied` | `src/lib/sw-register.ts` |
| `granted` | `src/lib/sw-register.ts` |
| `admin` | `src/lib/auth/visibility-scope.ts` |
| `manager` | `src/lib/auth/visibility-scope.ts` |
| `supervisor` | `src/lib/auth/visibility-scope.ts` |
| `admin` | `src/lib/rbac/route-matrix-audit.ts` |
| `dev` | `src/lib/rbac/route-matrix-audit.ts` |
| `admin` | `src/lib/rbac/route-matrix.ts` |
| `vendedor` | `src/pages/admin/AdminPromoverUsuarioPage.tsx` |
| `dev` | `src/pages/admin/AdminRbacRoutesPage.tsx` |
| `public` | `src/pages/admin/AdminRbacRoutesPage.tsx` |
| `roleFilter` | `src/pages/admin/AdminRbacRoutesPage.tsx` |
| `admin` | `src/pages/admin/AdminUsuariosPage.tsx` |
| `dev` | `src/pages/admin/AdminUsuariosPage.tsx` |
| `manager` | `src/pages/admin/AdminUsuariosPage.tsx` |
| `supervisor` | `src/pages/admin/AdminUsuariosPage.tsx` |
| `vendedor` | `src/pages/admin/AdminUsuariosPage.tsx` |
| `perm` | `src/pages/admin/RolePermissionsPage.tsx` |
| `permissionId` | `src/pages/admin/RolePermissionsPage.tsx` |
| `role` | `src/pages/admin/RolePermissionsPage.tsx` |
| `desconhecido` | `src/pages/admin/ai-usage/AiQuotaPerUserPanel.tsx` |
| `coordenador` | `src/pages/quotes/CommercialRulesPage.tsx` |
| `coordenador` | `supabase/arquivo/banco-orcamento-20261231/20270103205600_coordenador_decide_desconto.sql` |
| `supervisor` | `supabase/arquivo/banco-orcamento-20261231/20270103205600_coordenador_decide_desconto.sql` |
| `admin` | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `supervisor` | `supabase/arquivo/banco-orcamento-20261231/20270103221000_gravacao_do_fornecedor.sql` |
| `admin` | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `coordenador` | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `supervisor` | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_item_fora_do_catalogo.sql` |
| `admin` | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_rollback.sql` |
| `supervisor` | `supabase/arquivo/banco-orcamento-lote3-20261231/20270103223000_rollback.sql` |
| `r` | `supabase/functions/_shared/crm-seller-identity.ts` |
| `null` | `supabase/functions/_shared/roles.ts` |
| `system` | `supabase/functions/_shared/ai-router/anthropic-native.ts` |
| `assistant` | `supabase/functions/_shared/ai-router/google-genai.ts` |
| `system` | `supabase/functions/_shared/ai-router/google-genai.ts` |
| `agente` | `supabase/functions/bi-copilot/index.ts` |
| `agente` | `supabase/functions/categories-api/index.ts` |
| `agente` | `supabase/functions/comparison-ai-advisor/index.ts` |
| `admin` | `supabase/functions/connection-tester/index.ts` |
| `dev` | `supabase/functions/connection-tester/index.ts` |
| `r` | `supabase/functions/crm-db-bridge/index.ts` |
| `agente` | `supabase/functions/crm-db-bridge/query-policy.ts` |
| `vendedor` | `supabase/functions/crm-db-bridge/query-policy.ts` |
| `agente` | `supabase/functions/dropbox-list/index.ts` |
| `user` | `supabase/functions/expert-chat/index.ts` |
| `dev` | `supabase/functions/force-global-logout/index.ts` |
| `dev` | `supabase/functions/github-credentials-test/index.ts` |
| `agente` | `supabase/functions/kit-ai-builder/index.ts` |
| `agente` | `supabase/functions/kit-identity-suggest/index.ts` |
| `dev` | `supabase/functions/manage-users/index.ts` |
| `supervisor` | `supabase/functions/manage-users/index.ts` |
| `vendedor` | `supabase/functions/manage-users/index.ts` |
| `supervisor` | `supabase/functions/ownership-audit/index.ts` |
| `admin` | `supabase/functions/rls-integration-tests/index.ts` |
| `dev` | `supabase/functions/rls-integration-tests/index.ts` |
| `admin` | `supabase/functions/run-workflow/index.ts` |
| `dev` | `supabase/functions/secrets-manager/index.ts` |
| `admin` | `supabase/functions/verify-2fa-token/index.ts` |
| `dev` | `supabase/functions/verify-2fa-token/index.ts` |
| `supervisor` | `supabase/functions/verify-2fa-token/index.ts` |
| `admin` | `supabase/migrations/20260425201131_83f9ad4a-ea3e-4bed-ac5e-5bdbd1af3316.sql` |
| `admin` | `supabase/migrations/20260425205426_5eacced4-9096-4fa6-9962-5408341f9d11.sql` |
| `admin` | `supabase/migrations/20260425210505_1fc8fe0f-79ba-412d-81c3-cb95f3cec231.sql` |
| `admin` | `supabase/migrations/20260426013235_0fedab5d-eff1-4186-87e1-9899049fcc1a.sql` |
| `admin` | `supabase/migrations/20260426103109_16f8c3dc-186f-4ba9-ae10-6c73dfc69ee9.sql` |
| `dev` | `supabase/migrations/20260426125603_b96b3daf-08f4-4edd-bf2f-835a6c673dbf.sql` |
| `manager` | `supabase/migrations/20260426125603_b96b3daf-08f4-4edd-bf2f-835a6c673dbf.sql` |
| `vendedor` | `supabase/migrations/20260426125603_b96b3daf-08f4-4edd-bf2f-835a6c673dbf.sql` |
| `admin` | `supabase/migrations/20260426145642_948756c0-6c4a-4be4-8757-9533bd4e291a.sql` |
| `dev` | `supabase/migrations/20260426145642_948756c0-6c4a-4be4-8757-9533bd4e291a.sql` |
| `supervisor` | `supabase/migrations/20260625161934_78cd08b4-433e-4c14-901f-4c7376321b1c.sql` |
| `supervisor` | `supabase/migrations/20260625195535_reconcile_discount_approval_audit_idempotency_realtime.sql` |
| `supervisor` | `supabase/migrations/20260625221320_prune_dar_audit_dead_code.sql` |
| `admin` | `supabase/migrations/20260629142224_7e644177-527b-4b92-93a3-79ffee40ca4a.sql` |
| `supervisor` | `supabase/migrations/20260629142224_7e644177-527b-4b92-93a3-79ffee40ca4a.sql` |
| `admin` | `supabase/migrations/20260909181000_magazine_add_items_atomic.sql` |
| `admin` | `supabase/migrations/20260909181100_magazine_remove_items_atomic.sql` |
| `admin` | `supabase/migrations/20260909181200_magazine_reorder_items_atomic.sql` |
| `admin` | `supabase/migrations/20260909181300_magazine_duplicate_atomic.sql` |
| `admin` | `supabase/migrations/20260909181400_magazine_update_metadata_atomic.sql` |
| `admin` | `supabase/migrations/20260909190000_magazine_duplicate_remap_page_order.sql` |
| `admin` | `supabase/migrations/20260909190100_magazine_page_order_validation_null_safe.sql` |
| `admin` | `supabase/migrations/20260909190200_magazine_add_items_null_safe.sql` |
| `admin` | `supabase/migrations/20260909190300_magazine_publish_atomic.sql` |
| `admin` | `supabase/migrations/20260909190400_magazine_page_order_numeric_version.sql` |
| `admin` | `supabase/migrations/20260909200000_magazine_hardening_v2.sql` |
| `admin` | `supabase/migrations/20261112120400_fn_insights_cache_count.sql` |
| `admin` | `supabase/migrations/20261112120500_fix_optimization_queue_rpcs_dev_access.sql` |
| `admin` | `supabase/migrations/20261206160000_quote_approval_public_flow.sql` |
| `manager` | `supabase/migrations/20261206160000_quote_approval_public_flow.sql` |
| `supervisor` | `supabase/migrations/20261206160000_quote_approval_public_flow.sql` |
| `admin` | `supabase/migrations/20261223180000_revista_link_por_cliente.sql` |
| `coordenador` | `supabase/migrations/20270103205800_leitura_de_arquivos_de_personalizacao.sql` |
| `anon` | `tests/edge-functions/live/_live-client.ts` |
| `dev` | `tests/sql/is-admin-supervisor/fixture.sql` |

## K. Testes como especificação (28147 testes em 2887 arquivos — nomes completos em `context.json`)

| Arquivo | Testes | Exemplos do que o sistema DEVE fazer |
|---|---|---|
| `src/components/products/__tests__/ColorSwatchInlineSelect.exhaustive.test.tsx` | 80 | Suite 1 — ProductColorSwatches engine · S1-01: renderiza todas as cores · S1-02: sem seleção → aria-checked=false em todos · S1-03: sem seleção → sem botão Todos … |
| `src/hooks/mockup/__tests__/mockup-audit.test.ts` | 80 | Analise estatica — useMockupGenerator.ts · T3 — Memory leaks: cleanup de timeouts · historyPushTimeout limpo em cleanup · draftNoticeTimeoutRef criada como useRef … |
| `src/hooks/products/__tests__/useCatalogFiltering.test.ts` | 80 | useCatalogFiltering · should filter by hasCommercialPackaging when filter is active · should return all products when hasCommercialPackaging filter is inactive · should filter kits using category fallback when isKit flag is missing … |
| `src/logic/quotes/__tests__/calculations-clamp.test.ts` | 80 | round2 helper · rounds to 2 decimal places (half-up) · handles zero · handles integers … |
| `src/pages/filters/__tests__/applyProductFilters.simulation.test.ts` | 80 | SIM — invariantes globais sobre combinações · todo resultado é subconjunto do catálogo e sem duplicatas (todas as combinações de 2) · combinar dois filtros nunca aumenta a contagem vs. cada um isolado (AND) · idempotência: aplicar 2x produz o mesmo conjunto … |
| `src/tests/PR1318.exhaustive.test.ts` | 80 | A1 — stockStatus canonicos (hifem) · in-stock → true · low-stock → true · out-of-stock → false … |
| `tests/product-form-improvements.test.ts` | 80 | Schema Structure — Field Existence · has info field: %s · has price/stock field: %s · has physical dimension: %s … |
| `tests/stock-module.test.tsx` | 80 | calculateStockStatus · returns out_of_stock when current is 0 and no transit · returns out_of_stock when current is negative · returns incoming when current is 0 but inTransit > 0 … |
| `tests/stock-performance.test.ts` | 80 | calculateStockStatus · returns out_of_stock when current=0 · returns incoming when current=0 but inTransit>0 · does NOT return critical or low_stock from min (deprecated) … |
| `tests/__deprecated__/bridge/external-db-bridge-telemetry.test.ts` | 80 | external-db-bridge — getResourceGroup · classifies product tables correctly · classifies views correctly · classifies company tables correctly … |
| `tests/components/magic-up-onda5.test.tsx` | 80 | Magic Up Onda 5 components · renderiza Magic Score excelente, origem IA e formato · renderiza Magic Score heurístico crítico sem quebrar recomendações vazias · renderiza checklist com critérios aprovados, reprovados, scores e recomendações … |
| `tests/components/magic-up-result-panel-keyboard.test.tsx` | 80 | MagicUpResultPanel — navegação por teclado (WCAG 2.1.1) · Tab atinge prev → dots → next na ordem do DOM · Enter no dot ativa setActiveVariation com índice correto · Space no dot ativa setActiveVariation com índice correto … |
| `tests/components/intelligence/commercial-intelligence.test.ts` | 80 | getSinceDate logic · should return ISO string for 30 days ago · should handle 0 days (today) · should handle 360 days (1 year) … |
| `tests/components/products/StatsPopover.test.tsx` | 80 | statBadges — Basic scenarios · returns correct structure with 5 stat items · returns all zeros for empty product list · counts a single product correctly … |
| `tests/contracts/migrated-endpoints.contract.test.ts` | 80 | contract: kit-ai-builder · v1 aceita prompt 6-2000 chars · v1 rejeita prompt < 6 → 422 · v2 exige idempotency_key … |
| `tests/lib/external-db-bridge-telemetry.test.ts` | 80 | external-db-bridge — getResourceGroup · classifies product tables correctly · classifies views correctly · classifies company tables correctly … |
| `tests/lib/telemetry-logic.test.ts` | 80 | formatDuration · formats 0ms · formats 1ms · formats 999ms … |
| `tests/lib/theme-presets.test.ts` | 80 | §1 Catálogo THEME_PRESETS · expõe exatamente 19 skins (10 clássicas + 9 GX) · IDs são únicos · todos os presets têm name, description, emoji, swatches[4], light, dark … |
| `tests/scripts/drift-baseline.test.mjs` | 80 | selectReplayMigrations · replaya só o que foi aplicado depois do dump, inclusive versão menor que B · replayFileName · renumera para depois do baseline mantendo o nome original … |
| `tests/scripts/preflight-migration-apply.test.mjs` | 80 | findMigrationFiles · devolve [] quando nenhum arquivo bate com o prefixo · encontra exatamente um arquivo quando o prefixo é único · encontra múltiplos arquivos em colisão de prefixo (caso E10) … |
| `src/tests/AUDIT.exhaustive.test.ts` | 76 | FRENTE-1: divergência entre getCatalogStockStatus e getVariationStockStatus · 1000 pares (stock × minQty): zero divergências · valores extremos: Infinity, NaN, -Infinity, null → ambos out-of-stock · getVariationStockStatus: 5000 cenarios aleatorios deterministicos — consistencia com getCatalogStockStatus … |
| `supabase/functions/_shared/promo-tarefas/contrato.test.ts` | 75 | o registro tem os 63 contratos da espinha e dos acrescimos · cada contrato diz quem e o dono e para quem vai · tipo ou versao sem contrato registrado levanta erro (nunca passa calado) · pedido.criado com todos os ids e aprovado … |
| `tests/unit/date-utils.test.ts` | 75 | formatDate · formats Date object with default pattern dd/MM/yyyy · formats ISO string with default pattern · formats numeric timestamp with default pattern … |
| `tests/contracts/webhook-contracts.test.ts` | 73 | contract registry · every contract has at least one version · every contract has an endpoint and description · unified validation error envelope (422) … |
| `src/lib/security/__tests__/magazine-guard.test.ts` | 71 | validateBranding — clientLogoUrl · aceita https:// válida · aceita https:// com path e query · rejeita http:// (requer https) … |
| `src/components/pdf/__tests__/PdfGenerationModule.test.ts` | 68 | formatPaymentMethod · mapeia boleto corretamente · mapeia pix_transferencia corretamente · retorna o valor raw se não reconhecido … |
| `tests/hooks/useDiscountApproval.test.ts` | 67 | DiscountApprovalRequest interface · defines all required fields · supports all three statuses · Seller Discount Limit logic … |
| `src/components/shared/__tests__/Clickable.test.tsx` | 66 | Clickable — comportamento core · renderiza como div com role=button e tabIndex=0 por padrão · click de mouse dispara onClick uma vez · Enter dispara onClick + preventDefault … |
| `src/lib/products/__tests__/stock-status.test.ts` | 66 | isProductInStock · sem variações — stockStatus canônico (catálogo, hífen) · in-stock → true (even if stock=0) · low-stock → true … |
| `tests/hooks/quotes/quoteHelpers.freight.test.ts` | 66 | round2 — arredondamento monetário · 1.005 → 1.01 (half-up) · 1.004 → 1.00 (trunca) · 0 → 0 … |
| `tests/hooks/useProductMatch.test.ts` | 65 | normalizeText · lowercases text · removes accents · handles empty string … |
| `tests/scripts/ci-local.test.mjs` | 65 | filtros de paths/branches (semântica do GitHub Actions) · ** atravessa diretórios e * não · negação  · paths: roda se ALGUM arquivo casa; sem arquivos não roda … |
| `src/contexts/__tests__/SellerCartContext.restoreTelemetry.test.tsx` | 62 | SellerCartContext — telemetria do restoreCart (Undo) · restore_ok — desfechos success \| partial \| deduped · classifica  · classifica  … |
| `src/tests/orphan-mounts.test.ts` | 60 | componentes prontos continuam montados · a página de BI monta o botão de dossiê em PDF ao lado do resumo executivo · o simulador de preco monta as sugestoes de upsell apos o resultado · a secao de upsell liga cartao, tecnicas e acao de cada sugestao … |
| `tests/unit/print-area-grouping.test.ts` | 58 | groupPrintAreasByComponent · returns empty array for empty input · groups area without component_name under  · uses location_name when provided … |
| `tests/scripts/check-migrations-sync-log-gate.test.mjs` | 57 | extractMigrationVersion · extrai o prefixo canônico de 14 dígitos · extrai um prefixo malformado de 19 dígitos (achado real da E09) · devolve null quando o nome não começa com dígitos seguidos de  … |
| `tests/e2e/products-catalog.test.ts` | 56 | E2E Catalog — Product Filtering · active only by default · includes inactive when specified · search by name … |
| `tests/pages/AdminTelemetriaPage.test.tsx` | 56 | AdminTelemetriaPage - Rendering · renders page title and description · renders the page shell · renders all 4 stat cards … |
| `tests/e2e/cross-cutting-regression.test.ts` | 55 | Cross-Cutting — Currency Formatting · formats BRL correctly · formats zero · formats large number … |
| `src/hooks/stock/__tests__/stockFetcher.test.ts` | 54 | toNumber · returns numbers as-is · coerces numeric strings · returns the fallback for non-finite / non-numeric values … |
| `tests/utils/product-sorting.test.ts` | 54 | sortProducts · name sort · sorts alphabetically A-Z · handles accented characters correctly … |
| `src/components/inventory/__tests__/stock-pure-components.test.tsx` | 53 | StockBadge · renders %s status label · shows formatted quantity when showQuantity=true · formats large quantity with k suffix … |
| `src/hooks/mockup/__tests__/mockupGenerationService.test.ts` | 53 | getTechniquePrompt · maps known technique codes to their prompts · maps the remaining known codes (uv, sublimacao) · falls back to default for unknown techniques … |
| `tests/edge-functions/integration/receive-crm-callback.fuzz.test.ts` | 53 | SOURCE PARITY — código de produção contém as funções esperadas · timingSafeEqual continua constant-time (XOR loop, sem early-return) · verify_jwt=false via config.toml (auth é 100% inline) · usa service_role — nunca ANON — para writes … |
| `tests/regression/freight-quest-regression-suite.test.ts` | 53 | REG-CALC: regressões de cálculo de frete · REG-CALC-01: exatamente 1kg não ultrapassa faixa SEDEX (≤ inclui limite) · REG-CALC-02: 1001g (1.001kg) entra na próxima faixa SEDEX (R$35) · REG-CALC-03: cálculo para 100 kits de 300g = 30kg total → faixa ≤30kg … |
| `tests/rls/critical-tables-rls.test.ts` | 53 | RLS: quotes · has RLS enabled (policies exist) · only allows authenticated users · sellers can only manage their own quotes … |
| `src/components/search/__tests__/VoiceSearchOverlay.test.tsx` | 52 | VoiceSearchOverlay · Rendering · renders when open · does not render when closed … |
| `tests/components/search/VoiceSearchOverlay.test.tsx` | 52 | VoiceSearchOverlay · Rendering · renders when open · does not render when closed … |
| `tests/e2e/quotes-flow.test.ts` | 51 | E2E Quotes — Status Machine · has 6 statuses · draft → sent is valid · draft → pending is valid … |
| `tests/e2e/tools-simulator.test.ts` | 51 | E2E Tools — Simulator Wizard · has 4 steps · starts at product · ends at summary … |
| `src/lib/freight/__tests__/planFreight.test.ts` | 50 | planFreight — status ok · 460 cadernetas sem a GG: 3× G + 1× P, com os totais fechados à mão · kitQuantity multiplica a quantidade de cada linha · linha com quantidade zero sai do plano sem virar erro … |
| `src/lib/security/__tests__/sanitize-ssrf.test.ts` | 47 | sanitizeUrl — CRIT-2 typeof guard · returns null for a number (truthy non-string) · returns null for an object · returns null for an array … |
| `src/hooks/quotes/__tests__/quoteDraftApply.test.ts` | 46 | quoteDraftKey · usa o prefixo que o QuoteAutoSave grava · readStoredQuoteDraft · devolve null quando não há rascunho … |
| `tests/components/TelemetryCharts.test.tsx` | 46 | TelemetryCharts - Rendering · returns null when no rows · renders chart titles when rows exist · renders bar chart for table distribution … |
| `tests/e2e/kit-builder-flow.test.ts` | 46 | Kit Builder E2E Flow - Box Selection · validates box selection is required before adding items · allows item addition after box selection · prevents proceeding to items step without box … |
| `tests/edge-functions/integration/freight-quest-webhook-simulation.test.ts` | 45 | webhook-inbound — happy path (v2 envelope) · aceita evento  · webhook-inbound — múltiplas fontes · aceita source= … |
| `e2e/products-module.spec.ts` | 44 | Products Module - Public Access (No Auth) · should redirect to auth when accessing ${route.path} unauthenticated · should display auth page for all product routes · should not expose product catalog data to unauthenticated users … |
| `tests/e2e/admin-module.test.ts` | 44 | E2E Admin — User Management · lists all users · filters active users · filters inactive users … |
| `tests/scripts/check-ledger-statements-gate.test.mjs` | 44 | isCanonicalVersion · aceita exatamente 14 dígitos · rejeita versões não-canônicas (curtas, com sufixo, ou não numéricas) · asStatementsArray … |
| `tests/sw/sw.test.ts` | 44 | sw.js — install/activate · precacheia os critical assets e ativa skipWaiting sem lançar mesmo se um optional falhar · activate remove caches de versões antigas e preserva os atuais · sw.js — predicados de roteamento (extensão base64url, BUG-SW-9) … |
| `tests/utils/color-variant-carousel.test.ts` | 44 | resolveAllMatchingColors — cenários sem match · retorna [] quando activeColorFilter é null · retorna [] quando activeColorFilter é undefined · retorna [] quando groups e variations estão vazios … |
| `tests/utils/image-utils.test.ts` | 44 | image-utils · getCdnUrl · retorna placeholder para URL vazia · troca variante em URLs do Cloudflare … |
| `tests/color-navigation.test.ts` | 43 | buildColorNavParams · builds params with name only · builds params with all fields · skips null/undefined fields … |
| `tests/utils/tailwindRings.interaction.test.tsx` | 43 | hoverRingsOf / ringsByVariant — interação · (I1) hoverRingsOf é estável antes/durante/depois de pointerenter+leave · (I2) focusRingsOf é estável sob Tab e blur programático · (I3) hover e focus-visible NÃO se contaminam no elemento  … |
| `src/components/inventory/__tests__/useStockSelection.test.ts` | 42 | rowKey · gera chave  · chaves diferentes para IDs diferentes · é determinístico … |
| `src/lib/freight/__tests__/validateConfig.test.ts` | 41 | validateConfig — entrada válida · as quatro caixas e os parâmetros padrão passam · lista de caixas vazia não é problema daqui: o plano responde  · fator padrão exatamente 1 passa: o intervalo é (0, 1] … |
| `src/components/cart/__tests__/PopoverQtyInput.test.tsx` | 40 | normalizeQty (regra pura) · aceita inteiros dentro do intervalo · faz clamp acima do máximo · rejeita valores abaixo do mínimo … |
| `src/components/engraving/__tests__/EngravingCoveragePanel.test.tsx` | 39 | paraNumero · aceita o numeric como string, que é como o PostgREST entrega · aceita número · devolve null para nulo e para texto que não é número … |
| `src/lib/carts/__tests__/shipping-deadline.test.ts` | 39 | shipping-deadline · daysUntilDeadline · retorna 0 para hoje · retorna 3 para +3 dias … |
| `src/pages/magazine/__tests__/pagination.test.ts` | 39 | paginateMagazine — null/undefined safety · handles null magazine → returns [cover, back-cover] · handles undefined magazine → returns [cover, back-cover] · handles magazine.content = undefined → no crash, no grouping … |
| `tests/e2e/auth-flow.test.tsx` | 39 | E2E Auth — Login Validation · rejects empty email · rejects invalid email format · rejects email without domain … |
| `tests/e2e/phase3-detail-experience.test.ts` | 39 | Phase 3.1 — ProductSizeSelector · builds size options from variations · aggregates stock across same size_code · excludes null/undefined size_codes … |
| `tests/security/security-headers.test.ts` | 39 | Security Headers: HSTS · Strict-Transport-Security is configured · HSTS max-age is at least 1 year (31536000) · HSTS includes includeSubDomains … |
| `tests/unit/freight-quest/freight-calculations.test.ts` | 39 | FreightEstimator — SEDEX · 0g → R$ 22,50 (faixa ≤ 1kg) · 500g, 1 kit → R$ 22,50 (≤ 1kg) · 1000g, 1 kit → R$ 22,50 (exatamente 1kg, faixa ≤ 1kg) … |
| `e2e/tools-module.spec.ts` | 38 | Tools Module - Public Access (No Auth) · should redirect to auth when accessing ${route.path} unauthenticated · should display auth page for all tool routes · should not expose tool data to unauthenticated users … |
| `src/lib/crm/__tests__/ramos-catalogo.test.ts` | 38 | slugify · remove acentos, colapsa separadores e apara as pontas · sugerirSlug · devolve o slug base quando está livre … |
| `src/pages/products/__tests__/applyVoiceFilters.test.ts` | 38 | applyVoiceFilters — mapeamento de filtros de voz · payload vazio não altera o estado · color acumula sem duplicar · category acumula sem duplicar … |
| `tests/e2e/phase2-filters-catalog.test.ts` | 38 | Phase 2.1 — Gender Filter Integration · no filter returns all products · filter masculino · filter feminino … |
| `tests/edge-functions/integration/auth-security.test.ts` | 38 | validate-access · usuário com permissão → 200 + allowed=true · usuário sem permissão → 200 + allowed=false · sem Authorization → 401 … |
| `src/pages/products/seller-carts/__tests__/CartHeader.invariants.fuzz.test.ts` | 37 | Header meta — pluralização e formatação (100+ cenários) · carrinho vazio → 0 SKUs · 0 unidades (sem moeda) · 1 SKU · 1 unidade → singular em ambos · 1 SKU · N>1 unidades → SKU singular, unidades plural … |
| `src/utils/__tests__/br-schemas.test.ts` | 37 | validateCpf (masks) · aceita CPF válido %s · rejeita CPF inválido %s · rejeita todos os dígitos repetidos … |
| `tests/contracts/webhook-scenario-matrix.test.ts` | 37 | WebhookInbound — v1 passthrough · aceita ${label} · body vazio → 400 missing_body · JSON inválido → 400 invalid_json … |
| `tests/e2e/navigation-layout.test.tsx` | 37 | E2E Navigation — Route Registry · has public routes · has protected routes · has admin routes … |
| `tests/e2e/phase1-foundation-types.test.ts` | 37 | Phase 1.1 — ProductColor Type Contract · accepts valid color with all fields · accepts color without optional fields · handles zero stock … |
| `tests/hooks/super-filtro-bugfix-15-22.test.ts` | 37 | BUG-15a — filtro featured · deve incluir apenas produtos com featured=true quando filtro ativo · não deve filtrar quando featured=false no filtro · BUG-15b — filtro isNew via newArrival … |
| `tests/unit/masked-suffix.test.ts` | 37 | normalizeMaskedSuffix · returns ???? for null · returns ???? for undefined · returns ???? for empty string … |
| `src/components/seo/__tests__/SeoAuditSnapshotPanel.test.tsx` | 36 | faixaDaNota · classifica pelas faixas do painel · trata nota ausente sem fingir que é zero · lerProblemas … |
| `src/hooks/__tests__/hooks-audit-regression.unit.test.ts` | 36 | STOCK-01 — toNumber utility (base para buildFutureEntries) · converte number para number sem alteracao · converte string numerica corretamente · retorna fallback para NaN e valores invalidos … |
| `tests/e2e/phase4-admin-grid.test.ts` | 36 | Phase 4.1 — Variation Axes Config · detects color-only axes · detects color + size axes · detects all three axes … |
| `tests/lib/kit-builder-volume.test.ts` | 36 | kit-builder volume-calculator · calculateVolume · returns w*h*d · calculateUsableVolume … |
| `tests/unit/stock-chart-utils.test.ts` | 36 | safeVelocityTrend · returns null for null · returns null for undefined · returns null for NaN … |
| `src/hooks/assistant/__tests__/useSalesAssistantCandidates.test.ts` | 35 | sem cliente ou sem sinal · não chama a RPC quando não há sinais · não chama a RPC quando não há cliente · não chama a RPC quando o cliente não tem ramo nem cor … |
| `src/lib/stock/__tests__/saved-views.test.ts` | 35 | normalizeViewName · colapsa espacos e apara as pontas · devolve string vazia quando so ha espaco · normalizeFilters … |
| `tests/e2e/phase5-propagation.test.ts` | 35 | Phase 5.1 — Quote Items with size_code · quote item with color and size · quote item without size (non-apparel) · quote item subtotal calculation … |
| `tests/lib/date-utils.test.ts` | 35 | date-utils · formatDate · formats ISO string with default pattern · formats Date object … |
| `tests/scripts/check-sensitive-tables-rls.test.mjs` | 35 | parsePolicyRole · policy sem TO vale para PUBLIC (inclui anon) · TO authenticated nao alcanca anon · TO anon alcanca anon … |
| `tests/scripts/check-types-inventory-drift.test.mjs` | 35 | extractTypesInventory (TypeScript Compiler API) · rejeita entrada vazia, truncada ou desconhecida: %s · extrai Tables/Views/Functions/Enums por schema e ignora __InternalSupabase · countsOf reduz o inventário a contagens por schema/categoria … |
| `e2e/admin-conexoes-module.spec.ts` | 34 | Admin / Conexões Module - Public Access (No Auth) · should redirect to auth when accessing ${route.path} unauthenticated · should display auth page for all admin routes · should not expose admin/conexoes data to unauthenticated users … |
| `src/components/search/__tests__/searchStates.test.ts` | 34 | GlobalSearchPalette search-state conditions (BUG-GS-02 regression) · empty query (length 0) · shows idle state · does NOT show short-query hint … |
| `src/lib/assistant/__tests__/buildReason.test.ts` | 34 | buildReason · com todos os sinais ligados, cita os sete na ordem do mais forte ao mais fraco · a ordem dos trechos acompanha ORDEM_DOS_SINAIS · só um sinal … |
| `src/lib/edge/__tests__/safeInvokeCall.test.ts` | 34 | safeInvokeCall — Onda 17 · ok → kind=ok, data propagada · data=null (204) → ok/null · status=%i → err/%s … |
| `src/lib/security/__tests__/blockedAccess.test.ts` | 34 | describeBlockReason · traduz motivo catalogado com gravidade real · trata excesso de tentativas como atenção, não como crítico · cai no fallback para motivo não catalogado … |
| `src/pages/magazine/__tests__/stepValidation.test.ts` | 34 | validateStep identity · bloqueia se título vazio · bloqueia se título apenas espaços · NÃO bloqueia se título preenchido … |
| `src/lib/freight/__tests__/units.test.ts` | 33 | mmToCm · converte milímetro em centímetro · não arrasta erro de ponto flutuante · não perde o empate por imprecisão binária … |
| `src/lib/ops/__tests__/infra-telemetry.test.ts` | 33 | formatBytes / formatSignedBytes · formata unidades binárias e trata ausência de dado · mostra sinal explícito na variação · formatDurationMs / formatCount / formatPct / formatCapturedAt … |
| `src/lib/security/__tests__/sanitize-adversarial.test.ts` | 33 | sanitizeUrl — G1 WHATWG decimal IP normalisation · blocks http://2130706433 (decimal 127.0.0.1) · blocks http://2886729729 (decimal 172.16.0.1 — RFC1918) · blocks http://167772161 (decimal 10.0.0.1 — RFC1918) … |
| `tests/scripts/check-conflict-ledger.test.mjs` | 33 | check-conflict-ledger: comportamento básico (sem bug) · sem GITHUB_BASE_REF/GITHUB_HEAD_REF, pula a verificação com exit 0 · sem commits de merge semântico, passa com exit 0 · commit merge(pr-N): sem atualizar o ledger + --gate => exit 1 … |
| `tests/scripts/check-workflow-contracts.test.mjs` | 33 | C1 — permissions · flags workflow without top-level permissions · accepts workflow with top-level permissions · C2 — concurrency … |
| `src/hooks/mockup/__tests__/useMockupDraft.test.ts` | 32 | estado inicial · retorna isSaving=false, isLoading=true, lastSaved=null, error=null · expõe saveDraft, loadDraft, clearDraft como funções · saveDraft — localStorage … |
| `src/hooks/products/__tests__/futureStock.battery.test.ts` | 32 | Estoque Futuro · processStockEntries · gera entradas para todas as variantes do fixture realista · preserva entryIndex (1, 2, 3) mesmo quando entradas anteriores são puladas · ignora quantidades negativas, zero, NaN e datas vazias … |
| `src/lib/security/__tests__/anonExposure.test.ts` | 32 | normalizarViolacao · aceita o formato da RPC quando os três campos são texto não vazio · recusa não-objetos, arrays e registros incompletos · recusa campos em branco e não-texto … |
| `src/utils/masks.test.ts` | 32 | Utility Masks & Validation · CNPJ Masking & Validation · masks a raw 14-digit string to CNPJ format · masks the reference format 02.931.668/0001-88 … |
| `tests/edge-functions/integration/connections.test.ts` | 32 | connections-hub-audit · payload válido · GET sem body → 200 + lista de conexões · POST com connection_id → 200 + audit entries … |
| `tests/integration/freight-quest/webhook-matrix-1000.test.ts` | 32 | matriz 1: todos eventos × todas fontes (v2 envelope) · event=$event source=$source → 200 · matriz 2: todos eventos com envelope v1 · evento  … |
| `tests/unit/freight-quest/quote-shipping-validation.test.ts` | 32 | quoteFormSchema — valid cases · CIF com shippingCost=0 → válido · FOB com shippingCost=0 → válido · FOB_PRE com shippingCost=50 → válido … |
| `scripts/__tests__/check-migration-receipts.test.ts` | 31 | hasReceiptForVersion — citação no corpo de outro recibo (regressão #3649) · NÃO conta como recibo da version citada · continua contando como recibo da version que é a primeira célula · o caso real completo: citada 2× como  … |
| `src/lib/__tests__/sentryPrivacidade.test.ts` | 31 | mascararTexto · troca e-mail, CPF, telefone e token por marcadores · esconde o valor da chave em erro do Postgres, qualquer que seja a coluna · bateria de cenários: dado de pessoa nunca passa … |
| `src/lib/assistant/__tests__/logoColorToGroups.test.ts` | 31 | logoColorToGroups — azul institucional · põe Azul na frente, com a distância medida e folga sobre o 2º lugar · devolve o hex do grupo e o hex da logo normalizados em minúsculo · trata a logo que usa literalmente o hex do grupo como cor exata … |
| `src/lib/kit-builder/__tests__/validate-composition.test.ts` | 31 | getKitValidationIssues · kit completo não tem pendência · nome do kit · kit sem nome não passa na revisão … |
| `tests/ai-usage.test.ts` | 31 | AI Usage - Cost Estimation · calculates Gemini 2.5 Flash cost correctly · calculates Gemini 3 Flash Preview cost correctly · calculates GPT-5 cost correctly … |
| `tests/e2e/performance.test.ts` | 31 | E2E Performance — Lazy Loading · MainLayout lazy loads 12+ components · E2E Performance — Query Limits · app page size < supabase limit … |
| `tests/edge-functions/integration/ai-features.test.ts` | 31 | ai-recommendations · product_id válido → 200 + recomendações · contexto de orçamento → 200 + recomendações contextuais · produto inexistente → 404 … |
| `tests/edge-functions/integration/notifications.test.ts` | 31 | send-notification · notificação válida → 200 + notification_id · notificação broadcast para múltiplos usuários → 200 + count · user_id inexistente → 404 … |
| `tests/lib/date-utils-extended.test.ts` | 31 | formatDate — extended · formats Date object dd/MM/yyyy · formats ISO string · formats timestamp … |
| `tests/scripts/seed-shipping-boxes.test.mjs` | 31 | parseCsv · lê o CSV real: 4 caixas, cada uma com a linha do arquivo (cabeçalho é a linha 1) · o cabeçalho do CSV real são as colunas graváveis, sem as inner_*_cm geradas · aponta a linha que tem campo a mais ou a menos … |
| `tests/unit/quote-status-config.test.ts` | 31 | QUOTE_STATUS_CONFIG shape · defines all 10 expected statuses · every entry has a non-empty label · every entry has a color string … |
| `src/lib/external-db/rest-native.test.ts` | 30 | isRestNativeEligible · whitelisted COM coluna de busca → elegível mesmo com _search · A1: whitelisted SEM coluna de busca → continua elegível com _search · não-whitelisted → inelegível … |
| `src/pages/products/seller-carts/__tests__/cartViewModePrefs.test.ts` | 30 | getLocalDateStamp — timezone local · usa componentes de data LOCAL (não UTC) · formata com padding de mês/dia · não depende de toISOString (UTC) … |
| `supabase/functions/_shared/promo-tarefas/horasUteis.test.ts` | 30 | somarDiasUteis / subtrairDiasUteis: fim de semana não conta: sexta + 1 = segunda; sábado + 1 = segunda · somarDiasUteis / subtrairDiasUteis: feriado no meio da semana é pulado · somarDiasUteis / subtrairDiasUteis: feriado na sexta + na segunda: quinta + 1 = terça · somarDiasUteis / subtrairDiasUteis: virada de ano: 31/12 + 1 = 02/01 com 01/01 feriado … |
| `tests/components/kit-builder/PersonalizationConfig.test.ts` | 30 | PersonalizationConfig price inputs · clamps an old technique configuration and invalidates its stale quote price · removes dimensions when the selected technique does not price an area · atualiza a área de aplicação e preserva a técnica quando ela já pertence à área escolhida … |
| `tests/lib/print-area-grouping.test.ts` | 30 | groupPrintAreasByComponent · groups areas by component and location · puts null component under  · sorts primary areas first within locations … |
| `tests/unit/format-utils.test.ts` | 30 | formatTooltipNumber · returns  · returns  · returns  … |
| `tests/unit/freight-quest/freight-property-based.test.ts` | 30 | property: preço nunca zero ou negativo · método %s: preço > 0 para todo peso e quantidade · property: peso total determinístico · w=%i g × q=%i → totalWeightKg correto … |
| `e2e/reports-bi-module.spec.ts` | 29 | Reports / BI Module - Public Access (No Auth) · should redirect to auth when accessing ${route.path} unauthenticated · should display auth page for all report routes · should not expose BI/report data to unauthenticated users … |
| `e2e/catalog/catalog-search-audit.spec.ts` | 29 | Catálogo · Busca · termos comuns (grade não-vazia + relevância) · busca comum retorna resultados relevantes:  · Catálogo · Busca · SKU exato (bug #1) · busca por SKU encontra o produto:  … |
| `src/components/admin/__tests__/DimensionQualityPanel.test.tsx` | 29 | paraNumero · aceita número, string numérica e devolve null no resto · maiorMedida / medidaAbsurda · pega a maior das três medidas escalares … |
| `src/components/inventory/__tests__/ri[REDACTED].test.tsx` | 29 | RiskKpi · renders label, value and sub · renders with alert style when alert=true · renders with warning style when warning=true … |
| `src/components/products/__tests__/ColorSwatchTwoLineOverflow.test.tsx` | 29 | V1 ProductColorSwatches (wrap, max=14) · 7 cores → exibe TODAS, sem chip  · 14 cores → exibe TODAS, sem chip  · 20 cores → 13 bolinhas + chip  … |
| `src/hooks/admin/__tests__/useNoveltiesPipeline.test.ts` | 29 | mapNoveltyRow · normaliza numero que vem como texto do postgrest · mantem days_remaining nulo quando a novidade nao expira · usa rotulo legivel quando falta nome ou sku … |
| `src/lib/freight/__tests__/packMixed.test.ts` | 29 | packMixed · 50 cadernetas + 50 squeezes cabem numa GG só · misturar nunca usa mais caixas que separar · preserva a quantidade de cada produto quando precisa de várias caixas … |
| `src/lib/stock/__tests__/stock-notes.test.ts` | 29 | parseStockNote · lê a linha completa do PostgREST · normaliza supplier_id vazio para null e is_pinned ausente para false · descarta datas inválidas sem quebrar o registro … |
| `tests/components/pages/KitBuilderPage.test.tsx` | 29 | KitBuilderPage · renderiza o passo box (padrão) · renderiza o passo items · renderiza o passo personalization … |
| `tests/e2e/analytics-bi.test.ts` | 29 | E2E Analytics — BI Metrics · total = approved + rejected + pending · conversion rate is correct · avg ticket = revenue / approved … |
| `tests/lib/kit-builder-price.test.ts` | 29 | kit-builder price-calculator · calculateBoxPrice · returns 0 for null box · multiplies box price by quantity … |
| `tests/lib/masked-suffix.test.ts` | 29 | normalizeMaskedSuffix — paridade de comprimento · 0 chars (null) →  · 1 char  · 2 chars  … |
| `tests/pages/ProductDetail.test.ts` | 29 | mapPromobrindToProduct — full integration · maps basic fields correctly · maps colors with hex, code, images · maps materials from comma-separated string … |
| `tests/unit/sensitive-masking.test.ts` | 29 | maskSecretValue · masks null with ???? placeholder · masks undefined · masks empty string … |
| `src/components/common/__tests__/IntelligenceBadges.adversarial.test.tsx` | 28 | [A] Toggle OFF — TODOS os 9 tipos desaparecem (data-testid) · OCULTA type= · [B] Toggle ON — TODOS os 9 tipos visíveis (data-testid) · EXIBE type= … |
| `src/components/inventory/__tests__/RuptureConfidencePanel.test.tsx` | 28 | paraNumero · aceita o numeric que o PostgREST manda como texto · devolve nulo para nulo e para lixo · confiancaFraca … |
| `src/components/mockup/__tests__/techniqueColorUtils.test.ts` | 28 | classifyTechnique · detecta  · detecta  · detecta  … |
| `src/components/search/__tests__/useGlobalSearch.test.ts` | 28 | useGlobalSearch · expõe estado inicial e sugestões rápidas · limpa resultados para consultas com menos de 3 caracteres sem chamar a IA · busca mista monta resultados de produtos, clientes, orçamentos e tabelas auxiliares … |
| `src/components/ui/__tests__/currency-input.test.ts` | 28 | CurrencyInput · round2 · round2(%s) === %s · CurrencyInput · formatBR (pt-BR, 2 casas) · formata com vírgula decimal e ponto de milhar … |
| `src/hooks/__tests__/bug-g7-regression.unit.test.ts` | 28 | BUG-G7 — TooltipTrigger asChild nao envolve Radix composto · nenhum bloco TooltipTrigger asChild contem <Select> · ordem correta dentro do Select: Tooltip -> span wrapper -> SelectTrigger; SelectContent fora do Tooltip · DEFAULT_SORT_VALUE deriva do SSOT (SORT_OPTIONS[0]) … |
| `src/lib/freight/__tests__/planFreight.robustez.test.ts` | 28 | planFreight — falha fechada: caixa ou parâmetro inválido bloqueia · controle: 3 cubos de 30 cm dão 2× GG + 1× M, com cubado maior que zero · linha crua de freight_settings (snake_case) não vira cubado 0 com status ok · divisor dos Correios %d bloqueia o plano … |
| `tests/components/KitComposition.test.tsx` | 28 | KitComposition · renders trigger card with component count · abre o diálogo pelo teclado (%s) · renders header with correct component and piece counts in dialog … |
| `tests/factory/factory.test.ts` | 28 | Q24 — namespace por RUN_ID + WORKER_ID · compõe o namespace com run e worker · separa workers — o mesmo label vira registro distinto · separa execuções — mesmo worker, run diferentes não colidem … |
| `tests/hooks/hooks-audit-bugfix-08-14.test.ts` | 28 | BUG-08 -- polling nao recriado apos fetch · setInterval de 60s criado UMA vez por montagem · polling dispara fetch apos 60s (timer nao resetado) · notificationsLengthRef como dep estavel (sem notifications.length no codigo) … |
| `tests/scripts/check-security-definer-audit.test.mjs` | 28 | computeViolations · não sinaliza nada quando rows está vazio · sinaliza proconfig null (sem search_path) · não sinaliza quando o array proconfig contém search_path= … |
| `tests/unit/error-kind-inference.test.ts` | 28 | inferErrorKind · returns null when success=true (regardless of other fields) · returns existing errorKind as-is when already set · returns  … |
| `e2e/catalog/product-sorting.spec.ts` | 27 | Catálogo • Ordenação — Contrato visual e SSOT (G1, G5) · G1 • trigger possui data-testid estável · G1 • dropdown expõe os 9 items com data-testid por value · G5 • trigger desktop tem largura ampliada (sm:w-52) … |
| `e2e/flows/36-freight-dashboard-stress.spec.ts` | 27 | dashboard: carregamento de rotas críticas @smoke · rota  · wizard orçamento: validação de cada botão e transição @freight · botão Próximo desabilitado quando campos obrigatórios ausentes … |
| `src/components/admin/shipping-boxes/__tests__/shippingBoxFormSchema.test.ts` | 27 | parseShippingBoxForm — payload · caixa P real vira o payload do serviço, em cm, mm e gramas, sem medida interna · parseShippingBoxForm — recusas · peso máximo 1 g acima do vazio passa (0,5 kg = 500 g contra 499 g) … |
| `src/components/engraving/__tests__/EngravingAuditLogPanel.test.tsx` | 27 | diffSnapshots · lista só os campos que mudaram de verdade · trata array trocado como mudança (caso real do UVDIG-PL-02) · num INSERT (sem valor_antes) mostra todo campo como novo … |
| `src/components/quotes/__tests__/QuoteBuilderSummaryColumn.collapsedHeader.test.ts` | 27 | QuoteBuilderSummaryColumn — header do item (visual/estrutural) · nome do produto força quebra em até 2 linhas (webkit-box + WebkitLineClamp) e não usa truncate · SKU e cor ficam na mesma linha (flex-wrap items-center), cor logo após o código · bloco recolhido exibe Qtd / Vl Unitário / Subtotal empilhados com rótulos uppercase … |
| `src/hooks/common/__tests__/useEntitySelectionMode.test.ts` | 27 | estado inicial · selectedCount=0, sem IDs · modais fechados · selectedProducts vazio … |
| `src/hooks/products/__tests__/useAdvancedFilters.test.ts` | 27 | useAdvancedFilters · estado inicial · BUG-LOADING-01: isLoading inicia false (sem flash de skeleton) · filters iniciam como defaultAdvancedFilters … |
| `src/hooks/quotes/__tests__/useQuoteItems.test.ts` | 27 | estado inicial · items, activeItemIndex e expandedItems iniciam vazios · aceita initialItems como seed · addProductWithColor … |
| `src/lib/quotes/__tests__/collapsedItemsStorage.test.ts` | 27 | normalizeQuoteId · mapeia null/undefined/ · preserva ids reais (e faz trim) · collapsedItemsStorageKey … |
| `src/lib/quotes/__tests__/personalizationSummary.test.ts` | 27 | normalizeColorsCount · normaliza %p → %p · formatColors · singular vs plural … |
| `src/pages/magazine/__tests__/useMagazineEditor.staleRef.test.ts` | 27 | useMagazineEditor — stale ref race condition · restaura rascunho local quando a versão-base ainda coincide · permite reaplicar conscientemente recovery conflitante sobre a versão atual · não restaura sobre versão remota mais nova e permite descartar … |
| `tests/stock-types.test.ts` | 27 | calculateStockStatus · returns out_of_stock when current is 0 · returns incoming when current is 0 but in transit > 0 · does NOT derive critical from min (deprecated) … |
| `tests/e2e/catalog-price-freshness-badge.test.tsx` | 27 | E2E Catálogo — visibilidade do PriceFreshnessBadge por host · Produto FRESH (5d, threshold 60d) — preço dentro do prazo · Card (icon-only) NÃO renderiza badge · EnhancedCard (icon-only) NÃO renderiza badge … |
| `tests/unit/trending-score.test.ts` | 27 | calculateTrendingScore · classification boundaries · returns  · returns  … |
| `tests/unit/variant-matching.test.ts` | 27 | normalizeColorName · returns empty string for null · returns empty string for undefined · returns empty string for empty string … |
| `src/components/products/gallery/PromoFlixPlayer.test.tsx` | 26 | PromoFlixPlayer Automated Tests · should initialize volume from localStorage · should initialize playing state from localStorage · should show manual load button after 10s timeout if video is stuck … |
| `src/hooks/products/__tests__/useProductsLightweight.test.ts` | 26 | mapLightweightToProduct · retorna id como string mesmo quando input é number · FIX BUG-D: prefere leaf_category_id sobre category_id sobre main_category_id · FIX BUG-D: usa category_id quando leaf_category_id nulo … |
| `src/lib/quotes/__tests__/expiration.test.ts` | 26 | computeExpiration — casos canônicos · valid_until=%s → diff=%i label=%s tone=%s · computeExpiration — fuso negativo NÃO causa off-by-one (regressão) · +1d em ISO date-only resolve para 1 dia, não 0 … |
| `src/pages/admin/__tests__/AdminFreteSettingsPage.test.tsx` | 26 | AdminFreteSettingsPage — estados · mostra título, SEO e container padrão mesmo enquanto carrega · em erro avisa e deixa tentar de novo · não quebra quando a linha não está visível … |
| `src/pages/products/__tests__/CartHeaderEdgeCases.test.ts` | 26 | shippingDeadlineSchema — inputs extremos · aceita null (limpar prazo) · trata string vazia como null · rejeita formato inválido (dd/mm/aaaa) … |
| `src/pages/products/seller-carts/__tests__/undoCopy.test.ts` | 26 | undoCopy — SSOT: duração + singular/plural · duração de 8 segundos · UNDO_DURATION_MS é 8000ms (contrato do fluxo Desfazer) · UNDO_DURATION_LABEL é  … |
| `src/utils/__tests__/image-utils.fuzz.test.ts` | 26 | getCdnUrl — fuzz (variantes × formas de URL) · aplica a variante pedida a qualquer URL CDN, com ou sem sufixo prévio (168 casos) · é idempotente: reaplicar variantes nunca acumula sufixos (144 combinações) · não altera URLs fora do CDN (30 casos) … |
| `tests/e2e/profile-user.test.ts` | 26 | E2E Profile — Form Validation · accepts valid profile · rejects empty name · rejects short name … |
| `tests/hooks/useReplenishments.test.ts` | 26 | Replenishment utility functions · isReplenishment · returns true when updated_at is 1+ day after created_at · returns false when updated_at equals created_at (new product) … |
| `tests/lib/external-db-invoke.test.ts` | 26 | extractFunctionErrorMessage · returns message from Error instance · returns generic message for non-Error · aceita envelope compatível de invokeEdge sem exigir instanceof Error … |
| `tests/scripts/check-dependency-audit.test.mjs` | 26 | dependency audit policy · accepts only the reviewed image-size propagation before its deadline · fails closed for any new vulnerable package or advisory · requires the complete reviewed advisory set … |
| `tests/unit/connection-error-copy.test.ts` | 26 | getErrorCopy · returns timeout copy for kind= · includes timeoutMs in hint when provided · returns network copy for kind= … |
| `src/components/admin/shipping-boxes/__tests__/ShippingBoxesManager.test.tsx` | 25 | ShippingBoxesManager — tabela e estados · pede a lista com as inativas e mostra externa, interna, peso em kg, fator e ordem · carregando: mostra o aviso e nenhuma tabela · erro: mostra a falha e  … |
| `src/components/cart/__tests__/cartCompanyCnpj.test.ts` | 25 | resolveCartCompanyCnpj · caminho 1 — CRM entrega CNPJ (fonte preferida) · CNPJ cru (14 dígitos) é mascarado para exibição · CNPJ já mascarado é re-normalizado e mascarado consistentemente … |
| `src/components/inventory/__tests__/product-risk-detail.test.tsx` | 25 | ProductRiskDetail — loading state · renders loading spinner when isLoading=true · ProductRiskDetail — error state · renders error message when summary has error and no data … |
| `src/lib/auth/__tests__/post-login-redirect.test.ts` | 25 | clearPostLoginRedirect · remove a chave do sessionStorage quando ela existe · nao lanca erro quando sessionStorage esta vazio · nao lanca erro quando sessionStorage.removeItem lanca excecao … |
| `src/lib/freight/__tests__/fitCount.test.ts` | 25 | fitCount — caderneta 21 × 14 × 1 cm, 120 g · P: geometria manda, 64 unidades · M: geometria manda, 128 unidades · G: geometria manda, 140 unidades … |
| `src/utils/__tests__/cnpj-gap-hunt.test.ts` | 25 | G1 — maskCnpj com input já mascarado não duplica separadores · idempotência: mask(mask(x)) === mask(x) · input parcial mascarado não gera pontuação órfã · G2 — normalizeCnpj com surrogate pairs / emoji / unicode invisível … |
| `supabase/functions/_shared/promo-tarefas/envelope.test.ts` | 25 | lerChaves: vazio nao devolve chave nenhuma (fail-closed) · lerChaves: formato v1 (texto e virgula) continua valendo · lerChaves: JSON com nomes · lerChaves: JSON por sistema vira sistema.nome … |
| `tests/contracts/webhooks.contract.test.ts` | 25 | contract: webhook-inbound v1 (passthrough) · aceita qualquer objeto (compat com produção) · aceita array (compat — v1 é any) · body vazio → 400 missing_body … |
| `tests/edge-functions/integration/data-ops.test.ts` | 25 | external-db-bridge · SELECT com tabela válida → 200 + rows · SELECT com filtro WHERE → 200 · INSERT → 200 + inserted_id … |
| `tests/hooks/useKitBuilderPageState.legacy.test.tsx` | 25 | Original PageState operational integration preserves its state/actions · empty save is rejected without success or network mutation · manual save uses real state and response, cancels debounce and acknowledges ID/revision · does not race with %s save … |
| `tests/hooks/voice/retry.test.ts` | 25 | withRetry · returns result on first success · retries on retryable error and succeeds · does not retry on non-retryable error … |
| `tests/integration/magazine-service-fuzz.test.ts` | 25 | magazineService — lifecycle happy path · snapshot legado ao editar título não apaga itens quando INSERT está indisponível · snapshot legado de metadados preserva IDs e ordem dos itens · falha de inclusão rejeita, nunca confirma o snapshot antigo como sucesso … |
| `tests/scripts/check-public-views-drift.test.mjs` | 25 | contrato real (.security/public-views-columns.json) · cobre exatamente as 10 views do contrato público · passa a validação estrutural hoje (0 erros) — nenhuma coluna sensível sem allowlist · v_products_public documenta ncm_code/ncm_id/bitrix_product_id como REQUER-PO … |
| `scripts/__tests__/promote-draft-migration.test.ts` | 24 | parseHandleList · retorna [] para vazio/undefined/null · aceita separador vírgula · aceita separador espaço … |
| `src/hooks/admin/__tests__/useSeoCatalog.test.ts` | 24 | toNum · converte numeric vindo como string · mantem numero · devolve 0 para nulo, undefined e texto invalido … |
| `src/hooks/quotes/__tests__/useAutoSaveQuote.test.ts` | 24 | migratePayload · migra payload v1 (sem campo version) para v2 · retorna payload v2 sem modificação (passthrough) · retorna null para versão futura (previne corrupção) … |
| `src/lib/ai/__tests__/quota-summary.test.ts` | 24 | parseAiQuotaRows · devolve lista vazia quando o payload nao e um array · descarta linhas sem user_id e mantem as validas · normaliza numeros e booleanos vindos como texto … |
| `src/lib/auth/__tests__/resolve-redirect-target.test.ts` | 24 | resolveRedirectTarget — precedência pós-login · 1️⃣ location.state.from vence todas as outras fontes · Google: state.from sobrescreve ?redirect e sessionStorage · E-mail/senha: state.from idem … |
| `src/lib/customization/__tests__/format-engraving-title.test.ts` | 24 | formatEngravingTitle · prioriza nome_tabela quando disponível · usa techniqueName como fallback quando nome_tabela vazio · usa groupName como último fallback antes do default … |
| `src/lib/edge/__tests__/invokeEdge-contracts.integration.test.ts` | 24 | invokeEdge contract — secrets-manager · cache_metrics: sucesso devolve envelope { ok, metrics } · reset_cache_metrics: 403 → error credential, data=null · erro embutido em envelope (200) é preservado para o caller … |
| `src/lib/freight/__tests__/fromKit.test.ts` | 24 | kitToPackInput — kit com caixa própria · uma peça = a caixa (id real, medida externa), peso = caixa + itens · alimenta planFreight: 5 kits de 680 g pesam 5 × 680 = 3.400 g · usa a medida EXTERNA da caixa real 94659 (11,5 × 11,5 × 19,5), não a interna … |
| `src/lib/freight/__tests__/packSingleProduct.test.ts` | 24 | packSingleProduct — caderneta · 7 unidades: a menor caixa que fecha é a P (cabem 64) · 100 unidades: a P não fecha (64), a M fecha (128) · 250 unidades: a GG fecha exatamente no peso máximo … |
| `src/lib/security/__tests__/magazine-guard-adversarial.test.ts` | 24 | validateBranding — G6 color key whitelist · drops unknown key  · drops unknown key  · drops unknown key  … |
| `src/lib/stock/__tests__/velocity.test.ts` | 24 | classifyVelocity · marca 5 un/dia ou mais como alta rotação · marca entre 1 e 5 como média rotação · marca fração positiva como baixa rotação … |
| `tests/fuzz/freight-quest-fuzzer.test.ts` | 24 | fuzz: injeções no campo event · SQL injection em event= · XSS em event= · fuzz: path traversal em campos de texto … |
| `tests/hooks/useSupplierComparison.test.ts` | 24 | useSupplierComparison · should return null when no product is provided · should query by category name when the product has no category id · should pass undefined filters when the product has no category at all … |
| `tests/lib/crm-db-fixed.test.ts` | 24 | invokeCrmDb · bloqueia a ponte antes do invoke quando não há sessão autenticada · returns data on success · throws on edge function error (non-retryable) … |
| `tests/lib/query-config-extended.test.ts` | 24 | CACHE_TIMES constants · VERY_STABLE is 24 hours · STABLE is 1 hour · TECNICAS is 30 min … |
| `tests/magazine/helpers.test.ts` | 24 | helpers/ringsOf — detecção de rings base · detecta ring-primary e ring-amber-500 na forma canônica · detecta família amber em qualquer shade (400, 500, 600, 700) · detecta ring-primary com opacity (ring-primary/50, ring-primary/70) … |
| `tests/scripts/check-no-db-push.test.mjs` | 24 | ALLOWLIST – new entry from PR · contains the new audit file entry · isAllowed() returns true for the new audit file (exact match) · isAllowed() rejects a path that is a prefix of the new entry … |
| `tests/utils/price-calculator.test.ts` | 24 | calculateBoxPrice · returns 0 for null box · multiplies box price by quantity · defaults quantity to 1 … |
| `src/components/system/__tests__/observabilityCards.test.tsx` | 23 | ImageQualityCard · loading mostra skeleton · erro mostra mensagem e Tentar de novo chama refetch · vazio … |
| `src/lib/inventory/__tests__/rupture-risk.test.ts` | 23 | rupture-risk constants · exposes the canonical horizon options · defaults the horizon to 3 days · computeRuptureRisk — precondition guards on current … |
| `src/lib/navigation/__tests__/active-match.test.ts` | 23 | isNavItemActive · highlights on the exact /carrinhos route · highlights on child routes /carrinhos/:id · highlights on deep child routes /carrinhos/:id/editar … |
| `src/lib/security/__tests__/anonAccessAudit.test.ts` | 23 | parseAnonAccessRows · devolve lista vazia quando a resposta nao e array · ignora itens invalidos e objetos sem nome · normaliza severidade e categoria … |
| `src/lib/security/__tests__/lastInternalRoute.deeplink.test.ts` | 23 | isSafeReturnPath · rejeita rota gated/auth: %s · aceita rota interna segura: %s · rejeita valores não-path (absoluto externo, vazio, null) … |
| `src/services/__tests__/shippingBoxService.test.ts` | 23 | shippingBoxService — listagens · listActive: só vivas e ativas, por sort_order e code · listAll: vivas, sem filtrar is_active · listDeleted: só excluídas, da mais recente para a mais antiga … |
| `supabase/functions/external-db-bridge/callerSelectIsHeavy.test.ts` | 23 | extractBaseColumn: nome simples · extractBaseColumn: alias PostgREST  · extractBaseColumn: operadores JSON  · extractBaseColumn: alias + JSON op combinados … |
| `tests/components/PriceFreshnessBadge.catalog-visibility.test.tsx` | 23 | PriceFreshnessBadge — visibilidade nos componentes do catálogo · ProductCard / EnhancedProductCard / ProductTableView (variant= · NÃO renderiza quando fresh (preço atualizado dentro de 50% do threshold) · NÃO renderiza quando o status é unknown (data ausente) … |
| `tests/edge-functions/integration/generate-mockup.test.ts` | 23 | generate-mockup · happy path · returns 200 with mockupUrl/mockup_url and a mockup_id · mockupUrl points to a safe https CDN (no javascript:/data:) … |
| `tests/edge-functions/integration/manage-users.test.ts` | 23 | manage-users · listar usuários (GET) · admin recebe 200 com array de usuários · lista não expõe password_hash ou tokens … |
| `tests/edge-functions/integration/webhooks.test.ts` | 23 | webhook-inbound · payload válido · POST com envelope v2 → 200 · idempotência: segundo request com mesma idempotency_key → 200 sem duplicar … |
| `tests/hooks/useLegacyLintLifecycle.test.ts` | 23 | legacy advanced filters mount lifecycle · loads all five sources with original predicates and limits once despite changing wrapper objects · keeps the original mount-only contract if a provider returns new fetch callbacks · keeps loading until every source settles and maps hierarchical source data … |
| `tests/lib/catalog-stock-status.test.ts` | 23 | getCatalogStockStatus — fronteiras do limiar padrão (10) · stock=%s => %s · getCatalogStockStatus — entradas anômalas normalizam para out-of-stock · %s => out-of-stock … |
| `tests/scripts/check-workflow-contracts-parser.test.mjs` | 23 | hasPullRequestTrigger · %j → %s · C2/C12/C22 agora valem para pull_request_target (gatilho mais perigoso) · comentários não aplicam restrições de PR a um workflow apenas push … |
| `tests/unit/db-retry.test.ts` | 23 | A: erro exato do incidente 403 · B: status no texto (coderabbit Major) · C: UUID contendo dígitos de status · 4403 dentro de UUID não vira permanente … |
| `tests/unit/forecast.test.ts` | 23 | linearRegression · returns zero slope/intercept/std for empty array · returns zero slope for single element (uses element as intercept) · computes slope=0 for a flat series … |
| `tests/utils/masks-extended.test.ts` | 23 | maskCnpj · should format full CNPJ · should handle partial input · should strip non-digits … |
| `src/components/cart/__tests__/SortableCartItemExcellence.test.tsx` | 22 | SortableCartItem Excellence UI · renders product name correctly · renders SKU with correct formatting · renders unit price correctly using PriceLabel … |
| `src/components/inventory/__tests__/stock-category-tree-select.test.tsx` | 22 | StockCategoryTreeSelect — loading state · renders skeleton when isLoading=true · StockCategoryTreeSelect — basic render · renders  … |
| `src/hooks/assistant/__tests__/useClientBrandSignals.test.ts` | 22 | sem cliente · não consulta o CRM e devolve os sinais zerados · cliente sem ramo · deixa ramoPaiId nulo e confiança baixa, sem inventar ramo … |
| `src/hooks/quotes/__tests__/quoteHelpers.validation.test.ts` | 22 | quoteHelpers validation logic · throws error when percent is > 100 · throws error when amount is > subtotal · throws error when discount is negative … |
| `src/lib/crm/__tests__/seller-links.test.ts` | 22 | parseCrmSellerLinkRows · aceita o payload da RPC e normaliza campos · descarta linha sem uuid e com seller id inválido · devolve lista vazia para payload que não é array … |
| `src/lib/edge/__tests__/invokeExport.test.ts` | 22 | invokeEventsToCSV · gera header + linhas com ISO · escapa vírgula, aspas e quebra de linha · lida com campos ausentes (latencyMs/errorKind/attempts) … |
| `tests/components/PriceFreshnessBadge.colorMatrix.test.tsx` | 22 | PriceFreshnessBadge — matriz cromática + conteúdo pt-BR (status × variant) · variant=inline (PDP / Quick View) · fresh: emerald-700 +  · aging: amber-700 + ainda usa label  … |
| `tests/components/PriceFreshnessBadge.copyAssertions.test.tsx` | 22 | PriceFreshnessBadge — cópia pt-BR exata por variant · variant=inline (PDP / Quick View) · fresh:  · aging:  … |
| `tests/contracts/product-webhook.contract.test.ts` | 22 | contract: product-webhook v1 (compat com produção) · aceita payload válido (upsert, default v1) · aceita produto com campos opcionais ricos · payload sem body → 400 missing_body … |
| `tests/e2e/favorites-module.test.ts` | 22 | E2E Favoritos — Gestão de Listas · identifica a lista padrão corretamente · valida token de compartilhamento ativo · calcula total de itens entre todas as listas … |
| `tests/e2e/ui-components.test.tsx` | 22 | E2E UI — Button Variants · renders  · default variant renders · E2E UI — Button Sizes … |
| `tests/edge-functions/integration/ai-content-materials-ops.test.ts` | 22 | analyze-logo-colors · returns 200 with a colors array on success · rejects SVG logos with 400 · returns 401 without a token … |
| `tests/edge-functions/integration/ai-recommendations.test.ts` | 22 | ai-recommendations · happy path · retorna 200 com array de recomendações · cada recomendação tem product_id e score numérico … |
| `tests/edge-functions/integration/image-proxy.test.ts` | 22 | image-proxy · proxy de imagem válida · retorna 200 com Content-Type image/* para URL válida · inclui Cache-Control com max-age para imagens … |
| `tests/edge-functions/integration/semantic-search.test.ts` | 22 | semantic-search · busca semântica — happy path · retorna 200 com results array e scores · cada resultado tem product_id e score entre 0 e 1 … |
| `tests/edge-functions/integration/trends-insights.test.ts` | 22 | trends-insights · happy path · retorna 200 com array de trends e metadata · cada trend tem category, growth_pct e rank … |
| `tests/hooks/useSimulatorWizard.test.ts` | 22 | WIZARD_STEPS · has exactly 4 steps in correct order · getStepIndex · returns correct indices … |
| `tests/lib/postgrest-migration.test.ts` | 22 | postgrest helper — table aliases · resolves products → v_products_public · resolves suppliers → v_suppliers_public · postgrest helper — PT↔EN column remap … |
| `tests/lib/rest-native-fallback.test.ts` | 22 | rest-native-fallback: supabase-direct module · resolveTable - alias resolution · resolves products → v_products_public · resolves suppliers → v_suppliers_public … |
| `tests/lib/personalization/adapters/price-response.adapter.test.ts` | 22 | detectPriceSchema · detecta v5.9 nested · detecta v6.x flat · detecta v7-new … |
| `tests/pages/kit-builder/useKitBuilderQuote.test.ts` | 22 | useKitBuilderQuote — payloads · inclui seller_id e chave de idempotência na RPC transacional · anexa a observação do kit ao final das notas do orçamento · não anexa observação quando o kit não tem notas … |
| `tests/rls/telemetry-logs-connections-access.test.ts` | 22 | Helpers semânticos — alinhamento com gates primitivos · can_view_audit_logs(${r}) === is_dev(${r}) · can_view_telemetry(${r}) === is_supervisor_or_above(${r}) · can_view_connections(${r}) === is_supervisor_or_above(${r}) … |
| `tests/scripts/check-allowlist-memory-crosscheck.test.mjs` | 22 | .security/ ausente (bug real corrigido) · sai com exit 2 e mensagem ❌ limpa, sem stack trace bruto do Node · exit 2 (erro operacional) é distinto de exit 1 (achado real de cross-check) · .security/ existente e vazio … |
| `tests/security/crm-db-bridge-ownership.test.ts` | 22 | crm-db-bridge — resolução de role · papéis amplos não são tratados como vendedor · vendedor e agente têm escopo por carteira · a role mais ampla vence quando o usuário tem várias (ROLE_ORDER no handler) … |
| `tests/unit/catalog-stock-status.test.ts` | 22 | getCatalogStockStatus · exports CATALOG_LOW_STOCK_THRESHOLD = 10 · returns out-of-stock for null · returns out-of-stock for undefined … |
| `tests/unit/novelty-dates.test.ts` | 22 | formatDaysAgoFromTs · returns  · returns  · returns  … |
| `tests/unit/roles.test.ts` | 22 | getRoleLabel · returns  · returns  · returns  … |
| `tests/utils/price-freshness.extreme-thresholds.test.ts` | 22 | getPriceFreshness — thresholds inválidos voltam ao default 60d · threshold $label → default 60d e classifica corretamente · getPriceFreshness — threshold = 1 dia (cotação volátil) · hoje (0d) ainda é fresh — vendedor não é alarmado no mesmo dia … |
| `src/components/admin/shipping-boxes/__tests__/ShippingBoxFormDialog.test.tsx` | 21 | ShippingBoxFormDialog — rolagem · a área dos campos rola por CSS nativo, em coluna flexível dentro do diálogo · salvar sem o peso máximo traz o campo do peso, com a mensagem, para a vista · com vários erros, vai para o primeiro campo errado da tela … |
| `src/components/inventory/__tests__/StockDashboard.test.tsx` | 21 | StockDashboard — render states · mostra o estado de carregamento (skeletons + progresso) · mostra estado de erro com botão  · renderiza cartões de KPI e tabela quando carregado … |
| `src/components/mockup/__tests__/a11y.mockup.test.tsx` | 21 | ProductSearchCombobox — a11y · não tem violações axe no estado fechado · não tem violações axe no estado aberto (lista exposta) · não tem violações axe com um produto já selecionado … |
| `src/hooks/admin/__tests__/useCatalogUsageAnalytics.test.ts` | 21 | lerSortEventData · aceita o formato gravado pela vitrine · recusa registro fora do formato em vez de derrubar a agregação · normaliza campos ausentes sem inventar valor … |
| `src/hooks/calendar/__tests__/useCommemorativeCalendar.test.ts` | 21 | mapDate · traduz a linha da view, inclusive product_count como string · aceita data movel sem dia · mapDateProduct … |
| `src/hooks/common/__tests__/useDebounce.test.ts` | 21 | useDebounce · retorna valor inicial imediatamente · nao atualiza antes do delay · atualiza após o delay completo … |
| `src/hooks/common/__tests__/useUnsavedChangesGuard.test.ts` | 21 | estado inicial · showDialog=false, nenhuma ação pendente · message padrão em PT-BR · message customizada respeitada … |
| `src/hooks/quotes/__tests__/useQuoteConcurrencyGuard.test.ts` | 21 | estado inicial · baseline é null quando quote=null · retorna funções estáveis (useCallback) · checkForConflict — sem consulta ao DB … |
| `src/lib/auth/auth-utils.test.ts` | 21 | auth-utils · getGreeting · returns  · returns  … |
| `src/lib/auth/__tests__/checkLoginGate.test.ts` | 21 | isOperationalGateBlock · allowed=false + reason operacional %s → true · %o → false · gateBlockMessage … |
| `src/lib/freight/__tests__/quoteContract.test.ts` | 21 | quoteRequestSchema · aceita o pedido válido, com e sem ready_date · recusa: %s · quoteResponseSchema … |
| `src/lib/mockup/__tests__/creditos.test.ts` | 21 | parseMockupCreditoRows · converte numeric em string para numero · preserva limite nulo como null, sem virar zero · descarta linha sem user_id e payload que nao e lista … |
| `src/utils/cnpj-schema.test.ts` | 21 | cnpjOptionalSchema · normalizes masked CNPJ to 14-digit string on parse · accepts already-normalized 14-digit input · coerces empty / null / undefined to null … |
| `supabase/functions/generate-mockup/index.geometry.test.ts` | 21 | geometry (generate-mockup) — sem dimensões cadastradas, o fallback é a estimativa do editor · sem dimensões a conta usa 8×20 cm (o que o editor mostra), não o produto-referência de 20 cm do canvas · dimensões inválidas (0, negativa, string) valem como ausentes — mesmo fallback, nunca NaN · o handler recusa payload sem nenhuma dimensão real (422 missing_dimensions) … |
| `tests/components/PriceFreshnessBadge.a11y.test.tsx` | 21 | PriceFreshnessBadge — acessibilidade · aria-label rico por status · fresh: menciona  · aging: menciona  … |
| `tests/edge-functions/integration/categories-api.test.ts` | 21 | categories-api · GET /categories-api — happy path · retorna 200 com array de categorias · cada categoria tem id, name e slug definidos … |
| `tests/edge-functions/integration/rate-limit-check.test.ts` | 21 | rate-limit-check · within limit · retorna 200 com allowed=true quando dentro do limite · remaining decresce a cada chamada … |
| `tests/edge-functions/integration/send-transactional-email.test.ts` | 21 | send-transactional-email · happy path — email enviado · retorna 200 com message_id para template válido · inclui X-Request-Id no header de resposta … |
| `tests/edge-functions/integration/webhook-inbound.test.ts` | 21 | webhook-inbound · v2 — envelope strict · aceita payload v2 válido com idempotency_key e retorna 200 · aceita payload v2 sem idempotency_key (campo opcional) … |
| `tests/hooks/useProducts.test.ts` | 21 | findKnownHex · finds exact match · is case insensitive · handles accents (NFD normalization) … |
| `tests/hooks/useTechniquePricing.test.ts` | 21 | filterMatchingTables · filters by table_code match · filters by fullcode match · filters case-insensitively … |
| `tests/hooks/freight/useShippingBoxes.test.ts` | 21 | useShippingBoxes · por padrão lê só as ativas e devolve linhas e caixas do motor · includeInactive traz as inativas nas linhas, mas o motor só recebe ativa e mapeável · caixa excluída que chegue na lista não vai para o motor … |
| `tests/scripts/check-anon-write-grants.test.mjs` | 21 | loadAllowlist · devolve grants=[] quando o arquivo não existe · lê grants de um arquivo válido · tolera arquivo sem campo grants (array vazio) … |
| `tests/scripts/gates-hardening-regressions.test.mjs` | 21 | check-generated-files-protected · redução real ≥20% num arquivo gerado reprova (100 → 50 linhas) · redução pequena (<20%) passa · GITHUB_BASE_SHA com opção do git ( … |
| `tests/unit/format.test.ts` | 21 | formatCurrency · formats zero with two decimal places · formats a positive integer · formats decimal values with exactly 2 fractional digits … |
| `tests/unit/quote-calculations.test.ts` | 21 | Quote Calculations — Edge Cases · Desconto · desconto 0% não altera o preço · desconto 100% resulta em total zero … |
| `tests/utils/imageProxy.test.ts` | 21 | imageProxy · getProxiedImageUrl · retorna null para url null · retorna null para url undefined … |
| `docs/agentes/resgates/quote-comments/testes/useQuoteComments.test.ts` | 20 | quote comments service boundary · does not fetch or mutate without an authenticated user · does not fetch or mutate without a quote id · shows loading while the first page is unresolved … |
| `e2e/collections-module.spec.ts` | 20 | Collections Module - Public Access (No Auth) · should redirect to auth when accessing /colecoes unauthenticated · should redirect to auth when accessing /colecoes/:id unauthenticated · should display auth page when accessing /colecoes … |
| `e2e/compare-module.spec.ts` | 20 | Compare Module - Public Access (No Auth) · should redirect to auth when accessing /comparar unauthenticated · should display auth page when accessing /comparar · should not expose comparison data to unauthenticated users … |
| `e2e/favorites-module.spec.ts` | 20 | Favorites Module - Public Access (No Auth) · should redirect to auth when accessing /favoritos unauthenticated · should display auth page when accessing /favoritos · should not expose favorites data to unauthenticated users … |
| `e2e/visual-search-module.spec.ts` | 20 | Visual Search Module - Public Access (No Auth) · should redirect to auth when accessing /raio-x unauthenticated · should display auth page when accessing /raio-x · should not expose visual search data to unauthenticated users … |
| `e2e/ui/cart-delete-header-popover-exhaustive.spec.ts` | 20 | CartHeaderButton — exaustivo (delete via popover) · happy path — clique → dialog → confirmar → 1 DELETE → cartão some @smoke · carrinho expandido com itens — lixeira abre dialog mesmo após fechamento do popover · DELETE 200 com 0 linhas removidas — trata como erro e mantém o carrinho … |
| `recovery/src-legacy/src/utils/price-freshness.test.ts` | 20 | Price Freshness Utility · formatPriceDateShort · formats date in pt-BR short format · formatPriceDateLong … |
| `src/components/cart/__tests__/PopoverQtyInput.exhaustive.test.tsx` | 20 | normalizeQty — property-based (1000 amostras) · resultado sempre em [MIN_QTY, MAX_QTY] ou null · idempotência: normalize(String(normalize(x))) === normalize(x) · respeita a extração de dígitos por regex /[^0-9]/g … |
| `src/components/freight-plan/__tests__/FreightPlanCard.test.tsx` | 20 | FreightPlanCard · produto marcado  · sem nenhuma caixa cadastrada (e sem erro de rede) o card não aparece · digitar em outro campo da página não redesenha o card (React.memo) … |
| `src/components/inventory/__tests__/FutureStockDialog.test.tsx` | 20 | FutureStockDialog — render states · não renderiza conteúdo quando open=false · mostra estado vazio quando não há entradas · renderiza título, badge de contagem e KPIs com dados … |
| `src/components/inventory/__tests__/VariantStockRowActions.test.tsx` | 20 | VariantStockRowActions · Copiar SKU · copia o SKU da variação no clipboard e emite toast de sucesso · mostra erro profissional se clipboard falhar (sem fallback disponível) · VariantStockRowActions · Carrinho … |
| … +2587 linhas — lista completa em `context.json` | | |

## L. Eventos de webhook tratados (contratos com sistemas externos)

| Evento | Arquivo |
|---|---|
| `recovered` | `recovery/src-legacy/src/lib/external-db/bridge-telemetry-client.ts` |
| `unavailable` | `recovery/src-legacy/src/lib/external-db/bridge-telemetry-client.ts` |
| `added` | `src/lib/query-config.ts` |
| `updated` | `src/lib/query-config.ts` |
| `change` | `src/pages/products/seller-carts/cartViewModeTelemetry.ts` |
| `retry_and_cleanup` | `supabase/functions/connections-hub-audit/index.ts` |
| `create` | `supabase/functions/manage-users/index.ts` |
| `delete` | `supabase/functions/manage-users/index.ts` |
| `promote_role` | `supabase/functions/manage-users/index.ts` |
| `revoke_sessions` | `supabase/functions/manage-users/index.ts` |
| `update_email` | `supabase/functions/manage-users/index.ts` |
| `update_password` | `supabase/functions/manage-users/index.ts` |
| `update_profile` | `supabase/functions/manage-users/index.ts` |
| `string` | `supabase/functions/webhook-inbound/index.ts` |

## M. Efeitos colaterais (e-mail, SMS, cobrança, fila — não são idempotentes por padrão)

| Chamada | Arquivo |
|---|---|
| `notify_discount_approval_request` | `recovery/block04_functions.sql` |
| `notify_hardening_regression` | `recovery/block04_functions.sql` |
| `notify_new_order` | `recovery/block04_functions.sql` |
| `notify_quote_client_response` | `recovery/block04_functions.sql` |
| `notify_quote_status_change` | `recovery/block04_functions.sql` |
| `notify_discount_approval_request` | `recovery/block05_triggers.sql` |
| `notify_discount_approval_trigger` | `recovery/block05_triggers.sql` |
| `notify_new_order` | `recovery/block05_triggers.sql` |
| `notify_quote_client_response` | `recovery/block05_triggers.sql` |
| `notify_quote_status_change` | `recovery/block05_triggers.sql` |
| `notify_discount_approval_request` | `recovery/full-public-schema.sql` |
| `notify_discount_approval_trigger` | `recovery/full-public-schema.sql` |
| `notify_hardening_regression` | `recovery/full-public-schema.sql` |
| `notify_new_order` | `recovery/full-public-schema.sql` |
| `notify_quote_client_response` | `recovery/full-public-schema.sql` |
| `notify_quote_status_change` | `recovery/full-public-schema.sql` |
| `notify_discount_approval_request` | `recovery/patches/D4.2_quote_advanced/functions.sql` |
| `notify_quote_client_response` | `recovery/patches/D4.2_quote_advanced/functions.sql` |
| `notify_quote_status_change` | `recovery/patches/D4.2_quote_advanced/functions.sql` |
| `notify_hardening_regression` | `recovery/patches/D4.6_security_auth/functions.sql` |
| `notify_new_order` | `recovery/patches/D5_misc_cross_cutting/functions.sql` |
| `notify_quote_client_response` | `recovery/sql/01_missing_functions.sql` |
| `invoke(` | `recovery/src-legacy/src/hooks/useCategoriesTree.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useColorSystem.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useCommemorativeDates.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useConnectionTestDetails.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useConnectionTestHistory.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useConnectionTester.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useConsecutiveFailures.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useDeviceDetection.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useDropboxFiles.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useExternalCategoriesQuery.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useExternalDatabase.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useExternalDbInspect.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useExternalSimulator.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useIPValidation.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useKitIdentitySuggestion.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useLogoColorAnalysis.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useMagicUpGeneration.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/usePrintAreas.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useProductSeoAI.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useProductSupplierSources.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useProductsByCategory.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useProdutoRamoAtividade.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useQuotes.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useSecretsManager.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useStepUpAuth.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useTechniquePricing.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useTechniquePricingOptions.ts` |
| `invoke(` | `recovery/src-legacy/src/hooks/useTransactionalEmail.ts` |
| `notify` | `recovery/src-legacy/src/lib/external-db/cold-start-recorder.ts` |
| `invoke(` | `recovery/src-legacy/src/pages/Auth.tsx` |
| `.add('ring-2'` | `recovery/src-legacy/src/pages/MockupGenerator.tsx` |
| `invoke(` | `recovery/src-legacy/src/pages/quote-view/QuoteActionHandlers.ts` |
| `invoke(` | `recovery/src-legacy/src/pages/quote-view/QuoteBitrixSync.ts` |
| `.add('high-contrast'` | `src/components/a11y/AccessibilityProvider.tsx` |
| `.add('keyboard-mode'` | `src/components/a11y/AccessibilityProvider.tsx` |
| `invoke(` | `src/components/admin/OwnershipRepairDialog.tsx` |
| `invoke(` | `src/components/admin/connections/DataSourceDebugTab.tsx` |
| `invoke(` | `src/components/admin/products/kit-components/api.ts` |
| `enqueue(` | `src/components/admin/telemetry/OptimizationQueuePanel.tsx` |
| `notifyRouteChange` | `src/components/common/RouteScrollReset.tsx` |
| `.add('compare-focus-mode'` | `src/components/compare/FocusModeToggle.tsx` |
| `.add('opacity-100'` | `src/components/quotes/QuoteBuilderProductSearch.tsx` |
| `notify` | `src/components/quotes/QuoteProductColorSelector.tsx` |
| `invoke(` | `src/contexts/DevChallengeContext.tsx` |
| `.add('dark'` | `src/contexts/ThemeContext.tsx` |
| `invoke(` | `src/hooks/admin/useV4Callbacks.ts` |
| `invoke(` | `src/hooks/intelligence/useExternalDatabase.ts` |
| `invoke(` | `src/hooks/products/useCategoriesTree.ts` |
| `invoke(` | `src/hooks/products/useColorSystem.ts` |
| `invoke(` | `src/hooks/products/useExternalCategoriesQuery.ts` |
| `notify` | `src/hooks/quotes/useAutoSaveQuote.ts` |
| `notify_discount_approval_request` | `src/hooks/quotes/useDiscountApproval.ts` |
| `notify` | `src/hooks/quotes/useQuoteBuilderState.ts` |
| `invoke(` | `src/lib/external-rpc.ts` |
| `.add('theme-transitioning'` | `src/lib/theme-presets.ts` |
| `notify` | `src/lib/access/log-access-denied.ts` |
| `notify` | `src/lib/edge/invokeTelemetrySink.ts` |
| `invoke(` | `src/lib/security/sanitize-error.ts` |
| `notify` | `src/lib/telemetry/instrumentationControl.ts` |
| `notifyRouteChange` | `src/lib/telemetry/navigationMetrics.ts` |
| `invoke(` | `src/lib/telemetry/requestId.ts` |
| `.add('dark'` | `src/pages/__visual/CalendarHarness.tsx` |
| `.add('dark'` | `src/pages/__visual/DatePickerFieldHarness.tsx` |
| `.add("dark"` | `src/pages/__visual/PreviewButtonHarness.tsx` |
| `.add('dark'` | `src/pages/__visual/QuoteViewOrderHarness.tsx` |
| `invoke(` | `src/pages/admin/DevChallengeExamplesPage.tsx` |
| `enqueue(` | `src/pages/admin/telemetry/useOptimizationQueue.ts` |
| `enqueue(` | `src/pages/magazine/editorPersistence.ts` |
| `publish(` | `src/pages/magazine/useMagazineEditor.ts` |
| `.add('ring-2'` | `src/pages/mockups/MockupGenerator.tsx` |
| `publish(` | `src/services/magazineService.ts` |
| `notify_discount_approval_request` | `supabase/arquivo/banco-orcamento-lote2-20261231/20270103214000_preco_livre_pede_aprovacao.sql` |
| `notify_discount_approval_request` | `supabase/arquivo/banco-orcamento-lote2-20261231/20270103214000_rollback.sql` |
| `notify` | `supabase/functions/_shared/edge-authz-manifest.ts` |
| `notifyAdmins` | `supabase/functions/connections-health-check/index.ts` |
| `enqueue(` | `supabase/functions/mcp-server/request_scope_test.ts` |
| `notify` | `supabase/functions/notify-quote-client-response/index.ts` |
| `notify` | `supabase/functions/notify-quote-client-response/index_test.ts` |
| `sendEmail` | `supabase/functions/send-scheduled-reports/index.ts` |
| `invoke(` | `supabase/functions/step-up-verify/index.ts` |
| `invoke(` | `supabase/functions/webhook-inbound/handler_characterization_test.ts` |
| `mercadopago` | `supabase/migrations/20250103030000_seed_final.sql` |
| `mercadopago` | `supabase/migrations/20250103150000_seed_updated.sql` |
| `notify` | `supabase/migrations/20260410165642_7339bf0f-8ade-45d9-9065-79663e2c2364.sql` |
| `notify_new_order` | `supabase/migrations/20260410165642_7339bf0f-8ade-45d9-9065-79663e2c2364.sql` |
| `notify_quote_client_response` | `supabase/migrations/20260410165642_7339bf0f-8ade-45d9-9065-79663e2c2364.sql` |
| `notify_quote_status_change` | `supabase/migrations/20260410165642_7339bf0f-8ade-45d9-9065-79663e2c2364.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20260414193435_871210cd-f0d8-40ee-ae9f-401b4887727f.sql` |
| `notify_discount_approval_trigger` | `supabase/migrations/20260414193435_871210cd-f0d8-40ee-ae9f-401b4887727f.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20260414232135_91832f4f-3bda-41e0-8707-cac75a069d44.sql` |
| `notify_hardening_regression` | `supabase/migrations/20260419121414_3259f186-81ef-478e-80da-0d5950fc86fe.sql` |
| `notifying` | `supabase/migrations/20260423185624_0cc97b9f-b1ba-469a-914d-6ac6422b584d.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20260513000002_t37c_revoke_authenticated_trigger_vault.sql` |
| `notify_new_order` | `supabase/migrations/20260513000002_t37c_revoke_authenticated_trigger_vault.sql` |
| `notify_quote_client_response` | `supabase/migrations/20260513000002_t37c_revoke_authenticated_trigger_vault.sql` |
| `notify_quote_status_change` | `supabase/migrations/20260513000002_t37c_revoke_authenticated_trigger_vault.sql` |
| `notify_hardening_regression` | `supabase/migrations/20260513000005_t37d_revoke_authenticated_cron_backend.sql` |
| `notify_hardening_regression` | `supabase/migrations/20260515150000_onda20_fix_t38_regression_and_bilateral_gate.sql` |
| `notify_quote_client_response` | `supabase/migrations/20260522113314_lote_a_04_quote_approval_tokens.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20260531211352_a218fee1-6260-4c3a-863b-02df1f09838c.sql` |
| `notify_new_order` | `supabase/migrations/20260531211352_a218fee1-6260-4c3a-863b-02df1f09838c.sql` |
| `notify_quote_client_response` | `supabase/migrations/20260531211352_a218fee1-6260-4c3a-863b-02df1f09838c.sql` |
| `notify_quote_status_change` | `supabase/migrations/20260531211352_a218fee1-6260-4c3a-863b-02df1f09838c.sql` |
| `notify_hardening_regression` | `supabase/migrations/20260619153921_3591de22-526b-46a1-a00f-fd7dc920dfa3.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20260620190500_faxina_tier3b_archive_dead_functions_bulk.sql` |
| `notify_hardening_regression` | `supabase/migrations/20260620190500_faxina_tier3b_archive_dead_functions_bulk.sql` |
| `notify_new_order` | `supabase/migrations/20260620190500_faxina_tier3b_archive_dead_functions_bulk.sql` |
| `notify_quote_status_change` | `supabase/migrations/20260620190500_faxina_tier3b_archive_dead_functions_bulk.sql` |
| `notify_quote_status_change` | `supabase/migrations/20260622220000_fix_qbp_audit_novo_orcamento.sql` |
| `notify_quote_status_change` | `supabase/migrations/20260623115007_fix_security_definer_missing_search_path_20260623.sql` |
| `notify_quote_status_change` | `supabase/migrations/20260623120006_fix_restore_trigger_notify_quote_status_change_20260623.sql` |
| `notify_quote_status_change` | `supabase/migrations/20260623122000_fix_security_definer_missing_search_path.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20260623130001_fix_restore_trigger_notify_discount_approval.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20260625195535_reconcile_discount_approval_audit_idempotency_realtime.sql` |
| `notify` | `supabase/migrations/20260626152810_harden_discount_approval_requests_grants.sql` |
| `notify` | `supabase/migrations/20260627130450_reconcile_unarchive_7_live_tables_faxina20260620.sql` |
| `notify` | `supabase/migrations/20260710113150_fn_notify_champions_on_quote_status.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20261114170845_fix_workspace_notifications_insert_policy_reapply.sql` |
| `notify_hardening_regression` | `supabase/migrations/20261202160600_add_realtime_publication_kits_prefs_analytics.sql` |
| `notify_hardening_regression` | `supabase/migrations/20261209121500_seguranca_orfaos_hardening_grants_gatilhos.sql` |
| `notify_hardening_regression` | `supabase/migrations/20261213160000_revoga_execute_secd_internal_authenticated.sql` |
| `notify_new_order` | `supabase/migrations/20261213160000_revoga_execute_secd_internal_authenticated.sql` |
| `notify_quote_client_response` | `supabase/migrations/20261213160000_revoga_execute_secd_internal_authenticated.sql` |
| `notify_quote_status_change` | `supabase/migrations/20261213160000_revoga_execute_secd_internal_authenticated.sql` |
| `notify_discount_approval_request` | `supabase/migrations/20261214100000_cron_expira_discount_approval_requests.sql` |
| `notify` | `supabase/migrations/20261224190000_trava_status_champions_em_quotes.sql` |
| `notify_new_order` | `supabase/migrations/20261227120000_catalogo_funcoes_de_gatilho_orfas.sql` |
| `notify` | `supabase/migrations/20261227170000_linter_views_e_backups.sql` |
| `notify_discount_approval_request` | `supabase/rollbacks/20261214100000_rollback.sql` |
| `notify_new_order` | `supabase/rollbacks/20261227120000_rollback.sql` |
| `notify` | `tests/edge-functions/live/descriptors.ts` |
| `invoke(` | `tests/hooks/_helpers/mock-supabase-builder.ts` |

## N. Regras citadas em comentários do código

| Comentário | Arquivo |
|---|---|
| * commitlint — enforcement local de Conventional Commits (REGRA #6). | `commitlint.config.js` |
| "Definition for rule not found" e estoura o baseline (0→1), quebrando produção. | `eslint.config.js` |
| // Solução: registrar @next/next como plugin com a regra como no-op e desabilitada. | `eslint.config.js` |
| O disable comment passa a ser um "suppress de regra conhecida mas off" — silencioso. | `eslint.config.js` |
| ── Stub @next/next ── evita "Definition for rule not found" em disable comments do Lovable | `eslint.config.js` |
| making these two rules contradictory. Prefer the explicit style enforced by that rule. | `eslint.config.js` |
| Batch 66: 1 rule — no-multi-assign (1 code fix in theme-presets.test.ts) | `eslint.config.js` |
| Batch 67: 1 rule — no-script-url (4 code fixes: 1 prod + 3 test eslint-disable) | `eslint.config.js` |
| Batch 70: 1 rule — prefer-template (19 fixes in 15 files) | `eslint.config.js` |
| Batch 71: 1 rule — prefer-arrow-callback (59 fixes, auto-fixed) | `eslint.config.js` |
| Batch 72: 1 rule — no-void allowAsStatement (24 fixes in 17 files) | `eslint.config.js` |
| Batch 74: 1 rule — prefer-exponentiation-operator (20 fixes, auto-fixed in 17 files) | `eslint.config.js` |
| Batch 75: 1 rule — dot-notation (24 fixes, auto-fixed in 7 files) | `eslint.config.js` |
| Batch 76: 1 rule — operator-assignment (7 fixes in 7 files, mixed auto/manual) | `eslint.config.js` |
| Batch 78: 1 rule with violations + 12 zero-violation safety rules | `eslint.config.js` |
| Batch 238: 1 zero-violation rule (@typescript-eslint — 238A-G probed all 134 @typescript-eslint rules) | `eslint.config.js` |
| Apenas specs Playwright. Sem isto, o testMatch padrão também casa arquivos | `playwright.config.ts` |
| 5. Smoke — serial, no retries, @smoke tag required. | `playwright.config.ts` |
| toolchain, então SENTRY_AUTH_TOKEN sozinho apenas colocava os .map no | `vite.config.ts` |
| Ao restaurar um uploader, ele deve apagar os mapas após o envio antes | `vite.config.ts` |
| Equivalente semântico do antigo `esbuild.pure`: remove somente as | `vite.config.ts` |
| Somente os ícones usados pelo shell/login. Agrupá-los evita | `vite.config.ts` |
| de filtros para não ultrapassar o limite de 1011 KB por chunk (E146 v2). | `vite.config.ts` |
| Juntos reduzem de 856 KB para dois chunks abaixo do limite (E146 v2). | `vite.config.ts` |
| Teto de download da imagem (fetchBytes corta o stream no limite; index.ts | `vitest.config.ts` |
| called here". Rodam apenas via Playwright. Mantemos os specs Vitest legítimos | `vitest.config.ts` |
| Deve rodar apenas em ambientes com VITE_SUPABASE_URL/KEY reais configurados. | `vitest.config.ts` |
| Roda apenas via `node tests/scripts/check-file-size-baseline.test.mjs`. | `vitest.config.ts` |
| supabase/functions/_shared/rate-limit-guard.ts | `_resgate/2026-12-14/rlguard.ts` |
| * Mínimo de detecções para o veredito valer (não classificar com 3 linhas). */ | `_resgate/2026-12-14/useSecurityLevels.ts` |
| * Mínimo de detecções para o veredito valer (não classificar com 3 linhas). */ | `_resgate/2026-12-14/useSecurityLevels2.ts` |
| diz apenas que a mensagem HTTP chegou inteira: com o corpo ainda no buffer, | `api/monitoring.ts` |
| GUARD: devolver o status original e os headers de limite. O transporte do | `api/monitoring.ts` |
| * Pré-requisito: vercel.json deve mapear /sitemap.xml → /api/sitemap e não | `api/sitemap.ts` |
| -- Usar cron.alter_job (não execute_sql direto — REGRA #8 corolário E056) | `auditoria-supabase/propostas/P12_cron_new_001_run_script_auth.sql` |
| Apenas tipos que o browser carrega como módulo/stylesheet — usados na | `public/sw.js` |
| * Retorna true se o pathname é uma rota SPA que deve ser servida | `public/sw.js` |
| (prefetch, manifest/PWA shortcuts validation) retornam 404 do Vercel | `public/sw.js` |
| FROM public.quote_approval_tokens WHERE token = _token LIMIT 1; | `recovery/block04_functions.sql` |
| FROM cron.job_run_details ORDER BY start_time DESC LIMIT 50; | `recovery/block11_cron_jobs.sql` |
| FROM public.quote_approval_tokens WHERE token = _token LIMIT 1; | `recovery/full-public-schema.sql` |
| FROM public.quote_approval_tokens WHERE token = _token LIMIT 1; | `recovery/patches/D4.2_quote_advanced/functions.sql` |
| (branch claude/fix-aba-marketing-261113). Guardado por regra do dono: não apagar código. | `recovery/src-legacy/src/components/admin/products/ProductMarketingSection.tags-legacy.ts` |
| * Sem persistência (memória apenas). Atualiza em tempo real via subscribe. | `recovery/src-legacy/src/components/admin/telemetry/BridgesLiveCard.tsx` |
| ultrapassa o limite configurado, mostra um alerta destacado com | `recovery/src-legacy/src/components/admin/telemetry/PlatformFailureAlertBanner.tsx` |
| Improved variant detection: if SKU is composite (contains '-'), it MUST have color_name or notes | `recovery/src-legacy/src/components/cart/CartHealthChecklist.tsx` |
| usado em contextos onde o componente atua como navegador de seleção (não apenas exibição). | `recovery/src-legacy/src/components/categories/CategoryTreeNavigator.tsx` |
| Recents — também filtrados por permissão (recente pode ter sido | `recovery/src-legacy/src/components/command/GlobalCommandBar.tsx` |
| - Setup = PISO MÍNIMO (não é somado!) | `recovery/src-legacy/src/components/pricing/simulator/PriceResultV51.tsx` |
| Faturamento mínimo (se aplicado) */} | `recovery/src-legacy/src/components/pricing/simulator/PriceResultV51.tsx` |
| Markup info (apenas em modo detalhes) */} | `recovery/src-legacy/src/components/pricing/simulator/PriceResultV51.tsx` |
| - Faturamento mínimo (setup como piso, não soma!) | `recovery/src-legacy/src/components/pricing/simulator/QuantityAndResult.tsx` |
| Faturamento mínimo aplicado */} | `recovery/src-legacy/src/components/pricing/simulator/QuantityAndResult.tsx` |
| - Tratamento específico para 429 (rate limit) e 402 (créditos) | `recovery/src-legacy/src/hooks/useAIRecommendations.ts` |
| ").limit(1).single(), | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| ").order("created_at", { ascending: false }).limit(50), | `recovery/src-legacy/src/hooks/useAccessSecurity.ts` |
| já está conforme o schema, deve "just work". | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| * Capabilities REQUIRED como objeto (não array!). | `recovery/src-legacy/src/hooks/useAiRouter.ts` |
| * Helper para calcular apenas os campos alterados em um UPDATE | `recovery/src-legacy/src/hooks/useAuditLog.ts` |
| Business Logic - Do not change sorting behavior | `recovery/src-legacy/src/hooks/useCatalogFiltering.ts` |
| * Prefetch do catálogo SOMENTE após autenticação (#6). | `recovery/src-legacy/src/hooks/useCatalogPrefetch.ts` |
| Priority 3: selected_thumbnail (only if not the main product image) | `recovery/src-legacy/src/hooks/useColorEnrichment.ts` |
| @param limit - Limite de resultados (padrão: 100) | `recovery/src-legacy/src/hooks/useCommemorativeDates.ts` |
| Armazena apenas IDs no localStorage; resolução para objetos Product é | `recovery/src-legacy/src/hooks/useComparison.ts` |
| Analytics (sem lookup – apenas ID) | `recovery/src-legacy/src/hooks/useComparison.ts` |
| Deve ser chamado pelo contexto/provider que tem acesso a `getProductsByIds`. | `recovery/src-legacy/src/hooks/useComparison.ts` |
| Retry automático com backoff apenas para erros que parecem temporários | `recovery/src-legacy/src/hooks/useCrmCompanies.ts` |
| * Fixa/desfixa kit em destaque (apenas 1 por usuário). */ | `recovery/src-legacy/src/hooks/useCustomKitPersistence.ts` |
| If dimensions are required but not provided, don't calculate | `recovery/src-legacy/src/hooks/useCustomizationPrice.ts` |
| * Para usuários com role `dev`, executa um SELECT mínimo (id LIMIT 1) em cada | `recovery/src-legacy/src/hooks/useDevAccessAudit.ts` |
| RLS / "permission denied" é classificado como bloqueio inesperado. | `recovery/src-legacy/src/hooks/useDevAccessAudit.ts` |
| * Não consome dados reais; apenas dispara o gate de RLS. Roda uma vez ao | `recovery/src-legacy/src/hooks/useDevAccessAudit.ts` |
| * Tabelas sensíveis que um dev DEVE conseguir ler. */ | `recovery/src-legacy/src/hooks/useDevAccessAudit.ts` |
| Códigos típicos de RLS / permissão | `recovery/src-legacy/src/hooks/useDevAccessAudit.ts` |
| * useDiscountApproval — Gerencia solicitações de aprovação de desconto | `recovery/src-legacy/src/hooks/useDiscountApproval.ts` |
| Múltiplas listas e sem shift → o caller deve mostrar picker | `recovery/src-legacy/src/hooks/useFavoriteQuickAdd.ts` |
| Mínimo de caracteres para buscar (default: 2) | `recovery/src-legacy/src/hooks/useGenericFuzzySearch.ts` |
| Máximo de resultados (default: todos) | `recovery/src-legacy/src/hooks/useGenericFuzzySearch.ts` |
| Aplicar limite se especificado | `recovery/src-legacy/src/hooks/useGenericFuzzySearch.ts` |
| Este arquivo mantém apenas os hooks React. | `recovery/src-legacy/src/hooks/useGravacaoV2.ts` |
| Validação completa acontece após login via edge function | `recovery/src-legacy/src/hooks/useIPValidation.ts` |
| Em caso de erro na validação, permitir acesso (fail-open) | `recovery/src-legacy/src/hooks/useIPValidation.ts` |
| Weight validation | `recovery/src-legacy/src/hooks/useKitBuilder.ts` |
| * Hook para validação de estoque dos itens do Kit Builder | `recovery/src-legacy/src/hooks/useKitStockValidation.ts` |
| Allow only if completed or current | `recovery/src-legacy/src/hooks/useKitWizardShortcuts.ts` |
| * useMockupGenerator — Core business logic hook for MockupGenerator page | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| Limite efetivo = menor entre técnica e área (se ambos definidos) | `recovery/src-legacy/src/hooks/useMockupGenerator.ts` |
| * Converts NoveltyWithDetails to Product (minimum fields required by BulkVariantWizard). | `recovery/src-legacy/src/hooks/useNoveltiesSelectionMode.ts` |
| Keep within max limit | `recovery/src-legacy/src/hooks/usePositionHistory.ts` |
| - Escrita: somente admin (RLS). | `recovery/src-legacy/src/hooks/useProductFreshnessOverride.ts` |
| - Fuse index é recriado apenas quando os produtos mudam (referência estável) | `recovery/src-legacy/src/hooks/useProductFuzzySearch.ts` |
| - Busca com debounce deve ser feita pelo consumidor (ex: useDebounce) | `recovery/src-legacy/src/hooks/useProductFuzzySearch.ts` |
| Recriar Fuse index apenas quando a lista de produtos realmente muda | `recovery/src-legacy/src/hooks/useProductFuzzySearch.ts` |
| * Busca apenas a imagem principal de um produto | `recovery/src-legacy/src/hooks/useProductImages.ts` |
| * Hook para buscar apenas a imagem principal | `recovery/src-legacy/src/hooks/useProductImages.ts` |
| ── Desconto REAL (sobre subtotal real) — usado para alçada ── | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| ── Validation ── | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| ── Discount limit check ── | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| If pending_approval, create approval request usando desconto REAL (não aparente) | `recovery/src-legacy/src/hooks/useQuoteBuilderState.ts` |
| - 'dev' → apenas dev | `recovery/src-legacy/src/hooks/useRBAC.tsx` |
| * Converts ReplenishmentWithDetails to Product (minimum fields required by BulkVariantWizard). | `recovery/src-legacy/src/hooks/useReplenishmentsSelectionMode.ts` |
| Fetch quote items for this product (handle 1000-row limit) | `recovery/src-legacy/src/hooks/useSalesHistory.ts` |
| Fetch order items for this product (handle 1000-row limit) | `recovery/src-legacy/src/hooks/useSalesHistory.ts` |
| * useScrollDirection - Hook simplificado apenas para direção | `recovery/src-legacy/src/hooks/useScroll.ts` |
| Apenas erros de auth/permissão limpam (estado real desconhecido). | `recovery/src-legacy/src/hooks/useSecretsManager.ts` |
| * useSellerDiscountLimits — Gerencia limites de desconto por vendedor | `recovery/src-legacy/src/hooks/useSellerDiscountLimits.ts` |
| Fetch own limit (for sellers) | `recovery/src-legacy/src/hooks/useSellerDiscountLimits.ts` |
| Set/update limit for a seller | `recovery/src-legacy/src/hooks/useSellerDiscountLimits.ts` |
| Delete limit | `recovery/src-legacy/src/hooks/useSellerDiscountLimits.ts` |
| Se não há variação, criar opções de 1 até o máximo | `recovery/src-legacy/src/hooks/useTechniquePricing.ts` |
| Substitui useState quando o estado deve persistir no histórico/URL. | `recovery/src-legacy/src/hooks/useUrlState.ts` |
| === useScribe MUST be called unconditionally === | `recovery/src-legacy/src/hooks/useVoiceAgent.ts` |
| === Request microphone permission explicitly === | `recovery/src-legacy/src/hooks/useVoiceAgent.ts` |
| Stop all tracks immediately — we just needed permission | `recovery/src-legacy/src/hooks/useVoiceAgent.ts` |
| 1. Request microphone permission first | `recovery/src-legacy/src/hooks/useVoiceAgent.ts` |
| Sem dependências externas; apenas Canvas API. | `recovery/src-legacy/src/lib/kit-og-image.ts` |
| Fire-and-forget — falha de telemetria não pode quebrar o app. | `recovery/src-legacy/src/lib/external-db/bridge-telemetry-client.ts` |
| * Business Intelligence — Central de inteligência comercial 360° por cliente. | `recovery/src-legacy/src/pages/BusinessIntelligencePage.tsx` |
| * Business logic in useMockupGenerator hook. | `recovery/src-legacy/src/pages/MockupGenerator.tsx` |
| Atalho para Business Analytics do cliente — substitui o antigo painel de Recomendações IA, | `recovery/src-legacy/src/pages/QuoteBuilderPage.tsx` |
| $%^&*(),.?":{}\|<>]/, 'Senha deve conter caractere especial'), | `recovery/src-legacy/src/pages/ResetPassword.tsx` |
| * useQuotesDashboard — Business logic hook for QuotesDashboardPage. | `recovery/src-legacy/src/pages/quotes-dashboard/useQuotesDashboard.ts` |
| * useSellerCartsPage — Business logic hook for SellerCartsPage | `recovery/src-legacy/src/pages/seller-carts/useSellerCartsPage.ts` |
| Validate each template has required fields | `recovery/src-legacy/src/utils/templateExport.ts` |
| * Mostra apenas o ícone (modo compacto, ex.: sidebar colapsada). */ | `src/components/RoleBadge.tsx` |
| * Caminho bloqueado (apenas pathname, ex: "/admin/telemetria"). */ | `src/components/access/DevAccessDeniedPage.tsx` |
| Se não houver, preservamos o próprio /unauthorized apenas como referência — | `src/components/access/UnauthorizedPage.tsx` |
| * Parâmetros gerais do orçamento: desconto padrão, pedido mínimo e validade. */ | `src/components/admin/CommercialRulesCard.tsx` |
| * Visível apenas para devs. Em ambiente saudável, renderiza um banner | `src/components/admin/DevAccessAuditAlert.tsx` |
| aprovação de desconto. Lê `discount_approval_audit` (gerada por trigger | `src/components/admin/DiscountApprovalAuditTrail.tsx` |
| * DiscountApprovalQueue — fila administrativa de solicitações de desconto pendentes. | `src/components/admin/DiscountApprovalQueue.tsx` |
| 0 órfãos). Reaproveitamos a Row canônica e apenas anotamos os dois embeds. | `src/components/admin/DiscountApprovalQueue.tsx` |
| (evita o hard limit anterior de 200 e mantém performance conforme o volume cresce). | `src/components/admin/DiscountApprovalQueue.tsx` |
| Edit Limit Dialog */} | `src/components/admin/DiscountManagementPanel.tsx` |
| * Aviso de margem na aprovação de desconto: mostra a quem aprova se a venda fica | `src/components/admin/DiscountMarginAlert.tsx` |
| * Delete the backing storage object. Shared/reused artwork must only detach. */ | `src/components/admin/ImageUploadButton.tsx` |
| 🛡️ Camada de Segurança V2.0: Validação de integridade e tipo real | `src/components/admin/ImageUploadButton.tsx` |
| artwork can be referenced by multiple kit targets and must be detached | `src/components/admin/ImageUploadButton.tsx` |
| o arquivo vem do disco do usuário e não deve virar atributo de HTML. | `src/components/admin/ProductVisualSearchPanel.tsx` |
| * Grupo com definições ativas não pode ser desativado: mover ou desativar antes. */ | `src/components/admin/attributes-manager/attributeUtils.ts` |
| * Regra em edição; `null` cria uma nova. */ | `src/components/admin/auto-tag-rules/AutoTagRuleDialog.tsx` |
| * Campo informativo gravado junto da regra (o motor não o lê, mas as 77 regras atuais o usam). */ | `src/components/admin/auto-tag-rules/autoTagRuleModel.ts` |
| * Valida a regra com as mesmas exigências do motor. Um valor que o Postgres não consegue converter | `src/components/admin/auto-tag-rules/autoTagRuleModel.ts` |
| - Edição: badge_key é imutável (somente leitura); is_system é protegido. | `src/components/admin/badges-manager/BadgeFormDialog.tsx` |
| Badges de sistema (is_system) não podem ser excluídas — apenas desabilitadas. | `src/components/admin/badges-manager/BadgeTable.tsx` |
| onde/como são usadas, regra de negócio, prioridade e configuração. | `src/components/admin/badges-manager/BadgesManager.tsx` |
| * Aba "Feriados" de `/admin/frete`: dias em que o prazo de produção não conta | `src/components/admin/business-calendar/BusinessCalendarManager.tsx` |
| fn_extract_properties_by_supplier. Escrita só admin (RLS); pedido de nova regra: ILIKE com %. | `src/components/admin/cadastros/SupplierPropertyMappingsTab.tsx` |
| Cores e atributos vinculados à categoria (somente leitura): o painel | `src/components/admin/categories-manager/CategoriesManager.tsx` |
| * CategoryCatalogDetails — painel somente leitura no diálogo de edição de categoria: | `src/components/admin/categories-manager/CategoryCatalogDetails.tsx` |
| * KPIs da trilha: os dois recortes de negócio (gaps e kits) mais conflitos e volume. */ | `src/components/admin/classification-audit/ClassificationKpis.tsx` |
| ativos/inativos, faixa de preço e estoque mínimo, com paginação server-side | `src/components/admin/connections/BridgeProductsPreviewPanel.tsx` |
| (limit/offset) e contagem exata para revisar o catálogo externo sem precisar | `src/components/admin/connections/BridgeProductsPreviewPanel.tsx` |
| * Erro do hook ao listar segredos (sem permissão / sessão expirada / rede). */ | `src/components/admin/connections/CardSourceDiagnostic.tsx` |
| * Mostra **apenas** dados não-sensíveis: | `src/components/admin/connections/ConnectionDetailsDialog.tsx` |
| * Inline alert shown above "Testar conexão" when one or more required | `src/components/admin/connections/ConnectionPreflightAlert.tsx` |
| Reconstrói apenas headers seguros (servidor já mascarou os sensíveis) | `src/components/admin/connections/ConnectionTestDetailsDialog.tsx` |
| Limit fetched rows to cover the largest preview size + headroom for filtering | `src/components/admin/connections/ConnectionTestHistoryPanel.tsx` |
| * Callback quando o estado aberto muda (apenas em modo controlado). */ | `src/components/admin/connections/ConnectionTimelineDrawer.tsx` |
| * L104: a tabela NÃO está na publicação `supabase_realtime` e não deve entrar — | `src/components/admin/connections/CredentialsChangedBanner.tsx` |
| * Importante: é apenas leitura, não dispara invocações novas — recebe os | `src/components/admin/connections/CredentialsSourceIndicator.tsx` |
| * Handler de refresh manual: deve invalidar o cache no servidor | `src/components/admin/connections/CredentialsSourceIndicator.tsx` |
| Pega o secret mais recentemente atualizado (apenas os com updated_at) | `src/components/admin/connections/CredentialsSourceIndicator.tsx` |
| via edge function `mcp-keys-issue` — este componente apenas coleta | `src/components/admin/connections/IssueMcpKeyForm.tsx` |
| * Timeout efetivo aplicado (apenas em falhas por timeout). */ | `src/components/admin/connections/LastTestLine.tsx` |
| - Não inicia carga de secrets sozinho — apenas reage ao hook compartilhado. | `src/components/admin/connections/SecretsManagerHealthPanel.tsx` |
| - ConnectionsIncidentStrip mostra apenas incidentes com severidade ≥ filtro | `src/components/admin/connections/SeverityFilterContext.tsx` |
| * SmokeTestChecklist — validação manual da pipeline de credenciais. | `src/components/admin/connections/SmokeTestChecklist.tsx` |
| * Não expõe nenhum valor de segredo — apenas máscaras e metadados. | `src/components/admin/connections/TestAllConnectionsButton.tsx` |
| * True se URL + Service estão presentes (mínimo para testar). */ | `src/components/admin/connections/TestAllConnectionsButton.tsx` |
| Invalida apenas as queryKeys relevantes da zona via React Query e | `src/components/admin/connections/ZoneRefreshButton.tsx` |
| * Tom semântico do header — afeta apenas o ícone + barra lateral */ | `src/components/admin/connections/ZoneSection.tsx` |
| limite de 500 linhas do gate de tamanho de arquivo. | `src/components/admin/connections/keysValidationGroups.ts` |
| Extraído de IntegrationsHealthCard.tsx para manter os arquivos sob o limite | `src/components/admin/connections/pendingDestructiveCounts.ts` |
| Erro de leitura não pode virar "0 registros": a confirmação afirmaria que não há | `src/components/admin/connections/pendingDestructiveCounts.ts` |
| All Connections components must use these helpers so the user | `src/components/admin/connections/secretErrors.ts` |
| * Short tag rendered as a chip ("Permissão", "Validação", ...). */ | `src/components/admin/connections/secretErrors.ts` |
| * Stable code so callers can branch (e.g., disable retry on permission). */ | `src/components/admin/connections/secretErrors.ts` |
| deve ter (ou herdar via fallback) uma entrada aqui. | `src/components/admin/connections/secretImpactMap.ts` |
| * Fluxos de negócio afetados (verbos de ação). */ | `src/components/admin/connections/secretImpactMap.ts` |
| * Resolve o impacto para um nome de secret. Retorna `null` apenas se a | `src/components/admin/connections/secretImpactMap.ts` |
| * Pure normalizers applied BEFORE validation to fix common copy/paste mistakes. | `src/components/admin/connections/secretNormalizers.ts` |
| Auth/validation errors are NOT retried (fail fast). | `src/components/admin/connections/secretRetry.ts` |
| Never retry: client/auth/validation | `src/components/admin/connections/secretRetry.ts` |
| * Comprimento mínimo absoluto para qualquer secret. O sufixo mascarado | `src/components/admin/connections/secretValidators.ts` |
| flagged when it is required but absent, or when its stored length is below | `src/components/admin/connections/secretValidators.ts` |
| `secrets-manager` edge function. MUST stay in sync with | `src/components/admin/connections/secretWhitelist.ts` |
| Expira contexto antigo | `src/components/admin/connections/useFocusContext.ts` |
| * Apenas leitura inicial (sem reagir). Útil para restauração one-shot no mount. */ | `src/components/admin/connections/useFocusContext.ts` |
| garante JWT pronto + permissão admin | `src/components/admin/connections/useIncidentTimeline72h.ts` |
| Extraído de IntegrationsHealthCard.tsx para manter os arquivos sob o limite de | `src/components/admin/connections/useIntegrationsHealthCard.ts` |
| garante JWT pronto + permissão admin | `src/components/admin/connections/useRecentIncidents.ts` |
| - Mudança de P0→P1 (downgrade) — apenas escalations geram toast | `src/components/admin/connections/useSeverityChangeNotifier.ts` |
| * Regras de negócio das FAQs (`public.product_faqs`). | `src/components/admin/faqs/faqModel.ts` |
| * Campos de texto livre; a regra de personalização é escolha entre duas opções. */ | `src/components/admin/freight-settings/FreightSettingsForm.tsx` |
| * A empresa opera em São Paulo: a data não pode depender do fuso da máquina. */ | `src/components/admin/freight-settings/FreightSettingsForm.tsx` |
| Rascunho inválido conta como alterado: a linha salva sempre passa na validação. | `src/components/admin/freight-settings/FreightSettingsForm.tsx` |
| Salvar recusado pela validação: leva a tela e o foco ao primeiro campo com erro. | `src/components/admin/freight-settings/FreightSettingsForm.tsx` |
| e só vira número aqui, na validação. Os limites repetem os CHECK da tabela | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| * Só algarismos; o limite de cada campo vem da faixa abaixo. */ | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| * Aplica a máscara 00000-000 ao que foi digitado (só dígitos, no máximo 8). */ | `src/components/admin/freight-settings/freightSettingsFormSchema.ts` |
| "Índices sem uso" (fn_index_usage_report). Ambas somente leitura, dev-gated pela RPC. | `src/components/admin/infra-ops/InfraOpsDiagnostics.tsx` |
| * Toda a validacao de valor vive em `@/lib/mockup/creditos` (puro e testado): | `src/components/admin/mockup-creditos/MockupCreditosDialogs.tsx` |
| arquivos (regra 3 do AGENTS.md). | `src/components/admin/mockup-creditos/MockupCreditosPanel.tsx` |
| * Fixa o piso do eixo (ex.: 0 para percentuais); sem isto usa o mínimo dos dados. */ | `src/components/admin/ops/MiniSparkline.tsx` |
| * Fixa o teto do eixo (ex.: 100 para percentuais); sem isto usa o máximo dos dados. */ | `src/components/admin/ops/MiniSparkline.tsx` |
| Must throw on failure — proceeding would create duplicate components. | `src/components/admin/personalization/GroupInheritance.tsx` |
| Required by the categories RLS INSERT policy is_org_owner_or_admin(organization_id). | `src/components/admin/products/NewCategoryDialog.tsx` |
| Somente leitura (get_product_ai_history / compare_product_ai_versions). | `src/components/admin/products/ProductAiHistoryPanel.tsx` |
| Validade do preço (dias). Após esse prazo o sistema avisa o vendedor | `src/components/admin/products/ProductFormSchema.ts` |
| Expirações dos flags (null = sem limite) | `src/components/admin/products/ProductFormSchema.ts` |
| * SupplierPropertyMappingsCard — "Regras de mapeamento por fornecedor" (somente leitura). | `src/components/admin/products/SupplierPropertyMappingsCard.tsx` |
| as datas/os públicos que o produto ainda não tem. Só sugere: grava apenas quando a pessoa clica em | `src/components/admin/products/categoryMarketingSuggestions.ts` |
| * Decide se o prazo de liberação de um produto é o padrão do fornecedor ou uma | `src/components/admin/products/leadTimeSource.ts` |
| (ou ainda carrega), e o produto tem prazo próprio. | `src/components/admin/products/leadTimeSource.ts` |
| Movido de AdminProductFormPage.tsx sem mudança de comportamento (limite de tamanho do arquivo). | `src/components/admin/products/priceFreshnessFallback.ts` |
| * Produto não se apaga (regra do dono). O antigo "Excluir" de Cadastros > Produtos cria um | `src/components/admin/products/useProductDeactivationRequest.ts` |
| * useProductsManager — Business logic hook for ProductsManager. | `src/components/admin/products/useProductsManager.ts` |
| BUG-08: galeria completa preservada; imageUrl apenas como fallback | `src/components/admin/products/useProductsManager.ts` |
| mesma coluna; limite ausente n?o vira predicado daquele lado. | `src/components/admin/products/useProductsManager.ts` |
| Edição desfeita: o rascunho gravado nesta sessão não pode reviver o valor desfeito. | `src/components/admin/products/hooks/useProductFormDraft.ts` |
| Marca + País + Prazo + Modo */} | `src/components/admin/products/sections/ProductInfoSection.tsx` |
| * Grava o prazo de personalização (null = usa a tabela). */ | `src/components/admin/products/sections/engraving/EngravingAreaCard.tsx` |
| * Campo "Prazo (dias úteis)" do passo Detalhes do assistente de gravação: a | `src/components/admin/products/sections/engraving/NewAreaProductionDays.tsx` |
| * Campo "Prazo (dias úteis)" de uma técnica do produto. Texto livre com | `src/components/admin/products/sections/engraving/ProductionDaysInput.tsx` |
| validação: vazio = usa a tabela de preço (grava `null`). | `src/components/admin/products/sections/engraving/ProductionDaysInput.tsx` |
| * Prazo de personalização por técnica (`print_area_techniques.production_days`), | `src/components/admin/products/sections/engraving/productionDays.ts` |
| em dias úteis. Vazio grava `null` (usa o prazo da faixa da tabela de preço). | `src/components/admin/products/sections/engraving/productionDays.ts` |
| * Sugestão do campo vazio: o prazo das faixas da tabela de preço da técnica. | `src/components/admin/products/sections/engraving/productionDays.ts` |
| * Dias úteis de personalização; null = usa o prazo da faixa da tabela de preço */ | `src/components/admin/products/sections/engraving/types.ts` |
| * Texto digitado em "Prazo (dias úteis)"; vazio = null */ | `src/components/admin/products/sections/engraving/types.ts` |
| * useEngravingWizard — Business logic for the engraving wizard | `src/components/admin/products/sections/engraving/useEngravingWizard.ts` |
| * Grava o prazo da técnica (null = usa a tabela). Área ainda não salva só muda na memória. */ | `src/components/admin/products/sections/engraving/useEngravingWizard.ts` |
| validação técnica (`video_validation_log`). | `src/components/admin/products/video-gallery/useVideoGalleryLookups.ts` |
| * Validação técnica do vídeo (`video_validation_log`, escrita pelo gatilho | `src/components/admin/products/video-gallery/videoValidation.ts` |
| * A validacao vive em `@/lib/crm/ramos-catalogo` (mesmas regras testadas na | `src/components/admin/ramos-atividade/RamoFormDialog.tsx` |
| deixa consultar. Somente leitura: conceder/revogar segue pelo banco (service_role). | `src/components/admin/security/keys/FullScopeGrantsCard.tsx` |
| - Somente FULL (chaves com escopo *) | `src/components/admin/security/keys/McpKeysFilters.tsx` |
| gateamos por `useUserRole` para evitar mostrar a UI a quem não pode usar. | `src/components/admin/security/role-migration/RoleMigrationPanel.tsx` |
| nunca vão no payload. O peso máximo é digitado em kg e gravado em gramas. | `src/components/admin/shipping-boxes/ShippingBoxFormDialog.tsx` |
| A validação está em `shippingBoxFormSchema.ts`. | `src/components/admin/shipping-boxes/ShippingBoxFormDialog.tsx` |
| A área do formulário rola: depois de uma validação recusada, traz para a | `src/components/admin/shipping-boxes/ShippingBoxFormDialog.tsx` |
| interna, peso máximo em kg, fator, ordem, chave de ativa e ações. | `src/components/admin/shipping-boxes/ShippingBoxesTable.tsx` |
| * Validação do formulário de caixa de transporte. | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| peso máximo até 100 kg e maior que o peso vazio, e fator de 0,50 a 1,00. | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| * Preenche o formulário com uma caixa existente (peso máximo volta para kg). */ | `src/components/admin/shipping-boxes/shippingBoxFormSchema.ts` |
| * A empresa opera em São Paulo: a data não pode depender do fuso da máquina. */ | `src/components/admin/shipping-boxes/shippingBoxFormat.ts` |
| apenas colunas reais e não os retorna. | `src/components/admin/suppliers-manager/types.ts` |
| * Sem persistência (memória apenas). Atualiza em tempo real via subscribe. | `src/components/admin/telemetry/BridgesLiveCard.tsx` |
| * Não depende da RPC `get_edge_invoke_summary` (draft, REGRA #1). Assim | `src/components/admin/telemetry/EdgeInvokeLivePanel.tsx` |
| `AdminTelemetriaPage.tsx` já está acima do limite de 500 linhas do | `src/components/admin/telemetry/LiveSurfacesSection.tsx` |
| `check-file-size-baseline` e não pode crescer: montar os dois cards novos de | `src/components/admin/telemetry/LiveSurfacesSection.tsx` |
| ultrapassa o limite configurado, mostra um alerta destacado com | `src/components/admin/telemetry/PlatformFailureAlertBanner.tsx` |
| - obriga justificativa (mínimo 10 caracteres) | `src/components/admin/users/PromotionDialog.tsx` |
| URL assinada expira em 1h: persistir só o caminho (fonte da verdade). | `src/components/admin/users/useUserManagement.ts` |
| Mesma regra do motivo por produto: com mais de um grupo de cor casado, não | `src/components/assistant/SalesAssistantCard.tsx` |
| * Máximo teórico da nota: 30 (ramo) + 25 (cor) + 15 (giro) + 12 (novidade) + | `src/components/assistant/SalesAssistantProductRow.tsx` |
| Extraído de Auth.tsx para o arquivo ficar dentro do limite de linhas. | `src/components/auth/OrDivider.tsx` |
| que o pai deve automaticamente focar o formulário de e-mail (sem exigir clique). | `src/components/auth/SocialLoginButtons.tsx` |
| * Botões de login social. Atualmente: somente Google via Supabase Auth nativo. | `src/components/auth/SocialLoginButtons.tsx` |
| Sucesso: o navegador deve redirecionar. Timers serão limpos pelo unmount/visibilitychange. | `src/components/auth/SocialLoginButtons.tsx` |
| Falha transitória de rede não pode condenar o widget para sempre: | `src/components/auth/TurnstileWidget.tsx` |
| 50, 0); // estimativa volume mínimo | `src/components/bi/ConfirmQuoteSuggestionsModal.tsx` |
| INSERTs e cria dois carrinhos, queimando o limite de 3. | `src/components/cart/CartCompanyPicker.tsx` |
| Roda ANTES do guard de limite: abrir o existente deve funcionar mesmo com 3. | `src/components/cart/CartCompanyPicker.tsx` |
| de limite: abrir o existente deve funcionar mesmo no limite máximo de carrinhos. | `src/components/cart/CartCompanyPickerDialog.tsx` |
| Improved variant detection: if SKU is composite (contains '-'), it MUST have color_name or notes | `src/components/cart/CartHealthChecklist.tsx` |
| usuário possa apenas apertar Enter para tentar de novo (a11y). | `src/components/cart/CartItemErrorAlert.tsx` |
| - Sanitiza a entrada: aceita apenas dígitos (vírgula, ponto, espaço, letras | `src/components/cart/PopoverQtyInput.tsx` |
| - Valores vazios / inválidos / abaixo do mínimo revertem ao valor externo | `src/components/cart/PopoverQtyInput.tsx` |
| 4. Se nada disponível, retorna `null` — o consumidor deve suprimir o texto. | `src/components/cart/cartCompanyCnpj.ts` |
| Com o limite de 50 carrinhos, exibir todos quebrava o layout horizontal. | `src/components/cart/cart-utils/CartDialogs.tsx` |
| Em contexto inseguro (HTTP) ou sem permissão, a Clipboard API pode estar | `src/components/cart/cart-utils/CartExport.ts` |
| Estoque mínimo */} | `src/components/catalog/CatalogActiveFilters.tsx` |
| BUG-CS-12: Stale ID removal must not drop products that were already loaded | `src/components/catalog/useCatalogSelection.ts` |
| Indicador de expansão integrado (seta) - apenas para itens com filhos */} | `src/components/categories/CategorySidebarPanel.tsx` |
| Emoji da categoria (apenas para raiz com emoji) */} | `src/components/categories/CategorySidebarPanel.tsx` |
| Auto-expandir apenas os PAIS (não o nó selecionado) | `src/components/categories/CategorySidebarPanel.tsx` |
| * DEPRECATED — mantido apenas para retrocompatibilidade da API antiga | `src/components/common/ConfirmDialog.tsx` |
| permissão. Ações puramente locais (toggle de tema, abrir help) podem | `src/components/common/spotlight/SpotlightItems.ts` |
| Admin (visível apenas a admin/dev — filtrado em runtime) | `src/components/common/spotlight/SpotlightItems.ts` |
| Dev / Técnico (visível apenas a dev — filtrado em runtime) | `src/components/common/spotlight/SpotlightItems.ts` |
| new_values pode registrar apenas `cost`; usa a entrada mais recente que tenha `price`. | `src/components/compare/HistoricalPriceOverlay.tsx` |
| * Abre um negócio direto no CRM, sem orçamento — o "negócio avulso" que antes | `src/components/crm/CrmDealCreateDialog.tsx` |
| * MyDiscountRequestsWidget — solicitações de desconto do usuário com busca, | `src/components/dashboard/MyDiscountRequestsWidget.tsx` |
| (Minhas Propostas, Meus Pedidos, Solicitações de Desconto). | `src/components/dashboard/widget-filters/WidgetFiltersBar.tsx` |
| * Retorna um ref que deve ser anexado ao elemento sentinela no final da lista. | `src/components/dashboard/widget-filters/useInfiniteScroll.ts` |
| * Renderiza `children` apenas quando o usuário passa pelo `useDevGate` | `src/components/dev/DevOnly.tsx` |
| * Modo estrito (apenas `isDev`, ignora overrides de env/localStorage): | `src/components/dev/DevOnly.tsx` |
| apenas em navegacoes SPA subsequentes. | `src/components/effects/PageTransition.tsx` |
| técnica não pode ser personalizado — e o paradoxo P2 da view conta | `src/components/engraving/EngravingCoveragePanel.tsx` |
| cache bust, retry counter) **continua** funcionando — apenas a tela | `src/components/errors/EnhancedErrorBoundary.tsx` |
| * Tempo máximo em estado "Recuperando automaticamente…". Se o reload | `src/components/errors/EnhancedErrorBoundary.tsx` |
| `isAutoRecovering: false` é intencional: um NOVO erro deve sempre | `src/components/errors/EnhancedErrorBoundary.tsx` |
| Navegação para trás/frente após o erro deve devolver uma UI viva, | `src/components/errors/EnhancedErrorBoundary.tsx` |
| Se o recovery atingir o limite de reloads na janela de 30s, ele | `src/components/errors/EnhancedErrorBoundary.tsx` |
| Falha no próprio pipeline de recovery não deve mascarar o erro. | `src/components/errors/EnhancedErrorBoundary.tsx` |
| Ignora o limite de reloads aqui pois é uma ação manual do usuário. | `src/components/errors/EnhancedErrorBoundary.tsx` |
| Preserva tokens auth do supabase para não deslogar; remove apenas chaves de cache de app | `src/components/errors/EnhancedErrorBoundary.tsx` |
| Error message — restrito a usuários `dev` (gate de infra). Não-dev veem apenas a copy amigável acima. */} | `src/components/errors/EnhancedErrorBoundary.tsx` |
| … +1872 linhas — lista completa em `context.json` | |
