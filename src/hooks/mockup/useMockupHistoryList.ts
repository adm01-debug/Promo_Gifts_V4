/**
 * Lista da aba de histórico do gerador. Separado de `useMockupGenerator` para
 * manter o hook dentro do ratchet de tamanho.
 */
import { useCallback, useEffect, useState } from 'react';
import { fetchRecentMockupHistory } from '@/hooks/mockup/mockupHistoryAdapter';
import type { GeneratedMockup } from '@/hooks/mockup/mockupGenerationService';
import { logger } from '@/lib/logger';

export function useMockupHistoryList(userId: string | undefined) {
  const [mockupHistory, setMockupHistory] = useState<GeneratedMockup[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState(false);

  const fetchHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    setHistoryError(false);
    try {
      // Busca/filtros/paginação da aba são no cliente: o servidor devolve o teto cheio.
      const data = await fetchRecentMockupHistory(userId);
      setMockupHistory(data);
    } catch (error) {
      setHistoryError(true);
      logger.error('Error fetching history:', error);
    } finally {
      setIsLoadingHistory(false);
    }
  }, [userId]);

  useEffect(() => {
    if (userId) fetchHistory();
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  return { mockupHistory, setMockupHistory, isLoadingHistory, historyError, fetchHistory };
}
