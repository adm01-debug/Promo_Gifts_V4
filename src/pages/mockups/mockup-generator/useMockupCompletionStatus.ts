/**
 * useMockupCompletionStatus — "Projeto salvo" do resultado que está sendo
 * EXIBIDO. Extraído de MockupGenerator.tsx.
 *
 * O indicador segue o resultado EXIBIDO pelo card (o gerado agora ou o
 * preservado quando a tentativa falhou — usePreservedMockupResult), nunca
 * `generatedMockup`: `generateMockup` zera esse valor antes de tentar, então
 * numa re-geração que falha o card preservava a imagem salva e o indicador
 * regredia para "Projeto ainda não salvo".
 *
 * "Salvo" é a gravação CONFIRMADA da imagem exibida: `saveBatchResults` devolve
 * a gravação do resultado exibido, não a da última área do lote.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { useMockupGenerator } from '@/hooks/mockup';
import type {
  MockupCompletionState,
  MockupCompletionStatus,
} from '@/components/mockup/MockupCompletionStates';
import { usePreservedMockupResult } from '@/components/mockup/usePreservedMockupResult';

type MockupGeneratorState = ReturnType<typeof useMockupGenerator>;

export function useMockupCompletionStatus(
  mg: MockupGeneratorState,
  /** Pedido de captura da ficha de aprovação em andamento, se houver. */
  sheetRequest?: { recordId: string } | null,
): {
  projectSave: MockupCompletionState;
  projectSaveStatus: MockupCompletionStatus;
  sheet: MockupCompletionState;
  handleLayoutCaptured: (recordId?: string) => void;
  handleLayoutFailed: (recordId: string) => void;
} {
  const {
    generatedMockup,
    generationError,
    projectResetCount,
    lastSavedRecordId,
    lastSavedMockupUrl,
    setLastSavedRecordId,
    setLastSavedMockupUrl,
    lastSavedArea,
    setLastSavedArea,
    lastSavedLayoutMode,
    setLastSavedLayoutMode,
    fetchHistory,
    saveFailure,
    recordSave,
    saveMockupToHistory,
  } = mg;
  // A MESMA identidade que o card exibe (mesmas entradas, mesmo resultado).
  const { displayedMockup } = usePreservedMockupResult({
    generatedMockup,
    generationError,
    projectResetCount,
  });
  // URL com gravação confirmada: a captura da ficha zera o recordId, então o
  // rastreio guarda a própria URL para não regredir depois dela.
  const [savedMockupUrl, setSavedMockupUrl] = useState<string | null>(null);

  // Só a gravação DA IMAGEM EXIBIDA entra no rastreio. "Gerar Layout" grava outro
  // registro (o PNG estático) sem trocar a imagem na tela; sem este casamento, a
  // confirmação do resultado exibido regredia para "ainda não salvo".
  useEffect(() => {
    if (lastSavedRecordId && lastSavedMockupUrl === displayedMockup)
      setSavedMockupUrl(lastSavedMockupUrl);
  }, [lastSavedRecordId, lastSavedMockupUrl, displayedMockup]);

  // A ficha é a terceira condição: segue o pedido de captura da imagem exibida.
  const [capture, setCapture] = useState<{
    url: string;
    recordId: string;
    status: MockupCompletionStatus;
  } | null>(null);
  const requestedRecordId = sheetRequest?.recordId;
  // Área e modo do pedido em andamento, para repetir a MESMA ficha se ela falhar.
  const requestContextRef = useRef({ area: lastSavedArea, layoutMode: lastSavedLayoutMode });
  useEffect(() => {
    if (!requestedRecordId || !displayedMockup || lastSavedMockupUrl !== displayedMockup) return;
    requestContextRef.current = { area: lastSavedArea, layoutMode: lastSavedLayoutMode };
    setCapture({ url: displayedMockup, recordId: requestedRecordId, status: 'running' });
  }, [requestedRecordId, lastSavedMockupUrl, displayedMockup, lastSavedArea, lastSavedLayoutMode]);

  const retrySheet = () => {
    if (!capture) return;
    const { area, layoutMode } = requestContextRef.current;
    setLastSavedArea(area);
    setLastSavedLayoutMode(layoutMode);
    setLastSavedMockupUrl(capture.url);
    setLastSavedRecordId(capture.recordId);
  };

  const finishCapture = useCallback((recordId: string | undefined, status: 'done' | 'error') => {
    setCapture((prev) => (prev && prev.recordId === recordId ? { ...prev, status } : prev));
  }, []);

  const handleLayoutCaptured = useCallback(
    (recordId?: string) => {
      finishCapture(recordId, 'done');
      setLastSavedRecordId(null);
      setLastSavedMockupUrl(null);
      fetchHistory();
    },
    [finishCapture, setLastSavedRecordId, setLastSavedMockupUrl, fetchHistory],
  );

  // Falha na ficha: avisa o vendedor e libera o pedido pendente. Sem isto o
  // pedido ficava preso (o processedRef da captura barra nova tentativa) e a
  // ficha nunca chegava ao cliente, em silêncio. O mockup em si segue salvo.
  // O pedido corrente lido por REFERENCIA, nao por captura. OffscreenLayoutCapture
  // nao tem `onFailed` nas dependencias do efeito (:164, exhaustive-deps
  // desligado), entao o `capture()` assincrono retem o callback do render que o
  // iniciou — e aquele callback carrega o `lastSavedRecordId` daquele momento.
  // Comparar os dois valores velhos entre si da sempre igual, e o pedido do
  // mockup novo era apagado. A ref sempre tem o valor de agora.
  const lastSavedRecordIdRef = useRef(lastSavedRecordId);
  useEffect(() => {
    lastSavedRecordIdRef.current = lastSavedRecordId;
  }, [lastSavedRecordId]);

  const handleLayoutFailed = useCallback(
    (recordId: string) => {
      // Nao registra log aqui: a captura ja registra a falha na origem, com o
      // erro real (OffscreenLayoutCapture). Log duplicado so poluiria.
      // O aviso sai sempre: a ficha DAQUELE mockup falhou, e o vendedor precisa
      // saber, mesmo que ele ja tenha salvo outro no meio do caminho.
      toast.error(
        'Não foi possível preparar a ficha de aprovação deste mockup. O mockup está salvo — gere a ficha de novo.',
      );
      finishCapture(recordId, 'error');
      // Mas so libera o pedido QUE falhou. Os botoes nao ficam bloqueados
      // durante a captura (MockupGenerator.tsx), entao outro mockup pode ter
      // sido salvo enquanto o upload anterior ainda corria; zerar sem conferir
      // a identidade apagaria o pedido novo e a ficha dele nunca sairia.
      if (recordId !== lastSavedRecordIdRef.current) return;
      setLastSavedRecordId(null);
      setLastSavedMockupUrl(null);
    },
    [finishCapture, setLastSavedRecordId, setLastSavedMockupUrl],
  );

  const [isRetryingSave, setIsRetryingSave] = useState(false);
  const retryProjectSave = useCallback(async () => {
    if (!saveFailure || isRetryingSave) return;
    setIsRetryingSave(true);
    try {
      const { url, area } = saveFailure;
      const recordId = await saveMockupToHistory(url, area);
      recordSave(url, area, recordId);
      if (recordId) fetchHistory();
    } finally {
      setIsRetryingSave(false);
    }
  }, [saveFailure, isRetryingSave, saveMockupToHistory, recordSave, fetchHistory]);

  const projectSave = ((): MockupCompletionState => {
    if (!displayedMockup) return { status: 'idle' };
    if (savedMockupUrl === displayedMockup) return { status: 'done' };
    if (saveFailure?.url !== displayedMockup) return { status: 'idle' };
    if (isRetryingSave) return { status: 'running' };
    return {
      status: 'error',
      error: 'A imagem está pronta, mas não entrou no histórico.',
      onRetry: () => {
        retryProjectSave();
      },
    };
  })();

  const sheet: MockupCompletionState =
    capture && capture.url === displayedMockup
      ? {
          status: capture.status,
          error: capture.status === 'error' ? 'O mockup está salvo; a ficha não saiu.' : null,
          onRetry: capture.status === 'error' ? retrySheet : undefined,
        }
      : { status: 'idle' };

  return {
    projectSave,
    projectSaveStatus: projectSave.status,
    sheet,
    handleLayoutCaptured,
    handleLayoutFailed,
  };
}
