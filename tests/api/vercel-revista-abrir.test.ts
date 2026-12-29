import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import handler, { parseUserAgent } from '../../api/revista-abrir';

interface MockResponse {
  headers: Record<string, string>;
  statusCode: number;
  body: unknown;
  setHeader(name: string, value: string): void;
  status(code: number): MockResponse;
  json(payload: unknown): void;
  end(): void;
}

function responseMock(): MockResponse {
  return {
    headers: {},
    statusCode: 0,
    body: undefined,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
    },
    end() {
      /* noop */
    },
  };
}

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const WINDOWS_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const canonicalEnv = {
  VITE_SUPABASE_URL: 'https://doufsxqlfjyuvxuezpln.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('POST /api/revista-abrir', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv, ...canonicalEnv };
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('recusa método diferente de POST', async () => {
    const res = responseMock();
    await handler({ method: 'GET', headers: {} }, res);
    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe('POST');
  });

  it('recusa código fora do formato sem chamar o banco', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    for (const code of ['', 'ABCDEFGHIJ', 'abc', '<script>xx', 'abcdefghijk']) {
      const res = responseMock();
      await handler({ method: 'POST', headers: {}, body: { code } }, res);
      expect(res.statusCode).toBe(404);
    }
    const res = responseMock();
    await handler(
      { method: 'POST', headers: {}, body: { code: 'abcdefghij', slug: 'Acme!' } },
      res,
    );
    expect(res.statusCode).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('responde 503 quando o banco configurado não é o canônico', async () => {
    process.env.VITE_SUPABASE_URL = 'https://pqpdolkaeqlyzpdpbizo.supabase.co';
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const res = responseMock();
    await handler({ method: 'POST', headers: {}, body: { code: 'abcdefghij' } }, res);
    expect(res.statusCode).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('repassa cidade, IP, aparelho e slug para a RPC e devolve o token', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        jsonResponse({
          status: 'ok',
          public_token: 'tok123',
          open_id: 'open-1',
          magazine_id: 'm1',
        }),
      );
    const res = responseMock();
    await handler(
      {
        method: 'POST',
        headers: {
          'user-agent': IPHONE_UA,
          'x-real-ip': '200.1.2.3',
          'x-forwarded-for': '10.0.0.1, 10.0.0.2',
          'x-vercel-ip-city': 'S%C3%A3o%20Paulo',
          'x-vercel-ip-country-region': 'SP',
          'x-vercel-ip-country': 'BR',
        },
        body: JSON.stringify({
          code: 'abcdefghij',
          slug: 'acai-cia-ltda',
          fp: 'fp-1',
          referrer: 'https://web.whatsapp.com/',
        }),
      },
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'ok', publicToken: 'tok123', openId: 'open-1' });
    expect(res.headers['cache-control']).toContain('no-store');

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe(
      'https://doufsxqlfjyuvxuezpln.supabase.co/rest/v1/rpc/magazine_recipient_open',
    );
    const sent = JSON.parse(String(init?.body));
    expect(sent).toMatchObject({
      p_code: 'abcdefghij',
      p_slug: 'acai-cia-ltda',
      p_device_fp: 'fp-1',
      p_ip: '200.1.2.3',
      p_device_type: 'celular',
      p_browser: 'Safari',
      p_os: 'iOS',
      p_city: 'São Paulo',
      p_region: 'SP',
      p_country: 'BR',
      p_referer_host: 'web.whatsapp.com',
    });
    expect(new Headers(init?.headers).get('apikey')).toBe('test-publishable-key');
  });

  it('usa o primeiro IP do x-forwarded-for quando não há x-real-ip', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ status: 'ok', public_token: 't', open_id: null }));
    const res = responseMock();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '187.10.20.30, 10.0.0.1' },
        body: { code: 'abcdefghij' },
      },
      res,
    );
    expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)).p_ip).toBe('187.10.20.30');
    expect(res.body).toEqual({ status: 'ok', publicToken: 't', openId: null });
  });

  it('link inexistente → 404 e revista despublicada → 410', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({ status: 'invalid' }));
    const r1 = responseMock();
    await handler({ method: 'POST', headers: {}, body: { code: 'abcdefghij' } }, r1);
    expect(r1.statusCode).toBe(404);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({ status: 'unavailable' }));
    const r2 = responseMock();
    await handler({ method: 'POST', headers: {}, body: { code: 'abcdefghij' } }, r2);
    expect(r2.statusCode).toBe(410);
  });

  it('erro do banco → 502 e falha de rede → 502 sem vazar detalhes', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({ message: 'x' }, 500));
    const r1 = responseMock();
    await handler({ method: 'POST', headers: {}, body: { code: 'abcdefghij' } }, r1);
    expect(r1.statusCode).toBe(502);

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('fetch failed'));
    const r2 = responseMock();
    await handler({ method: 'POST', headers: {}, body: { code: 'abcdefghij' } }, r2);
    expect(r2.statusCode).toBe(502);
    expect(r2.body).toEqual({ status: 'unreachable' });
  });
});

describe('parseUserAgent', () => {
  it('reconhece celular, tablet, computador e desconhecido', () => {
    expect(parseUserAgent(IPHONE_UA)).toEqual({
      deviceType: 'celular',
      browser: 'Safari',
      os: 'iOS',
    });
    expect(parseUserAgent(WINDOWS_CHROME_UA)).toEqual({
      deviceType: 'computador',
      browser: 'Chrome',
      os: 'Windows',
    });
    expect(
      parseUserAgent(
        'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      ).deviceType,
    ).toBe('tablet');
    expect(
      parseUserAgent(
        'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36',
      ),
    ).toEqual({ deviceType: 'celular', browser: 'Samsung Internet', os: 'Android' });
    expect(parseUserAgent(null)).toEqual({ deviceType: 'desconhecido', browser: null, os: null });
  });
});
