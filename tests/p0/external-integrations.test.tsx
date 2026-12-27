/**
 * P0 — Integrações externas: quando o serviço de terceiro falha, o usuário
 * recebe um erro legível e a tela continua utilizável.
 *
 * Os HANDLERS REAIS das edge functions são importados (cada `index.ts` roda com
 * um `Deno.serve` capturado). Ficam simulados apenas o que é Deno-only ou
 * externo: autenticação, credenciais, bot-protection e o `fetch` do upstream.
 * O `fetchWithBreaker`, o circuit breaker, o ssrf-guard e a validação de corpo
 * (zod) rodam de verdade.
 *
 * Handlers cobertos:
 *   - external-db-bridge  (410 Gone: integração legada descomissionada)
 *   - cnpj-lookup         (teto de 10s, 404, 429, circuito aberto)
 *   - elevenlabs-tts      (429, 402 de créditos, circuito aberto)
 *
 * Componentes cobertos (o selo de preço e o fallback do vídeo):
 *   - PriceFreshnessBadge (idade do preço visível quando o cache está velho)
 *   - GalleryVideoPlayer  (mídia que falha troca para o embed, não para "indisponível")
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

type EdgeHandler = (req: Request) => Promise<Response>;

const shared = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  resolveCredential: vi.fn(),
  botProtection: vi.fn(),
  env: {} as Record<string, string | undefined>,
}));

vi.mock('../../supabase/functions/_shared/auth.ts', () => ({
  authenticateRequest: shared.authenticateRequest,
  authErrorResponse: (_err: unknown, cors: Record<string, string>) =>
    new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { ...cors, 'Content-Type': 'application/json' },
    }),
}));
vi.mock('../../supabase/functions/_shared/credentials.ts', () => ({
  resolveCredential: shared.resolveCredential,
}));
vi.mock('../../supabase/functions/_shared/bot-protection.ts', () => ({
  runBotProtection: shared.botProtection,
}));

const handlers: Record<'bridge' | 'cnpj' | 'tts', EdgeHandler> = {} as never;
const EDGE = '../../supabase/functions';
let getBreaker!: (name: string) => { recordSuccess(): void; recordFailure(): void };
const upstream = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const originalDeno = (globalThis as Record<string, unknown>).Deno;

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function postCnpj(body: unknown): Request {
  return new Request('https://edge.local/functions/v1/cnpj-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt' },
    body: JSON.stringify(body),
  });
}

beforeAll(async () => {
  const serve = vi.fn<(h: EdgeHandler) => void>();
  (globalThis as Record<string, unknown>).Deno = {
    serve,
    env: { get: (k: string) => shared.env[k] },
  };
  await import(`${EDGE}/external-db-bridge/index.ts`);
  await import(`${EDGE}/cnpj-lookup/index.ts`);
  await import(`${EDGE}/elevenlabs-tts/index.ts`);
  expect(serve).toHaveBeenCalledTimes(3);
  handlers.bridge = serve.mock.calls[0][0];
  handlers.cnpj = serve.mock.calls[1][0];
  handlers.tts = serve.mock.calls[2][0];

  const fetchMod = await import(`${EDGE}/_shared/external-fetch.ts`);
  // Hosts .invalid não resolvem; o ssrf-guard real recebe um IP público fixo.
  fetchMod.__setSsrfResolverForTests(() => Promise.resolve(['93.184.216.34']));
  const breakerMod = await import(`${EDGE}/_shared/circuit-breaker.ts`);
  getBreaker = breakerMod.getBreaker;
});

afterAll(() => {
  (globalThis as Record<string, unknown>).Deno = originalDeno;
});

beforeEach(() => {
  shared.env = {};
  shared.authenticateRequest.mockReset().mockResolvedValue({ userId: 'u-1' });
  shared.resolveCredential.mockReset().mockImplementation(async (name: string) => ({
    value: `${name.toLowerCase()}-p0`,
    source: 'env',
  }));
  shared.botProtection.mockReset().mockResolvedValue({ allowed: true });
  upstream.mockReset();
  vi.stubGlobal('fetch', upstream);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  // Circuitos deixados abertos por um caso não podem contaminar o próximo.
  for (const svc of ['cnpja', 'elevenlabs']) getBreaker(svc).recordSuccess();
});

// ═══ 1. Integração legada descomissionada degrada de forma explícita ═══
describe('external-db-bridge', () => {
  it('responde 410 com motivo legível em vez de 5xx ou timeout', async () => {
    const res = await handlers.bridge(
      new Request('https://edge.local/functions/v1/external-db-bridge', { method: 'POST' }),
    );

    expect(res.status).toBe(410);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe('endpoint_decommissioned');
    expect(body.message).toMatch(/REST nativo/i);
    // Nenhuma credencial ou detalhe interno pode vazar na resposta.
    expect(JSON.stringify(body)).not.toMatch(/service.role|pooler|password/i);
    expect(upstream).not.toHaveBeenCalled();
  });
});

// ═══ 2-5. cnpj-lookup: consulta interativa nunca segura o formulário ═══
describe('cnpj-lookup', () => {
  it('upstream pendurado aborta em 10s e devolve 504 sem repetir a tentativa', async () => {
    vi.useFakeTimers();

    // O upstream só responde quando o sinal passado pelo handler abortar:
    // é o equivalente ao CNPJA pendurado.
    upstream.mockImplementation(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (!signal) return; // sem sinal o teste estouraria o timeout do vitest
          signal.addEventListener('abort', () =>
            reject(Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' })),
          );
        }),
    );

    const pending = handlers.cnpj(postCnpj({ cnpj: '11222333000181' }));

    // Antes dos 10s nada respondeu: o formulário continua com o spinner do caller.
    await vi.advanceTimersByTimeAsync(9_000);
    expect(upstream).toHaveBeenCalledTimes(1);

    // Ao cruzar o teto, o abort fecha o handler com erro legível.
    await vi.advanceTimersByTimeAsync(1_500);
    const res = await pending;

    expect(res.status).toBe(504);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/10s/);
    // Abort do chamador não é falha do upstream: uma única tentativa, sem retry.
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it('CNPJ inexistente devolve 404 com mensagem própria (não 502 genérico)', async () => {
    upstream.mockResolvedValue(json(404, { message: 'Tax ID not found' }));

    const res = await handlers.cnpj(postCnpj({ cnpj: '11222333000181' }));

    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string; api_status: number };
    expect(body.error).toMatch(/não encontrado/i);
    expect(body.api_status).toBe(404);
  });

  it('limite de consultas do provedor devolve 429 e o motivo do bloqueio', async () => {
    upstream.mockResolvedValue(json(429, { message: 'Too many requests' }));

    const res = await handlers.cnpj(postCnpj({ cnpj: '11222333000181' }));

    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/Limite de consultas/i);
  });

  it('circuito aberto devolve 503 com retry_after em vez de chamar o upstream', async () => {
    const breaker = getBreaker('cnpja');
    // Abre o circuito com as falhas reais que o breaker conta.
    for (let i = 0; i < 20; i++) breaker.recordFailure();

    const res = await handlers.cnpj(postCnpj({ cnpj: '11222333000181' }));

    expect(res.status).toBe(503);
    const body = (await res.json()) as { retry_after_seconds: number; service: string };
    expect(body.service).toBe('cnpja');
    expect(body.retry_after_seconds).toBeGreaterThan(0);
    expect(upstream).not.toHaveBeenCalled();
    breaker.recordSuccess();
  });
});

// ═══ 6-7. elevenlabs-tts: chat não quebra por falta de crédito/limite ═══
describe('elevenlabs-tts', () => {
  function postTts(): Request {
    return new Request('https://edge.local/functions/v1/elevenlabs-tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt' },
      body: JSON.stringify({ text: 'Olá, este é um teste.' }),
    });
  }

  it('429 do provedor é repassado como 429 com aviso curto', async () => {
    upstream.mockResolvedValue(json(429, { detail: 'rate limited' }));

    const res = await handlers.tts(postTts());

    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/rate limit/i);
  });

  it('402 (créditos esgotados) devolve 402 identificado, não 500 genérico', async () => {
    upstream.mockResolvedValue(json(402, { detail: { status: 'quota_exceeded' } }));

    const res = await handlers.tts(postTts());

    expect(res.status).toBe(402);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe('voice_quota_exhausted');
    expect(body.error).toMatch(/Cr[eé]ditos/i);
    // 500 faria o front tratar como erro interno e repetir a chamada.
    expect(res.status).not.toBe(500);
  });

  it('circuito aberto devolve 503 e o chat segue sem áudio', async () => {
    const breaker = getBreaker('elevenlabs');
    for (let i = 0; i < 20; i++) breaker.recordFailure();

    const res = await handlers.tts(postTts());

    expect(res.status).toBe(503);
    const body = (await res.json()) as { service: string };
    expect(body.service).toBe('elevenlabs');
    expect(upstream).not.toHaveBeenCalled();
    breaker.recordSuccess();
  });
});

// ═══ 8. Selo de preço mostra a idade real do cache ═══
describe('PriceFreshnessBadge', () => {
  it('preço defasado exibe o status e a idade, não um selo verde', async () => {
    const { PriceFreshnessBadge } = await import(
      '@/components/products/PriceFreshnessBadge'
    );
    const priceUpdatedAt = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

    const { container } = render(
      <PriceFreshnessBadge priceUpdatedAt={priceUpdatedAt} thresholdDays={30} variant="inline" />,
    );

    const text = container.textContent ?? '';
    expect(text).toMatch(/defasado/i);
    expect(text).toMatch(/60 dias/);
    expect(text).not.toMatch(/^Atualizado$/);
  });

  it('sem data informada o selo não inventa frescor', async () => {
    const { PriceFreshnessBadge } = await import(
      '@/components/products/PriceFreshnessBadge'
    );

    const { container } = render(
      <PriceFreshnessBadge priceUpdatedAt={null} thresholdDays={30} variant="inline" />,
    );

    const text = container.textContent ?? '';
    expect(text).toMatch(/não informada|nao informada/i);
    expect(text).not.toMatch(/Atualizado h/i);
  });
});

// ═══ 9. Vídeo que falha troca para o embed, não para "indisponível" ═══
describe('GalleryVideoPlayer', () => {
  const videoBase = {
    id: 'v-1',
    url_stream: null,
    url_hls: null,
    url_thumbnail: null,
    display_order: 0,
    is_primary: true,
    title: 'Vídeo de teste',
  };

  it('erro irrecuperável do player avisa o pai (o gatilho do fallback)', async () => {
    const { usePromoFlixPlayer } = await import(
      '@/components/products/gallery/usePromoFlixPlayer'
    );
    const onUnrecoverableError = vi.fn();

    // Harness mínimo: monta o <video> do hook real para poder emitir o evento
    // que o navegador emite quando o stream do Cloudflare não carrega.
    function Harness() {
      const { videoRef } = usePromoFlixPlayer({
        src: 'https://cdn-p0.invalid/video.mp4',
        isHls: false,
        autoPlay: false,
        onUnrecoverableError,
        productName: 'Caneca teste',
        title: 'Vídeo de teste',
      });
      return <video ref={videoRef} />;
    }

    const { container } = render(<Harness />);
    const video = container.querySelector('video');
    expect(video).not.toBeNull();

    Object.defineProperty(video as HTMLVideoElement, 'error', {
      value: { code: 4 },
      configurable: true,
    });
    Object.defineProperty(video as HTMLVideoElement, 'currentSrc', {
      value: 'https://cdn-p0.invalid/video.mp4',
      configurable: true,
    });
    video!.dispatchEvent(new Event('error'));

    expect(onUnrecoverableError).toHaveBeenCalledTimes(1);
  });

  it('sem stream reproduzível cai para o embed do YouTube, nunca para "indisponível"', async () => {
    const { GalleryVideoPlayer } = await import(
      '@/components/products/gallery/GalleryVideoPlayer'
    );

    const { container } = render(
      <GalleryVideoPlayer
        open
        onOpenChange={() => undefined}
        productName="Caneca teste"
        productVideos={[
          {
            ...videoBase,
            url_original: null,
            source_youtube_id: 'dQw4w9WgXcQ',
            video_type: 'youtube',
          },
        ]}
      />,
    );
    void container;

    const iframe = await screen.findByTitle(/Vídeo de teste/);
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe.getAttribute('src')).toContain('youtube.com/embed/dQw4w9WgXcQ');
    expect(screen.queryByText('Vídeo indisponível')).toBeNull();
  });
});
