import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ClientLogoButtons, prefersMonoLogo } from '../ClientLogoButtons';

const selectCrmById = vi.hoisted(() => vi.fn());
vi.mock('@/lib/crm-db', () => ({ selectCrmById }));

const CLIENT = { id: 'c1', name: 'ACME', logo_url: 'https://crm.test/principal.png' };

function renderButtons(preferMono: boolean) {
  const onUse = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<ClientLogoButtons client={CLIENT} preferMono={preferMono} onUse={onUse} />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  return onUse;
}

describe('logo colorida ou mono do cliente', () => {
  beforeEach(() => {
    selectCrmById.mockReset();
  });

  it('no laser a mono do CRM vem primeiro e a colorida continua disponível', async () => {
    selectCrmById.mockResolvedValue({ logo_mono_url: 'https://crm.test/mono.png' });
    const onUse = renderButtons(true);

    fireEvent.click(await screen.findByRole('button', { name: 'Usar logo do cliente (mono)' }));
    expect(onUse).toHaveBeenCalledWith({ ...CLIENT, logo_url: 'https://crm.test/mono.png' });

    fireEvent.click(screen.getByRole('button', { name: 'Usar a versão colorida' }));
    expect(onUse).toHaveBeenLastCalledWith(CLIENT);
  });

  it('se o CRM não responder as variantes, segue a logo principal', () => {
    selectCrmById.mockRejectedValue(new Error('coluna ausente'));
    const onUse = renderButtons(true);

    fireEvent.click(screen.getByRole('button', { name: 'Usar logo do cliente' }));
    expect(onUse).toHaveBeenCalledWith(CLIENT);
  });

  it('reconhece laser e técnica de uma cor', () => {
    expect(prefersMonoLogo({ name: 'Gravação a Laser' })).toBe(true);
    expect(prefersMonoLogo({ name: 'Tampografia', maxColors: 1 })).toBe(true);
    expect(prefersMonoLogo({ name: 'DTF', maxColors: 8 })).toBe(false);
    expect(prefersMonoLogo(null)).toBe(false);
  });
});
