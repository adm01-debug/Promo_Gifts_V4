import { describe, it, expect } from 'vitest';
import {
  colorCodeFromSku,
  pickAreaPhoto,
  type PrintPositionPhoto,
} from '../usePrintPositionPhotos';

const foto = (filename: string, variantId: string | null = null): PrintPositionPhoto => ({
  filename,
  url: `https://imagedelivery.net/x/spot-pa-${filename.replace('.png', '')}/public`,
  variantId,
});

const fotos = [
  foto('92717_103_1_1_1.png', 'v-103'),
  foto('92717_112_1_1_1.png', 'v-112'),
  foto('92717_112_1_2_1.png', 'v-112'),
  foto('92717_160_1_1_1.png', null),
  foto('927170_103_1_1_1.png', 'outro'),
];

describe('colorCodeFromSku', () => {
  it('extrai o código de cor do SKU da variação', () => {
    expect(colorCodeFromSku('94629-110')).toBe('110');
    expect(colorCodeFromSku(' 30500-154 ')).toBe('154');
    expect(colorCodeFromSku('94629')).toBeNull();
    expect(colorCodeFromSku(null)).toBeNull();
  });
});

describe('pickAreaPhoto', () => {
  it('usa a foto da variação escolhida', () => {
    expect(pickAreaPhoto(['92717_1_1_1.png'], fotos, { variantId: 'v-112' })).toEqual({
      url: fotos[1].url,
      corExata: true,
    });
  });

  it('casa pelo código de cor quando a foto não tem variação ligada', () => {
    expect(pickAreaPhoto(['92717_1_1_1.png'], fotos, { colorCode: '160' })).toEqual({
      url: fotos[3].url,
      corExata: true,
    });
  });

  it('sem a cor escolhida, cai em outra cor do mesmo produto e avisa', () => {
    expect(
      pickAreaPhoto(['92717_1_1_1.png'], fotos, { variantId: 'v-999', colorCode: '999' }),
    ).toEqual({
      url: fotos[0].url,
      corExata: false,
    });
  });

  it('não confunde local nem referência parecida', () => {
    expect(pickAreaPhoto(['92717_1_2_1.png'], fotos, {})?.url).toBe(fotos[2].url);
    expect(pickAreaPhoto(['92717_1_3_1.png'], fotos, {})).toBeNull();
    expect(pickAreaPhoto(['9271_1_1_1.png'], fotos, {})).toBeNull();
  });

  it('com vários arquivos na posição usa o primeiro que tem foto; ignora nome fora do padrão', () => {
    expect(pickAreaPhoto(['92717_1_9_1.png', '92717_1_2_1.png'], fotos, {})?.url).toBe(
      fotos[2].url,
    );
    expect(pickAreaPhoto(['qualquer.png', ''], fotos, {})).toBeNull();
    expect(pickAreaPhoto([], fotos, {})).toBeNull();
  });
});
