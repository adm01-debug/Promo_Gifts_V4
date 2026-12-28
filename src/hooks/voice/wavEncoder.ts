export const VOICE_SAMPLE_RATE = 16000;

/** WAV PCM 16 bits mono, o formato que a transcrição aceita (o Chrome só grava WebM). */
export function encodeWav(samples: Float32Array, sampleRate = VOICE_SAMPLE_RATE): ArrayBuffer {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const tag = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };

  tag(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, dataSize, true);

  samples.forEach((sample, i) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  });
  return buffer;
}

export type SilenceVerdict = 'continue' | 'no-speech' | 'silence';

/**
 * Decide quando parar de gravar pelo volume (RMS). O limiar acompanha o ruído de fundo:
 * o menor volume visto até agora, com piso e teto para microfone mudo ou fala desde o início.
 */
export function createSilenceDetector({
  startedAt,
  silenceMs = 1500,
  noSpeechMs = 8000,
}: {
  startedAt: number;
  silenceMs?: number;
  noSpeechMs?: number;
}) {
  let floor = Number.POSITIVE_INFINITY;
  let lastVoiceAt: number | null = null;

  return (rms: number, at: number): SilenceVerdict => {
    floor = Math.min(floor, rms);
    const threshold = Math.min(Math.max(floor * 3, 0.012), 0.05);
    if (rms >= threshold) {
      lastVoiceAt = at;
      return 'continue';
    }
    if (lastVoiceAt === null) return at - startedAt >= noSpeechMs ? 'no-speech' : 'continue';
    return at - lastVoiceAt >= silenceMs ? 'silence' : 'continue';
  };
}
