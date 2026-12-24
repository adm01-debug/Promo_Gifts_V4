import { lazy } from 'react';

// ── Lazy dialog imports — carregados apenas na primeira abertura ──────────────
export const AddToCollectionModal = lazy(() =>
  import('@/components/collections/AddToCollectionModal').then((m) => ({
    default: m.AddToCollectionModal,
  })),
);
export const ProductQuickView = lazy(() =>
  import('./ProductQuickView').then((m) => ({ default: m.ProductQuickView })),
);
export const VariantPickerDialog = lazy(() =>
  import('./VariantPickerDialog').then((m) => ({ default: m.VariantPickerDialog })),
);
export const CartSelectorDialog = lazy(() =>
  import('@/components/cart/CartSelectorDialog').then((m) => ({ default: m.CartSelectorDialog })),
);
export const CartCompanyPickerDialog = lazy(() =>
  import('@/components/cart/CartCompanyPickerDialog').then((m) => ({
    default: m.CartCompanyPickerDialog,
  })),
);
export const SharePreviewDialog = lazy(() =>
  import('./share/SharePreviewDialog').then((m) => ({ default: m.SharePreviewDialog })),
);
