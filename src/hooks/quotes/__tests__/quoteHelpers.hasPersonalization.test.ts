import { describe, expect, it } from 'vitest';
import { buildItemsInsertPayload } from '../quoteHelpers';

const item = {
  product_id: 'p1',
  product_name: 'Caneca',
  color_name: 'Azul',
  quantity: 1,
  unit_price: 10,
};

describe('marca de item personalizado', () => {
  it('segue a lista de gravações, mesmo de custo zero', () => {
    const [comGravacao] = buildItemsInsertPayload(
      [
        {
          ...item,
          has_personalization: false,
          personalizations: [{ technique_id: 't', total_cost: 0 }],
        },
      ],
      'q',
    );
    const [semGravacao] = buildItemsInsertPayload(
      [{ ...item, has_personalization: true, personalizations: [] }],
      'q',
    );

    expect(comGravacao?.has_personalization).toBe(true);
    expect(semGravacao?.has_personalization).toBe(false);
  });
});
