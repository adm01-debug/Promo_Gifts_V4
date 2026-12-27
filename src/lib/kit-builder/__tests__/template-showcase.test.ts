import { describe, expect, it, vi } from 'vitest';
import { buildTemplateContent, sortByTemplateOrder } from '../template-showcase';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));

const item = {
  id: 'i1',
  name: 'Caneca',
  sku: 'CAN',
  imageUrl: null,
  price: 10,
  width: 1,
  height: 1,
  depth: 1,
  volume: 1,
  quantity: 2,
};

describe('sortByTemplateOrder', () => {
  it('segue a ordem salva e deixa os sem posição ao final, como chegaram', () => {
    const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    expect(sortByTemplateOrder(rows, ['c', 'a']).map((r) => r.id)).toEqual(['c', 'a', 'b', 'd']);
    expect(sortByTemplateOrder(rows, [])).toEqual(rows);
  });
});

describe('buildTemplateContent', () => {
  it('copia o conteúdo sem rascunho, contato nem arte do cliente', () => {
    const content = buildTemplateContent({
      box_data: null,
      items_data: [item],
      personalization_data: {
        __draft: { quoteClient: { client_name: 'Cliente' } },
        box: { enabled: false },
        items: {
          i1: {
            enabled: true,
            techniqueName: 'Laser',
            artworkUrl: 'https://cdn.example.test/logo.png',
            generatedMockupUrl: 'https://cdn.example.test/mockup.png',
            artworkColors: ['#000000'],
            estimatedPrice: 2,
          },
        },
      },
    });

    expect(content?.total_price).toBe(24);
    const serialized = JSON.stringify(content);
    expect(serialized).not.toContain('Cliente');
    expect(serialized).not.toContain('cdn.example.test');
    expect(serialized).not.toContain('#000000');
    expect(serialized).toContain('Laser');
  });

  it('recusa kit ilegível', () => {
    expect(
      buildTemplateContent({ box_data: null, items_data: [{ id: 1 }], personalization_data: {} }),
    ).toBeNull();
  });
});
