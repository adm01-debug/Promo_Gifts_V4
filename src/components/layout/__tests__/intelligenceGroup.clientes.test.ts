import { describe, expect, it } from 'vitest';
import { intelligenceGroup } from '../sidebar/intelligenceGroup';

describe('menu lateral: Clientes', () => {
  it('leva a /clientes e é o alvo do tour', () => {
    const item = intelligenceGroup.items.find((i) => i.href === '/clientes');
    expect(item?.label).toBe('Clientes');
    expect(item?.tourId).toBe('clients');
    expect(item?.adminOnly).toBeUndefined();
  });
});
