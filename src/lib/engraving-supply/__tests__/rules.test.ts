import { describe, expect, it } from 'vitest';
import {
  competingRules,
  findConflictingRule,
  parseRuleForm,
  rulePriority,
  ruleStatusLabel,
  ruleToForm,
} from '../rules';
import type { SupplyRule } from '../types';

const rule = (patch: Partial<SupplyRule> = {}): SupplyRule => ({
  id: 'r1',
  supplier_id: 's1',
  product_id: null,
  product_group_id: null,
  technique_group: null,
  mode: 'inclusa',
  included_text: 'Laser em 1 lado',
  price_source: 'fornecedor',
  price_percent: null,
  min_quantity: null,
  max_engravings: 1,
  supplier_lead_days: null,
  max_colors: null,
  max_width_cm: null,
  max_height_cm: null,
  valid_from: '2026-12-01',
  valid_until: null,
  is_active: true,
  note: null,
  ...patch,
});

describe('precedência e conflito', () => {
  it('segue a ordem produto, grupo, fornecedor, técnica primeiro', () => {
    const order = [
      rule({ product_id: 'p', technique_group: 'LASER' }),
      rule({ product_id: 'p' }),
      rule({ product_group_id: 'g', technique_group: 'LASER' }),
      rule({ product_group_id: 'g' }),
      rule({ technique_group: 'LASER' }),
      rule(),
    ];
    expect(order.map(rulePriority)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('acusa só a regra ativa do mesmo alvo com período que se cruza', () => {
    const rules = [rule({ valid_until: '2027-01-31' })];
    expect(findConflictingRule(rule({ valid_from: '2027-01-31' }), rules, null)?.id).toBe('r1');
    expect(findConflictingRule(rule({ valid_from: '2027-02-01' }), rules, null)).toBeNull();
    expect(findConflictingRule(rule({ technique_group: 'LASER' }), rules, null)).toBeNull();
    expect(findConflictingRule(rule(), rules, 'r1')).toBeNull();
    expect(findConflictingRule(rule({ is_active: false }), rules, null)).toBeNull();
  });

  it('diz de quem a regra ganha e para quem perde', () => {
    const rules = [
      rule({ id: 'geral' }),
      rule({ id: 'produto', product_id: 'p1' }),
      rule({ id: 'outro-fornecedor', supplier_id: 's2' }),
      rule({ id: 'vencida', product_id: 'p1', valid_until: '2026-01-01' }),
    ];
    const group = rule({ product_group_id: 'g1' });
    const result = competingRules(group, rules, null, '2026-12-27');
    expect(result.beats.map((r) => r.id)).toEqual(['geral']);
    expect(result.losesTo.map((r) => r.id)).toEqual(['produto']);
  });

  it('rotula a situação', () => {
    expect(ruleStatusLabel(rule(), '2026-12-27')).toBe('Valendo');
    expect(ruleStatusLabel(rule({ valid_from: '2027-01-01' }), '2026-12-27')).toBe('Agendada');
    expect(ruleStatusLabel(rule({ valid_until: '2026-12-26' }), '2026-12-27')).toBe('Vencida');
    expect(ruleStatusLabel(rule({ is_active: false }), '2026-12-27')).toBe('Desligada');
  });
});

describe('formulário', () => {
  it('ida e volta não altera a regra', () => {
    const original = rule({
      min_quantity: 50,
      max_engravings: 2,
      supplier_lead_days: 0,
      max_width_cm: 4.5,
      technique_group: 'LASER',
    });
    const parsed = parseRuleForm(ruleToForm(original, ''), true);
    const { id: _id, ...input } = original;
    expect(parsed).toEqual({ input });
  });

  it('recusa campos inválidos', () => {
    const base = ruleToForm(rule(), '');
    expect(parseRuleForm({ ...base, includedText: ' ' }, true)).toMatchObject({
      input: { included_text: null },
    });
    expect(parseRuleForm({ ...base, validFrom: '' }, true)).toHaveProperty('error');
    expect(parseRuleForm({ ...base, maxEngravings: '11' }, true)).toHaveProperty('error');
    expect(
      parseRuleForm({ ...base, priceSource: 'percentual', pricePercent: '101' }, true),
    ).toHaveProperty('error');
    expect(parseRuleForm({ ...base, scope: 'produto' }, true)).toHaveProperty('error');
    expect(parseRuleForm({ ...base, priceSource: 'percentual' }, true)).toHaveProperty('error');
    expect(parseRuleForm({ ...base, minQuantity: '1,5' }, true)).toHaveProperty('error');
    expect(
      parseRuleForm({ ...base, validFrom: '2027-02-01', validUntil: '2027-01-01' }, true),
    ).toHaveProperty('error');
  });

  it('regra de custo não leva texto nem percentual', () => {
    const percentual = rule({ price_source: 'percentual', price_percent: 10 });
    const parsed = parseRuleForm({ ...ruleToForm(percentual, ''), mode: 'custo' }, true);
    expect(parsed).toMatchObject({
      input: { included_text: null, price_source: 'fornecedor', price_percent: null },
    });
  });
});
