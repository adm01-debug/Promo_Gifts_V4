import { describe, expect, it } from 'vitest';
import { montarOrigemSentryVercel, type OrigemSentryEnv } from '@/lib/sentryOrigemTeste';

function env(overrides: OrigemSentryEnv = {}): OrigemSentryEnv {
  return overrides;
}

describe('montarOrigemSentryVercel', () => {
  it('devolve a origem quando a URL do ambiente é de preview da Vercel', () => {
    expect(montarOrigemSentryVercel(env({ VITE_SENTRY_VERCEL_URL: 'https://promo-gifts-v4-teste.vercel.app' })))
      .toBe('https://promo-gifts-v4-teste.vercel.app');
  });

  it('aceita VITE_VERCEL_URL sem esquema e completa com https', () => {
    expect(montarOrigemSentryVercel(env({ VITE_VERCEL_URL: 'promo-gifts-v4-teste.vercel.app' })))
      .toBe('https://promo-gifts-v4-teste.vercel.app');
  });

  it('remove a barra final e preserva o prefixo de projeto de preview', () => {
    expect(montarOrigemSentryVercel(env({ VITE_SENTRY_VERCEL_URL: 'https://time-nome-proj-abc.vercel.app/' })))
      .toBe('https://time-nome-proj-abc.vercel.app');
  });

  it('prefere VITE_VERCEL_URL vazio ignorando espaços', () => {
    expect(
      montarOrigemSentryVercel(env({ VITE_VERCEL_URL: '   ', VITE_SENTRY_TESTE_URL: 'https://teste-gifts.vercel.app' })),
    ).toBe('https://teste-gifts.vercel.app');
  });

  it('devolve null sem variável, para não mandar referer inventado', () => {
    expect(montarOrigemSentryVercel(env())).toBeNull();
  });

  it('recusa domínio que não é preview da Vercel', () => {
    expect(montarOrigemSentryVercel(env({ VITE_SENTRY_VERCEL_URL: 'https://promogifts.com.br' }))).toBeNull();
    expect(montarOrigemSentryVercel(env({ VITE_SENTRY_VERCEL_URL: 'http://127.0.0.1:18080' }))).toBeNull();
    expect(montarOrigemSentryVercel(env({ VITE_SENTRY_VERCEL_URL: 'javascript:alert(1)' }))).toBeNull();
  });

  it('recusa valor que parece ser vercel.app mas não é subdomínio dele', () => {
    expect(montarOrigemSentryVercel(env({ VITE_SENTRY_VERCEL_URL: 'https://vercel.app.evil.com' }))).toBeNull();
  });
});