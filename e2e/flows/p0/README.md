# P0 E2E Flows

Cenários **P0** do `docs/RUNBOOK.md` em formato Playwright.

> **Atualizado em 2026-12-17.** Os specs desta pasta nasceram com `test.skip`
> incondicional, esperando uma "UX de degradação" que nunca foi construída.
> Triagem feita contra o código real: o que tinha infraestrutura pronta foi
> ativado; o que mockava a `external-db-bridge` — hoje um **stub** de 39 linhas
> desde o Caminho B (PRs #230-232) — foi reescrito para o cenário que existe;
> rotas que não existem (`/catalogo`, `/admin/diagnostico`,
> `/orcamento-publico/:token`) foram corrigidas para as reais (`/produtos`,
> `/admin/diagnosticos`, `/aprovar/:token`).
>
> **Atenção:** `external-db-bridge` (stub) e `crm-db-bridge` (**real**, 1.086
> linhas, alimenta o seletor de empresa do orçamento) são coisas diferentes.
> Não apague os mocks do `crm-db-bridge` achando que são do stub.

## Mapeamento

| Spec | Cenário | Estado |
|---|---|---|
| `01-auth-recovery.spec.ts` | Auth fora do ar / sessão expirada | ativo |
| `02-catalog-degraded.spec.ts` | REST do Supabase 503 → banner `app-error-banner`; Stream offline → poster | ativo |
| `03-quote-blocked.spec.ts` | bitrix-sync 502 na criação de orçamento; token público inválido | ativo |
| `04-checkout-blocked.spec.ts` | lista de carrinhos com REST 503 → erro acionável | ativo |
| `05-admin-down.spec.ts` | todas as edge functions 503 → banner ou acesso negado, nunca tela branca | ativo |
| `06-auth-lifecycle.spec.ts` | ciclo de vida da sessão | requer `E2E_USER_*` |
| `07-rls-enforcement.spec.ts` | RLS por organização | requer `E2E_USER_*` |
| `09-auth-session-expiration.spec.ts` | expiração de sessão | requer `E2E_USER_*` |

Mocks compartilhados em `_mocks.ts` (interceptam via `page.route()`).

## O banner `app-error-banner`

É o `CloudStatusBanner` (`src/components/system/CloudStatusBanner.tsx`), que
passou a expor `data-testid="app-error-banner"` e `data-cloud-status` em
2026-12-17. Ele aparece quando `CloudStatusProvider` detecta auth, REST ou
bridge fora — antes disso, os 15 seletores `.app.errorBanner` de 7 specs
apontavam para um testid que não existia em nenhum componente.
