/**
 * `useFreightQuote` — cotação de frete do simulador e do orçamento (etapas 81-85).
 *
 * Fluxo: plano de volumes (`buildQuoteRequest`) -> edge `freight-quote` ->
 * contrato de resposta -> `rankQuotes` com os feriados da Promo.
 *
 * Regras do plano de frete que este hook respeita:
 * - plano que não está `ok` não é cotado (sem volume fechado não há o que cotar);
 * - a data de chegada é calculada aqui (`data de prontidão` + dias úteis +
 *   feriados), nunca a partir do `delivery_date` da transportadora;
 * - feriado que não carregou não impede a cotação: cota com a lista vazia e a
 *   data de chegada pode sair até antes do que realmente sai.
 */
import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FREIGHT_QUERY_KEYS, LEAD_TIME_STALE_TIME_MS } from '@/hooks/freight/keys';
import { businessCalendarService } from '@/services/businessCalendarService';
import { requestFreightQuote, type FreightQuoteFailure } from '@/services/freightQuoteService';
import {
  buildQuoteRequest,
  rankQuotes,
  type FreightPlan,
  type QuoteRequestParams,
  type RankQuotesResult,
} from '@/lib/freight';

/** Resultado do ranking quando deu certo: recomendada, mais barata, mais rápida. */
export type RankedQuotes = Extract<RankQuotesResult, { status: 'ok' }>;

export type FreightQuoteState =
  | { kind: 'idle' }
  | { kind: 'invalid'; message: string }
  | { kind: 'quoting' }
  | { kind: 'ready'; quoteId: string; computedAt: string; ranking: RankedQuotes }
  | (FreightQuoteFailure & { kind: 'failed' });

export interface QuoteFreightInput {
  plan: FreightPlan;
  /** CEPs, valor declarado e (opcional) data de prontidão da carga. */
  params?: QuoteRequestParams;
  /** Data que o cliente pediu; sem ela não há prazo a cumprir. */
  requestedDate?: string | null;
}

export interface UseFreightQuoteResult {
  state: FreightQuoteState;
  quoteFreight: (input: QuoteFreightInput) => Promise<void>;
  reset: () => void;
}

function hojeEmSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export function useFreightQuote(): UseFreightQuoteResult {
  const queryClient = useQueryClient();
  const [state, setState] = useState<FreightQuoteState>({ kind: 'idle' });
  /** Descarta resposta de cotação anterior que chega depois de uma nova. */
  const ticket = useRef(0);

  const reset = useCallback(() => {
    ticket.current += 1;
    setState({ kind: 'idle' });
  }, []);

  const quoteFreight = useCallback(
    async (input: QuoteFreightInput): Promise<void> => {
      const pedido = buildQuoteRequest(input.plan, input.params);
      if (pedido.status === 'error') {
        setState({ kind: 'invalid', message: pedido.reason });
        return;
      }

      ticket.current += 1;
      const meuTicket = ticket.current;
      setState({ kind: 'quoting' });

      let holidays: string[] = [];
      try {
        holidays = await queryClient.ensureQueryData({
          queryKey: FREIGHT_QUERY_KEYS.businessCalendar.holidays(),
          queryFn: async () =>
            (await businessCalendarService.listAll()).map((row) => row.day),
          staleTime: LEAD_TIME_STALE_TIME_MS,
        });
      } catch {
        holidays = [];
      }

      const resultado = await requestFreightQuote(pedido.request);
      if (meuTicket !== ticket.current) return;

      if (resultado.status === 'failed') {
        setState({ kind: 'failed', ...resultado.failure });
        return;
      }

      const ranking = rankQuotes(resultado.response.options, {
        readyDate: input.params?.readyDate ?? hojeEmSaoPaulo(),
        requestedDate: input.requestedDate ?? null,
        holidays,
      });
      if (meuTicket !== ticket.current) return;

      if (ranking.status === 'error') {
        setState({ kind: 'failed', reason: 'carrier_error', message: ranking.message });
        return;
      }

      setState({
        kind: 'ready',
        quoteId: resultado.response.quote_id,
        computedAt: resultado.response.computed_at,
        ranking,
      });
    },
    [queryClient],
  );

  return { state, quoteFreight, reset };
}