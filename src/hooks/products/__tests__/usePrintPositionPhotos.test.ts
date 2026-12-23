import { describe, it, expect } from 'vitest';
import { pickAreaPhoto, type PrintPositionPhoto } from '../usePrintPositionPhotos';

const foto = (filename: string): PrintPositionPhoto => ({
  filename,
  url: `https://imagedelivery.net/x/spot-pa-${filename.replace('.png', '')}/public`,
});

const fotos = [
  foto('92717_103_1_1_1.png'),
  foto('92717_112_1_1_1.png'),
  foto('92717_112_1_2_1.png'),
  foto('92717_160_1_1_1.png'),
  foto('927170_103_1_1_1.png'),
];

describe('pickAreaPhoto', () => {
  it('usa a foto da cor escolhida (código de cor do fornecedor no nome do arquivo)', () => {
    expect(pickAreaPhoto(['92717_1_1_1.png'], fotos, '112')).toEqual({
      url: fotos[1].url,
      corExata: true,
    });
    expect(pickAreaPhoto(['92717_1_1_1.png'], fotos, ' 160 ')).toEqual({
      url: fotos[3].url,
      corExata: true,
    });
  });

  it('sem a cor escolhida (ou sem cor), cai em outra cor do mesmo produto e avisa', () => {
    const esperado = { url: fotos[0].url, corExata: false };
    expect(pickAreaPhoto(['92717_1_1_1.png'], fotos, '999')).toEqual(esperado);
    expect(pickAreaPhoto(['92717_1_1_1.png'], fotos, null)).toEqual(esperado);
    expect(pickAreaPhoto(['92717_1_1_1.png'], fotos)).toEqual(esperado);
  });

  it('não confunde local nem referência parecida', () => {
    expect(pickAreaPhoto(['92717_1_2_1.png'], fotos, '112')?.url).toBe(fotos[2].url);
    expect(pickAreaPhoto(['92717_1_3_1.png'], fotos, '112')).toBeNull();
    expect(pickAreaPhoto(['9271_1_1_1.png'], fotos, '103')).toBeNull();
    expect(pickAreaPhoto(['927170_1_1_1.png'], fotos, '103')?.url).toBe(fotos[4].url);
  });

  it('com vários arquivos na posição usa o primeiro que tem foto; ignora nome fora do padrão', () => {
    expect(pickAreaPhoto(['92717_1_9_1.png', '92717_1_2_1.png'], fotos, '112')?.url).toBe(
      fotos[2].url,
    );
    expect(pickAreaPhoto(['qualquer.png', ''], fotos, '112')).toBeNull();
    expect(pickAreaPhoto([], fotos, '112')).toBeNull();
  });
});
