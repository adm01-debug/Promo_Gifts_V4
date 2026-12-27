import { useEffect, useRef, type MutableRefObject } from 'react';
import { useCustomizationPriceCalculator } from '@/hooks/simulation/useCustomizationPrice';
import type { PersonalizationItem } from '@/types/customization';

const DEBOUNCE_MS = 400;

interface RepriceOnQuantityOptions {
  quantity: number;
  productId: string;
  /** Quantas gravações vieram prontas: muda quando a tela carrega um item salvo. */
  initialCount: number;
  pricesRef: MutableRefObject<Map<string, PersonalizationItem>>;
  /** Chamado depois que algum preço em `pricesRef` mudou. */
  onRepriced: () => void;
}

/**
 * Gravações confirmadas com outra quantidade: recalcula o preço da faixa e avisa.
 * Se o editor fechar antes do debounce, o recálculo pendente roda mesmo assim.
 */
export function useRepriceOnQuantity({
  quantity,
  productId,
  initialCount,
  pricesRef,
  onRepriced,
}: RepriceOnQuantityOptions) {
  const { calculatePrice } = useCustomizationPriceCalculator();
  const onRepricedRef = useRef(onRepriced);
  onRepricedRef.current = onRepriced;

  const generationRef = useRef(0);
  const pendingRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const generation = ++generationRef.current;
    pendingRef.current = null;
    const stale = Array.from(pricesRef.current.values()).filter(
      (item) => item.price?.quantidade !== undefined && item.price.quantidade !== quantity,
    );
    if (quantity <= 0 || stale.length === 0) return;

    const run = async () => {
      const results = await Promise.all(
        stale.map(async (item) => ({
          item,
          price: await calculatePrice({
            areaId: item.techniqueId,
            quantidade: quantity,
            numCores: item.numberOfColors,
            larguraCm: item.width ?? null,
            alturaCm: item.height ?? null,
          }),
        })),
      );
      if (generationRef.current !== generation) return;

      let changed = false;
      results.forEach(({ item, price }) => {
        const current = pricesRef.current.get(item.locationCode);
        if (!price || current?.techniqueId !== item.techniqueId) return;
        pricesRef.current.set(item.locationCode, { ...current, price });
        changed = true;
      });
      if (changed) onRepricedRef.current();
    };

    let fired = false;
    const timer = setTimeout(() => {
      fired = true;
      void run();
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      if (!fired) pendingRef.current = run;
    };
  }, [quantity, productId, initialCount, calculatePrice, pricesRef]);

  // Desmontagem (editor fechado): executa o recálculo que ainda estava no debounce.
  useEffect(
    () => () => {
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending) void pending();
    },
    [],
  );
}
