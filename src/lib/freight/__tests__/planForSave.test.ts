import { describe, expect, it } from 'vitest';
import { storedFreightPlanFor } from '../planForSave';
import { computeItemsHash, planFreight } from '../planFreight';
import { CAIXAS_PADRAO, SETTINGS_PADRAO } from './fixtures/boxes';
import { LINHA_CADERNETA } from './fixtures/items';

const PLANO = planFreight(
  [{ row: LINHA_CADERNETA, quantity: 10 }],
  CAIXAS_PADRAO,
  {
    mixMode: 'misturar',
    computedAt: '2026-03-15T12:00:00.000Z',
    itemsHash: computeItemsHash([{ productId: LINHA_CADERNETA.id, quantity: 10 }]),
  },
  SETTINGS_PADRAO,
);

const item = (quantity: number) => ({ product_id: LINHA_CADERNETA.id, quantity });

describe('plano de volumes a gravar', () => {
  it('grava quando os itens são os do cálculo, somando linhas do mesmo produto', () => {
    expect(storedFreightPlanFor(PLANO, [item(4), item(6)])).toMatchObject({ version: 1 });
  });

  it('não grava plano de outra quantidade, de itens removidos ou sem plano', () => {
    expect(storedFreightPlanFor(PLANO, [item(20)])).toBeNull();
    expect(storedFreightPlanFor(PLANO, [])).toBeNull();
    expect(storedFreightPlanFor(null, [item(10)])).toBeNull();
  });
});
