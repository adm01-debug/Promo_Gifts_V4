import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ProposalTemplateData } from '@/components/pdf/ProposalHtmlTemplate';
import { embedProposalMockups, signProposalMockup } from '@/lib/quotes/proposalMockups';

const createSignedUrl = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: () => ({ createSignedUrl }) } },
}));

function data(mockupPaths?: string[]): ProposalTemplateData {
  return {
    quoteNumber: '1/26',
    date: '27/12/2026',
    validUntil: '15 dias',
    client: { name: 'Empresa' },
    seller: { name: 'Vendedor' },
    items: [{ name: 'Caneca', quantity: 10, unitPrice: 5, mockupPaths }],
    subtotal: 50,
    total: 50,
  };
}

// O `Response` do jsdom/node descarta o `type` do Blob e serializa o corpo como
// texto, então a resposta é montada já com o blob que o código consome.
const png = () => {
  const blob = new Blob(['x'], { type: 'image/png' });
  return Object.assign(Promise.resolve({ ok: true, status: 200, blob: async () => blob }), {});
};

describe('mockups do item na proposta', () => {
  beforeEach(() => {
    createSignedUrl.mockReset();
    createSignedUrl.mockImplementation((path: string) =>
      Promise.resolve({ data: { signedUrl: `https://cdn.test/${path}?token=t` }, error: null }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('proposta sem anexo volta igual, sem assinar nada', async () => {
    const original = data();
    await expect(embedProposalMockups(original)).resolves.toEqual({ data: original, failed: 0 });
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('assina o caminho na hora e embute a imagem', async () => {
    const fetchMock = vi.fn().mockImplementation(() => png());
    vi.stubGlobal('fetch', fetchMock);

    const result = await embedProposalMockups(data(['u1/mockups/a.png']));

    expect(createSignedUrl).toHaveBeenCalledWith('u1/mockups/a.png', 600);
    expect(result.failed).toBe(0);
    expect(result.data.items[0]?.mockupImages?.[0]).toMatch(/^data:image\/png;base64,/);
  });

  it('anexo que não abre fica de fora e é contado', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation((url: string) =>
          url.includes('sumiu')
            ? Promise.resolve({ ok: false, status: 404, blob: async () => new Blob([]) })
            : png(),
        ),
    );

    const result = await embedProposalMockups(data(['u1/ok.png', 'u1/sumiu.png']));

    expect(result.failed).toBe(1);
    expect(result.data.items[0]?.mockupImages).toHaveLength(1);
  });

  it('não usa endereço de fora do bucket', async () => {
    await expect(signProposalMockup('https://outro.test/a.png')).resolves.toBeNull();
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
