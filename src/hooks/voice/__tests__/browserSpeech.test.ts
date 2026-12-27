import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  NoPortugueseVoiceError,
  pickPortugueseVoice,
  speakText,
  toSpeechChunks,
} from '../browserSpeech';

class Utterance {
  voice: unknown = null;
  lang = '';
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}

const spoken: Utterance[] = [];
let voices: { lang: string }[] = [];
let onVoicesChanged: (() => void) | null = null;
const synth = {
  getVoices: () => voices,
  speak: (u: Utterance) => spoken.push(u),
  cancel: vi.fn(),
  addEventListener: (_: string, listener: () => void) => {
    onVoicesChanged = listener;
  },
  removeEventListener: vi.fn(),
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('browserSpeech', () => {
  beforeEach(() => {
    spoken.length = 0;
    voices = [{ lang: 'en-US' }, { lang: 'pt-PT' }, { lang: 'pt_BR' }];
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('prefere pt-BR, senão pt, senão nenhuma', () => {
    expect(pickPortugueseVoice(voices)?.lang).toBe('pt_BR');
    expect(pickPortugueseVoice([{ lang: 'en-US' }, { lang: 'pt-PT' }])?.lang).toBe('pt-PT');
    expect(pickPortugueseVoice([{ lang: 'en-US' }])).toBeNull();
  });

  it('tira a marcação e quebra textos longos', () => {
    expect(toSpeechChunks('**Achei** [a caneta](https://x.com/1).')).toEqual(['Achei a caneta.']);
    const chunks = toSpeechChunks('palavra '.repeat(100));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 200)).toBe(true);
  });

  it('espera as vozes carregarem', async () => {
    voices = [];
    const onStart = vi.fn();
    speakText('Olá.', { onStart });
    voices = [{ lang: 'pt-BR' }];
    onVoicesChanged?.();
    await tick();
    expect(onStart).toHaveBeenCalled();
    expect(spoken.map((u) => u.text)).toEqual(['Olá.']);
  });

  it('sem voz em português rejeita e não fala', async () => {
    voices = [{ lang: 'en-US' }];
    await expect(speakText('Olá.').promise).rejects.toBeInstanceOf(NoPortugueseVoiceError);
    expect(spoken).toHaveLength(0);
  });

  it('pausa, retoma o mesmo trecho e para', async () => {
    const speech = speakText('Olá.');
    await tick();
    speech.pause();
    speech.resume();
    expect(spoken.map((u) => u.text)).toEqual(['Olá.', 'Olá.']);
    speech.stop();
    await expect(speech.promise).resolves.toBeUndefined();
  });

  it('termina quando o último trecho acaba', async () => {
    const speech = speakText('Olá.');
    await tick();
    spoken[0]?.onend?.();
    await expect(speech.promise).resolves.toBeUndefined();
  });
});
