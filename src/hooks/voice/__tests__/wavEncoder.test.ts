import { describe, expect, it } from 'vitest';

import { createSilenceDetector, encodeWav } from '../wavEncoder';

describe('encodeWav', () => {
  it('gera WAV PCM 16 bits mono a 16 kHz e limita amostras fora da faixa', () => {
    const view = new DataView(encodeWav(new Float32Array([0, 1, -1, 2])));
    const tag = (offset: number) =>
      String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(offset + i)));

    expect([tag(0), tag(8), tag(36)]).toEqual(['RIFF', 'WAVE', 'data']);
    expect([view.getUint16(20, true), view.getUint16(22, true)]).toEqual([1, 1]);
    expect([view.getUint32(24, true), view.getUint16(34, true)]).toEqual([16000, 16]);
    expect(view.getUint32(40, true)).toBe(8);
    expect([44, 46, 48, 50].map((o) => view.getInt16(o, true))).toEqual([0, 32767, -32768, 32767]);
  });
});

describe('createSilenceDetector', () => {
  it('para depois do silêncio que segue a fala', () => {
    const detect = createSilenceDetector({ startedAt: 0 });
    expect(detect(0.002, 100)).toBe('continue');
    expect(detect(0.2, 200)).toBe('continue');
    expect(detect(0.002, 1600)).toBe('continue');
    expect(detect(0.002, 1800)).toBe('silence');
  });

  it('acusa que ninguém falou', () => {
    const detect = createSilenceDetector({ startedAt: 0 });
    expect(detect(0.003, 7900)).toBe('continue');
    expect(detect(0.003, 8000)).toBe('no-speech');
  });

  it('ruído de fundo constante não conta como fala', () => {
    const detect = createSilenceDetector({ startedAt: 0 });
    expect(detect(0.008, 100)).toBe('continue');
    expect(detect(0.01, 8000)).toBe('no-speech');
  });
});
