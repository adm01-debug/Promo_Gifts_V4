/** public/sw.js — eventos `push` e `notificationclick` dos avisos Web Push. */
import { describe, expect, it, vi } from 'vitest';
import { createSwHarness } from './sw-harness';

describe('sw.js — push', () => {
  it('mostra o título recebido e guarda a rota para o clique', async () => {
    const h = createSwHarness();
    await h.triggerPush({ title: 'Novidade em um orçamento', url: '/orcamentos/1', tag: 'aviso' });

    expect(h.notifications).toEqual([
      {
        title: 'Novidade em um orçamento',
        options: expect.objectContaining({ tag: 'aviso', data: { url: '/orcamentos/1' } }),
      },
    ]);
  });
});

describe('sw.js — notificationclick', () => {
  it('sem aba aberta, abre a rota do aviso', async () => {
    const h = createSwHarness();
    await h.triggerNotificationClick({ url: '/orcamentos/1' });

    expect(h.openedWindows).toEqual(['/orcamentos/1']);
  });

  it('com aba aberta, foca e navega nela', async () => {
    const h = createSwHarness();
    const navigate = vi.fn(() => Promise.resolve(null));
    const client = { postMessage: vi.fn(), focus: vi.fn(), navigate };
    client.focus.mockResolvedValue(client);
    h.setMockClients([client]);

    await h.triggerNotificationClick({ url: '/pedidos' });

    expect(navigate).toHaveBeenCalledWith('/pedidos');
    expect(h.openedWindows).toEqual([]);
  });

  it('endereço de fora cai na página inicial do sistema', async () => {
    const h = createSwHarness();
    await h.triggerNotificationClick({ url: 'https://evil.example/x' });

    expect(h.openedWindows).toEqual(['/']);
  });
});
