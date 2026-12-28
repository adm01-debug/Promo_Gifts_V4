import { describe, expect, it } from 'vitest';
import { defaultFormValues, productFormSchema } from '../ProductFormSchema';

describe('cadastro manual de produto', () => {
  it('nasce sem estoque', () => {
    expect(defaultFormValues.stock_quantity).toBe(0);
    expect(productFormSchema.shape.stock_quantity.parse(undefined)).toBe(0);
  });
});
