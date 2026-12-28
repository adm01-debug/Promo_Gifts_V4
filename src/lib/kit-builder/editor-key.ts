/**
 * Cada navegação abre um editor novo (ver `KitBuilderRoute`). As entradas que o
 * próprio montador grava no histórico (etapa e percurso) carregam esta chave para
 * voltar e avançar sem remontar o editor nem perder a composição.
 */
export const KIT_EDITOR_KEY_STATE = 'kitEditorKey';

export function readKitEditorKey(state: unknown): string | null {
  if (typeof state !== 'object' || state === null || !(KIT_EDITOR_KEY_STATE in state)) return null;
  const value = state[KIT_EDITOR_KEY_STATE];
  return typeof value === 'string' && value ? value : null;
}
