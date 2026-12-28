/** Kit reaberto: a arte guardada é reassinada quando o endereço anterior já venceu. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KitArtworkImage } from '@/components/kit-builder/KitArtworkImage';

const assinar = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: () => ({ createSignedUrl: assinar }) } },
}));

const HORA_MS = 3_600_000;

describe('KitArtworkImage — reabertura', () => {
  afterEach(() => vi.useRealTimers());

  it('reassina depois do vencimento, e não antes', async () => {
    let n = 0;
    assinar.mockImplementation(async () => ({
      data: { signedUrl: `https://cdn.test/arte?token=${++n}` },
      error: null,
    }));
    const cliente = new QueryClient();
    const abrir = () =>
      render(
        <QueryClientProvider client={cliente}>
          <KitArtworkImage
            value="https://x.supabase.co/storage/v1/object/public/personalization-images/u1/logo.png"
            alt="arte"
          />
        </QueryClientProvider>,
      );
    const fonte = () => screen.getByRole('img', { name: 'arte' }).getAttribute('src');
    const inicio = Date.now();
    vi.useFakeTimers({ toFake: ['Date'] });

    let tela = abrir();
    await waitFor(() => expect(fonte()).toBe('https://cdn.test/arte?token=1'));
    expect(assinar).toHaveBeenLastCalledWith('u1/logo.png', 3600);

    tela.unmount();
    vi.setSystemTime(inicio + HORA_MS / 2);
    tela = abrir();
    expect(fonte()).toBe('https://cdn.test/arte?token=1');
    expect(assinar).toHaveBeenCalledTimes(1);

    tela.unmount();
    vi.setSystemTime(inicio + HORA_MS);
    abrir();
    await waitFor(() => expect(fonte()).toBe('https://cdn.test/arte?token=2'));
  });
});
