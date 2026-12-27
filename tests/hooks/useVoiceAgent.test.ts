import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const mockStartRecording = vi.fn();
const mockRecordingSupported = vi.fn(() => true);
vi.mock('@/hooks/voice/audioRecorder', () => ({
  startAudioRecording: (...args: unknown[]) => mockStartRecording(...args),
  isAudioRecordingSupported: () => mockRecordingSupported(),
}));

const mockTranscribe = vi.fn();
vi.mock('@/hooks/voice/transcribeAudio', () => ({
  transcribeAudio: (...args: unknown[]) => mockTranscribe(...args),
  TranscribeUnavailableError: class extends Error {
    constructor(
      public status: number,
      public notConfigured = false,
    ) {
      super('unavailable');
    }
  },
}));

const mockWebSpeechSupported = vi.fn(() => true);
const mockStartWebSpeech = vi.fn();
vi.mock('@/hooks/voice/webSpeechFallback', () => ({
  isWebSpeechSupported: () => mockWebSpeechSupported(),
  startWebSpeech: (...args: unknown[]) => mockStartWebSpeech(...args),
  stopWebSpeech: vi.fn(),
  isWebSpeechActive: () => false,
}));

const mockSpeak = vi.fn();
vi.mock('@/hooks/voice/browserSpeech', () => ({
  speakText: (...args: unknown[]) => mockSpeak(...args),
}));

const mockProcess = vi.fn();
vi.mock('@/hooks/voice/processTranscript', () => ({
  processVoiceTranscript: (...args: unknown[]) => mockProcess(...args),
}));
vi.mock('@/hooks/voice/logVoiceCommand', () => ({ logVoiceCommand: vi.fn() }));
vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));

const stopTrack = vi.fn();
const mockGetUserMedia = vi.fn();
Object.defineProperty(global.navigator, 'mediaDevices', {
  value: { getUserMedia: mockGetUserMedia },
  writable: true,
  configurable: true,
});

import { useVoiceAgent } from '@/hooks/intelligence/useVoiceAgent';
import { TranscribeUnavailableError } from '@/hooks/voice/transcribeAudio';

const action = { action: 'search' as const, response: 'Buscando canetas', data: {} };
const wav = new Blob(['wav']);
let autoStop: (reason: string) => void = () => undefined;
const recording = { stop: vi.fn(), cancel: vi.fn() };

async function listen(options: Parameters<typeof useVoiceAgent>[0] = {}) {
  const hook = renderHook(() => useVoiceAgent(options));
  await act(async () => {
    await hook.result.current.startListening();
  });
  return hook;
}

describe('useVoiceAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRecordingSupported.mockReturnValue(true);
    mockWebSpeechSupported.mockReturnValue(true);
    mockGetUserMedia.mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] });
    recording.stop.mockResolvedValue(wav);
    mockStartRecording.mockImplementation((_stream, { onAutoStop }) => {
      autoStop = onAutoStop;
      return recording;
    });
    mockStartWebSpeech.mockImplementation((callbacks) => {
      callbacks.onSessionStarted();
      return true;
    });
    mockTranscribe.mockResolvedValue('buscar canetas');
    mockProcess.mockResolvedValue(action);
    mockSpeak.mockReturnValue({ promise: Promise.resolve(), stop: vi.fn() });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('grava, transcreve no servidor, entende e fala', async () => {
    const onAction = vi.fn();
    const { result } = await listen({ onAction });
    expect(result.current.phase).toBe('listening');

    await act(async () => {
      autoStop('silence');
    });

    expect(mockTranscribe).toHaveBeenCalledWith(wav, expect.any(AbortSignal));
    expect(mockProcess).toHaveBeenCalledWith('buscar canetas');
    expect(mockSpeak).toHaveBeenCalledWith('Buscando canetas', expect.anything());
    expect(onAction).toHaveBeenCalledWith(action);
    expect(mockStartWebSpeech).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
  });

  it('o botão encerra a gravação', async () => {
    const { result } = await listen();
    await act(async () => {
      result.current.stopListening();
    });
    expect(recording.stop).toHaveBeenCalled();
    expect(mockProcess).toHaveBeenCalledWith('buscar canetas');
  });

  it('avisa quando não ouve nada e não envia o áudio', async () => {
    const { result } = await listen();
    act(() => autoStop('no-speech'));
    expect(result.current.phase).toBe('error');
    expect(result.current.error).toBe('Não ouvi nada. Toque no orbe e fale de novo.');
    expect(mockTranscribe).not.toHaveBeenCalled();
  });

  it('cai para o navegador quando a função falha e volta ao servidor depois', async () => {
    mockTranscribe.mockRejectedValueOnce(new TranscribeUnavailableError(502));
    const { result } = await listen();
    await act(async () => {
      autoStop('silence');
    });
    expect(mockStartWebSpeech).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe('listening');

    await act(async () => {
      await result.current.startListening();
    });
    expect(mockStartRecording).toHaveBeenCalledTimes(2);
  });

  it('sem chave no servidor passa a usar só o navegador', async () => {
    mockTranscribe.mockRejectedValueOnce(new TranscribeUnavailableError(503, true));
    const { result } = await listen();
    await act(async () => {
      autoStop('silence');
    });
    await act(async () => {
      await result.current.startListening();
    });
    expect(mockStartRecording).toHaveBeenCalledTimes(1);
    expect(mockStartWebSpeech).toHaveBeenCalledTimes(2);
  });

  it('mostra erro quando a função falha e o navegador não reconhece voz', async () => {
    mockWebSpeechSupported.mockReturnValue(false);
    mockTranscribe.mockRejectedValueOnce(new TranscribeUnavailableError(502));
    const { result } = await listen();
    await act(async () => {
      autoStop('silence');
    });
    expect(result.current.error).toBe(
      'Não foi possível transcrever o áudio. Tente novamente em instantes.',
    );
  });

  it('avisa microfone negado', async () => {
    mockGetUserMedia.mockRejectedValueOnce(
      Object.assign(new Error('denied'), { name: 'NotAllowedError' }),
    );
    const { result } = await listen();
    expect(result.current.phase).toBe('error');
    expect(result.current.error).toContain('Permissão do microfone negada');
    expect(mockStartRecording).not.toHaveBeenCalled();
  });

  it('fechar durante a transcrição descarta o resultado', async () => {
    let resolve: (text: string) => void = () => undefined;
    mockTranscribe.mockReturnValueOnce(
      new Promise<string>((r) => {
        resolve = r;
      }),
    );
    const { result } = await listen();
    await act(async () => {
      autoStop('silence');
    });
    act(() => result.current.reset());
    await act(async () => {
      resolve('buscar canetas');
    });
    expect(mockProcess).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
  });
});
