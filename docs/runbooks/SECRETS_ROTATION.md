# Runbook — Rotação de Secrets

## Cadência

| Secret | Onde | Cadência | Impacto ao rotacionar |
|---|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | GitHub Secrets | 90d | Management API (linter, policies, drift) |
| `SUPABASE_SERVICE_ROLE_KEY` | GitHub Secrets + Edge env | 90d | Tudo — rotacionar fora de horário de pico |
| `E2E_USER_EMAIL`/`_PASSWORD` | GitHub Secrets | 180d | CI autenticado (E21 falha imediata) |
| `VERCEL_TOKEN` | GitHub Secrets | 90d | Deploys de preview |
| Webhooks n8n/Bitrix/SalesPro | `integration_credentials` (DB SSOT) | por rotação do fornecedor | Sync de quotes/produtos |

## Procedimento (todos seguem o mesmo padrão)

1. Gerar o valor novo no provedor.
2. **Não apagar o antigo ainda** — atualizar primeiro no destino de leitura:
   - GitHub Secrets: Settings → Secrets → Actions → Update.
   - Edge env / DB: `integration_credentials` via `/admin/conexoes` (resolveCredential
     é DB-first — a UI já é o caminho certo, sem redeploy).
3. Verificar um fluxo que usa o secret (ex.: run manual do `policies-baseline`
   para `SUPABASE_ACCESS_TOKEN`; login E2E para `E2E_USER_*`).
4. Só então revogar o valor antigo no provedor.
5. Pendências: audit_log da troca é automático em `integration_credentials`;
   para GitHub Secrets anotar a data em `docs/SECURITY.md` §rotação.

## Cadastrar um segredo externo (POP)

1. Na edge, ler sempre por `resolveCredential('NOME')` (`_shared/credentials.ts`): banco primeiro
   (`integration_credentials`), ambiente da edge como reserva. Nunca `Deno.env.get` direto em código novo.
2. Para aparecer em `/admin/conexoes`, o nome entra na lista `ALLOWED_SECRETS` de
   `supabase/functions/secrets-manager/index.ts` (PR + deploy da função).
3. Gravar o valor pela tela `/admin/conexoes` (audita em `secret_rotation_log`). Se o nome não estiver na lista:
   Supabase → Edge Functions → Secrets. Nunca por SQL nem em arquivo versionado.
4. Testar a conexão pela própria tela e registrar dono e cadência na tabela abaixo.

`EXTERNAL_CRM_*` já segue esse caminho. A cópia antiga no ambiente da edge só sai depois de conferida no painel.

## Armadilhas conhecidas

- Senha do Postgres Supabase tem que bater com `PGPASSWORD` no GitHub — trocar
  os dois juntos (DB → secret), senão o CI de migrations falha (incidente real).
- Rotacionar `SUPABASE_SERVICE_ROLE_KEY` exige update no env das Edge Functions
  (dashboard → Edge Functions → Secrets) ANTES de revogar a antiga.

## Credenciais lidas pelas edges que não estão em `docs/ci/SEGREDOS.md`

Lidas por `resolveCredential`/`getCredential` (banco primeiro, depois o ambiente da edge) ou direto do ambiente.
Só os nomes; os valores ficam no cofre.

| Nome | Onde é lido | Dono / rotação |
|---|---|---|
| `ASIA_INGESTION_CRON_SECRET` | `asia-ingestion` | TI; trocar no cofre do banco e na edge juntos |
| `BACKFILL_DIM_CRON_SECRET` | `backfill-image-dimensions` | TI; trocar no cofre do banco e na edge juntos |
| `CI_VITALITY_SECRET` | `ci-vitality-monitor` | TI; trocar no cofre do banco e na edge juntos |
| `CNPJA_API_KEY` | `cnpj-lookup` | TI; chave do provedor, a cada 180 dias |
| `CONNECTIONS_AUTO_TEST_SECRET` | `connections-auto-test` | TI; trocar no cofre do banco e na edge juntos |
| `CRON_SECRET` | `_shared`, `cleanup-notifications`, `cleanup-novelties` e mais 15 | TI; trocar no cofre do banco e na edge juntos |
| `DEEPSEEK_API_KEY` | `voice-transcribe`, `word-magic` | TI; chave do provedor, a cada 180 dias |
| `DROPBOX_ACCESS_TOKEN` | `dropbox-list` | TI; chave do provedor, a cada 180 dias |
| `ELEVENLABS_API_KEY` | `elevenlabs-scribe-token`, `elevenlabs-tts`, `secrets-manager` | TI; chave do provedor, a cada 180 dias |
| `EXTERNAL_CRM_ANON_KEY` | `crm-db-bridge`, `expert-chat`, `secrets-manager` | TI; chave do provedor, a cada 180 dias |
| `EXTERNAL_CRM_SERVICE_ROLE_KEY` | `crm-db-bridge`, `expert-chat`, `secrets-manager` | TI; chave do provedor, a cada 180 dias |
| `EXTERNAL_CRM_URL` | `crm-db-bridge`, `expert-chat`, `secrets-manager` e mais 1 | configuração, não é segredo |
| `GENERATE_BLURHASHES_CRON_SECRET` | `generate-blurhashes` | TI; trocar no cofre do banco e na edge juntos |
| `HASH_PRODUCT_IMAGES_CRON_SECRET` | `hash-product-images` | TI; trocar no cofre do banco e na edge juntos |
| `HF_ACCESS_TOKEN` | `_shared` | TI; chave do provedor, a cada 180 dias |
| `MINIMAX_API_KEY` | `visual-search` | TI; chave do provedor, a cada 180 dias |
| `N8N_API_KEY` | `_shared`, `secrets-manager` | dono do n8n (TI); trocar nos dois lados na mesma janela, semestral |
| `N8N_BASE_URL` | `_shared`, `secrets-manager` | dono do n8n (TI); trocar nos dois lados na mesma janela, semestral |
| `N8N_PRODUCT_WEBHOOK_SECRET` | `product-webhook`, `test-inventory-orchestrator` | dono do n8n (TI); trocar nos dois lados na mesma janela, semestral |
| `N8N_PRODUCT_WEBHOOK_TOLERANCE_SEC` | `product-webhook` | dono do n8n (TI); trocar nos dois lados na mesma janela, semestral |
| `PROMO_CHAMPIONS_CADENCES_URL` | `champions-cadencias` | configuração, não é segredo |
| `RESEND_API_KEY` | `process-scheduled-reports`, `secrets-manager`, `send-scheduled-reports` e mais 2 | TI; chave do provedor, a cada 180 dias |
| `ROBOFLOW_API_KEY` | `product-visual-search` | TI; chave do provedor, a cada 180 dias |
| `ROBOFLOW_MODEL_ID` | `product-visual-search` | configuração, não é segredo |
| `SENTRY_DSN_SERVER` | `_shared`, `crm-callback-alerts` | TI; chave do provedor, a cada 180 dias |
| `VIRUSTOTAL_API_KEY` | `secure-upload` | TI; chave do provedor, a cada 180 dias |

Webhooks de entrada e de saída (`N8N_QUOTE_WEBHOOK_URL`, `OUTBOUND_WEBHOOK_SECRET_*`, `INBOUND_WEBHOOK_HMAC_*`):
dono é a TI; a troca é coordenada com o sistema do outro lado, com o valor antigo aceito até o novo chegar.
