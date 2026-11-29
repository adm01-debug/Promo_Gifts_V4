/**
 * useDropboxFiles — Hook for browsing Dropbox files via dropbox-list edge function
 */

import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';

export interface DropboxEntry {
  '.tag': 'file' | 'folder';
  name: string;
  path_lower: string;
  path_display: string;
  id: string;
  size?: number;
  client_modified?: string;
  server_modified?: string;
  thumbnail_url?: string;
}

/** Payload de dropbox-list: paginação via cursor (Dropbox list_folder/continue). */
interface DropboxListResponse {
  entries?: DropboxEntry[];
  cursor?: string;
  has_more?: boolean;
  next_page_hint?: string | null;
}

export function useDropboxFiles() {
  const [entries, setEntries] = useState<DropboxEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const [currentPath, setCurrentPath] = useState('');
  const [error, setError] = useState<unknown>(null);
  // BUG-A19: a edge já aceita cursor/has_more; sem guardar o cursor aqui as
  // pastas com mais de uma página apareciam truncadas em silêncio.
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const checkConnection = useCallback(async () => {
    try {
      const { data, error: edgeErr } = await invokeEdge<{ connected?: boolean }>('dropbox-list', {
        body: { action: 'check' },
      });
      if (edgeErr) throw new Error(edgeErr.message);
      setIsConnected(data?.connected || false);
      return data?.connected || false;
    } catch {
      setIsConnected(false);
      return false;
    }
  }, []);

  const listFiles = useCallback(async (path = '') => {
    setIsLoading(true);
    setError(null);
    try {
      const { data, error: edgeErr } = await invokeEdge<DropboxListResponse>(
        'dropbox-list',
        {
          body: { path, action: 'list' },
        },
      );
      if (edgeErr) throw new Error(edgeErr.message);
      setEntries(data?.entries ?? []);
      setCurrentPath(path);
      setCursor(data?.cursor ?? null);
      setHasMore(!!data?.has_more);
      return data?.entries ?? [];
    } catch (err) {
      setError(err);
      setEntries([]);
      setCursor(null);
      setHasMore(false);
      const msg = err instanceof Error ? err.message : 'Erro ao listar arquivos';
      toast.error('Erro Dropbox', { description: msg });
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  /** BUG-A19: busca a próxima página da pasta atual e a anexa ao final da lista. */
  const loadMore = useCallback(async () => {
    if (!cursor || !hasMore || isLoadingMore) return [];
    setIsLoadingMore(true);
    try {
      const { data, error: edgeErr } = await invokeEdge<DropboxListResponse>('dropbox-list', {
        body: { path: currentPath, action: 'list', cursor },
      });
      if (edgeErr) throw new Error(edgeErr.message);
      const next = data?.entries ?? [];
      setEntries((prev) => [...prev, ...next]);
      setCursor(data?.cursor ?? null);
      setHasMore(!!data?.has_more);
      return next;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar mais arquivos';
      toast.error('Erro Dropbox', { description: msg });
      return [];
    } finally {
      setIsLoadingMore(false);
    }
  }, [cursor, hasMore, isLoadingMore, currentPath]);

  const navigateToFolder = useCallback(
    async (folderPath: string) => {
      return listFiles(folderPath);
    },
    [listFiles],
  );

  const navigateUp = useCallback(async () => {
    if (!currentPath) return;
    const parentPath = currentPath.split('/').slice(0, -1).join('/');
    return listFiles(parentPath);
  }, [currentPath, listFiles]);

  const retry = useCallback(async () => {
    if (isConnected === false) {
      const ok = await checkConnection();
      if (ok) await listFiles(currentPath);
      return;
    }
    await listFiles(currentPath);
  }, [checkConnection, currentPath, isConnected, listFiles]);

  return {
    entries,
    isLoading,
    isConnected,
    currentPath,
    error,
    checkConnection,
    listFiles,
    loadMore,
    hasMore,
    isLoadingMore,
    navigateToFolder,
    navigateUp,
    retry,
  };
}
