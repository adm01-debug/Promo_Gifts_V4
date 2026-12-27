/**
 * SiteWatchCard — vigia do site em /admin/status. Fonte: edge `site-watch`, chamada por cron a
 * cada 5 min fora do GitHub Actions.
 */
import { Globe } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type SiteWatchEvent,
  type SiteWatchTarget,
  useSiteWatch,
} from '@/hooks/admin/useSiteWatch';

const TARGET_LABEL: Record<SiteWatchTarget, string> = {
  api: 'Porta de saúde (login e banco)',
  publicacao: 'Última publicação',
  site: 'Site',
};

const KIND_LABEL: Record<SiteWatchEvent['kind'], string> = {
  lembrete: 'continua fora',
  queda: 'caiu',
  volta: 'voltou',
};

const DELIVERY_LABEL: Record<string, string> = {
  enviado: 'e-mail enviado',
  falhou: 'o e-mail não saiu (falha no envio)',
  sem_chave: 'o e-mail não saiu (sem chave da Resend)',
  sem_destino: 'o e-mail não saiu (sem destino configurado)',
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

function Body() {
  const { data, isError, refetch } = useSiteWatch();

  if (isError) {
    return (
      <div role="alert" className="flex items-center justify-between gap-2 text-sm">
        <span className="text-destructive">Falha ao ler a vigia do site.</span>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (!data) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (!data.available) {
    return <p className="text-sm text-muted-foreground">Ainda não disponível.</p>;
  }

  return (
    <div className="space-y-4">
      {!data.emailConfigured && (
        <p className="text-sm text-destructive">
          Os avisos por e-mail não estão saindo: falta a chave da Resend.
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Avisos para: {data.destination ?? 'nenhum destino configurado'}
      </p>
      {data.states.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma verificação ainda.</p>
      ) : (
        <ul className="space-y-2">
          {data.states.map((state) => (
            <li key={state.target} className="flex items-start justify-between gap-2 text-sm">
              <div>
                <p className="font-medium">{TARGET_LABEL[state.target]}</p>
                <p className="text-muted-foreground">
                  {state.last_detail} · conferido {when(state.last_check_at)}
                  {state.status === 'down' &&
                    state.failing_since &&
                    ` · desde ${when(state.failing_since)}`}
                </p>
              </div>
              <Badge variant={state.status === 'down' ? 'destructive' : 'secondary'}>
                {state.status === 'down' ? 'Fora' : 'No ar'}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {data.events.length > 0 && (
        <ul className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
          {data.events.map((event) => (
            <li key={event.id}>
              {when(event.created_at)} · {TARGET_LABEL[event.target]} {KIND_LABEL[event.kind]} ·{' '}
              {DELIVERY_LABEL[event.delivery.email ?? ''] ?? 'sem registro de envio'}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SiteWatchCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Globe className="h-5 w-5" />
          Site no ar e publicação
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Body />
      </CardContent>
    </Card>
  );
}
