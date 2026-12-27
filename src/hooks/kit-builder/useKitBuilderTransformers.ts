/**
 * Kit Builder Transformers
 * Pure functions to transform external DB products into Kit types.
 */

import {
  type KitBox,
  type KitItem,
  type ExternalProductForKit,
  mmToCm,
  calculateVolume,
  extractProductDimensions,
  estimateDefaultDimensions,
  isKnownItemWeight,
} from '@/lib/kit-builder';

// Local equivalents of the external-db helpers, typed against ExternalProductForKit.
// (The shared helpers require the full PromobrindProduct shape, which the kit-builder
// product subset does not satisfy; the logic mirrors `getProductImageUrl`/`getProductPrice`.)
function resolveProductImageUrl(product: ExternalProductForKit): string | null {
  return product.primary_image_url || product.image_url || (product.images?.[0] ?? null);
}

function resolveProductPrice(product: ExternalProductForKit): number | null {
  // Preço do kit = products.sale_price (fonte única; o servidor rejeita qualquer
  // outro valor — migration 20261128220000). Sem sale_price não há preço.
  const price = product.sale_price;
  return typeof price === 'number' && Number.isFinite(price) && price >= 0 ? price : null;
}

function resolveProductMaterial(product: ExternalProductForKit): string | undefined {
  if (product.material) return product.material;
  if (!Array.isArray(product.materials) || product.materials.length === 0) return undefined;

  const firstMaterial = product.materials[0];
  if (typeof firstMaterial === 'string') return firstMaterial;
  if (firstMaterial && typeof firstMaterial === 'object') {
    const candidate =
      (firstMaterial as { name?: string; material?: string }).name ??
      (firstMaterial as { name?: string; material?: string }).material;
    return typeof candidate === 'string' && candidate.trim() ? candidate : undefined;
  }

  return undefined;
}

/** Every material name on the product, not just the first — used for search so a box with several materials is not silently unreachable by any but the first. */
function resolveAllProductMaterials(product: ExternalProductForKit): string[] {
  const names: string[] = [];
  if (product.material) names.push(product.material);
  if (Array.isArray(product.materials)) {
    for (const entry of product.materials) {
      if (typeof entry === 'string') {
        names.push(entry);
      } else if (entry && typeof entry === 'object') {
        const candidate =
          (entry as { name?: string; material?: string }).name ??
          (entry as { name?: string; material?: string }).material;
        if (typeof candidate === 'string' && candidate.trim()) names.push(candidate);
      }
    }
  }
  return Array.from(new Set(names));
}

export function transformToKitBox(product: ExternalProductForKit): KitBox | null {
  // Compatibility requires internal dimensions. External dimensions are useful
  // catalog metadata, but treating them as usable space produces false fits.
  const dimensions =
    product.internal_width_cm && product.internal_height_cm && product.internal_length_cm
      ? {
          width: product.internal_width_cm,
          height: product.internal_height_cm,
          depth: product.internal_length_cm,
        }
      : null;

  if (!dimensions) return null;

  // Guard against zero dimensions
  if (dimensions.width <= 0 || dimensions.height <= 0 || dimensions.depth <= 0) return null;

  const price = resolveProductPrice(product);
  // A missing commercial price is not the same as a free packaging. Do not
  // surface it as R$ 0,00 and let it reach a quote silently.
  if (price === null) return null;

  const volume = calculateVolume(dimensions.width, dimensions.height, dimensions.depth);

  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    imageUrl: resolveProductImageUrl(product),
    price,
    internalWidth: dimensions.width,
    internalHeight: dimensions.height,
    internalDepth: dimensions.depth,
    internalVolume: volume,
    dimensionsKnown: true,
    boxType: product.packing_classification || product.packing_type || undefined,
    material: resolveProductMaterial(product),
    materials: resolveAllProductMaterials(product),
    finish: product.packaging_finish || undefined,
    stock: product.stock_quantity ?? undefined,
    weight: isKnownItemWeight(product.weight_g) ? product.weight_g : undefined,
    // D1 (2026-11-21): o limite estrutural da caixa de brinde vem do catálogo
    // (`products.box_weight_kg`), não de shipping_boxes (caixa de transporte do
    // frete, outro conceito). `box_weight_kg` é a carga útil máxima em kg; em
    // gramas para bater com itemsWeight em validate-composition.ts:50.
    maxWeight:
      typeof product.box_weight_kg === 'number' &&
      Number.isFinite(product.box_weight_kg) &&
      product.box_weight_kg > 0
        ? Math.round(product.box_weight_kg * 1000)
        : undefined,
  };
}

export function transformToKitItem(
  product: ExternalProductForKit,
  category?: string,
): KitItem | null {
  const resolvedCategory = category ?? product.category_name ?? product.category_id ?? undefined;
  const price = resolveProductPrice(product);
  // Same invariant as packaging: catalog metadata without a sale price may be
  // useful elsewhere, but cannot be a priced line in a kit/quote.
  if (price === null) return null;
  let dimensions: { width: number; height: number; depth: number } | null = null;

  const wMm = mmToCm(product.width_mm);
  const hMm = mmToCm(product.height_mm);
  const lMm = mmToCm(product.length_mm);
  if (wMm && hMm && lMm) {
    dimensions = { width: wMm, height: hMm, depth: lMm };
  }

  if (!dimensions) dimensions = extractProductDimensions(product);
  const dimensionsKnown = dimensions !== null;
  if (!dimensions) dimensions = estimateDefaultDimensions(resolvedCategory);

  const volume = calculateVolume(dimensions.width, dimensions.height, dimensions.depth);

  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    imageUrl: resolveProductImageUrl(product),
    price,
    width: dimensions.width,
    height: dimensions.height,
    depth: dimensions.depth,
    volume,
    dimensionsKnown,
    weight: isKnownItemWeight(product.weight_g) ? product.weight_g : undefined,
    material: resolveProductMaterial(product),
    category: resolvedCategory,
    tags: Array.isArray(product.tags) ? product.tags : undefined,
    // 8.035 of the 8.098 kit-builder products declare colours. The composition
    // restriction (`allowed_variant_ids`) is almost never populated, so this
    // flag is what lets the badge offer a colour/size choice.
    hasVariantOptions: Array.isArray(product.colors) && product.colors.length > 0,
    quantity: 1,
    isOptional: false,
    isReplaceable: product.is_replaceable === true,
    // Missing catalog metadata must not be interpreted as permission to print.
    allowsPersonalization: product.allows_personalization === true,
  };
}
