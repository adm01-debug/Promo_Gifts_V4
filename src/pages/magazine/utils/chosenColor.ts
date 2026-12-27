import type { Product } from '@/types/product-catalog';

/** Põe a cor escolhida na frente: a revista grava a primeira cor como variante do item. */
export function withChosenColor(product: Product, colorName: string | undefined): Product {
  const chosen = product.colors?.find((c) => c.name === colorName);
  if (!chosen) return product;
  return { ...product, colors: [chosen, ...product.colors.filter((c) => c !== chosen)] };
}
