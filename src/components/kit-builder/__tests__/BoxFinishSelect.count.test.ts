import { describe, it, expect, vi } from 'vitest';
import type { KitBox } from '@/lib/kit-builder';
import { countByFinish } from '../BoxFinishSelect';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

const box = (name: string, finish: string | undefined, material: string) =>
  ({ id: name, name, sku: name, finish, material, price: 10 }) as KitBox;

const catalog = [
  box('a', 'Fosco', 'Papel'),
  box('b', 'Fosco', 'Couro'),
  box('c', 'Brilho', 'Papel'),
  box('d', undefined, 'Papel'),
];

describe('countByFinish', () => {
  it('conta por acabamento ignorando o próprio filtro de acabamento', () => {
    expect(Object.fromEntries(countByFinish(catalog, { finish: 'Brilho' }))).toEqual({
      Fosco: 2,
      Brilho: 1,
    });
  });

  it('respeita o material marcado', () => {
    expect(Object.fromEntries(countByFinish(catalog, { material: ['Couro'] }))).toEqual({
      Fosco: 1,
    });
  });
});
