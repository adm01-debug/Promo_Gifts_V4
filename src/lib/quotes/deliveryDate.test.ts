import { describe, expect, it } from 'vitest';
import { parseStoredDeliveryDate } from './deliveryDate';

describe('parseStoredDeliveryDate', () => {
  it('lê a data gravada', () => {
    const date = parseStoredDeliveryDate('date:2027-01-15');
    expect(date?.getFullYear()).toBe(2027);
    expect(date?.getMonth()).toBe(0);
    expect(date?.getDate()).toBe(15);
  });

  it.each(['date:', 'date:amanhã', 'date:2027-13-40', '15 dias úteis', ''])(
    'devolve undefined para %j, em vez de Invalid Date',
    (stored) => {
      expect(parseStoredDeliveryDate(stored)).toBeUndefined();
    },
  );
});
