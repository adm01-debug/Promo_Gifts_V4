import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearExternalProvidersCache, fetchExternalProviders } from '../provider-status';

function mockFetchOnce(impl: () => Promise<Response> | Response) {
  const spy = vi.fn(impl as unknown as typeof fetch);
  vi.stubGlobal('fetch', spy);
  return spy;
}

describe('fetchExternalProviders (E049)', () => {
  beforeEach(() => {
    clearExternalProvidersCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearExternalProvidersCache();
  });

  it('provedor desligado → google false', async () => {
    mockFetchOnce(
      () => new Response(JSON.stringify({ external: { google: false } }), { status: 200 }),
    );
    await expect(fetchExternalProviders()).resolves.toEqual({ google: false });
  });

  it('provedor ligado → google true', async () => {
    mockFetchOnce(
      () => new Response(JSON.stringify({ external: { google: true } }), { status: 200 }),
    );
    await expect(fetchExternalProviders()).resolves.toEqual({ google: true });
  });

  it('falha de leitura (rede) → google false, nunca promete provedor', async () => {
    mockFetchOnce(() => Promise.reject(new Error('network')));
    await expect(fetchExternalProviders()).resolves.toEqual({ google: false });
  });

  it('resposta HTTP de erro → google false', async () => {
    mockFetchOnce(() => new Response('', { status: 500 }));
    await expect(fetchExternalProviders()).resolves.toEqual({ google: false });
  });

  it('corpo sem external → google false', async () => {
    mockFetchOnce(() => new Response(JSON.stringify({}), { status: 200 }));
    await expect(fetchExternalProviders()).resolves.toEqual({ google: false });
  });

  it('segunda leitura usa o cache da sessão (uma requisição só)', async () => {
    const spy = mockFetchOnce(
      () => new Response(JSON.stringify({ external: { google: true } }), { status: 200 }),
    );
    await fetchExternalProviders();
    await fetchExternalProviders();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
