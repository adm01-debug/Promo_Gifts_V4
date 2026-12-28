import { describe, expect, it } from 'vitest';
import { isQuoteTemplateItem, validateTemplateItems } from '../quoteTemplateItemGuard';

const itemOk = { productName: 'Caneca', quantity: 10, unitPrice: 12.5 };

describe('isQuoteTemplateItem', () => {
  it('aceita item minimo', () => {
    expect(isQuoteTemplateItem(itemOk)).toBe(true);
  });

  it('recusa sem quantity ou com unitPrice string', () => {
    expect(isQuoteTemplateItem({ ...itemOk, quantity: undefined })).toBe(false);
    expect(isQuoteTemplateItem({ ...itemOk, unitPrice: '12.5' })).toBe(false);
  });

  it('recusa campo opcional com tipo errado', () => {
    expect(isQuoteTemplateItem({ ...itemOk, colorHex: 123 })).toBe(false);
  });

  it('valida personalizacoes quando presentes', () => {
    expect(
      isQuoteTemplateItem({
        ...itemOk,
        personalizations: [{ techniqueId: 't1', techniqueName: 'Laser', unitCost: 2 }],
      }),
    ).toBe(true);
    expect(isQuoteTemplateItem({ ...itemOk, personalizations: [{ techniqueId: 't1' }] })).toBe(
      false,
    );
  });
});

describe('validateTemplateItems', () => {
  it('lista invalida e recusada inteira', () => {
    const out = validateTemplateItems({ nope: true });
    expect(out.items_data).toBeNull();
    expect(out.items_error).toContain('precisam de revis');
  });

  it('diz QUAL item reprovou, por posicao', () => {
    const out = validateTemplateItems([itemOk, { productName: 'X' }]);
    expect(out.items_data).toBeNull();
    expect(out.items_error).toContain('item 2');
  });

  it('lista valida passa e preserva os itens', () => {
    const out = validateTemplateItems([itemOk, itemOk]);
    expect(out.items_error).toBeNull();
    expect(out.items_data).toHaveLength(2);
  });
});

describe('item como o banco devolve (campos vazios em null)', () => {
  it('aceita sem imagem, sem cor e com gravação sem número de cores', () => {
    const doBanco = {
      productId: 'p1',
      productSku: null,
      productName: 'Caneta',
      productImageUrl: null,
      quantity: 10,
      unitPrice: 2.5,
      colorName: null,
      colorHex: null,
      personalizations: [
        {
          techniqueId: 't1',
          techniqueName: 'Laser',
          colorsCount: null,
          positionsCount: null,
          unitCost: 1,
          setupCost: null,
        },
      ],
    };
    expect(validateTemplateItems([doBanco]).items_error).toBeNull();
  });
});
