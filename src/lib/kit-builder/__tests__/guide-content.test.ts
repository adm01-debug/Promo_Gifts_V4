import { describe, expect, it } from 'vitest';
import { getKitMakerGuideChapter } from '../guide-content';

describe('guia do Kit Maker', () => {
  it('explica os dois percursos com exemplo', () => {
    const chapter = getKitMakerGuideChapter('paths');

    expect(chapter?.content).toMatch(/começar pelos itens/i);
    expect(chapter?.content).toMatch(/começar pela caixa/i);
    expect(chapter?.content).toMatch(/Exemplo/);
  });

  it('separa o que é estimativa do que é conferido', () => {
    const chapter = getKitMakerGuideChapter('estimate');

    expect(chapter?.content).toMatch(/estimativas/);
    expect(chapter?.content).toMatch(/conferidos de novo/);
  });
});
