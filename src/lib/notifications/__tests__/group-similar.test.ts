import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { groupSimilar } from '../group-similar';

const aviso = (id: string, minuto: number, title = 'Orçamento visto') => ({
  id,
  type: 'info',
  category: 'system',
  title,
  action_url: '/orcamentos',
  created_at: new Date(Date.UTC(2026, 11, 27, 12, minuto)).toISOString(),
});

const ids = (list: ReturnType<typeof aviso>[]) =>
  groupSimilar(list).map((g) => g.items.map((i) => i.id));

describe('groupSimilar', () => {
  it('junta avisos iguais dentro de 5 minutos do mais recente', () => {
    expect(ids([aviso('c', 10), aviso('b', 7), aviso('a', 5)])).toEqual([['c', 'b', 'a']]);
  });

  it('abre outro grupo depois da janela', () => {
    expect(ids([aviso('c', 10), aviso('b', 8), aviso('a', 4)])).toEqual([['c', 'b'], ['a']]);
  });

  it('não mistura avisos diferentes, mesmo intercalados', () => {
    const outro = aviso('x', 9, 'Senha trocada');

    expect(ids([aviso('b', 10), outro, aviso('a', 8)])).toEqual([['b', 'a'], ['x']]);
  });

  it('o sino é o alvo do passo "notifications" do tour', () => {
    expect(readFileSync('src/components/notifications/NotificationDrawer.tsx', 'utf8')).toContain(
      'data-tour="notifications"',
    );
  });
});
