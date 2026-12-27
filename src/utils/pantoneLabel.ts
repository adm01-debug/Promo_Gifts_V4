/** Nome da cor no documento: o Pantone detectado é sugestão até o vendedor confirmar. */
export function pantoneDocumentName(color: {
  name?: string;
  selectedPantone?: string;
  pantoneMatch?: { pantoneCode?: string };
  confirmed?: boolean;
}): string {
  const code = color.selectedPantone || color.pantoneMatch?.pantoneCode;
  if (!code) return color.name ?? '';
  return color.confirmed ? code : `${code} (sugestão)`;
}
