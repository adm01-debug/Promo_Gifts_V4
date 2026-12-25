import { describe, expect, it } from 'vitest';
import {
  EMPTY_RULE_FORM,
  describeCondition,
  isEngineRuleType,
  toRulePayload,
  validateAutoTagRule,
  type AutoTagRuleForm,
} from '../autoTagRuleModel';

const SLUGS = new Set(['premium', 'bpa-free']);

function form(over: Partial<AutoTagRuleForm>): AutoTagRuleForm {
  return {
    ...EMPTY_RULE_FORM,
    rule_name: 'Regra',
    tag_slug: 'premium',
    condition_value: 'inox',
    ...over,
  };
}

describe('validateAutoTagRule', () => {
  it('aceita regra de texto completa', () => {
    expect(validateAutoTagRule(form({}), SLUGS)).toEqual({});
  });

  it('exige nome, valor e tag existente', () => {
    const errors = validateAutoTagRule(
      form({ rule_name: ' ', condition_value: '', tag_slug: 'nao-existe' }),
      SLUGS,
    );
    expect(errors.rule_name).toBeDefined();
    expect(errors.condition_value).toBeDefined();
    expect(errors.tag_slug).toBeDefined();
  });

  it('barra valor não numérico em preço e estoque (o motor quebraria no cast)', () => {
    expect(
      validateAutoTagRule(
        form({ rule_type: 'price', condition_operator: 'less_than', condition_value: 'abc' }),
        SLUGS,
      ).condition_value,
    ).toBeDefined();
    expect(
      validateAutoTagRule(
        form({ rule_type: 'stock', condition_operator: 'equals', condition_value: '1,5' }),
        SLUGS,
      ).condition_value,
    ).toBeDefined();
  });

  it('em faixa de preço exige máximo >= mínimo', () => {
    const base = { rule_type: 'price', condition_operator: 'between' } as const;
    expect(
      validateAutoTagRule(form({ ...base, condition_value: '10', condition_value_max: '5' }), SLUGS)
        .condition_value_max,
    ).toBeDefined();
    expect(
      validateAutoTagRule(
        form({ ...base, condition_value: '10', condition_value_max: '20' }),
        SLUGS,
      ),
    ).toEqual({});
  });

  it('recusa operador que o motor não avalia para o tipo', () => {
    expect(
      validateAutoTagRule(form({ rule_type: 'keyword', condition_operator: 'equals' }), SLUGS)
        .condition_operator,
    ).toBeDefined();
  });

  it('recusa prioridade negativa ou fracionada', () => {
    expect(validateAutoTagRule(form({ priority: '-1' }), SLUGS).priority).toBeDefined();
    expect(validateAutoTagRule(form({ priority: '1.5' }), SLUGS).priority).toBeDefined();
  });
});

describe('toRulePayload', () => {
  it('normaliza número com vírgula e grava o campo informativo do tipo', () => {
    const payload = toRulePayload(
      form({
        rule_type: 'price',
        condition_operator: 'between',
        condition_value: '10,5',
        condition_value_max: '20',
      }),
    );
    expect(payload).toMatchObject({
      condition_field: 'base_price',
      condition_value: '10.5',
      condition_value_max: '20',
    });
  });

  it('zera o máximo fora de "between"', () => {
    const payload = toRulePayload(form({ condition_value_max: '99' }));
    expect(payload.condition_value_max).toBeNull();
    expect(payload.condition_value).toBe('inox');
  });
});

describe('helpers', () => {
  it('reconhece só os tipos que o motor avalia', () => {
    expect(isEngineRuleType('price')).toBe(true);
    expect(isEngineRuleType('name_match')).toBe(false);
  });

  it('descreve a condição', () => {
    expect(
      describeCondition({
        id: '1',
        rule_name: 'x',
        rule_type: 'price',
        condition_field: 'base_price',
        condition_operator: 'between',
        condition_value: '10',
        condition_value_max: '20',
        tag_slug: 'premium',
        priority: 1,
        is_active: true,
      }),
    ).toBe('entre 10 e 20');
  });
});
