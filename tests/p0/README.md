# P0 Test Suite

Cenários **P0** (sistema fora do ar / dados corrompidos) conforme `docs/RUNBOOK.md`.

Os testes deste diretório exercitam **código de produção** sempre que possível: handlers
reais de edge functions (`supabase/functions/<nome>/index.ts`) com `Deno.serve`/`Deno.env`
substituídos, `Supabase` mockado pelo npm real e `fetch` interceptado — nada vai à rede.

## Estado atual (2026-12-27)

`npx vitest run tests/p0` mostra a contagem do dia; não há `it.skip` nem `.only`.

| Arquivo | O que cobre | Pendentes |
|---|---|---|
| `rls-data-integrity.test.ts` | RLS e integridade de dados (P0 #34) | — |
| `webhooks-resilience.test.ts` | Retry/backoff do `fetchWithBreaker` (P0 #41) | — |
| `webhook-dispatcher-allowlist.test.ts`, `webhook-dispatcher-timeout.test.ts` | Destinos permitidos e prazo do disparo de webhooks | — |
| `edge-functions-failing.test.ts` | Handlers reais de `full-op-diagnostics`, `external-db-bridge` (410) e `connections-auto-test` | 5 `it.todo` |
| `crm-db-bridge.test.ts` | Handler real da ponte do CRM: login, papel, segundo fator, tabela ausente, credencial | — |
| `auth-recovery.test.ts` | `_shared/token-revocation.ts` (revogação por `iat`, fail-open, cache de 30s) | — |
| `detect-new-device.test.ts` | Handler real da edge com query builder em memória | — |
| `connections-auto-test.test.ts` | `processBatch` real: paralelismo, retry, isolamento de exceção | — |
| `external-integrations.test.tsx` | `cnpj-lookup`, `elevenlabs-tts`, `external-db-bridge`, selo de preço e vídeo | — |
| `scheduled-reports-nao-falso-enviado.test.ts` | Relatório agendado não é marcado como enviado sem envio | — |

## Convenção

- **Vitest** (este diretório): contratos de edge functions, integrações, webhooks, RLS.
- **Playwright** (`e2e/flows/p0/`): fluxos UI ponta-a-ponta dos mesmos cenários.

## Como escrever um teste real de edge

Padrão validado em `edge-functions-failing.test.ts`, `detect-new-device.test.ts` e
`connections-auto-test.test.ts`:

1. `vi.mock("npm:@supabase/supabase-js@<versão da edge>")` — **confira a versão exata**
   no import da edge; hoje convivem `2.45.0` e `2.49.4`.
2. Stub de `globalThis.Deno` com `serve` (guarda o handler) e `env.get`.
3. `await import("../../supabase/functions/<nome>/index.ts")` **depois** do mock.
4. Resetar todo estado mutável no `beforeEach` — sem isso, um 401 vaza para os testes
   seguintes e o arquivo falha só quando roda em conjunto.

Edge que importa `https://esm.sh/...` não carrega pelo loader do Vitest: transpile e
avalie o módulo no próprio teste, como em `crm-db-bridge.test.ts`.

## Pendentes e por quê

- `crm-db-bridge` está **ativa** (leva o app ao CRM externo). Os dois `it.todo` dela em
  `edge-functions-failing.test.ts` estão cobertos por `crm-db-bridge.test.ts`; o do
  fallback de tabela opcional descreve comportamento que não existe mais
  (`OPTIONAL_QUOTE_TABLES` está vazio).
- `external-db-bridge` foi descomissionada: responde 410, e é isso que os testes exigem.
- `e2e-cleanup`, `force-global-logout` e o vazamento de `error: unknown`: `it.todo` ainda
  sem teste.

## Mapeamento P0 → Arquivo

`fora do escopo` = o cenário acontece no servidor (cron, webhook, edge, typecheck) e não tem
tela para o Playwright percorrer: o Vitest é a cobertura.

| Cenário RUNBOOK | Vitest | Playwright (`e2e/flows/p0/`) |
|---|---|---|
| Edge functions com falha typecheck | `edge-functions-failing.test.ts` | fora do escopo |
| Webhooks (Bitrix, n8n) caídos / 5xx | `webhooks-resilience.test.ts`, `webhook-dispatcher-allowlist.test.ts`, `webhook-dispatcher-timeout.test.ts` | fora do escopo |
| Integrações externas (CRM, Cloudflare) | `external-integrations.test.tsx`, `crm-db-bridge.test.ts` | `02-catalog-degraded.spec.ts` (vídeo), `03-quote-blocked.spec.ts` (CRM) |
| RLS exposto / dados corrompidos | `rls-data-integrity.test.ts` | `07-rls-enforcement.spec.ts` |
| Auth quebrado / sessão inválida | `auth-recovery.test.ts` | `01-auth-recovery.spec.ts`, `06-auth-lifecycle.spec.ts`, `09-auth-session-expiration.spec.ts` |
| Recuperação de senha | `src/pages/auth/__tests__/ResetPassword*.test.tsx` | `08-password-recovery.spec.ts` |
| Primeiro login de dispositivo novo | `detect-new-device.test.ts` | fora do escopo |
| Cron de teste de conexões | `connections-auto-test.test.ts` | fora do escopo |
| Relatório agendado marcado como enviado sem envio | `scheduled-reports-nao-falso-enviado.test.ts` | fora do escopo |
| Catálogo bloqueado (dados offline) | — | `02-catalog-degraded.spec.ts` |
| Orçamento bloqueado | — | `03-quote-blocked.spec.ts` |
| Checkout bloqueado | — | `04-checkout-blocked.spec.ts` |
| Admin / governança fora do ar | — | `05-admin-down.spec.ts` |

`critical-audit-validation.spec.ts` não é cenário do RUNBOOK (regressão de layout e navegação).
