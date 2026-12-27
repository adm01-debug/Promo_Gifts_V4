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

const png = () => new Response(new Blob(['x'], { type: 'image/png' }), { status: 200 });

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
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(png()));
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
          Promise.resolve(url.includes('sumiu') ? new Response('', { status: 404 }) : png()),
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
