/**
 * batch-outcome — placar da fila de variações do Magic Up.
 *
 * `handleGenerate` engolia os próprios erros (toast + catch sem relançar), então
 * o loop da fila nunca falhava e o vendedor recebia "Fila de variações
 * concluída" mesmo com 100% das imagens falhando.
 */
import type { MagicUpGenerationResult } from '@/pages/magic-up/magicUpStrategy';

export type BatchToastKind = 'error' | 'success' | 'warning';

export interface BatchOutcomeToast {
  kind: BatchToastKind;
  message: string;
  description?: string;
}

function failedLabelsOf(
  labels: readonly string[],
  results: readonly (MagicUpGenerationResult | undefined)[],
): string[] {
  return labels.filter((_, index) => !results[index]?.ok);
}

function firstErrorOf(results: readonly (MagicUpGenerationResult | undefined)[]): string | null {
  for (const result of results) {
    if (result && !result.ok && result.error) return result.error;
  }
  return null;
}

/** Variações que ficaram sem imagem — usado também para marcar a fila. */
export function listFailedBatchLabels(
  labels: readonly string[],
  results: readonly (MagicUpGenerationResult | undefined)[],
): string[] {
  return failedLabelsOf(labels, results);
}

export function summarizeBatchOutcome(
  labels: readonly string[],
  results: readonly (MagicUpGenerationResult | undefined)[],
): BatchOutcomeToast {
  const total = labels.length;
  if (total === 0) {
    return { kind: 'warning', message: 'Fila de variações vazia' };
  }

  const ok = results.filter((result) => result?.ok).length;
  const failed = failedLabelsOf(labels, results);
  const firstError = firstErrorOf(results);

  if (ok === total) {
    return { kind: 'success', message: `Fila de variações concluída: ${ok} de ${total} geradas` };
  }

  if (ok === 0) {
    return {
      kind: 'error',
      message: `Nenhuma das ${total} variações foi gerada`,
      description: firstError ?? `Sem imagem: ${failed.join(', ')}`,
    };
  }

  return {
    kind: 'warning',
    message: `${ok} de ${total} variações geradas`,
    description: [
      `Sem imagem: ${failed.join(', ')}`,
      firstError ? `Último erro: ${firstError}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
  };
}
