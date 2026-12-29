import { useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { dbInvoke } from '@/lib/db/postgrest';
import { logger } from '@/lib/logger';
import { transformToKitItem } from '@/hooks/kit-builder';
import type { ExternalProductForKit } from '@/lib/kit-builder';

type KitItemInput = NonNullable<ReturnType<typeof transformToKitItem>>;

/** Abre /montar-kit?product=X já com o produto como primeiro item do kit. */
export function useKitProductParam(
  productIdParam: string | null,
  kitIdParam: string | null,
  addItem: (item: KitItemInput) => void,
  setKitName: (name: string) => void,
  /** Um rascunho recuperado já traz a composição: o produto da URL não entra em cima. */
  draftRestored?: () => boolean,
) {
  // Ref: o efeito só deve rodar quando o produto/kit da URL muda, não a cada novo callback.
  const actions = useRef({ addItem, setKitName, draftRestored });
  actions.current = { addItem, setKitName, draftRestored };
  useEffect(() => {
    if (productIdParam && !kitIdParam) {
      (async () => {
        try {
          const result = await dbInvoke<ExternalProductForKit>({
            table: 'products',
            operation: 'select',
            filters: { id: productIdParam },
            limit: 1,
          });
          if (actions.current.draftRestored?.()) return;
          const product = result.records?.[0];
          if (!product) {
            toast.error('Produto indisponível', {
              description: 'Ele saiu do catálogo ou o link está incorreto. Escolha outro item.',
            });
            return;
          }
          const kitItem = transformToKitItem(product);
          if (!kitItem) {
            toast.error('Este produto não possui preço comercial disponível para o kit.');
            return;
          }
          actions.current.addItem(kitItem);
          actions.current.setKitName(product.name || '');
        } catch (err) {
          logger.warn('[kit-builder] Failed to load product:', err);
          toast.error('Não foi possível carregar o produto', {
            description: 'Verifique sua conexão e adicione o item pelo catálogo.',
          });
        }
      })();
    }
  }, [productIdParam, kitIdParam]);
}

/** Confete quando o kit passa a ser válido (respeita prefers-reduced-motion). */
export function useKitValidConfetti(isValid: boolean, itemCount: number, color?: string) {
  const kitBecameValidRef = useRef(false);
  useEffect(() => {
    const isNewlyValid = isValid && !kitBecameValidRef.current;
    kitBecameValidRef.current = isValid;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isNewlyValid || itemCount === 0 || reducedMotion) return;
    confetti({
      particleCount: 60,
      spread: 70,
      origin: { y: 0.85, x: 0.5 },
      colors: [color || '#3B82F6'],
    });
  }, [color, isValid, itemCount]);
}
