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
  /** Árvore já ocupada por rascunho recuperado: não injeta o produto da URL. */
  isDraftRecovered: () => boolean = () => false,
) {
  // Ref: o efeito só roda quando o produto/kit da URL muda, não a cada callback novo.
  const actions = useRef({ addItem, setKitName, isDraftRecovered });
  actions.current = { addItem, setKitName, isDraftRecovered };
  useEffect(() => {
    if (!productIdParam || kitIdParam) return;
    // Rascunho recuperado tem prioridade: misturar o produto da URL nele
    // grava em cima do kit que o cliente deixou na tela.
    let active = true;
    (async () => {
      try {
        const result = await dbInvoke<ExternalProductForKit>({
          table: 'products',
          operation: 'select',
          filters: { id: productIdParam },
          limit: 1,
        });
        if (!active) return;
        const product = result.records?.[0];
        if (!product) {
          toast.error('Produto indisponível', {
            description: 'Este produto não está mais no catálogo.',
          });
          return;
        }
        const kitItem = transformToKitItem(product);
        if (!kitItem) {
          // Com rascunho aberto o produto da URL é coadjuvante: não alarma.
          if (!actions.current.isDraftRecovered()) {
            toast.error('Produto indisponível', {
              description: 'Este produto não possui preço comercial disponível para o kit.',
            });
          }
          return;
        }
        // O rascunho pode ter chegado enquanto o produto carregava.
        if (actions.current.isDraftRecovered()) return;
        actions.current.addItem(kitItem);
        actions.current.setKitName(product.name || '');
      } catch (err) {
        logger.warn('[kit-builder] Failed to load product:', err);
        toast.error('Não foi possível carregar o produto', {
          description: 'Tente novamente em instantes.',
        });
      }
    })();
    return () => {
      active = false;
    };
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
