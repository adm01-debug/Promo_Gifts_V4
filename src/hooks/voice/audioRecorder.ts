import { logger } from '@/lib/logger';
import { createSilenceDetector, encodeWav, VOICE_SAMPLE_RATE } from './wavEncoder';

export const MAX_RECORDING_MS = 60_000;

export type AutoStopReason = 'limit' | 'no-speech' | 'silence';

export interface AudioRecording {
  /** Encerra e devolve o WAV; `null` quando nada foi captado. */
  stop: () => Promise<Blob | null>;
  cancel: () => void;
}

export function isAudioRecordingSupported(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof OfflineAudioContext !== 'undefined';
}

async function toWav(recorded: Blob): Promise<Blob | null> {
  // O `decodeAudioData` já reamostra para a taxa do contexto.
  const context = new OfflineAudioContext(1, 1, VOICE_SAMPLE_RATE);
  const audio = await context.decodeAudioData(await recorded.arrayBuffer());
  const limit = (MAX_RECORDING_MS / 1000) * VOICE_SAMPLE_RATE;
  const samples = audio.getChannelData(0).slice(0, limit);
  if (samples.length === 0) return null;
  return new Blob([encodeWav(samples)], { type: 'audio/wav' });
}

/** Mede o volume para parar no silêncio. Sem isso, sobram o botão e o limite de 60 s. */
function watchSilence(stream: MediaStream, onStop: (reason: AutoStopReason) => void) {
  try {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    context.resume().catch((err) => logger.warn('[Voice] AudioContext suspenso:', err));

    const frame = new Float32Array(analyser.fftSize);
    let detect: ReturnType<typeof createSilenceDetector> | null = null;
    const timer = setInterval(() => {
      // Contexto suspenso devolve só zeros: não dá para concluir silêncio.
      if (context.state !== 'running') return;
      detect ??= createSilenceDetector({ startedAt: Date.now() });
      analyser.getFloatTimeDomainData(frame);
      const rms = Math.sqrt(frame.reduce((sum, v) => sum + v * v, 0) / frame.length);
      const verdict = detect(rms, Date.now());
      if (verdict !== 'continue') onStop(verdict);
    }, 100);

    return () => {
      clearInterval(timer);
      context.close().catch((err) => logger.warn('[Voice] AudioContext não fechou:', err));
    };
  } catch (err) {
    logger.warn('[Voice] Detecção de silêncio indisponível:', err);
    return () => undefined;
  }
}

export function startAudioRecording(
  stream: MediaStream,
  { onAutoStop }: { onAutoStop: (reason: AutoStopReason) => void },
): AudioRecording {
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.start(250);

  let done = false;
  const autoStop = (reason: AutoStopReason) => {
    if (!done) onAutoStop(reason);
  };
  const stopWatching = watchSilence(stream, autoStop);
  const limit = setTimeout(() => autoStop('limit'), MAX_RECORDING_MS);

  const release = () => {
    done = true;
    clearTimeout(limit);
    stopWatching();
    stream.getTracks().forEach((track) => track.stop());
  };

  return {
    stop: () =>
      new Promise((resolve, reject) => {
        recorder.onstop = () => {
          release();
          const recorded = new Blob(chunks, { type: recorder.mimeType });
          if (recorded.size === 0) resolve(null);
          else toWav(recorded).then(resolve, reject);
        };
        recorder.stop();
      }),
    cancel: () => {
      release();
      if (recorder.state !== 'inactive') recorder.stop();
    },
  };
}
