/**
 * GUARD: `v_products_public` devolve `cost_price` e `suggested_price` como NULL. Na edição, vazio
 * significa "não carregado", não "apagar": enviar null apagava o valor e ainda travava o campo
 * contra o sync do fornecedor (trigger fn_products_capture_manual_edits).
 */
export function precosParaSalvar(
  isEdit: boolean,
  custo: number | null,
  sugerido: number | null | undefined,
): { cost_price?: number | null; suggested_price?: number | null } {
  if (!isEdit) return { cost_price: custo, suggested_price: sugerido ?? null };
  return {
    ...(custo === null ? {} : { cost_price: custo }),
    ...(sugerido ? { suggested_price: sugerido } : {}),
  };
}
