/**
 * SentryConfigCard — estado do monitoramento de erros em /admin/status.
 *
 * O monitoramento é ligado por variável de ambiente da Vercel. Quando ela some (ou
 * fica com formato inválido), o app roda sem registrar erro nenhum e ninguém
 * percebe — era exatamente o caso antes deste cartão: o Sentry estava ligado, mas
 * sem sinal nenhum quando deixava de estar.
 */
import { Radio, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getSentryConfigStatus } from '@/lib/sentry';

const REASON_TEXT: Record<'invalid' | 'missing', string> = {
  missing:
    'A variável VITE_SENTRY_DSN não está no ambiente deste build. Erros de produção não são registrados.',
  invalid:
    'VITE_SENTRY_DSN está presente mas com formato inválido para o SDK Sentry 8.x (a chave não pode ter hífens).',
};

export function SentryConfigCard() {
  const status = getSentryConfigStatus();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Radio className="h-5 w-5" />
            Monitoramento de erros
          </CardTitle>
          {status.configured ? (
            <Badge className="border-success/30 bg-success/15 text-success">Ativo</Badge>
          ) : (
            <Badge className="border-destructive/30 bg-destructive/15 text-destructive">
              Desligado
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {status.configured ? (
          <p className="text-sm text-muted-foreground">
            Sentry/GlitchTip configurado neste ambiente: erros do app são enviados pelo túnel
            próprio da aplicação.
          </p>
        ) : (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <div className="space-y-1 text-sm">
              <p className="font-medium text-destructive">
                {status.reason ? REASON_TEXT[status.reason] : REASON_TEXT.missing}
              </p>
              <p className="text-muted-foreground">
                Corrigir em Vercel → Environment Variables (Production) e refazer o deploy. Enquanto
                isso, falhas de produção só aparecem nos logs do navegador.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
