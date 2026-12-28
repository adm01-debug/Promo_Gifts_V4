import { describe, expect, it } from 'vitest';
import { generateSuggestions } from '../upsell-engine';

const complementar = (categoria: string) =>
  generateSuggestions([], [], 0, categoria).find((s) => s.type === 'complementary');

describe('upsell com o nome de categoria do cadastro', () => {
  it.each([
    ['Canetas | Metal | Esferográfica', 'Cadernos'],
    ['Mochila Notebook', 'Squeezes'],
    ['Squeeze | Garrafas', 'Toalhas'],
  ])('%s sugere %s sem afirmar histórico de compra', (categoria, alvo) => {
    const sugestao = complementar(categoria);
    expect(sugestao?.targetSearch).toBe(alvo);
    expect(sugestao?.description).toMatch(/^Sugestão:/);
  });

  it('categoria sem par conhecido não sugere nada', () => {
    expect(complementar('Pen Drive')).toBeUndefined();
  });
});
