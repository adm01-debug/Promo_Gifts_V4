/**
 * useMagazinePublish — fluxo do botão "Finalizar" da revista (status `published`
 * no banco), isolado da página para cada desfecho ser testado sem montar o editor.
 *
 * Contratos testados em `useMagazinePublish.test.ts`:
 *  U1 — publishable=false → toast.error, não chama publishFn.
 *  U2 — reentrada enquanto está em voo → no-op.
 *  U3 — publishFn lança → toast.error com error.message.
 *  U4 — publishFn resolve null → toast.error (RLS/permissão).
 *  U5 — sucesso → toast.success.
 *  U6 — publishing volta a false sempre (finally), mesmo com exceção.
 */

import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { Magazine } from '@/types/magazine';

export interface UseMagazinePublishArgs {
  publishable: boolean;
  publishFn: () => Promise<Magazine | null>;
}

export interface UseMagazinePublishState {
  publishing: boolean;
  publish: () => Promise<void>;
}

export function useMagazinePublish({
  publishable,
  publishFn,
}: UseMagazinePublishArgs): UseMagazinePublishState {
  const [publishing, setPublishing] = useState(false);

  // Ref, não state: a segunda chamada vê a trava antes de qualquer re-render e
  // `publish` não muda de referência a cada clique.
  const publishingRef = useRef(false);

  const publish = useCallback(async () => {
    if (!publishable) {
      toast.error('Não é possível finalizar ainda.', {
        description: 'Complete o título e adicione ao menos um produto antes de finalizar.',
      });
      return;
    }
    if (publishingRef.current) return;

    publishingRef.current = true;
    setPublishing(true);
    try {
      let updated: Magazine | null = null;
      try {
        updated = await publishFn();
      } catch (err) {
        toast.error('Falha ao finalizar a revista.', {
          description:
            err instanceof Error && err.message
              ? `Erro do servidor: ${err.message}`
              : 'Verifique sua conexão e tente novamente.',
        });
        return;
      }

      if (!updated) {
        toast.error('Falha ao finalizar a revista.', {
          description:
            'O UPDATE não retornou dados — a operação pode ter sido bloqueada por permissões (RLS) ou por indisponibilidade do banco. Tente novamente em alguns segundos.',
        });
        return;
      }

      toast.success('Revista finalizada.', {
        description: 'Para mandar ao cliente, use "Enviar PDF ao cliente" na lista de revistas.',
      });
    } finally {
      publishingRef.current = false;
      setPublishing(false);
    }
  }, [publishable, publishFn]);

  return { publishing, publish };
}
