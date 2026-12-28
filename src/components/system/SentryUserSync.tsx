import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { setSentryUser } from '@/lib/sentry';

/** Liga o erro reportado a quem estava logado (só o identificador interno). */
export function SentryUserSync() {
  const userId = useAuth().user?.id ?? null;
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (userId === sent.current) return;
    sent.current = userId;
    setSentryUser(userId ? { id: userId } : null);
  }, [userId]);

  return null;
}
