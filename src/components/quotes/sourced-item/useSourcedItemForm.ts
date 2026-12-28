/** Estado do quadro: o valor calculado só vale para o preenchimento que o gerou. */
import { useRef, useState } from 'react';
import { saveSourcedItem, uploadSupplierPhoto } from '@/lib/sourced-item/api';
import {
  emptyForm,
  formInput,
  formProblem,
  parseCount,
  quoteRequestOf,
  type SourcedFormValues,
} from '@/lib/sourced-item/form';
import { buildSourcedQuoteItem } from '@/lib/sourced-item/item';
import { toSourcedItemError } from '@/lib/sourced-item/messages';
import type { SaveResult } from '@/lib/sourced-item/types';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

interface Options {
  organizationId: string;
  userId: string;
  canInformCost: boolean;
  initialName: string;
  onAdd: (item: QuoteItem) => void;
}

interface Priced {
  values: SourcedFormValues;
  result: SaveResult;
  photoPath: string | null;
}

export function useSourcedItemForm({
  organizationId,
  userId,
  canInformCost,
  initialName,
  onAdd,
}: Options) {
  const [values, setValues] = useState(() => emptyForm(initialName));
  const [priced, setPriced] = useState<Priced | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const uploaded = useRef<{ file: File; path: string } | null>(null);
  const current = priced?.values === values ? priced : null;

  const set = (patch: Partial<SourcedFormValues>) => {
    setProblem(null);
    setValues((prev) => ({ ...prev, ...patch }));
  };

  const add = (entry: Priced) =>
    onAdd(
      buildSourcedQuoteItem(
        entry.result,
        parseCount(entry.values.quantity) ?? 1,
        quoteRequestOf(entry.values, entry.photoPath),
      ),
    );

  const photoPath = async (): Promise<string | null> => {
    const { file } = values;
    if (!file) return null;
    if (uploaded.current?.file !== file) {
      uploaded.current = { file, path: await uploadSupplierPhoto(file, userId) };
    }
    return uploaded.current.path;
  };

  const run = async (withCost: boolean, then: (entry: Priced) => void) => {
    const invalid = formProblem(values, withCost);
    if (invalid) {
      setProblem(invalid);
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const path = await photoPath();
      const result = await saveSourcedItem(
        formInput(values, { organizationId, photoPath: path, withCost }),
      );
      then({ values, result, photoPath: path });
    } catch (error) {
      setProblem(toSourcedItemError(error, 'Não foi possível salvar o item.').message);
    } finally {
      setBusy(false);
    }
  };

  return {
    values,
    set,
    busy,
    problem,
    result: current?.result ?? null,
    calculate: () => run(canInformCost, setPriced),
    /** Sem valor do fornecedor: ou Compras já cotou, ou a linha entra em confirmação. */
    askQuote: () =>
      run(false, (entry) => {
        if (entry.result.price_status === 'firme') setPriced(entry);
        else add(entry);
      }),
    add: () => {
      if (current) add(current);
    },
  };
}

export type SourcedItemForm = ReturnType<typeof useSourcedItemForm>;
