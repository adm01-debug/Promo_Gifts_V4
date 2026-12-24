import { describe, it, expect } from 'vitest';
import { pickAreaPhoto, type PrintPositionPhoto } from '../usePrintPositionPhotos';

const foto = (filename: string): PrintPositionPhoto => ({
  filename,
  url: `https://x/${filename}`,
});

// so existe foto do local 2; o local 1 tem arquivo mas nenhuma foto correspondente
const fotos = [foto('92717_1_2_1.png'), foto('92717_1_2_2.png')];

describe('PROBE regressao 5728', () => {
  it('primeiro arquivo sem foto -> deve cair no segundo', () => {
    const r = pickAreaPhoto(['92717_1_1_1.png', '92717_1_2_1.png'], fotos, '112');
    expect(r?.url).toBe(fotos[0].url);
  });
});
