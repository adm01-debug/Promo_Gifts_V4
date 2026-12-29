import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import type { KitBox, KitItem } from '@/lib/kit-builder';
import { buildKitRevalidationMessages } from '@/lib/kit-builder/revalidation-messages';
import { validateKitPricesForQuote } from '@/hooks/kit-builder/useKitPriceValidation';
import { validateKitStockForQuote } from '@/hooks/kit-builder/useKitStockValidation';
import { useKitMarkUsed } from '@/hooks/kit-builder/useKitMarkUsed';
import { logger } from '@/lib/logger';

/**
 * Ao abrir um kit salvo, confere preço e estoque no catálogo atual e avisa.
 *
 * Roda uma vez por kit aberto: `scope` identifica usuário + kit. Sem linhas não
 * há o que conferir, então nem consulta.
 */
export function useKitOpenRevalidation({
  scope,
  box,
  items,
  kitQuantity,
}: {
  scope: string | null;
  box: KitBox | null;
  items: KitItem[];
  kitQuantity: number;
}) {
  const checkedRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  useKitMarkUsed(scope);

  // Só descarta o aviso se a tela fechou; mudar items/box durante a consulta não pode perdê-lo.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!scope) return;
    if (checkedRef.current === scope) return;
    if (!box && items.length === 0) return;
    checkedRef.current = scope;

    void (async () => {
      try {
        const [price, stock] = await Promise.all([
          validateKitPricesForQuote(box, items),
          validateKitStockForQuote(items, box, kitQuantity),
        ]);
        if (!mountedRef.current) return;

        const messages = buildKitRevalidationMessages({
          price,
          stockAlerts: stock?.alerts ?? [],
        });
        for (const message of messages) {
          toast.warning(message.title, { description: message.description, duration: 10_000 });
        }
      } catch (err) {
        logger.warn('[kit-builder] Open revalidation failed:', scope, err);
      }
    })();
  }, [scope, box, items, kitQuantity]);
}
