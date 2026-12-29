/** Aceita só WAV PCM 16 bits (mono ou estéreo) de até 60 s, conferindo o conteúdo do arquivo. */
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const MAX_SECONDS = 61;
const SAMPLE_RATES = [8000, 16000, 22050, 24000, 32000, 44100, 48000];

export type WavCheck = 'invalid' | 'ok' | 'too_long';

export function checkWav(bytes: Uint8Array): WavCheck {
  if (bytes.byteLength < 44) return 'invalid';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return 'invalid';

  let bytesPerSecond = 0;
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (tag(offset) === 'fmt ') {
      if (size < 16 || body + 16 > bytes.byteLength) return 'invalid';
      const format = view.getUint16(body, true);
      const channels = view.getUint16(body + 2, true);
      const rate = view.getUint32(body + 4, true);
      const bits = view.getUint16(body + 14, true);
      if (format !== 1 || bits !== 16 || (channels !== 1 && channels !== 2)) return 'invalid';
      if (!SAMPLE_RATES.includes(rate)) return 'invalid';
      bytesPerSecond = rate * channels * 2;
    } else if (tag(offset) === 'data') {
      if (bytesPerSecond === 0 || size === 0 || body + size > bytes.byteLength) return 'invalid';
      return size / bytesPerSecond > MAX_SECONDS ? 'too_long' : 'ok';
    }
    offset = body + size + (size % 2);
  }
  return 'invalid';
}
