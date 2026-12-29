import { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trophy } from 'lucide-react';
import { ConnectionStatusBadge } from './ConnectionStatusBadge';
import { SecretField } from './SecretField';
import { useSecretsManager } from '@/hooks/admin';
import { useConnectionTester } from '@/hooks/intelligence';
import { ConnectionTimelineDrawer } from './ConnectionTimelineDrawer';
import { LastTestLine, type LastTestInfo } from './LastTestLine';
import { ConnectionTestHistoryPanel } from './ConnectionTestHistoryPanel';
import { RetestButton } from './RetestButton';
import { ConnectionTestDetailsDialog } from './ConnectionTestDetailsDialog';
import { RefreshFromDbButton } from './RefreshFromDbButton';
import { hasSuspiciousLength, getPreflightIssues } from './secretValidators';
import { ConnectionPreflightAlert } from './ConnectionPreflightAlert';
import { TestProgressIndicator, type TestProgressPhase } from './TestProgressIndicator';
import { RetestCooldownSelector } from './RetestCooldownSelector';

export function PromoChampionsTab() {
  const { secrets, list } = useSecretsManager();
  const { test, isTesting, fetchLastTest } = useConnectionTester();
  const [last, setLast] = useState<LastTestInfo | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [phase, setPhase] = useState<TestProgressPhase>('idle');
  const [pendingStartedAt, setPendingStartedAt] = useState<string | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);

  useEffect(() => {
    list();
  }, [list]);

  const hydrate = useCallback(async () => {
    const r = await fetchLastTest('promo_champions');
    setLast(
      r ? { ok: r.ok, tested_at: r.tested_at, latency_ms: r.latency_ms, message: r.message } : null,
    );
  }, [fetchLastTest]);
  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const get = (n: string) => secrets.find((s) => s.name === n);
  const webhookUrl = get('PROMO_CHAMPIONS_QUOTE_WEBHOOK_URL');
  const apiKey = get('QUOTE_SYNC_API_KEY');
  const credsOk = !!apiKey?.has_value;
  const suspicious = hasSuspiciousLength(secrets, ['QUOTE_SYNC_API_KEY']);
  const credsLooksValid = credsOk && !suspicious;
  const preflightIssues = getPreflightIssues(secrets, [
    { name: 'QUOTE_SYNC_API_KEY', label: 'Chave do Promo Champions' },
  ]);
  const canTest = credsLooksValid && preflightIssues.length === 0;
  const status: 'active' | 'error' | 'unconfigured' = !credsOk
    ? 'unconfigured'
    : last?.ok === false
      ? 'error'
      : 'active';

  const onTest = async () => {
    setPhase('running');
    setPendingStartedAt(new Date().toISOString());
    const r = await test('promo_champions');
    setLast({
      ok: r.ok,
      tested_at: r.tested_at ?? new Date().toISOString(),
      latency_ms: r.latency_ms,
      message: r.error ?? r.message,
      status: r.status,
      error_kind: r.error_kind ?? null,
    });
    setHistoryKey((k) => k + 1);
    setPendingStartedAt(null);
    setPhase(r.ok ? 'completed' : 'failed');
  };

  return (
    <Card
      data-retest-scope
      tabIndex={0}
      className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-primary" />
            <CardTitle>Promo Champions</CardTitle>
          </div>
          <ConnectionStatusBadge status={status} />
        </div>
        <CardDescription>
          CRM interno que recebe os orçamentos do Promo Gifts (cliente, itens e gravações).
          Substitui o o CRM interno no envio ao CRM.
        </CardDescription>
      </CardHeader>
      <CardContent className="max-w-2xl space-y-4">
        <SecretField
          label="URL do webhook de orçamentos (opcional)"
          secretName="PROMO_CHAMPIONS_QUOTE_WEBHOOK_URL"
          status={webhookUrl}
          onSaved={list}
          connectionId="promo_champions"
          helperText="Vazio = endereço público do projeto atual do Promo Champions (receive-quote-webhook)."
        />
        <SecretField
          label="Chave de sincronização (x-api-key)"
          secretName="QUOTE_SYNC_API_KEY"
          status={apiKey}
          onSaved={list}
          connectionId="promo_champions"
          helperText="Mesmo valor configurado no Promo Champions (QUOTE_SYNC_API_KEY)."
        />
        <ConnectionPreflightAlert issues={preflightIssues} />
        <div className="flex flex-wrap gap-2 pt-2">
          <Button
            size="sm"
            disabled={isTesting || !canTest}
            title={
              preflightIssues.length > 0
                ? 'Corrija o campo acima antes de testar'
                : !credsOk
                  ? 'Configure a chave do Promo Champions primeiro'
                  : !credsLooksValid
                    ? 'Chave com formato suspeito (comprimento curto) — re-salve antes de testar'
                    : 'Testar conexão'
            }
            onClick={onTest}
          >
            {isTesting ? 'Testando…' : 'Testar conexão (receive-quote-webhook)'}
          </Button>
          <ConnectionTimelineDrawer
            type="promo_champions"
            label="Promo Champions"
            open={timelineOpen}
            onOpenChange={setTimelineOpen}
          />
          <RefreshFromDbButton
            onRefreshed={() => {
              list();
            }}
          />
          <RetestCooldownSelector className="ml-auto" />
        </div>
        <TestProgressIndicator
          phase={phase}
          latencyMs={last?.latency_ms ?? null}
          message={last?.ok ? `HTTP ${last?.status ?? 200}` : (last?.message ?? null)}
          onDismiss={() => setPhase('idle')}
        />
        <LastTestLine
          info={last}
          autoFocusOnFailure
          onClick={last?.tested_at ? () => setDetailsDialogOpen(true) : undefined}
          action={
            <RetestButton
              onRetest={onTest}
              disabled={!canTest}
              cooldownKey="promo_champions"
              disabledReason={
                preflightIssues.length > 0
                  ? 'Corrija os campos sinalizados acima antes de testar'
                  : !credsOk
                    ? 'Configure a chave do Promo Champions primeiro'
                    : 'Chave com formato suspeito — re-salve antes de testar'
              }
            />
          }
        />
        <ConnectionTestHistoryPanel
          type="promo_champions"
          label="Promo Champions"
          refreshKey={historyKey}
          pendingTest={pendingStartedAt ? { startedAt: pendingStartedAt } : null}
        />
        <ConnectionTestDetailsDialog
          open={detailsDialogOpen}
          onOpenChange={setDetailsDialogOpen}
          connectionType="promo_champions"
          connectionLabel="Promo Champions"
          onViewFullHistory={() => setTimelineOpen(true)}
        />
      </CardContent>
    </Card>
  );
}
