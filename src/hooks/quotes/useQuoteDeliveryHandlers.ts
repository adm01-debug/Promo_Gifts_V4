import { useCallback } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';

interface DeliveryHandlerDeps {
  setDeliveryMode: (mode: 'data' | 'prazo') => void;
  setDeliveryTime: (value: string) => void;
  setDeliveryDate: (date: Date | undefined) => void;
  setShippingType: (value: string) => void;
  setShippingCost: (value: number) => void;
  shippingCost: number;
}

/** Handlers de entrega e frete do construtor de orçamento (extraídos de useQuoteBuilderState). */
export function useQuoteDeliveryHandlers({
  setDeliveryMode,
  setDeliveryTime,
  setDeliveryDate,
  setShippingType,
  setShippingCost,
  shippingCost,
}: DeliveryHandlerDeps) {
  const handleDeliveryModeChange = useCallback(
    (mode: 'data' | 'prazo') => {
      setDeliveryMode(mode);
      setDeliveryTime('');
      setDeliveryDate(undefined);
    },
    [setDeliveryMode, setDeliveryTime, setDeliveryDate],
  );

  const handleDeliveryDateChange = useCallback(
    (date: Date | undefined) => {
      if (date) {
        // FIX-E07: normalize to LOCAL noon to prevent UTC-midnight dates (returned by some
        // Calendar implementations) from shifting the day in UTC-3 (Brazil) timezone.
        // Without this, a UTC midnight date like 2026-07-15T00:00:00Z would format as
        // July 14 with date-fns (local time), silently storing the wrong day.
        const normalized = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
        setDeliveryDate(normalized);
        setDeliveryTime(`date:${format(normalized, 'yyyy-MM-dd')}`);
      } else {
        setDeliveryDate(undefined);
        setDeliveryTime('');
      }
    },
    [setDeliveryDate, setDeliveryTime],
  );

  const handleShippingTypeChange = useCallback(
    (value: string) => {
      setShippingType(value);
      if (value !== 'fob_pre' && shippingCost !== 0) {
        setShippingCost(0);
      }
      toast.success(
        `Frete alterado para: ${
          value === 'cif' ? 'CIF' : value === 'fob' ? 'FOB' : 'FOB Pré-negociado'
        }`,
        {
          description:
            value === 'fob_pre'
              ? 'Lembre-se de informar o valor acordado.'
              : 'O custo será zerado no orçamento.',
        },
      );
    },
    [shippingCost, setShippingType, setShippingCost],
  );

  return { handleDeliveryModeChange, handleDeliveryDateChange, handleShippingTypeChange };
}
