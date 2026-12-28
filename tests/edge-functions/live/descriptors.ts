/**
 * tests/edge-functions/live/descriptors.ts
 * --------------------------------------------------------------
 * Registro central dos descritores de teste LIVE por edge function.
 *
 * O conteúdo real (método, body válido, happy-path, inputs inválidos extras)
 * vive AQUI — os arquivos `<fn>.test.ts` são shims finos que só chamam
 * `runLiveSuite(descriptorFor("<fn>"))`. Isso mantém um arquivo por função
 * (gate `check:edge-live-coverage` + reporting por função) sem duplicar lógica.
 *
 * Funções sem entrada usam o descritor padrão `{ fn }`:
 *   CORS + fronteira de auth (derivada do manifest) + 6 inputs malformados
 *   (sem crash 5xx) + contrato de erro {code|error|message}.
 *
 * Happy-paths só são adicionados quando conhecemos a saída e ela é SEGURA
 * (read-only / idempotente / dry-run). Geração cara fica atrás de `costly`.
 */
import type { LiveSuiteDescriptor } from './_live-suite';
import { healthSchema, materialsGroupsSchema } from './_schemas';

type Descriptor = Omit<LiveSuiteDescriptor, 'fn'>;

// Body base da cotacao de frete, usada pelo descritor e pelos casos invalidos.
const FREIGHT_VOLUME_BASE = {
  origin_cep: '01310-100',
  destination_cep: '04538-133',
  declared_value_brl: 150,
  volumes: [{ height_cm: 10, width_cm: 20, length_cm: 30, weight_g: 500 }],
} as const;

// Token sintaticamente válido (hex, 32 chars) mas que nunca existiu no banco.
const MAGAZINE_TOKEN_HEX = 'a'.repeat(32);

export const DESCRIPTORS: Record<string, Descriptor> = {
  // ---------------- Públicas (read-only / catálogo / health) ----------------
  'health-check': {
    method: 'GET',
    // happy-path usa JWT de usuário (gateway verify_jwt=true) → skip sem creds.
    happyPath: { method: 'GET', expectStatus: [200], schema: healthSchema },
  },
  'materials-api': {
    // action válida do enum; 200 com { data: { groups, count }, success } (ou
    // { data: [], _unconfigured } sem DB externo) — ver materialsGroupsSchema.
    validBody: { action: 'groups' },
    happyPath: { body: { action: 'groups' }, expectStatus: [200], schema: materialsGroupsSchema },
    invalidInputs: [{ label: 'action desconhecida', body: { action: '___nope___' } }],
  },
  'categories-api': {
    validBody: { action: 'list' },
    invalidInputs: [{ label: 'action desconhecida', body: { action: '___nope___' } }],
  },
  'commemorative-dates': {
    // Apesar de "public" no manifest, exige Bearer em runtime → reach/no-crash.
    validBody: { action: 'get_active_dates' },
  },
  'cnpj-lookup': {
    validBody: { cnpj: '00000000000191' },
    invalidInputs: [
      { label: 'cnpj curto', body: { cnpj: '123' } },
      { label: 'cnpj não-numérico', body: { cnpj: 'abc.def.ghi' } },
    ],
  },
  'image-proxy': {
    method: 'GET',
    query: 'url=https://example.com/x.png',
    invalidInputs: [{ label: 'url ausente', body: undefined }],
  },
  'get-visitor-info': { method: 'GET' },
  // Revista digital: 4 edges públicas (verify_jwt=false) com bodySchema próprio.
  // Token hex de 32 chars é bem-formado mas inexistente → 401 invalid_or_expired
  // (não-5xx), então a fronteira de auth "handler alcançado" fica comprovada.
  'magazine-public-view': {
    validBody: { token: MAGAZINE_TOKEN_HEX },
    invalidInputs: [
      { label: 'token curto', body: { token: 'abc' } },
      { label: 'token não-hexadecimal', body: { token: 'z'.repeat(32) } },
    ],
  },
  'magazine-public-react': {
    validBody: { token: MAGAZINE_TOKEN_HEX, fingerprint: 'f'.repeat(32), kind: 'like' },
    invalidInputs: [
      { label: 'kind fora do enum', body: { token: MAGAZINE_TOKEN_HEX, fingerprint: 'f'.repeat(32), kind: 'nope' } },
      { label: 'pageIndex negativo', body: { token: MAGAZINE_TOKEN_HEX, fingerprint: 'f'.repeat(32), kind: 'like', pageIndex: -1 } },
    ],
  },
  'magazine-reader-state-read': {
    validBody: { token: MAGAZINE_TOKEN_HEX, fingerprint: 'f'.repeat(32) },
    // E090: fingerprint < 32 chars é rejeitado para impedir brute-force.
    invalidInputs: [{ label: 'fingerprint curto', body: { token: MAGAZINE_TOKEN_HEX, fingerprint: 'abc' } }],
  },
  'magazine-reader-state-write': {
    validBody: { token: MAGAZINE_TOKEN_HEX, fingerprint: 'f'.repeat(32), lastPageIndex: 0 },
    invalidInputs: [
      { label: 'lastPageIndex negativo', body: { token: MAGAZINE_TOKEN_HEX, fingerprint: 'f'.repeat(32), lastPageIndex: -1 } },
    ],
  },
  'rate-limit-check': { validBody: { action: 'check', key: 'test' } },
  'log-login-attempt': { validBody: { email: 'x@example.com', success: false } },
  'detect-new-device': { validBody: { user_id: '00000000-0000-0000-0000-000000000000' } },
  'verify-email': { validBody: { token: 'invalid-token' } },
  'dropbox-list': { validBody: { path: '/' } },
  'elevenlabs-scribe-token': {},
  'elevenlabs-tts': { validBody: { text: 'ok' } },
  'semantic-search': {
    validBody: { query: 'caneca' },
    invalidInputs: [{ label: 'query vazia', body: { query: '' } }],
  },

  // ---------------- Webhooks (HMAC) — happy-path exige assinatura → omitido ----------------
  'webhook-inbound': {
    query: 'slug=test-slug',
    baseHeaders: { 'accept-version': '2' },
    invalidInputs: [
      {
        label: 'assinatura HMAC inválida',
        headers: { 'x-signature-256': 'sha256=deadbeef' },
        body: { event: 'x', occurred_at: new Date().toISOString(), data: {} },
        role: 'anon',
      },
    ],
  },
  'product-webhook': {
    invalidInputs: [
      {
        label: 'x-webhook-secret inválido',
        headers: { 'x-webhook-secret': 'wrong' },
        body: { action: 'upsert', product: { sku: 'X' } },
        role: 'anon',
      },
    ],
  },
  'webhook-dispatcher': {},
  'receive-crm-callback': {
    // Auth por header x-api-key custom (verify_jwt=false). Sem a chave, 401.
    // Sem CRM_CALLBACK_API_KEY nas creds locais, cobrimos apenas fronteira/CORS.
    invalidInputs: [
      {
        label: 'sem x-api-key',
        body: {
          external_quote_id: '00000000-0000-0000-0000-000000000000',
          event_type: 'sent_to_client',
          occurred_at: '2026-07-06T16:00:00.000Z',
          payload: {},
        },
        role: 'anon',
      },
      {
        label: 'event_type inválido',
        headers: { 'x-api-key': 'wrong' },
        body: {
          external_quote_id: '00000000-0000-0000-0000-000000000000',
          event_type: '___bad___',
          occurred_at: '2026-07-06T16:00:00.000Z',
        },
        role: 'anon',
      },
    ],
  },
  'simulation-orchestrator': {
    invalidInputs: [{ label: 'JWT dev ausente', body: { mode: 'resilience' }, role: 'anon' }],
  },

  // ---------------- Uploads ----------------
  'secure-upload': {
    invalidInputs: [
      { label: 'sem arquivo', body: {} },
      {
        label: 'filename suspeito',
        body: { filename: '../../etc/passwd', contentType: 'image/png' },
      },
    ],
  },
  'generate-mockup': {
    invalidInputs: [
      { label: 'token ausente', body: { productImageUrl: 'https://example.com/p.png' } },
    ],
  },

  // ---------------- Auditorias / dry-run seguro ----------------
  'ownership-repair': {
    // dry_run=true é read-only.
    happyPath: { role: 'supervisor', body: { dry_run: true }, expectStatus: [200] },
  },
  'cors-audit': {},
  'rls-audit': {},
  'rls-matrix-export': {},
  'full-op-diagnostics': {},
  'connections-health-check': {},
  'connections-hub-audit': {},
  'connections-auto-test': {},
  'ownership-audit': {},

  // ---------------- Cron functions (x-cron-secret, verify_jwt=false) ----------------
  // These are pg_cron-called functions; not browser-facing. CORS and auth
  // boundary behave differently from JWT-gated functions.
  'asia-ingestion': {
    skipCors: true,
    // Auth is x-cron-secret header; anon POSTs reach the handler (verify_jwt=false).
    // No happy-path: full catalog sync is expensive and destructive.
    invalidInputs: [],
  },
  'ai-textos-produto': {
    skipCors: true,
    // Só o cron chama (x-cron-secret). Sem caminho feliz: gastaria IA e gravaria produto.
    invalidInputs: [],
  },
  'backfill-image-dimensions': {
    skipCors: true,
    // Same auth pattern as asia-ingestion.
    invalidInputs: [],
  },
  'hash-product-images': {
    skipCors: true,
    // Auth is x-cron-secret header; called by pg_cron (verify_jwt=false).
    // No happy-path: downloads and hashes images — expensive and writes to DB.
    invalidInputs: [],
  },
  'generate-blurhashes': {
    skipCors: true,
    // Auth is x-cron-secret header; called by pg_cron (verify_jwt=false).
    // No happy-path: downloads images and writes blurhash strings — expensive.
    invalidInputs: [],
  },
  // ---------------- Tombstones (410 Gone — decommissioned) ----------------
  'mcp-query': {
    skipCors: true,
    // Tombstone — decommissioned in PR #1837. Returns 410 for all input.
    // No CORS (never browser-callable); no validation logic in handler.
    happyPath: { method: 'GET', expectStatus: [410] },
    invalidInputs: [],
  },

  // ---------------- Funções de teste internas (utilitários de QA) ----------------
  // Usam SERVICE_ROLE_KEY internamente; não expõem ação pública.
  // Sem happy-path: executar geraria efeitos colaterais no DB (carts/itens).
  // Marcadas como DESTRUCTIVE em _authz.ts. invalidInputs:[] pois verify_jwt=true
  // → chamada anônima é rejeitada pelo gateway (401) antes de atingir o handler.
  'cart-concurrency': { invalidInputs: [] },
  'cart-limit': { invalidInputs: [] },
  'cart-rls': { invalidInputs: [] },

  // ---------------- Geração de IA cara (gate COSTLY) ----------------
  'word-magic': {
    // Copywriting B2B via DeepSeek — escreve em ai_enrichment_queue/products e
    // consome créditos pagos. Sem happy-path: cobrimos CORS + fronteira de auth
    // + validação de input (UUID/bool) sem disparar geração real.
    validBody: { product_id: '00000000-0000-0000-0000-000000000000' },
    invalidInputs: [
      { label: 'product_id não-UUID', body: { product_id: 'not-a-uuid' } },
      {
        label: 'force_regenerate tipo errado',
        body: { product_id: '00000000-0000-0000-0000-000000000000', force_regenerate: 'yes' },
      },
    ],
  },
  'generate-ad-image': {
    happyPath: {
      role: 'authenticated',
      body: { prompt: 'logo' },
      costly: true,
      expectStatus: [200],
    },
  },
  'mockup-assistant': {
    // Assistente "Matheus": chat de orientação via DeepSeek Flash — consome
    // créditos pagos. Sem happy-path: cobrimos CORS + fronteira de auth +
    // validação de input, sem disparar chamada real à IA.
    validBody: { message: 'Onde posiciono a logo?' },
    invalidInputs: [
      { label: 'message vazia', body: { message: '' } },
      { label: 'history com role inválido', body: { message: 'ok', history: [{ role: 'system', content: 'x' }] } },
    ],
    // Ainda não deployada no canônico (deploy via deploy-edge-functions.yml
    // pós-merge deste PR) — aceita 404 na fronteira de auth até lá.
    pendingDeploy: true,
  },
  'voice-agent': {},
  'voice-transcribe': {
    // Recebe multipart com áudio e consome crédito do DeepSeek: sem happy-path.
    // Deploy por deploy-edge-functions.yml; até lá aceita 404 na fronteira de auth.
    pendingDeploy: true,
  },
  'visual-search': {},
  'product-visual-search': {
    // Roboflow-powered product image search
    // Requires ROBOFLOW_API_KEY credential (checked at runtime → 503 without it)
    // No happy-path: calls external Roboflow API which requires real API key
    invalidInputs: [
      { label: 'imageBase64 muito curta', body: { imageBase64: 'abc' } },
      { label: 'sem imageBase64', body: {} },
    ],
  },
  'freight-quote': {
    // Cotacao de frete do vendedor. O body do happy-path chama a Loggi de
    // verdade (custo + CEP real), por isso nao ha happyPath: o valor da suite
    // LIVE aqui e CORS, fronteira de auth (JWT valido + rate limit) e o
    // contrato de erro para body malformado.
    validBody: {
      origin_cep: '01310-100',
      destination_cep: '04538-133',
      declared_value_brl: 150,
      volumes: [{ height_cm: 10, width_cm: 20, length_cm: 30, weight_g: 500 }],
    },
    invalidInputs: [
      { label: 'CEP de origem sem hifen', body: { ...FREIGHT_VOLUME_BASE, origin_cep: '01310100' } },
      { label: 'volumes vazio', body: { ...FREIGHT_VOLUME_BASE, volumes: [] } },
      { label: 'declared_value_brl zero', body: { ...FREIGHT_VOLUME_BASE, declared_value_brl: 0 } },
      { label: 'ready_date fora do formato', body: { ...FREIGHT_VOLUME_BASE, ready_date: '10/12/2026' } },
    ],
  },
  "anonymize-user": {
    // Ainda não deployada no canônico (deploy via deploy-edge-functions.yml
    // pós-merge do PR #2058) — aceita 404 na fronteira de auth até lá.
    pendingDeploy: true,
  },
};

const DEFAULT: Descriptor = {};

export function descriptorFor(fn: string): LiveSuiteDescriptor {
  return { fn, ...(DESCRIPTORS[fn] ?? DEFAULT) };
}
