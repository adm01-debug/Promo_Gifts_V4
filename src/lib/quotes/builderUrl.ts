/**
 * Limpa a query depois do pré-preenchimento do orçamento, mas guarda `productId`:
 * o botão da página do produto navega com `?productId=<id>`, e apagar o parâmetro
 * fazia o F5 perder o produto e o link compartilhado abrir vazio.
 */
export function cleanPrefillUrl(pathname: string, productId?: string | null): void {
  const query = productId ? `?${new URLSearchParams({ productId })}` : '';
  window.history.replaceState({}, document.title, `${pathname}${query}`);
}
