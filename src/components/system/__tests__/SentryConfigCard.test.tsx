/**
 * getSentryConfigStatus / SentryConfigCard: o monitoramento de erros desligado
 * precisa ser vis?vel em /admin/status, n?o silencioso.
 */
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSentryConfigStatus } from '@/lib/sentry';
import { SentryConfigCard } from '@/components/system/SentryConfigCard';

const DSN = 'https://66323199858e42958e4dfcde3cd77b7e@erros.atomicabr.com.br/4';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getSentryConfigStatus', () => {
  it('reporta missing quando VITE_SENTRY_DSN não existe', () => {
    vi.stubEnv('VITE_SENTRY_DSN', '');
    expect(getSentryConfigStatus()).toEqual({ configured: false, reason: 'missing' });
  });

  it('reporta invalid quando a chave do DSN tem hífens (UUID do GlitchTip)', () => {
    vi.stubEnv(
      'VITE_SENTRY_DSN',
      'https://66323199-858e-4295-8e4d-fcde3cd77b7e@erros.atomicabr.com.br/4',
    );
    expect(getSentryConfigStatus()).toEqual({ configured: false, reason: 'invalid' });
  });

  it('reporta configurado para DSN válido', () => {
    vi.stubEnv('VITE_SENTRY_DSN', DSN);
    expect(getSentryConfigStatus()).toEqual({ configured: true, reason: null });
  });
});

describe('SentryConfigCard', () => {
  it('mostra Desligado com o motivo quando falta o DSN', () => {
    vi.stubEnv('VITE_SENTRY_DSN', '');
    render(<SentryConfigCard />);
    expect(screen.getByText('Desligado')).toBeInTheDocument();
    expect(screen.getByText(/VITE_SENTRY_DSN não está no ambiente/)).toBeInTheDocument();
  });

  it('mostra Ativo sem alerta quando o DSN é válido', () => {
    vi.stubEnv('VITE_SENTRY_DSN', DSN);
    render(<SentryConfigCard />);
    expect(screen.getByText('Ativo')).toBeInTheDocument();
    expect(screen.queryByText(/não está no ambiente/)).not.toBeInTheDocument();
  });
});
