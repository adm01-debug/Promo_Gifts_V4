import { describe, expect, it } from 'vitest';
import {
  applySupplierEngraving,
  engravingPayload,
  engravingSignature,
  normalizePersonalizations,
  personalizationEngravingPayload,
  supplierFitProblems,
  switchToPromoEngraving,
  syncEngravingPatch,
  withItemEngraving,
  type EngravingItem,
} from '../item';
import type { EngravingTerms, ItemEngraving } from '../types';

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
  technique_groups: ['LASER'],
  supplier_lead_days: 10,
  min_quantity: 50,
  max_engravings: 1,
  max_colors: null,
  max_width_cm: 5,
  max_height_cm: null,
  sale_unit_extra: 1.5,
  rule_id: 'r1',
  origem: 'fornecedor',
  bloqueio: null,
  ...patch,
});
const applied = (patch: Partial<EngravingItem> = {}): EngravingItem => ({
  ...item(),
  ...applySupplierEngraving(item(), result(), null),
  personalizations: [],
  ...patch,
});
const engraving = (patch = {}) => ({
  technique_id: 't1',
  width_cm: 4,
  total_cost: 80,
  unit_cost: 0.8,
  setup_cost: 0,
  ...patch,
});
const groups = new Map([
  ['t1', 'LASER'],
  ['t2', 'BORDADO'],
]);

describe('gravação do fornecedor no item', () => {
  it('item sem gravação própria recebe preço, texto e condições uma vez só', () => {
    const patch = syncEngravingPatch(item(), result(), null);
    expect(patch).toMatchObject({
      engraving_source: 'fornecedor',
      unit_price: 21.5,
      engraving_included_text: 'Laser',
      engraving_terms: { technique_groups: ['LASER'], max_engravings: 1, max_width_cm: 5 },
    });
    expect(syncEngravingPatch({ ...item(), ...patch }, result(), null)).toBeNull();
  });

  it('gravação já configurada ou escolha por fora não mudam sozinhas', () => {
    const own = item({ personalizations: [engraving()] });
    expect(syncEngravingPatch(own, result(), 'LASER')).toBeNull();
    expect(syncEngravingPatch(item({ engraving_source: 'promo' }), result(), null)).toBeNull();
    expect(syncEngravingPatch(item(), result({ mode: 'custo' }), null)).toBeNull();
  });

  it('nova faixa troca só a diferença; bloqueio volta ao preço sem ela', () => {
    expect(syncEngravingPatch(applied(), result({ sale_unit_extra: 1 }), null)).toMatchObject({
      unit_price: 21,
      engraving_sale_unit_extra: 1,
    });
    expect(
      syncEngravingPatch(applied(), result({ bloqueio: 'quantidade_minima' }), null),
    ).toMatchObject({ unit_price: 20, engraving_source: null, engraving_terms: null });
  });

  it('gravar por fora tira a diferença e guarda o motivo, e dá para voltar', () => {
    const outside = switchToPromoEngraving(applied(), 'outro', ' cliente pediu bordado ');
    expect(outside).toMatchObject({
      unit_price: 20,
      engraving_source: 'promo',
      engraving_reason_text: 'cliente pediu bordado',
      engraving_terms: null,
    });
    const back = applySupplierEngraving({ ...applied(), ...outside }, result(), null);
    expect(back.unit_price).toBe(21.5);
    expect(switchToPromoEngraving(applied(), 'prazo', 'x').engraving_reason_text).toBeNull();
  });

  it('a primeira que cabe é do fornecedor, sem custo; a segunda é nossa', () => {
    const current = applied({ personalizations: [engraving(), engraving()] });
    const next = normalizePersonalizations(current, groups);
    expect(next?.[0]).toMatchObject({ supplier_engraved: true, total_cost: 0, unit_cost: 0 });
    expect(next?.[1]).toMatchObject({ supplier_engraved: false, total_cost: 80 });
    expect(
      normalizePersonalizations({ ...current, personalizations: next ?? [] }, groups),
    ).toBeNull();
  });

  it('técnica que o fornecedor não faz fica nossa; sem saber a técnica, espera', () => {
    const current = applied({ personalizations: [engraving({ technique_id: 't2' })] });
    expect(normalizePersonalizations(current, groups)?.[0]).toMatchObject({
      supplier_engraved: false,
      total_cost: 80,
    });
    expect(normalizePersonalizations(current, new Map())).toBeNull();
  });

  it('tamanho em branco não vira cobrança: fica do fornecedor, com o aviso', () => {
    const current = applied({ personalizations: [engraving({ width_cm: undefined })] });
    expect(normalizePersonalizations(current, groups)?.[0]?.supplier_engraved).toBe(true);
  });

  it('fora do fornecedor, nenhuma gravação fica marcada como dele', () => {
    const current = item({
      engraving_source: 'promo',
      personalizations: [engraving({ supplier_engraved: true, total_cost: 0 })],
    });
    expect(normalizePersonalizations(current, groups)?.[0]?.supplier_engraved).toBe(false);
  });

  it('diz por que a escolha vai pedir aprovação, e tamanho em branco conta', () => {
    const terms: EngravingTerms = {
      technique_groups: ['LASER'],
      max_engravings: 1,
      max_colors: 1,
      max_width_cm: 5,
      max_height_cm: null,
      supplier_lead_days: null,
    };
    expect(supplierFitProblems(terms, engraving({ colors_count: 1 }), 'LASER')).toEqual([]);
    expect(
      supplierFitProblems(terms, engraving({ colors_count: 2, width_cm: undefined }), 'BORDADO'),
    ).toEqual([
      'o fornecedor não faz esta técnica',
      'tem mais de 1 cor(es)',
      'falta informar a largura (máximo 5 cm)',
    ]);
  });

  it('salva só origem, técnica e motivo; o resto é do servidor', () => {
    expect(engravingPayload(item())).toEqual({});
    expect(engravingPayload(applied())).toEqual({
      engraving_source: 'fornecedor',
      engraving_technique_group: null,
      engraving_reason: null,
      engraving_reason_text: null,
    });
    expect(personalizationEngravingPayload({})).toEqual({});
    expect(personalizationEngravingPayload({ supplier_engraved: false })).toEqual({
      supplier_engraved: false,
    });
  });

  it('gravação a mais não reabre a conta de um item já decidido', () => {
    const current = applied();
    expect(engravingSignature({ ...current, personalizations: [engraving()] })).toBe(
      engravingSignature(current),
    );
    expect(engravingSignature({ ...current, quantity: 200 })).not.toBe(engravingSignature(current));
  });

  it('mudar as gravações descarta o custo lido do banco, só no item escolhido', () => {
    const stored = {
      ...item({ personalizations: [engraving()] }),
      has_personalization: true,
      personalization_cost: 80,
    };
    const [changed, other] = withItemEngraving([stored, stored], 0, { personalizations: [] });
    expect(changed).toMatchObject({ personalizations: [] });
    expect(changed?.personalization_cost).toBeUndefined();
    expect(changed?.has_personalization).toBeUndefined();
    expect(other).toBe(stored);
  });
});
