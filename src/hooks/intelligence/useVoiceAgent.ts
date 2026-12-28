import { useState, useCallback, useRef, useEffect } from 'react';
import { toast } from 'sonner';

import {
  isAudioRecordingSupported,
  startAudioRecording,
  type AudioRecording,
  type AutoStopReason,
} from '@/hooks/voice/audioRecorder';
import { speakText } from '@/hooks/voice/browserSpeech';
import { processVoiceTranscript } from '@/hooks/voice/processTranscript';
import { transcribeAudio, TranscribeUnavailableError } from '@/hooks/voice/transcribeAudio';
import { withRetry, friendlyErrorMessage } from '@/hooks/voice/retry';
import { logVoiceCommand } from '@/hooks/voice/logVoiceCommand';
import {
  startWebSpeech,
  stopWebSpeech,
  isWebSpeechSupported,
  isWebSpeechActive,
} from '@/hooks/voice/webSpeechFallback';
import type { VoiceAgentAction, VoiceAgentPhase, UseVoiceAgentOptions } from '@/hooks/voice/types';
import { logger } from '@/lib/logger';

export type { VoiceAgentAction, VoiceAgentPhase } from '@/hooks/voice/types';

const ERROR_RESET_DELAY_MS = 5000;
const PROCESSING_ERROR_RESET_DELAY_MS = 3000;

const SILENCE_MESSAGE = 'Não ouvi nada. Toque no orbe e fale de novo.';
const MIC_DENIED_MESSAGE =
  'Permissão do microfone negada. Habilite o microfone nas configurações do navegador.';
const MIC_FAILED_MESSAGE = 'Não foi possível usar o microfone. Confira se ele está conectado.';
const UNSUPPORTED_MESSAGE = 'Reconhecimento de voz não disponível neste navegador.';
const TRANSCRIBE_FAILED_MESSAGE =
  'Não foi possível transcrever o áudio. Tente novamente em instantes.';
const AUDIO_CONSTRAINTS = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
};

const micErrorMessage = (err: unknown) =>
  err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'SecurityError')
    ? MIC_DENIED_MESSAGE
    : MIC_FAILED_MESSAGE;

export function useVoiceAgent({ onAction, onError }: UseVoiceAgentOptions = {}) {
  // === Stable refs for callbacks to avoid dependency churn ===
  const onActionRef = useRef(onAction);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onActionRef.current = onAction;
  }, [onAction]);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const [phase, setPhase] = useState<VoiceAgentPhase>('idle');
  const [partialTranscript, setPartialTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [agentResponse, setAgentResponse] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [currentAction, setCurrentAction] = useState<VoiceAgentAction | null>(null);

  const stopSpeakingRef = useRef<(() => void) | null>(null);
  const isProcessingRef = useRef(false);
  const isStartingRef = useRef(false);
  const usingFallbackRef = useRef(false);
  const resetPhaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorderRef = useRef<AudioRecording | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);
  // Cada nova escuta, fechamento ou desmontagem invalida o que ficou em andamento.
  const sessionRef = useRef(0);
  const serverUnavailableRef = useRef(false);

  const clearResetPhaseTimer = useCallback(() => {
    if (resetPhaseTimerRef.current !== null) {
      clearTimeout(resetPhaseTimerRef.current);
      resetPhaseTimerRef.current = null;
    }
  }, []);

  const scheduleIdleReset = useCallback(
    (delay = ERROR_RESET_DELAY_MS) => {
      clearResetPhaseTimer();
      resetPhaseTimerRef.current = setTimeout(() => {
        resetPhaseTimerRef.current = null;
        setPhase('idle');
        setError(null);
      }, delay);
    },
    [clearResetPhaseTimer],
  );

  const fail = useCallback(
    (message: string) => {
      isStartingRef.current = false;
      setPartialTranscript('');
      setError(message);
      setPhase('error');
      onErrorRef.current?.(message);
      scheduleIdleReset();
    },
    [scheduleIdleReset],
  );

  /** Descarta gravação, envio e reconhecimento em andamento. */
  const cancelCapture = useCallback(() => {
    sessionRef.current += 1;
    isStartingRef.current = false;
    recorderRef.current?.cancel();
    recorderRef.current = null;
    transcribeAbortRef.current?.abort();
    transcribeAbortRef.current = null;
    stopWebSpeech();
  }, []);

  // === Callbacks ===

  const processTranscriptRef = useRef<(text: string) => void>(() => undefined);

  const processTranscript = useCallback(
    async (text: string) => {
      if (isProcessingRef.current || !text.trim()) return;

      clearResetPhaseTimer();
      const session = sessionRef.current;
      isProcessingRef.current = true;
      setPhase('processing');
      setFinalTranscript(text);
      setAgentResponse('');
      const startTime = Date.now();

      try {
        const action = await withRetry(() => processVoiceTranscript(text));
        if (session !== sessionRef.current) return;
        setCurrentAction(action);
        setAgentResponse(action.response);

        if (action.response) {
          // Sem voz em português a resposta fica só no texto: a fase não vira `speaking`.
          const { promise, stop } = speakText(action.response, {
            onStart: () => setPhase('speaking'),
          });
          stopSpeakingRef.current = stop;
          await promise.catch((ttsErr) => {
            logger.warn('[VoiceAgent] TTS playback failed:', ttsErr);
          });
          stopSpeakingRef.current = null;
          if (session !== sessionRef.current) return;
        }

        logVoiceCommand(action, {
          transcript: text,
          durationMs: Date.now() - startTime,
          success: true,
        });

        setPhase('idle');
        onActionRef.current?.(action);
      } catch (err) {
        if (session !== sessionRef.current) return;
        const message = friendlyErrorMessage(err);
        setError(message);
        setPhase('error');
        onErrorRef.current?.(message);

        logVoiceCommand(
          { action: 'answer', response: message, data: {} },
          {
            transcript: text,
            durationMs: Date.now() - startTime,
            success: false,
          },
        );

        scheduleIdleReset(PROCESSING_ERROR_RESET_DELAY_MS);
      } finally {
        isProcessingRef.current = false;
      }
    },
    [clearResetPhaseTimer, scheduleIdleReset],
  );

  useEffect(() => {
    processTranscriptRef.current = processTranscript;
  }, [processTranscript]);

  // === Reserva: reconhecimento de voz do navegador ===
  const startFallbackSTT = useCallback(() => {
    if (!isWebSpeechSupported()) {
      logger.warn('[Voice] Web Speech API not supported, no fallback available');
      return false;
    }

    logger.log('[Voice] Starting Web Speech API fallback...');
    usingFallbackRef.current = true;
    const session = sessionRef.current;
    const isCurrent = () => session === sessionRef.current;
    let heard = false;
    let failed = false;

    return startWebSpeech({
      onSessionStarted: () => {
        if (!isCurrent()) return;
        logger.log('[Voice] Web Speech fallback session started');
        isStartingRef.current = false;
        clearResetPhaseTimer();
        setError(null);
        setPhase('listening');
      },
      onPartialTranscript: (text) => {
        if (!isCurrent()) return;
        heard = true;
        setPartialTranscript(text);
      },
      onCommittedTranscript: (text) => {
        if (isCurrent() && text.trim()) {
          heard = true;
          setPartialTranscript('');
          processTranscriptRef.current(text.trim());
        }
      },
      onError: (err) => {
        if (!isCurrent()) return;
        logger.error('[Voice] Web Speech fallback error:', err);
        failed = true;
        fail(friendlyErrorMessage(err));
      },
      onDisconnect: () => {
        if (!isCurrent()) return;
        logger.log('[Voice] Web Speech fallback disconnected');
        isStartingRef.current = false;
        usingFallbackRef.current = false;
        setPartialTranscript('');
        if (!heard && !failed) {
          fail(SILENCE_MESSAGE);
          return;
        }
        setPhase((current) =>
          current === 'processing' || current === 'speaking' || current === 'error'
            ? current
            : 'idle',
        );
      },
    });
  }, [clearResetPhaseTimer, fail]);

  // === Gravação e transcrição no servidor ===
  const finishRecording = useCallback(
    async (reason: AutoStopReason | 'manual') => {
      const recording = recorderRef.current;
      if (!recording) return;
      recorderRef.current = null;
      if (reason === 'no-speech') {
        recording.cancel();
        fail(SILENCE_MESSAGE);
        return;
      }

      const session = sessionRef.current;
      setPhase('processing');
      let wav: Blob | null;
      try {
        wav = await recording.stop();
      } catch (err) {
        logger.warn('[Voice] Falha ao gerar o áudio:', err);
        if (session === sessionRef.current) fail(TRANSCRIBE_FAILED_MESSAGE);
        return;
      }
      if (session !== sessionRef.current) return;
      if (!wav) {
        fail(SILENCE_MESSAGE);
        return;
      }

      const controller = new AbortController();
      transcribeAbortRef.current = controller;
      try {
        const text = await transcribeAudio(wav, controller.signal);
        if (session !== sessionRef.current) return;
        if (text.trim()) processTranscriptRef.current(text.trim());
        else fail(SILENCE_MESSAGE);
      } catch (err) {
        if (session !== sessionRef.current) return;
        logger.warn('[Voice] Transcrição indisponível:', err);
        if (err instanceof TranscribeUnavailableError && err.notConfigured) {
          serverUnavailableRef.current = true;
        }
        setPhase('idle');
        if (startFallbackSTT()) {
          toast.info('Fale de novo: usando o reconhecimento de voz do navegador.');
        } else {
          fail(TRANSCRIBE_FAILED_MESSAGE);
        }
      }
    },
    [fail, startFallbackSTT],
  );

  const runFinishRecording = useCallback(
    (reason: AutoStopReason | 'manual') => {
      finishRecording(reason).catch((err) => {
        logger.error('[Voice] Falha ao encerrar a gravação:', err);
        fail(TRANSCRIBE_FAILED_MESSAGE);
      });
    },
    [fail, finishRecording],
  );

  const startListening = useCallback(async () => {
    if (isStartingRef.current) return;

    clearResetPhaseTimer();
    cancelCapture();
    const session = sessionRef.current;

    isStartingRef.current = true;
    usingFallbackRef.current = false;
    setError(null);
    setPartialTranscript('');
    setFinalTranscript('');
    setAgentResponse('');
    setCurrentAction(null);
    setPhase('idle');

    // Sem chave no servidor (ou sem gravação) vai direto ao navegador, se ele souber ouvir.
    const useServer =
      isAudioRecordingSupported() && (!serverUnavailableRef.current || !isWebSpeechSupported());

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
    } catch (err) {
      logger.warn('[Voice] Microphone unavailable:', err);
      if (session === sessionRef.current) fail(micErrorMessage(err));
      return;
    }
    const release = () => stream.getTracks().forEach((track) => track.stop());
    if (session !== sessionRef.current) {
      release();
      return;
    }

    if (useServer) {
      try {
        recorderRef.current = startAudioRecording(stream, { onAutoStop: runFinishRecording });
        isStartingRef.current = false;
        setPhase('listening');
        return;
      } catch (err) {
        logger.warn('[Voice] Gravação indisponível:', err);
      }
    }

    release();
    if (!startFallbackSTT()) fail(UNSUPPORTED_MESSAGE);
  }, [cancelCapture, clearResetPhaseTimer, fail, runFinishRecording, startFallbackSTT]);

  const stopListening = useCallback(() => {
    clearResetPhaseTimer();

    if (recorderRef.current) {
      runFinishRecording('manual');
      return;
    }
    isStartingRef.current = false;
    if (usingFallbackRef.current) stopWebSpeech();

    if (phase === 'listening') {
      if (partialTranscript.trim()) {
        processTranscript(partialTranscript.trim());
      } else {
        setPhase('idle');
      }
    } else if (phase !== 'processing' && phase !== 'speaking') {
      setPhase('idle');
    }
  }, [clearResetPhaseTimer, partialTranscript, phase, processTranscript, runFinishRecording]);

  const stopSpeaking = useCallback(() => {
    clearResetPhaseTimer();
    stopSpeakingRef.current?.();
    stopSpeakingRef.current = null;
    setPhase('idle');
  }, [clearResetPhaseTimer]);

  const reset = useCallback(() => {
    usingFallbackRef.current = false;
    clearResetPhaseTimer();
    cancelCapture();
    stopSpeakingRef.current?.();
    stopSpeakingRef.current = null;
    setPhase('idle');
    setPartialTranscript('');
    setFinalTranscript('');
    setAgentResponse('');
    setError(null);
    setCurrentAction(null);
    isProcessingRef.current = false;
  }, [cancelCapture, clearResetPhaseTimer]);

  useEffect(() => {
    return () => {
      clearResetPhaseTimer();
      cancelCapture();
      stopSpeakingRef.current?.();
      stopSpeakingRef.current = null;
    };
  }, [cancelCapture, clearResetPhaseTimer]);

  /** Simulate a voice command from text input (no mic needed) */
  const simulateCommand = useCallback(
    (text: string) => {
      if (!text.trim() || isProcessingRef.current) return;
      // Senão o microfone segue gravando e capta a própria resposta.
      cancelCapture();
      processTranscriptRef.current(text.trim());
    },
    [cancelCapture],
  );

  return {
    phase,
    partialTranscript,
    finalTranscript,
    agentResponse,
    error,
    currentAction,
    isConnected: phase === 'listening' || isWebSpeechActive(),
    startListening,
    stopListening,
    stopSpeaking,
    reset,
    simulateCommand,
  };
}
