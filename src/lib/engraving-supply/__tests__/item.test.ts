import { describe, expect, it } from 'vitest';
import {
  applySupplierEngraving,
  engravingPayload,
  switchToPromoEngraving,
  syncEngravingPatch,
  withItemEngraving,
  type EngravingItem,
} from '../item';
import type { ItemEngraving } from '../types';

const item = (patch: Partial<EngravingItem> = {}): EngravingItem => ({
  product_id: 'p1',
  quantity: 100,
  unit_price: 20,
  personalizations: [],
  ...patch,
});
const result = (patch: Partial<ItemEngraving> = {}): ItemEngraving => ({
  mode: 'inclusa',
  included_text: 'Laser',
  supplier_lead_days: 10,
  min_quantity: 50,
  sale_unit_extra: 1.5,
  rule_id: 'r1',
  origem: 'fornecedor',
  bloqueio: null,
  ...patch,
});
const applied = item({
  unit_price: 21.5,
  engraving_source: 'fornecedor',
  engraving_rule_id: 'r1',
  engraving_sale_unit_extra: 1.5,
});

describe('gravação do fornecedor no item', () => {
  it('item sem gravação própria recebe a do fornecedor uma vez só', () => {
    const patch = syncEngravingPatch(item(), result());
    expect(patch).toMatchObject({
      engraving_source: 'fornecedor',
      unit_price: 21.5,
      personalizations: [],
    });
    expect(syncEngravingPatch({ ...item(), ...patch }, result())).toBeNull();
  });

  it('gravação já configurada ou escolha por fora não mudam sozinhas', () => {
    const own = item({ personalizations: [{ technique_id: 't1' }] });
    expect(syncEngravingPatch(own, result())).toBeNull();
    expect(syncEngravingPatch(item({ engraving_source: 'promo' }), result())).toBeNull();
    expect(syncEngravingPatch(item(), result({ mode: 'custo' }))).toBeNull();
  });

  it('nova faixa troca só a diferença; bloqueio volta ao preço sem ela', () => {
    expect(syncEngravingPatch(applied, result({ sale_unit_extra: 1 }))).toMatchObject({
      unit_price: 21,
      engraving_sale_unit_extra: 1,
    });
    expect(syncEngravingPatch(applied, result({ bloqueio: 'quantidade_minima' }))).toMatchObject({
      unit_price: 20,
      engraving_source: null,
    });
  });

  it('gravar por fora tira a diferença e guarda o motivo, e dá para voltar', () => {
    const outside = switchToPromoEngraving(applied, 'outro', ' cliente pediu bordado ');
    expect(outside).toMatchObject({
      unit_price: 20,
      engraving_source: 'promo',
      engraving_reason_text: 'cliente pediu bordado',
      engraving_sale_unit_extra: 0,
    });
    expect(applySupplierEngraving({ ...applied, ...outside }, result()).unit_price).toBe(21.5);
    expect(switchToPromoEngraving(applied, 'prazo', 'x').engraving_reason_text).toBeNull();
  });

  it('item nunca avaliado não manda campo nenhum ao salvar', () => {
    expect(engravingPayload(item())).toEqual({});
    expect(engravingPayload(applied)).toMatchObject({
      engraving_source: 'fornecedor',
      engraving_rule_id: 'r1',
      engraving_reason: null,
    });
  });

  it('ao tirar a gravação da Promo, descarta o custo lido do banco, só no item escolhido', () => {
    const stored = {
      ...item({ personalizations: [{ technique_id: 't1' }] }),
      has_personalization: true,
      personalization_cost: 80,
    };
    const [changed, other] = withItemEngraving([stored, stored], 0, {
      unit_price: 21.5,
      personalizations: [],
    });
    expect(changed).toMatchObject({ unit_price: 21.5, personalizations: [] });
    expect(changed?.personalization_cost).toBeUndefined();
    expect(changed?.has_personalization).toBeUndefined();
    expect(other).toBe(stored);
  });
});
