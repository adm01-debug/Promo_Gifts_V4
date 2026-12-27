/** Telas com rota e sem item de menu: só se chegava digitando o endereço. */
import { describe, expect, it } from 'vitest';
import { adminGroup } from '../sidebar/adminGroup';
import { intelligenceGroup } from '../sidebar/intelligenceGroup';

describe('sidebar — Meu Painel e Consumo de IA', () => {
  it('Meu Painel aparece para todos', () => {
    const item = intelligenceGroup.items.find((i) => i.href === '/dashboard');
    expect(item?.label).toBe('Meu Painel');
    expect(item?.adminOnly).toBeUndefined();
    expect(item?.devOnly).toBeUndefined();
  });

  it('Consumo de IA segue a permissão da rota (só dev)', () => {
    const item = adminGroup.items.find((i) => i.href === '/admin/consumo-ia');
    expect(item?.label).toBe('Consumo de IA');
    expect(item?.devOnly).toBe(true);
  });
});
