import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SiteWatchCard } from '../SiteWatchCard';
import { useSiteWatch } from '@/hooks/admin/useSiteWatch';

vi.mock('@/hooks/admin/useSiteWatch', () => ({ useSiteWatch: vi.fn() }));

function mount(data: unknown, isError = false) {
  vi.mocked(useSiteWatch).mockReturnValue({
    data,
    isError,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useSiteWatch>);
  render(<SiteWatchCard />);
}

describe('SiteWatchCard', () => {
  it('sem banco ou função mostra que ainda não está disponível', () => {
    mount({ available: false });

    expect(screen.getByText('Ainda não disponível.')).toBeInTheDocument();
  });

  it('mostra a queda e diz que o e-mail não saiu', () => {
    mount({
      available: true,
      destination: 'destino@example.com',
      emailConfigured: false,
      states: [
        {
          target: 'site',
          status: 'down',
          failing_since: '2026-12-27T12:00:00Z',
          last_check_at: '2026-12-27T12:05:00Z',
          last_detail: 'HTTP 500',
        },
      ],
      events: [
        {
          id: 'e1',
          target: 'site',
          kind: 'queda',
          detail: 'HTTP 500',
          delivery: { email: 'sem_chave' },
          created_at: '2026-12-27T12:05:00Z',
        },
      ],
    });

    expect(screen.getByText('Fora')).toBeInTheDocument();
    expect(screen.getByText(/falta a chave da Resend/)).toBeInTheDocument();
    expect(screen.getByText(/o e-mail não saiu \(sem chave da Resend\)/)).toBeInTheDocument();
  });

  it('erro de leitura oferece tentar de novo', () => {
    mount(undefined, true);

    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});
