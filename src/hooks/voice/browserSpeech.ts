/** Fala do assistente pela síntese de voz do próprio aparelho (pt-BR, senão pt). */

const VOICES_TIMEOUT_MS = 1500;
const CHUNK_LENGTH = 200;

export class NoPortugueseVoiceError extends Error {
  constructor() {
    super('no_portuguese_voice');
    this.name = 'NoPortugueseVoiceError';
  }
}

export interface SpeechHandle {
  promise: Promise<void>;
  stop: () => void;
  pause: () => void;
  resume: () => void;
}

export function pickPortugueseVoice<T extends { lang: string }>(voices: T[]): T | null {
  // Android devolve `pt_BR` com sublinhado.
  const lang = (voice: T) => voice.lang.toLowerCase().replace('_', '-');
  return (
    voices.find((v) => lang(v) === 'pt-br') ?? voices.find((v) => lang(v).startsWith('pt')) ?? null
  );
}

function loadVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const ready = synth.getVoices();
  if (ready.length > 0) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(finish, VOICES_TIMEOUT_MS);
    synth.addEventListener('voiceschanged', finish);
  });
}

/** Texto sem marcação, em trechos curtos: o Chrome corta falas longas no meio. */
export function toSpeechChunks(text: string): string[] {
  const plain = text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = plain.split(/(?<=[.!?;]\s)/);
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    for (const word of sentence.split(/(?<=\s)/)) {
      if (current && current.length + word.length > CHUNK_LENGTH) {
        chunks.push(current.trim());
        current = '';
      }
      current += word;
    }
    if (current.length > CHUNK_LENGTH / 2) {
      chunks.push(current.trim());
      current = '';
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

/**
 * Rejeita com `NoPortugueseVoiceError` quando o aparelho não fala português. Pausar cancela o
 * trecho atual e retomar o repete: o `pause()` nativo não funciona no Android.
 */
export function speakText(text: string, options: { onStart?: () => void } = {}): SpeechHandle {
  const synth = typeof window === 'undefined' ? undefined : window.speechSynthesis;
  const chunks = toSpeechChunks(text);
  let voice: SpeechSynthesisVoice | null = null;
  let current: SpeechSynthesisUtterance | null = null;
  let index = 0;
  let paused = false;
  let stopped = false;
  let finish: () => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;

  const speakNext = () => {
    if (!synth || !voice || paused || stopped) return;
    const chunk = chunks[index];
    if (chunk === undefined) {
      finish();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.onend = () => {
      if (utterance !== current) return;
      index += 1;
      speakNext();
    };
    utterance.onerror = (event) => {
      if (utterance !== current) return;
      if (event.error === 'canceled' || event.error === 'interrupted') finish();
      else fail(new Error(`speech_${event.error}`));
    };
    current = utterance;
    synth.speak(utterance);
  };

  const promise = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = reject;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      reject(new NoPortugueseVoiceError());
      return;
    }
    loadVoices(synth).then((voices) => {
      if (stopped) return;
      voice = pickPortugueseVoice(voices);
      if (!voice) {
        reject(new NoPortugueseVoiceError());
        return;
      }
      synth.cancel();
      options.onStart?.();
      speakNext();
    }, reject);
  });

  return {
    promise,
    stop: () => {
      stopped = true;
      current = null;
      synth?.cancel();
      finish();
    },
    pause: () => {
      if (stopped || paused) return;
      paused = true;
      current = null;
      synth?.cancel();
    },
    resume: () => {
      if (stopped || !paused) return;
      paused = false;
      speakNext();
    },
  };
}
