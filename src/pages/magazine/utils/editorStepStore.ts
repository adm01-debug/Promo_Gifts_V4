/**
 * Passo aberto no editor, para o boundary (que fica na rota, fora da página)
 * marcar no relatório de erro em que etapa a falha aconteceu.
 */
let current: { magazineId: string | undefined; step: string } | null = null;

export function reportEditorStep(magazineId: string | undefined, step: string): void {
  current = { magazineId, step };
}

export function editorStepOf(magazineId: string | undefined): string | undefined {
  return current && current.magazineId === magazineId ? current.step : undefined;
}
