# P0 Test Suite

Cenários **P0** (sistema fora do ar / dados corrompidos) conforme `docs/RUNBOOK.md`.

Os testes deste diretório exercitam **código de produção** sempre que possível: handlers
reais de edge functions (`supabase/functions/<nome>/index.ts`) com `Deno.serve`/`Deno.env`
substituídos, `Supabase` mockado pelo npm real e `fetch` interceptado — nada vai à rede.

## Estado atual (2026-12-04)

`npx vitest run tests/p0` → **56 passed | 7 skipped | 10 todo**.

| Arquivo | Passando | Pendentes | Observação |
|---|---|---|---|
| `rls-data-integrity.test.ts` | 14 | 0 | Completo (P0 #34 resolvido) |
| `webhooks-resilience.test.ts` | 21 | 2 `it.todo` | Retry/backoff do `fetchWithBreaker` coberto (P0 #41). Pendentes dependem de fila de retry e idempotência do n8n, que não vivem neste repo |
| `edge-functions-failing.test.ts` | 5 | 4 `it.skip` + 3 `it.todo` | Handler real de `full-op-diagnostics` coberto. `it.skip` restantes tratam da ponte `crm-db-bridge`/`external-db-bridge`, descomissionada |
| `auth-recovery.test.ts` | 6 | 0 | Reescrito para `_shared/token-revocation.ts` (revogação por `iat`, fail-open, cache de 30s) |
| `detect-new-device.test.ts` | 5 | 0 | Handler real da edge com query builder em memória |
| `connections-auto-test.test.ts` | 5 | 0 | `processBatch` real: paralelismo, retry em transitório, isolamento de exceção |
| `external-integrations.test.ts` | — | 8 marks | Maioria depende da ponte descomissionada |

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

## Pendentes e por quê

- `external-integrations.test.ts` e os `it.skip` de `edge-functions-failing.test.ts`
  citam `crm-db-bridge` / `external-db-bridge`, removidas do sistema. Só devem ser
  reescritos se a ponte voltar.
- `webhooks-resilience.test.ts`: fila de retry persistente e idempotência do n8n são
  responsabilidade daquele serviço, não deste repo.

## Mapeamento P0 → Arquivo

| Cenário RUNBOOK                          | Vitest                              | Playwright                           |
|------------------------------------------|-------------------------------------|--------------------------------------|
| Edge functions com falha typecheck       | `edge-functions-failing.test.ts`    | —                                    |
| Webhooks (Bitrix, n8n) caídos / 5xx      | `webhooks-resilience.test.ts`       | —                                    |
| Integrações externas (CRM, Cloudflare)   | `external-integrations.test.ts`     | —                                    |
| RLS exposto / dados corrompidos          | `rls-data-integrity.test.ts`        | —                                    |
| Auth quebrado / sessão inválida          | `auth-recovery.test.ts`             | `01-auth-recovery.spec.ts`           |
| Primeiro login de dispositivo novo       | `detect-new-device.test.ts`         | —                                    |
| Cron de teste de conexões                | `connections-auto-test.test.ts`     | —                                    |
| Catálogo bloqueado (DB externo offline)  | —                                   | `02-catalog-degraded.spec.ts`        |
| Orçamento bloqueado                      | —                                   | `03-quote-blocked.spec.ts`           |
| Checkout bloqueado                       | —                                   | `04-checkout-blocked.spec.ts`        |
| Admin / governança fora do ar            | —                                   | `05-admin-down.spec.ts`              |
