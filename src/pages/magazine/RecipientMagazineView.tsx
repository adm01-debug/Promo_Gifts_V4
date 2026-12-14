/**
 * RecipientMagazineView — /r/:code
 *
 * Link da revista por cliente. Registra a abertura no servidor (/api/revista-abrir,
 * que lê cidade/UF/IP reais) e mostra a revista com o leitor público de sempre,
 * sem trocar o endereço: se o cliente repassar o link, a abertura continua ligada
 * a ele (e o vendedor vê "outro aparelho").
 *
 * `acme.promogifts.com.br/<código>` chega aqui por redirecionamento da Vercel
 * (vercel.json → `/r/<código>?s=acme`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { openRecipientLink, reportRecipientProgress } from '@/services/magazineRecipientService';
import { getOrCreateFingerprint } from './hooks/useMagazineReaderState';
import PublicMagazineView from './PublicMagazineView';

const PROGRESS_DEBOUNCE_MS = 1_500;

type State =
  { kind: 'error' | 'invalid' | 'unavailable' } | { kind: 'loading' } | { kind: 'ready'; publicToken: string; openId: string | null };

function localStorageOrNull(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export default function RecipientMagazineView() {
  const { code = '' } = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  const slug = searchParams.get('s');
  const [state, setState] = useState<State>({ kind: 'loading' });
  const maxReported = useRef(-1);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!/^[a-z0-9]{10}$/.test(code)) {
      setState({ kind: 'invalid' });
      return;
    }
    (async () => {
      const result = await openRecipientLink({
        code,
        slug,
        fingerprint: getOrCreateFingerprint(localStorageOrNull()),
        referrer: typeof document !== 'undefined' ? document.referrer : undefined,
      });
      if (cancelled) return;
      setState(
        result.status === 'ok'
          ? { kind: 'ready', publicToken: result.publicToken, openId: result.openId }
          : { kind: result.status },
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [code, slug]);

  const openId = state.kind === 'ready' ? state.openId : null;
  const onPageView = useCallback(
    (pageIndex: number) => {
      if (!openId || pageIndex <= maxReported.current) return;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        maxReported.current = Math.max(maxReported.current, pageIndex);
        void reportRecipientProgress(code, openId, pageIndex);
      }, PROGRESS_DEBOUNCE_MS);
    },
    [code, openId],
  );

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  if (state.kind === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center p-6" aria-busy="true">
        <Skeleton className="h-[70vh] w-full max-w-3xl rounded-xl" />
      </div>
    );
  }

  if (state.kind !== 'ready') {
    const message =
      state.kind === 'error'
        ? 'Não foi possível abrir a revista agora. Tente de novo em alguns instantes.'
        : 'Este link de revista não está mais disponível. Peça um novo link ao seu vendedor.';
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <BookOpen className="h-10 w-10 text-muted-foreground" aria-hidden />
        <h1 className="text-lg font-semibold">Revista indisponível</h1>
        <p
          className="max-w-sm text-sm text-muted-foreground"
          data-testid="recipient-magazine-unavailable"
        >
          {message}
        </p>
      </main>
    );
  }

  return <PublicMagazineView tokenOverride={state.publicToken} onPageView={onPageView} />;
}
