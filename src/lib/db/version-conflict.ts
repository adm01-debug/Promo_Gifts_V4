/**
 * Conflito de versão: outra pessoa gravou entre a leitura e o salvamento.
 * O banco responde `PT409`; `40001` é o código antigo, aceito enquanto a troca não chega a todos os lugares.
 */
export function isVersionConflict(error: unknown): boolean {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return code === 'PT409' || code === '40001';
}
