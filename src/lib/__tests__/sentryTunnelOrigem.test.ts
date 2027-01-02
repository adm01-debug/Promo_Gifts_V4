import { describe, expect, it } from 'vitest';
import { resolverTunnelSentry } from '@/lib/sentryTunnel';

// Cobre o helper do túnel (E159): envio direto do host de ingest morre em CORS.

describe('resolverTunnelSentry', () => {
  it('em produÃ§Ã£o usa a prÃ³pria origem', () => {
    expect(resolverTunnelSentry({ PROD: true })).toBe('/api/monitoring');
  });

  it('em dev sem variÃ¡vel nÃ£o liga tÃºnel', () => {
    expect(resolverTunnelSentry({})).toBeUndefined();
    expect(resolverTunnelSentry({ VITE_SENTRY_TUNNEL_URL: '   ' })).toBeUndefined();
  });

  it('em dev com URL de preview da Vercel aponta para o tÃºnel', () => {
    expect(resolverTunnelSentry({ VITE_SENTRY_TUNNEL_URL: 'https://promo-gifts-v4-git-abc.vercel.app' }))
      .toBe('https://promo-gifts-v4-git-abc.vercel.app/api/monitoring');
    expect(resolverTunnelSentry({ VITE_SENTRY_TUNNEL_URL: 'https://promo-gifts-v4-git-abc.vercel.app/' }))
      .toBe('https://promo-gifts-v4-git-abc.vercel.app/api/monitoring');
  });

  it('recusa URL que nÃ£o Ã© de preview da Vercel', () => {
    expect(resolverTunnelSentry({ VITE_SENTRY_TUNNEL_URL: 'http://127.0.0.1:18080' })).toBeUndefined();
    expect(resolverTunnelSentry({ VITE_SENTRY_TUNNEL_URL: 'https://www.promogifts.com.br' })).toBeUndefined();
    expect(resolverTunnelSentry({ VITE_SENTRY_TUNNEL_URL: 'https://vercel.app.evil.com' })).toBeUndefined();
  });
});