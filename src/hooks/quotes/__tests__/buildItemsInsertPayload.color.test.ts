/**
 * Garante que `buildItemsInsertPayload` exige `color_name` em todo item,
 * espelhando a constraint `quote_items_color_required` no Supabase.
 * Falha cedo no front-end e nunca envia POST sem cor para o backend.
 */
import { describe, it, expect } from 'vitest';
import { buildItemsInsertPayload } from '../quoteHelpers';
import type { QuoteItem } from '../quoteTypes';

const baseItem = (overrides: Partial<QuoteItem> = {}): QuoteItem =>
  ({
    id: 'tmp-1',
    product_id: 'p-1',
    product_name: 'Caneca Teste',
    product_sku: 'SKU-1',
    product_image_url: null,
    quantity: 2,
    unit_price: 10,
    color_name: 'Azul',
    color_hex: '#0000ff',
    personalizations: [],
    ...overrides,
  }) as unknown as QuoteItem;

describe('buildItemsInsertPayload — cor obrigatória', () => {
  it('inclui color_name no payload quando informado', () => {
    const [row] = buildItemsInsertPayload([baseItem()], 'quote-1');
    expect(row.color_name).toBe('Azul');
    expect(row.quote_id).toBe('quote-1');
  });

  it('lança erro quando color_name é null', () => {
    expect(() =>
      buildItemsInsertPayload([baseItem({ color_name: null as unknown as string })], 'q'),
    ).toThrow(/selecione uma cor/i);
  });

  it('lança erro quando color_name é string vazia', () => {
    expect(() => buildItemsInsertPayload([baseItem({ color_name: '' })], 'q')).toThrow(
      /selecione uma cor/i,
    );
  });

  it('lança erro quando color_name é só espaços em branco', () => {
    expect(() => buildItemsInsertPayload([baseItem({ color_name: '   ' })], 'q')).toThrow(
      /selecione uma cor/i,
    );
  });

  it('lista o nome do produto sem cor no erro', () => {
    expect(() =>
      buildItemsInsertPayload(
        [baseItem({ product_name: 'Squeeze Premium', color_name: '' })],
        'q',
      ),
    ).toThrow(/Squeeze Premium/);
  });

  describe('E575 - sublimação só em peça branca', () => {
    const comTecnica = (techniqueId: string, techniqueName: string) =>
      baseItem({
        personalizations: [
          {
            location_code: 'FRENTE',
            location_name: 'Frente',
            technique_id: techniqueId,
            technique_name: techniqueName,
            colors_count: 1,
            positions_count: 1,
            width_cm: 10,
            height_cm: 10,
            personalized_quantity: 2,
            setup_cost: 0,
            unit_cost: 1,
            total_cost: 2,
          },
        ] as unknown as QuoteItem['personalizations'],
      });

    it('lança erro com a mensagem fixa: item azul com sublimação', () => {
      expect(() =>
        buildItemsInsertPayload(
          [comTecnica('t-1', 'Sublimação')],
          'q',
        ),
      ).toThrow('Sublimação só pode ser vendida em peça branca. Escolha a variante branca ou outra gravação.');
    });

    it('lista o produto irregular no erro', () => {
      expect(() =>
        buildItemsInsertPayload(
          [baseItem({ product_name: 'Garrafa Inox 500ml', color_name: 'Preto', personalizations: comTecnica('t-1', 'Sublimação Full Color').personalizations })],
          'q',
        ),
      ).toThrow(/Garrafa Inox 500ml/);
    });

    it('recusa também quando a técnica é identificada pelo código', () => {
      expect(() =>
        buildItemsInsertPayload(
          [baseItem({ color_name: 'Cinza', personalizations: [{ location_code: 'X', technique_id: 't-9', technique_name: 'SUBL-01' }] as unknown as QuoteItem['personalizations'] })],
          'q',
        ),
      ).toThrow(/Sublimação só pode ser vendida em peça branca/);
    });

    it('aceita sublimação em peça branca', () => {
      const [row] = buildItemsInsertPayload(
        [baseItem({ color_name: 'Branco', personalizations: comTecnica('t-1', 'Sublimação').personalizations })],
        'q',
      );
      expect(row.color_name).toBe('Branco');
    });

    it('aceita outra técnica em peça colorida', () => {
      const [row] = buildItemsInsertPayload(
        [baseItem({ color_name: 'Azul', personalizations: comTecnica('t-2', 'Laser').personalizations })],
        'q',
      );
      expect(row.color_name).toBe('Azul');
    });

    it('recusa peça sem cor informada com sublimação (não vira exceção de cor)', () => {
      expect(() =>
        buildItemsInsertPayload(
          [baseItem({ color_name: '   ', personalizations: comTecnica('t-1', 'Sublimação').personalizations })],
          'q',
        ),
      ).toThrow(/peça branca/);
    });
  });
});
