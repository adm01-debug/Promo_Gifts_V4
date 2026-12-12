import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSecretsManager } from '@/hooks/admin';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface CredentialsChangedBannerProps {
  /** Callback executed in parallel with cache invalidation + secret list refresh. */
  onRefreshed?: () => Promise<void> | void;
}

interface PendingChange {
  count: number;
  lastEvent: 'DELETE' | 'INSERT' | 'UPDATE';
  lastName: string | null;
  lastAt: number;
}

/**
 * Detecta mudanças em `public.integration_credentials` e exibe uma faixa de
 * aviso com um botão de atualização imediata. Garante que a UI do
 * /admin/conexoes reflete o estado real do banco sem depender do refresh manual.
 *
 * L104: a tabela NÃO está na publicação `supabase_realtime` e não deve entrar —
 * o payload do postgres_changes carrega a linha inteira, inclusive
 * `secret_value`, e credencial não vai para o navegador por broadcast. Por isso
 * a detecção é por polling de `secret_name`/`updated_at` (RLS: só admin lê).
 */
export function CredentialsChangedBanner({ onRefreshed }: CredentialsChangedBannerProps) {
  const { refreshCache, list } = useSecretsManager();
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const onRefreshedRef = useRef(onRefreshed);

  useEffect(() => {
    onRefreshedRef.current = onRefreshed;
  }, [onRefreshed]);

  useEffect(() => {
    const POLL_MS = 60_000;
    let cancelled = false;
    let previous: Map<string, string> | null = null;

    const poll = async () => {
      const { data, error } = await supabase
        .from('integration_credentials')
        .select('secret_name, updated_at');
      if (cancelled || error) return;

      const next = new Map<string, string>();
      for (const row of (data ?? []) as Array<{
        secret_name: string | null;
        updated_at: string | null;
      }>) {
        if (row.secret_name) next.set(row.secret_name, row.updated_at ?? '');
      }

      const before = previous;
      previous = next;
      if (!before) return; // primeira leitura só semeia o retrato atual

      const changes: Array<{ name: string; event: PendingChange['lastEvent'] }> = [];
      for (const [name, updatedAt] of next) {
        if (!before.has(name)) changes.push({ name, event: 'INSERT' });
        else if (before.get(name) !== updatedAt) changes.push({ name, event: 'UPDATE' });
      }
      for (const name of before.keys()) {
        if (!next.has(name)) changes.push({ name, event: 'DELETE' });
      }
      if (changes.length === 0) return;

      const last = changes[changes.length - 1];
      setPending((prev) => ({
        count: (prev?.count ?? 0) + changes.length,
        lastEvent: last.event,
        lastName: last.name,
        lastAt: Date.now(),
      }));
    };

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, POLL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    const startedAt = Date.now();
    try {
      const [cacheRes, listRes, hookRes] = await Promise.allSettled([
        refreshCache(),
        list(),
        Promise.resolve().then(() => onRefreshedRef.current?.()),
      ]);
      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
      const cacheOk = cacheRes.status === 'fulfilled' && cacheRes.value.ok;
      const listOk = listRes.status === 'fulfilled';
      const hookOk = hookRes.status === 'fulfilled';
      const credCount = listOk && Array.isArray(listRes.value) ? listRes.value.length : 0;
      const okCount = [cacheOk, listOk, hookOk].filter(Boolean).length;

      if (okCount === 3) {
        toast.success('Status e cards atualizados', {
          description: `Cache invalidado · ${credCount} credenciais relidas (${elapsed}s)`,
        });
        setPending(null);
      } else {
        toast.warning('Atualização parcial', {
          description: `Algumas operações falharam (${elapsed}s)`,
        });
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, refreshCache, list]);

  if (!pending) return null;

  const eventLabel =
    pending.lastEvent === 'INSERT'
      ? 'criada'
      : pending.lastEvent === 'DELETE'
        ? 'removida'
        : 'alterada';

  const description =
    pending.count === 1
      ? `Credencial ${pending.lastName ? `"${pending.lastName}" ` : ''}${eventLabel} no banco.`
      : `${pending.count} alterações detectadas em credenciais (última: ${pending.lastName ?? '—'}, ${eventLabel}).`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm"
    >
      <RefreshCw
        className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">Credenciais alteradas no banco</p>
        <p className="truncate text-xs text-muted-foreground">{description}</p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="default"
        onClick={() => {
          handleRefresh();
        }}
        disabled={isRefreshing}
        aria-label="Recarregar status e cards agora"
      >
        {isRefreshing ? (
          <Loader2 className="mr-1 h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="mr-1 h-4 w-4" />
        )}
        {isRefreshing ? 'Atualizando…' : 'Atualizar agora'}
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-7 w-7"
        onClick={() => setPending(null)}
        aria-label="Dispensar aviso"
        disabled={isRefreshing}
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
