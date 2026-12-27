import { useEffect, useRef } from 'react';
import { useCustomKitPersistence } from '@/hooks/kit-builder/useCustomKitPersistence';

/**
 * Registra o uso quando um kit salvo é aberto: é o que alimenta a ordenação
 * "Usados recentemente" da biblioteca. `scope` é `usuário:kit`.
 */
export function useKitMarkUsed(scope: string | null) {
  const { bumpLastUsed } = useCustomKitPersistence();
  const markedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!scope || markedRef.current === scope) return;
    markedRef.current = scope;
    const kitId = scope.slice(scope.indexOf(':') + 1);
    // Os testes da tela substituem o hook de persistência sem este método.
    bumpLastUsed?.(kitId);
  }, [scope, bumpLastUsed]);
}
