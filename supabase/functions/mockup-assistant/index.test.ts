/**
 * Contrato da edge `mockup-assistant` (teste co-localizado). Prova: sem JWT →
 * 401; corpo inválido → 422; 21ª mensagem no minuto → 429; roteador sem
 * override de modelo (o flash vem da ROTA) e só texto; erro do provedor →
 * mensagem genérica; log nunca contém o texto do usuário; cota mensal → 429;
 * resposta vazia ou de modelo fora do Flash → 502. Fronteiras Deno-only são
 * mockadas; a validação Zod é a REAL.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EDGE_AUTHZ_MANIFEST } from '../_shared/edge-authz-manifest.ts';

type CapturedAiCall = { functionName: string; userId: string; requestId?: string; request: Record<string, unknown> };

const h = vi.hoisted(() => ({
  authThrow: null as null | { status: number; message: string },
  userId: 'user-1',
  rateCounts: new Map<string, number>(),
  rateIds: [] as string[],
  rateLimiterUsed: null as unknown,
  aiCalls: [] as CapturedAiCall[],
  aiResult: { content: 'Posicione a logo a 8 cm da gola.', used_model_name: 'deepseek-flash' } as {
    content: string;
    used_model_name: string | undefined;
    finish_reason?: string;
  },
  aiError: null as null | Error,
  served: null as null | ((req: Request) => Promise<Response>),
}));

vi.mock('../_shared/auth.ts', () => ({
  authenticateRequest: async () => {
    if (h.authThrow) throw h.authThrow;
    return { userId: h.userId, userRole: 'vendedor', userRoles: ['vendedor'], localServiceClient: {} };
  },
  requireRole: () => undefined,
}));

vi.mock('../_shared/rate-limiter.ts', () => {
  const aiLimiter = { maxRequests: 20, windowMs: 60_000, keyPrefix: 'ai' };
  return {
    rateLimiters: { ai: aiLimiter },
    applyRateLimit: async (req: Request, limiter: unknown, getIdentifier: (r: Request) => string) => {
      h.rateLimiterUsed = limiter;
      const identifier = getIdentifier(req);
      h.rateIds.push(identifier);
      const used = (h.rateCounts.get(identifier) ?? 0) + 1;
      h.rateCounts.set(identifier, used);
      if (used > 20) {
        return new Response(JSON.stringify({ error: 'Too Many Requests' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '60' },
        });
      }
      return null;
    },
  };
});

vi.mock('../_shared/ai-router/index.ts', () => ({
  callAiForFunction: async (opts: unknown) => {
    h.aiCalls.push(opts as CapturedAiCall);
    if (h.aiError) throw h.aiError;
    return { ...h.aiResult, usage: { input_tokens: 10, output_tokens: 20 }, raw: null };
  },
}));

vi.mock('../_shared/ai-usage.ts', () => ({
  QuotaExceededError: class QuotaExceededError extends Error {
    constructor() {
      super('AI quota exceeded');
      this.name = 'QuotaExceededError';
    }
  },
}));

// A edge registra o handler via `Deno.serve`; o runner Node não tem `Deno`.
const denoGlobal = globalThis as unknown as { Deno?: { serve: (fn: (req: Request) => Promise<Response>) => unknown } };
denoGlobal.Deno = {
  serve: (fn) => {
    h.served = fn;
    return {};
  },
};

const mod = await import('./index.ts');
const { rateLimiters } = await import('../_shared/rate-limiter.ts');
const { QuotaExceededError } = await import('../_shared/ai-usage.ts');

const ENTRY = h.served ?? mod.serveMockupAssistant;
const AUTH_HEADER: Record<string, string> = { Authorization: 'Bearer test.jwt.token' };

function post(body: unknown, headers: Record<string, string> = AUTH_HEADER): Request {
  return new Request('https://edge.test/functions/v1/mockup-assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function captureConsole() {
  const spies = (['log', 'warn', 'error', 'info'] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => undefined),
  );
  return {
    restore: () => spies.forEach((spy) => spy.mockRestore()),
    text: () =>
      spies
        .flatMap((spy) => spy.mock.calls)
        .flat()
        .map((part) => (typeof part === 'string' ? part : JSON.stringify(part)))
        .join('\n'),
  };
}

beforeEach(() => {
  h.authThrow = null;
  h.rateCounts.clear();
  h.rateIds.length = 0;
  h.rateLimiterUsed = null;
  h.aiCalls.length = 0;
  h.aiError = null;
  h.aiResult = { content: 'Posicione a logo a 8 cm da gola.', used_model_name: 'deepseek-flash' };
});

describe('mockup-assistant — contrato da edge', () => {
  it('sem JWT retorna 401 e não chama a IA', async () => {
    // Caminho de erro: safeErrorResponse chama console.error de proposito, e o
    // portao test:ci-core roda com STRICT_TEST_SIDE_EFFECTS=1, que reprova
    // console.error NAO interceptado pelo proprio teste
    // (tests/setup-strict-side-effects.ts). Interceptar aqui e o mecanismo
    // previsto, nao mascara: o log continua sendo emitido.
    const consoleSpy = captureConsole();
    try {
      h.authThrow = { status: 401, message: 'Token de autenticação ausente' };
      const res = await ENTRY(post({ message: 'Como posiciono a logo?' }, {}));
      expect(res.status).toBe(401);
      expect((await res.json()).error).toBe('Token de autenticação ausente');
      expect(h.aiCalls).toHaveLength(0);
      expect(h.rateIds).toHaveLength(0); // quem não autentica não consome nem polui o limite
    } finally {
      consoleSpy.restore();
    }
  });

  it('token inválido, expirado, revogado ou sem permissão não chega ao limiter nem à IA', async () => {
    // Caminho de erro: safeErrorResponse chama console.error de proposito, e o
    // portao test:ci-core roda com STRICT_TEST_SIDE_EFFECTS=1, que reprova
    // console.error NAO interceptado pelo proprio teste
    // (tests/setup-strict-side-effects.ts). Interceptar aqui e o mecanismo
    // previsto, nao mascara: o log continua sendo emitido.
    const consoleSpy = captureConsole();
    try {
      const negados = [
        { status: 401, message: 'Token inválido ou expirado' },
        { status: 401, message: 'Sessao foi revogada. Faca login novamente.' },
        { status: 403, message: "Acesso restrito ao papel 'vendedor'" },
      ];
      for (const negado of negados) {
        h.authThrow = negado;
        const res = await ENTRY(post({ message: 'oi' }, { Authorization: 'Bearer token.invalido.x' }));
        expect(res.status).toBe(negado.status);
        expect((await res.json()).error).toBe(negado.message);
      }
      expect(h.aiCalls).toHaveLength(0);
      expect(h.rateIds).toHaveLength(0);
    } finally {
      consoleSpy.restore();
    }
  });

  it('corpo inválido é rejeitado pelo Zod com 422', async () => {
    const invalidos = [{}, { message: '' }, { message: 'ok', history: [{ role: 'x', content: 'y' }] }];
    for (const body of invalidos) {
      const res = await ENTRY(post(body));
      expect(res.status).toBe(422);
      expect((await res.json()).code).toBe('validation_failed');
    }
    // JSON malformado → 400 (não 422) e igualmente sem chamada de IA.
    const bad = await ENTRY(post('{nao-e-json'));
    expect(bad.status).toBe(400);
    expect(h.aiCalls).toHaveLength(0);
  });

  it('a 21ª mensagem no minuto retorna 429 (limite de 20/min por usuário)', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 21; i += 1) {
      statuses.push((await ENTRY(post({ message: `pergunta ${i + 1}` }))).status);
    }
    expect(statuses.slice(0, 20).every((status) => status === 200)).toBe(true);
    expect(statuses[20]).toBe(429);

    // O limite é delegado ao limiter SSOT de IA, pelo id do usuário (o valor 20/min do
    // SSOT real é provado lendo o fonte em tests/edge-functions/integration/mockup-assistant.test.ts).
    expect(h.rateLimiterUsed).toBe(rateLimiters.ai);
    expect(h.rateIds.every((id) => id === h.userId)).toBe(true);

    const limited = await ENTRY(post({ message: 'pergunta 22' }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Access-Control-Allow-Origin')).toBeTruthy();
  });

  it('usa o roteador (rota flash), sem override de modelo e sem imagem', async () => {
    const res = await ENTRY(
      post({
        message: 'Qual o tamanho ideal da logo?',
        context: { productName: 'Camiseta', techniqueName: 'Serigrafia', dimensions: '20x20cm', hasLogo: true },
      }),
    );

    expect(res.status).toBe(200);
    expect(h.aiCalls).toHaveLength(1);
    const call = h.aiCalls[0];
    expect(call.functionName).toBe('mockup-assistant');
    expect(call.userId).toBe('user-1');
    // O modelo é decisão da ROTA (DeepSeek Flash), nunca fixada neste código.
    expect(call.request).not.toHaveProperty('model');
    expect(call.request.modalities).toEqual(['text']);

    const messages = call.request.messages as Array<{ role: string; content: string }>;
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain('Camiseta');
    expect(messages[messages.length - 1]).toEqual({ role: 'user', content: 'Qual o tamanho ideal da logo?' });
    expect((await res.json()).answer).toBe('Posicione a logo a 8 cm da gola.');
  });

  it('erro do provedor devolve mensagem genérica e log sem o texto do usuário', async () => {
    const segredo = 'CANETA-AZUL-DO-CLIENTE-XYZ';
    h.aiError = new Error(`upstream 500 ao processar o prompt: ${segredo}`);

    const consoleSpy = captureConsole();
    let res: Response;
    let logged = '';
    try {
      res = await ENTRY(post({ message: `Quero gravar ${segredo} na caneca` }));
      logged = consoleSpy.text();
    } finally {
      consoleSpy.restore();
    }

    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error).toBe(mod.PROVIDER_ERROR_MESSAGE);
    expect(JSON.stringify(body)).not.toContain('upstream 500');
    expect(logged).toContain('provider_error');
    expect(logged).not.toContain(segredo);
    expect(logged).not.toContain('Quero gravar');
  });

  it('cota mensal de IA esgotada devolve 429 claro (não "indisponível") e não loga o texto', async () => {
    h.aiError = new QuotaExceededError();
    const consoleSpy = captureConsole();
    let logged = '';
    let res: Response;
    try {
      res = await ENTRY(post({ message: 'TEXTO-SECRETO-COTA-123' }));
      logged = consoleSpy.text();
    } finally {
      consoleSpy.restore();
    }
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe(mod.QUOTA_ERROR_MESSAGE);
    expect(logged).toContain('quota_exceeded');
    expect(logged).not.toContain('TEXTO-SECRETO-COTA-123');
  });

  it('resposta vazia do provedor vira 502, nunca 200 com answer vazio', async () => {
    // Caminho de erro: safeErrorResponse chama console.error de proposito, e o
    // portao test:ci-core roda com STRICT_TEST_SIDE_EFFECTS=1, que reprova
    // console.error NAO interceptado pelo proprio teste
    // (tests/setup-strict-side-effects.ts). Interceptar aqui e o mecanismo
    // previsto, nao mascara: o log continua sendo emitido.
    const consoleSpy = captureConsole();
    try {
      for (const content of ['', '   \n']) {
        h.aiResult = { content, used_model_name: 'deepseek-v4-flash', finish_reason: 'length' };
        const res = await ENTRY(post({ message: 'Qual o tamanho ideal?' }));
        expect(res.status).toBe(502);
        const body = await res.json();
        expect(body.error).toBe(mod.PROVIDER_ERROR_MESSAGE);
        expect(body).not.toHaveProperty('answer');
      }
    } finally {
      consoleSpy.restore();
    }
  });

  it('resposta de modelo que não é Flash (ex.: Pro) é recusada com 502 e não chega ao usuário', async () => {
    // Caminho de erro: safeErrorResponse chama console.error de proposito, e o
    // portao test:ci-core roda com STRICT_TEST_SIDE_EFFECTS=1, que reprova
    // console.error NAO interceptado pelo proprio teste
    // (tests/setup-strict-side-effects.ts). Interceptar aqui e o mecanismo
    // previsto, nao mascara: o log continua sendo emitido.
    const consoleSpy = captureConsole();
    try {
      expect(mod.isFlashModel('deepseek-v4-flash')).toBe(true);
      expect(mod.isFlashModel('deepseek-flash')).toBe(true);
      // Upgrade de modelo DeepSeek continua valendo, sem mexer em codigo.
      expect(mod.isFlashModel('deepseek-v5-flash')).toBe(true);
      // Flash de OUTRO provedor NAO vale: a politica e DeepSeek Flash, e o catalogo
      // tem 6 modelos com "flash" no nome que /flash/i aceitaria por engano.
      for (const model of [
        'deepseek-v4-pro',
        'deepseek-chat',
        'claude-sonnet-4-6',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash-image',
        'google/gemini-2.5-flash',
        'google/gemini-2.5-flash-image-preview',
        'google/gemini-2.5-flash-lite',
        '',
        undefined,
      ]) {
        expect(mod.isFlashModel(model)).toBe(false);
        h.aiResult = { content: 'RESPOSTA-DO-MODELO-ERRADO', used_model_name: model };
        const res = await ENTRY(post({ message: 'oi' }));
        expect(res.status).toBe(502);
        expect(JSON.stringify(await res.json())).not.toContain('RESPOSTA-DO-MODELO-ERRADO');
      }
    } finally {
      consoleSpy.restore();
    }
  });

  it('a migration exige uma capability que o modelo REALMENTE tem', () => {
    // Defeito que quase foi para producao: required_capabilities com {"text": true}.
    // satisfiesCapabilities (_shared/ai-router/index.ts:157-158) reprova quando a
    // chave exigida nao existe no modelo, e o DeepSeek Flash e cadastrado sem
    // chave `text`. Com fallback vazio, isso daria 502 para sempre -- o oposto do
    // que a migration existe para consertar. Teste de TEXTO porque nao ha banco
    // aqui; e barato e pega a regressao na mesma hora.
    const migration = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/20261115230000_ai_function_routing_mockup_assistant.sql'),
      'utf-8',
    );
    const registro = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/20260615210001_deepseek_v4_register_models.sql'),
      'utf-8',
    );
    // capabilities declaradas no cadastro do deepseek-v4-flash
    const linhaFlash = registro.slice(registro.indexOf("'deepseek-v4-flash'"));
    const capsJson = /'(\{"chat".*?\})'::jsonb/.exec(linhaFlash);
    expect(capsJson, 'nao achei as capabilities do deepseek-v4-flash').not.toBeNull();
    const caps = JSON.parse(capsJson![1]) as Record<string, boolean>;

    // as capabilities que a migration exige
    const exigidas = /'(\{[^']*\})'::jsonb,\s*\n\s*'\{\}'::jsonb/.exec(migration);
    expect(exigidas, 'nao achei required_capabilities na migration').not.toBeNull();
    const required = JSON.parse(exigidas![1]) as Record<string, boolean>;

    expect(Object.keys(required).length).toBeGreaterThan(0);
    for (const [chave, precisa] of Object.entries(required)) {
      if (!precisa) continue;
      expect(caps[chave], `o modelo nao tem a capability exigida "${chave}"`).toBe(true);
    }
    // fallback vazio e proposital: e o que impede chamada paga a modelo nao permitido
    expect(migration).toMatch(/'\{\}'::uuid\[\]/);
  });

  it('sem X-Request-Id, o id devolvido na falha e o MESMO usado nos logs', async () => {
    // getOrCreateRequestId gera UUID novo a cada chamada sem header
    // (_shared/request-id.ts): chamando duas vezes, o cliente recebia um id que
    // nao localiza log nenhum, e a correlacao de suporte se perdia.
    const consoleSpy = captureConsole();
    let logado = '';
    try {
      h.aiError = new Error('provedor fora do ar');
      const res = await ENTRY(post({ message: 'oi' }));
      expect(res.status).toBe(502);
      logado = consoleSpy.text();
      const body = await res.json();
      const idDaResposta = body.request_id ?? res.headers.get('X-Request-Id');
      expect(typeof idDaResposta).toBe('string');
      expect(String(idDaResposta).length).toBeGreaterThan(7);
      // Nao basta "o id aparece no log": safeErrorResponse loga o PROPRIO id que
      // devolve, entao essa assercao passaria mesmo com o defeito. O que importa
      // e o id da linha do HANDLER (provider_error), que e o que correlaciona com
      // a decisao de roteamento. Com o defeito, esse e outro UUID.
<<<<<<< HEAD
      const doHandler = JSON.parse(logado.split("\n").find((l) => l.includes("\"event\":\"provider_error\"")) as string) as { request_id: string };
=======
      // O logger estruturado (_shared/structured-logger.ts) escreve JSON com
      // "request_id" antes de "event", na mesma linha.
      const doHandler = /"request_id":"([^"]+)"[^}]*"event":"mockup_assistant_provider_error"/.exec(logado);
>>>>>>> origin/main
      expect(doHandler, 'log provider_error do handler nao encontrado').not.toBeNull();
      expect(doHandler?.request_id).toBe(String(idDaResposta));
    } finally {
      consoleSpy.restore();
      h.aiError = null;
    }
  });

  it('no caminho de sucesso o log não contém o texto do usuário', async () => {
    const segredo = 'GRAVACAO-LASER-CONFIDENCIAL-ABC';
    const consoleSpy = captureConsole();
    let logged = '';
    try {
      const res = await ENTRY(post({ message: `Como fica ${segredo} na lateral?` }));
      logged = consoleSpy.text();
      expect(res.status).toBe(200);
    } finally {
      consoleSpy.restore();
    }

    expect(logged).toContain('mockup-assistant');
    expect(logged).not.toContain(segredo);
    expect(logged).not.toContain('Como fica');
  });

  it('o código da edge não fixa nenhum modelo Pro', () => {
    const src = readFileSync(resolve(process.cwd(), 'supabase/functions/mockup-assistant/index.ts'), 'utf8');
    expect(src).not.toMatch(/deepseek[\s_-]*pro/i);
    // Nenhum override de modelo hardcoded no request do roteador.
    expect(src).not.toMatch(/model:\s*['"]/);
  });

  it('está declarada no manifest SSOT de autorização como edge autenticada', () => {
    expect(EDGE_AUTHZ_MANIFEST['mockup-assistant']?.category).toBe('authenticated');
  });
});
