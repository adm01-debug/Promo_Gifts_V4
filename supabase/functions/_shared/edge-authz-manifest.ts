/**
 * Manifest SSOT — Authorization requirements per Edge Function
 * --------------------------------------------------------------
 * Cada edge function deployada deve aparecer aqui com sua categoria
 * de autorização. Este manifest é a fonte de verdade consumida pelo
 * gate de CI (`scripts/check-edge-authorization.mjs`) e pelos testes
 * de bypass (`tests/security/edge-authz-bypass.test.ts`).
 *
 * Categorias:
 *   - "public":          chamável sem autenticação (rotas públicas por token,
 *                        webhooks com assinatura, health, image-proxy etc.).
 *   - "authenticated":   exige JWT válido, qualquer role (incl. agente).
 *   - "supervisor":      exige role >= supervisor (admin/dev).
 *   - "dev":             exige role dev.
 *   - "service":         só pode ser chamada server-to-server (cron / outra edge),
 *                        verify_jwt true + tipicamente service_role no caller.
 *   - "scoped":          autenticação custom (token/HMAC/scope MCP) — validada
 *                        in-function com lógica própria.
 *
 * Política: TODA edge nova precisa ser adicionada aqui no mesmo PR
 * que cria a função. O gate CI falha se houver função em
 * `supabase/functions/<name>/index.ts` ausente do manifest.
 */
export type AuthzCategory =
  | "public"
  | "authenticated"
  | "supervisor"
  | "dev"
  | "service"
  | "scoped";

export interface AuthzEntry {
  /** Categoria principal */
  category: AuthzCategory;
  /** Comentário curto explicando a decisão */
  rationale: string;
  /**
   * Mecanismo de enforcement. Default = "shared-authorize" (helper SSOT).
   * "custom" = implementação própria legítima (validação inline de
   * has_role, scope MCP, HMAC, etc.) — exige rationale claro.
   * "jwt" = autenticação garantida pela plataforma (verify_jwt: true no
   * config.toml) — JWT Bearer válido é obrigatório antes do handler rodar.
   */
  enforcedBy?: "shared-authorize" | "custom" | "jwt";
  /** Se true, o teste de bypass anon é dispensado */
  skipAnonBypassTest?: boolean;
  /** Se true, o teste de bypass authenticated é dispensado */
  skipAuthBypassTest?: boolean;
  /**
   * Se true (só com enforcedBy: "custom"), a verificação de papel acontece
   * DENTRO da RPC chamada (has_role no SQL) — o edge exige JWT válido mas
   * não contém primitiva de auth própria. Exige rationale explícito.
   */
  roleCheckInRpc?: boolean;
}

export const EDGE_AUTHZ_MANIFEST: Record<string, AuthzEntry> = {
  "web-push": { category: "authenticated", rationale: "Avisos Web Push: cron com x-cron-secret em `dispatch`; demais ações com JWT e só sobre o que é do usuário" },
  "site-watch": { category: "dev", rationale: "Vigia do site: cron com x-cron-secret em `run`; `status` exige dev via shared-authorize" },
  // ---------------- Públicas por design ----------------
  "cors-audit": { category: "dev", rationale: "Auditoria CORS — dev only via shared-authorize" },
  "contract-check": { category: "dev", rationale: "Verificação de contrato das bridges internas — dev only via shared-authorize" },
  "image-proxy": { category: "public", rationale: "Proxy de imagens (anti-hotlink CDN externos)" },
  "cnpj-lookup": { category: "public", rationale: "Lookup CNPJ via API pública" },
  "health-check": { category: "public", rationale: "Health endpoint para uptime monitors" },
  "get-visitor-info": { category: "public", rationale: "Geo/IP do visitante para anti-fraude" },
  "verify-email": { category: "public", rationale: "Verificação de email no signup público" },
  "log-login-attempt": { category: "public", rationale: "Telemetria de login (anti-bruteforce)" },
  "rate-limit-check": { category: "public", rationale: "Rate-limit consult anonymous" },
  "commemorative-dates": { category: "public", rationale: "Calendário público" },
  "categories-api": { category: "public", rationale: "Catálogo de categorias público" },
  "materials-api": { category: "public", rationale: "Catálogo de materiais público" },
  "product-webhook": { category: "public", rationale: "Webhook de produto — HMAC inline", enforcedBy: "custom", skipAnonBypassTest: true },
  "webhook-inbound": { category: "public", rationale: "Webhook inbound — assinatura HMAC", enforcedBy: "custom", skipAnonBypassTest: true },
  "eventos-despachante": { category: "public", rationale: "Despachante da outbox do barramento de eventos ? autenticado por x-cron-secret conferido no banco (eventos_cron_valido); verify_jwt desligado de prop?sito", enforcedBy: "custom", skipAnonBypassTest: true },
  "eventos-inbox": { category: "public", rationale: "Receptor do barramento de eventos — assinatura HMAC, recusa POST sem assinatura válida", enforcedBy: "custom", skipAnonBypassTest: true },
  "semantic-search": { category: "public", rationale: "Busca semântica — rate-limited, sem dados sensíveis", skipAnonBypassTest: true },
  "detect-new-device": { category: "public", rationale: "Detecção de novo dispositivo no login" },
  "dropbox-list": { category: "public", rationale: "Listagem Dropbox — token público" },
  "elevenlabs-scribe-token": { category: "public", rationale: "Token temporário para ElevenLabs scribe" },
  "elevenlabs-tts": { category: "public", rationale: "TTS público via ElevenLabs" },
  "check-login": { category: "public", rationale: "Pre-login security check — IP/city/lockout, chamada antes de supabase.auth.signIn()", skipAnonBypassTest: true },
  // ---------------- Autenticadas (JWT obrigatório) ----------------
  "quotes-lifecycle": { category: "authenticated", rationale: "Porta de servidor da conversão de orçamento em pedido (RPC service_role-only). Exige JWT válido (validado no Auth) e a RPC revalida dono/gestão em cada escrita. Rate-limit por IP", enforcedBy: "custom", skipAnonBypassTest: true },
  "champions-cadencias": { category: "authenticated", rationale: "Lista as cadencias de follow-up ativas do Promo Champions para o vendedor escolher no envio do orcamento; exige JWT valido via authenticateRequest e repassa a chave entre sistemas (QUOTE_SYNC_API_KEY) ao Champions — nada e gravado aqui" },
  "envio-canais": { category: "authenticated", rationale: "Pergunta ao Zapp quais canais estão prontos para o vendedor logado; exige JWT válido via authenticateRequest, envia só o dp_colaborador_id dele, assinado" },
  "anonymize-user": { category: "authenticated", rationale: "LGPD — usuário anonimiza o PRÓPRIO perfil (JWT do dono via authorize + frase de confirmação)" },
  "send-notification": { category: "authenticated", rationale: "Notificação do próprio user" },
  "send-digest": { category: "authenticated", rationale: "Digest do próprio user" },
  "send-scheduled-reports": { category: "authenticated", rationale: "Relatórios agendados do user" },
  "process-scheduled-reports": { category: "authenticated", rationale: "Processamento dos relatórios agendados" },
  "process-queue": { category: "authenticated", rationale: "Fila de jobs do user" },
  "webhook-dispatcher": { category: "authenticated", rationale: "Dispatcher de webhooks com autenticação" },
  "freight-quote": { category: "authenticated", rationale: "Cotacao de frete do vendedor: JWT valido + rate limit 60/min; a x-service-key da Loggi fica so no servidor" },
  "connections-hub-audit": { category: "authenticated", rationale: "Auditoria de conexões do user" },
  "connections-auto-test": { category: "authenticated", rationale: "Teste automático de conexões do user" },
  "connections-health-check": { category: "authenticated", rationale: "Health check das conexões do user" },
  "quote-followup-reminders": { category: "authenticated", rationale: "Lembretes de follow-up de cotações" },
  "ownership-audit": { category: "authenticated", rationale: "Auditoria de propriedade — JWT + service-role" },
  "cleanup-notifications": { category: "authenticated", rationale: "Limpeza de notificacoes via cron — authorizeCron" },
  "cleanup-novelties": { category: "authenticated", rationale: "Limpeza de novidades via cron — authorizeCron" },
  "collections-watcher": { category: "authenticated", rationale: "Watcher de coleções do user" },
  "favorites-watcher": { category: "authenticated", rationale: "Watcher de favoritos do user" },
  "comparison-price-watcher": { category: "authenticated", rationale: "Watcher de preços para comparação" },
  "external-db-bridge": { category: "authenticated", rationale: "Bridge para DB externo do user" },
  "kit-ai-builder": { category: "authenticated", rationale: "Builder de kit por IA" },
  "kit-identity-suggest": { category: "authenticated", rationale: "Sugestão de identidade do kit" },
  "expert-chat": { category: "authenticated", rationale: "Chat com expert — JWT user" },
  "visual-search": { category: "authenticated", rationale: "Busca visual — JWT user" },
  "ai-recommendations": { category: "authenticated", rationale: "Recomendações de IA" },
  "generate-ad-image": { category: "authenticated", rationale: "Geração de imagem de anúncio" },
  "generate-ad-prompt": { category: "authenticated", rationale: "Geração de prompt para anúncio" },
  "generate-product-seo": { category: "authenticated", rationale: "SEO de produto" },
  "analyze-logo-colors": { category: "authenticated", rationale: "Análise de cores de logo" },
  // generate-mockup: compositor canvas server-side — exige JWT via authenticateRequest()
  // (NÃO é "token público assinado": não existe verificação de assinatura no código).
  // GUARD: manter como "authenticated" — não reverter para "public". verify_jwt=true (config.toml).
  "generate-mockup": { category: "authenticated", rationale: "Geração de mockup (compositor canvas) — authenticateRequest (JWT obrigatório)", enforcedBy: "custom" },
  "magic-up-score": { category: "authenticated", rationale: "Scoring criativo do user" },
  // mockup-assistant: chat de orientação do Matheus — exige JWT via authenticateRequest()
  // (orienta por texto, NÃO gera imagem). verify_jwt=true (config.toml).
  "mockup-assistant": { category: "authenticated", rationale: "Assistente Matheus — JWT user, IA Flash sem geração de imagem", enforcedBy: "custom" },
  "voice-agent": { category: "authenticated", rationale: "Voice agent do user" },
  "voice-transcribe": { category: "authenticated", rationale: "Transcreve a fala do assistente no DeepSeek; limite por pessoa e sem gravar audio" },
  "trends-insights": { category: "authenticated", rationale: "Insights do BI" },
  "comparison-ai-advisor": { category: "authenticated", rationale: "Conselheiro IA na comparação" },
  "market-intelligence-insights": { category: "authenticated", rationale: "BI insights" },
  "bi-copilot": { category: "authenticated", rationale: "BI copilot" },
  "send-transactional-email": { category: "authenticated", rationale: "Envio de e-mail trans (user logado)" },
  "step-up-verify": { category: "authenticated", rationale: "MFA step-up — quem está fazendo" },
  "validate-access": { category: "authenticated", rationale: "Validação de acesso pós-login" },
  "force-global-logout": { category: "authenticated", rationale: "Logout global do próprio user" },
  "secure-upload": { category: "authenticated", rationale: "Envio de arquivo com conferência (tipo real, tamanho, extensão dupla e conteúdo ativo em SVG/PDF) — exige JWT (uso de SERVICE_ROLE_KEY interno; auditoria em file_scan_logs com user_id obrigatório)" },

  // ---------------- Supervisor (admin) ----------------
  "run-workflow": { category: "supervisor", rationale: "Executor de workflows multiagente de /admin/workflows — requireRole(auth, admin) inline via _shared/auth", enforcedBy: "shared-authorize" },
  "manage-users": { category: "supervisor", rationale: "Gestão de usuários via has_role inline", enforcedBy: "custom" },
  "block-ip-temporarily": { category: "supervisor", rationale: "Bloqueio de IP — has_role inline", enforcedBy: "custom" },
  "ownership-repair": { category: "supervisor", rationale: "Reparo de órfãos — has_role(admin|dev) dentro da RPC repair_ownership_orphans + JWT exigido no handler", enforcedBy: "custom", roleCheckInRpc: true },
  "bulk-random-passwords": { category: "dev", rationale: "Bulk reset de senhas — authorize(dev), dry_run sem dump de emails (E028/E029)" },

  // ---------------- Dev-only ----------------
  "secrets-manager": { category: "dev", rationale: "is_dev() inline check", enforcedBy: "custom" },
  "connection-tester": { category: "dev", rationale: "is_dev() inline check", enforcedBy: "custom" },
  "github-credentials-test": { category: "dev", rationale: "is_dev() inline check", enforcedBy: "custom" },
  "contract-check": { category: "dev", rationale: "Verificacao de contrato das bridges internas; authorize(requireRole: dev)", enforcedBy: "shared-authorize" },
  "external-db-inspect": { category: "dev", rationale: "is_dev() inline check", enforcedBy: "custom" },
  "rls-audit": { category: "dev", rationale: "Auditoria de RLS cria/apaga dados com service_role; authorize(dev) + validação server-side" },
  "rls-integration-tests": { category: "dev", rationale: "Testes RLS — dev/cron only", enforcedBy: "custom" },
  "rls-matrix-export": { category: "dev", rationale: "Export matriz — has_role inline", enforcedBy: "custom" },
  "tests": { category: "dev", rationale: "Pasta de Deno tests, não é edge deployada", enforcedBy: "custom", skipAnonBypassTest: true, skipAuthBypassTest: true },
  "e2e-cleanup": { category: "dev", rationale: "Cleanup E2E — JWT + service-role + e2e-shared-secret", enforcedBy: "custom" },
  "full-op-diagnostics": { category: "dev", rationale: "Diagnóstico — has_role(dev) inline", enforcedBy: "custom" },
  "migrate-helper": { category: "dev", rationale: "Desativada com 410; JWT dev impede acesso ao handler legado", enforcedBy: "shared-authorize" },
  "ema-pipeline-health": { category: "dev", rationale: "Saúde técnica EMA — JWT dev e fontes service-role canônicas" },
  "crm-callback-reprocess": { category: "supervisor", rationale: "Reprocessamento de dead-letter — JWT admin/dev inline", enforcedBy: "custom" },
  "intelligence-substitute-applied": { category: "authenticated", rationale: "Telemetria de substituição — JWT obrigatório via helper compartilhado", enforcedBy: "custom" },
  "magazine-import-local": { category: "authenticated", rationale: "Import do próprio usuário com JWT e RLS", enforcedBy: "custom" },
  "product-visual-search": { category: "scoped", rationale: "JWT de usuário (bypass de simulação removido em T38)", enforcedBy: "custom" },
  "champions-cadencias": { category: "authenticated", rationale: "Lista de cadências para o vendedor logado — JWT via helper compartilhado", enforcedBy: "custom" },
  "quote-sync-promo-champions": { category: "authenticated", rationale: "JWT e ownership do orçamento antes do sync", enforcedBy: "custom" },
  "champions-cadencias": { category: "authenticated", rationale: "Proxy de cad?ncias do Champions ? exige JWT via authenticateRequest antes de repassar ao servi?o externo", enforcedBy: "custom" },

  // Magazine pública: token público de alta entropia + validação in-function.
  "magazine-public-view": { category: "public", rationale: "Desligada: responde 410 (link publico da revista encerrado)", enforcedBy: "custom", skipAnonBypassTest: true },
  "magazine-public-react": { category: "public", rationale: "Desligada: responde 410 (link publico da revista encerrado)", enforcedBy: "custom", skipAnonBypassTest: true },
  "magazine-reader-state-read": { category: "public", rationale: "Desligada: responde 410 (link publico da revista encerrado)", enforcedBy: "custom", skipAnonBypassTest: true },
  "magazine-reader-state-write": { category: "public", rationale: "Desligada: responde 410 (link publico da revista encerrado)", enforcedBy: "custom", skipAnonBypassTest: true },
  "mcp-keys-issue": { category: "dev", rationale: "MCP keys — has_role(dev) + step-up token", enforcedBy: "custom" },
  "mcp-keys-revoke": { category: "dev", rationale: "MCP keys — has_role(dev) inline", enforcedBy: "custom" },
  "mcp-keys-rotate": { category: "dev", rationale: "MCP keys — has_role(dev) + step-up token", enforcedBy: "custom" },
  "mcp-keys-update": { category: "dev", rationale: "MCP keys — has_role(dev) inline", enforcedBy: "custom" },
  "test-inventory-orchestrator": { category: "dev", rationale: "Teste de inventario — authorize(dev), oráculo fechado (E027)" },
  "load-test": { category: "dev", rationale: "Load testing utility — sem auth no caller; uso dev/CI only", enforcedBy: "custom" },

  "app-vitals-ingest": { category: "authenticated", rationale: "Coletor de Web Vitals — JWT Bearer obrigatório (verify_jwt: true); user_id vem do JWT", enforcedBy: "jwt" },
  "verify-2fa-token": { category: "authenticated", rationale: "Verificação TOTP server-side — JWT Bearer obrigatório (verify_jwt: true)", enforcedBy: "jwt" },

  // ---------------- Scoped (auth custom) ----------------
  "mcp-server": { category: "scoped", rationale: "Token MCP com escopos read/write/admin", enforcedBy: "custom" },
  "mcp-query": { category: "public", rationale: "DESCOMISSIONADA 2026-09-05 — tombstone que devolve 410 Gone para qualquer chamada (verify_jwt=false)", enforcedBy: "custom" },
  "crm-db-bridge": { category: "scoped", rationale: "JWT + RBAC custom interno", enforcedBy: "custom" },
  "simulation-orchestrator": { category: "dev", rationale: "Orquestrador de simulacoes — JWT dev via authorize compartilhado", enforcedBy: "shared-authorize" },
  "material-arquivo": { category: "scoped", rationale: "O Zapp busca o arquivo de um envio ao cliente — HMAC com a chave própria dele (MATERIAL_ARQUIVO_CHAVE_ZAPP), só o arquivo daquele envio, por 7 dias", enforcedBy: "custom", skipAnonBypassTest: true, skipAuthBypassTest: true },
  "receive-crm-callback": { category: "scoped", rationale: "Callback do CRM Promo Champions — x-api-key custom (timing-safe)", enforcedBy: "custom", skipAnonBypassTest: true, skipAuthBypassTest: true },

  // ---------------- Service (server-to-server) ----------------
  "sync-external-db": { category: "service", rationale: "Sync DB externo — service_role_key server-to-server", enforcedBy: "custom" },
  "crm-callback-alerts": { category: "service", rationale: "Cron de alertas — Bearer service_role em comparação constante", enforcedBy: "custom" },
  "asia-ingestion": { category: "service", rationale: "Sync paginado catálogo ASIA — cron/service via x-cron-secret (ASIA_INGESTION_CRON_SECRET)", enforcedBy: "custom" },
  "backfill-image-dimensions": { category: "service", rationale: "Backfill dimensões product_images — cron via x-cron-secret (BACKFILL_DIM_CRON_SECRET)", enforcedBy: "custom" },
  "generate-blurhashes": { category: "service", rationale: "Gera blurhashes — cron via authorizeCron (service_role + x-cron-secret)", enforcedBy: "custom" },
  "ci-vitality-monitor": { category: "service", rationale: "Monitor de vitalidade da CI (anexo A linha 476) — cron via authorizeCron (x-cron-secret: CI_VITALITY_SECRET)", enforcedBy: "custom" },
  "ai-textos-produto": { category: "service", rationale: "Texto de venda automático — só o cron, x-cron-secret via authorizeCron", enforcedBy: "custom" },
  "hash-product-images": { category: "service", rationale: "Hash perceptual de imagens — cron via authorizeCron (service_role + x-cron-secret)", enforcedBy: "custom" },
  "audit-suite": { category: "dev", rationale: "Suite de auditoria — authorize(dev) + finally cleanup (E022/E023)" },
  "word-magic": { category: "authenticated", rationale: "Geração de copy via IA — authenticateRequest (JWT obrigatório)", enforcedBy: "custom" },
  "champions-cadencias": { category: "authenticated", rationale: "Lista as cadencias de follow-up ativas do Promo Champions para a tela de envio do orcamento: valida o JWT antes de usar a chave entre sistemas", enforcedBy: "custom" },
  "dp-colaboradores-bridge": { category: "authenticated", rationale: "Lista reduzida de colaboradores do Departamento Pessoal (promo_colaboradores_publicos, sem CPF/salário/banco): exige Bearer e valida com auth.getUser() antes de usar a chave do DP", enforcedBy: "custom" },

  // ---------------- Utilitarios de diagnostico (dev/CI, Lovable 2026-06-19; renomeados de test-* em 2026-12-13) ----------------
  "cart-concurrency": { category: "dev", rationale: "Diagnostico de concorrencia de carrinho — authorize(dev) + senha aleatoria (E024)" },
  "cart-limit": { category: "dev", rationale: "Diagnostico do limite de carrinho — authorize(dev) + senha aleatoria (E024)" },
  "cart-rls": { category: "dev", rationale: "Diagnostico de RLS de carrinho — authorize(dev) + senha aleatoria (E025)" },
};
