/**
 * Painel de creditos do gerador de mockup (/admin/prompts-ia).
 *
 * Porta de entrada das 5 tabelas que existiam no banco sem nenhuma tela:
 * `mockup_credits`, `mockup_credit_transactions`, `mockup_generation_jobs`,
 * `mockup_templates` e `mockup_approval_links` (medido em 09/12/2026: todas
 * citadas em UM unico arquivo de `src/`, o types.ts gerado).
 *
 * Escrita: so pelas RPCs `fn_admin_mockup_credits_*` (SECURITY DEFINER com
 * guard `is_admin_or_above`) da migration
 * 20261209171000_mockup_job_e_credito_porta_de_entrada. A rota ja esta sob
 * `<DevRoute>`, entao o gate de papel aqui e o do banco.
 *
 * Nao toca em `src/hooks/mockup/` nem `src/components/mockup/`: as PRs abertas
 * #4700, #4662, #4493, #4638, #4635, #4788, #4642 e #4566 estao nesses
 * arquivos (regra 3 do AGENTS.md).
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, Coins, Gauge, RotateCcw, Wallet } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useAjustarCreditoMockup,
  useDefinirLimitesMockup,
  useMockupCreditosPainel,
  useMockupExtrato,
  useMockupJobsRecentes,
  useMockupLinksAprovacao,
  useMockupTemplates,
  useResetarLimitesMockup,
} from '@/hooks/admin/useMockupCreditos';
import {
  describeMockupCreditosError,
  formatarLimite,
  formatarReais,
  percentualDia,
  percentualMes,
  resetAtrasado,
  resumirMockupCreditos,
  semLimite,
  type MockupCreditoRow,
} from '@/lib/mockup/creditos';

import { AjusteSaldoDialog, LimitesDialog } from './MockupCreditosDialogs';

function dataCurta(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  alerta,
}: {
  icon: typeof Coins;
  label: string;
  value: string;
  hint: string;
  alerta?: boolean;
}) {
  return (
    <div className={`rounded-lg border bg-card p-3 ${alerta ? 'border-destructive/50' : ''}`}>
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className={`mt-1 font-display text-xl font-bold ${alerta ? 'text-destructive' : ''}`}>
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function LinhaConta({
  row,
  hojeISO,
  onAjustar,
  onLimites,
}: {
  row: MockupCreditoRow;
  hojeISO: string;
  onAjustar: () => void;
  onLimites: () => void;
}) {
  const pctDia = percentualDia(row);
  const pctMes = percentualMes(row);
  const atrasado = resetAtrasado(row, hojeISO);
  return (
    <TableRow data-testid="linha-credito-mockup">
      <TableCell>
        <span className="block max-w-[18rem] truncate text-sm font-medium">
          {row.email ?? '(sem e-mail)'}
        </span>
        <span className="block font-mono text-[11px] text-muted-foreground">
          {row.userId.slice(0, 8)}
        </span>
      </TableCell>
      <TableCell className="text-right text-sm font-medium">{formatarReais(row.balance)}</TableCell>
      <TableCell className="text-right text-sm">
        {formatarReais(row.currentDaySpent)}
        <span className="block text-[11px] text-muted-foreground">
          de {formatarLimite(row.dailyLimit)}
          {pctDia !== null ? ` · ${pctDia}%` : ''}
        </span>
      </TableCell>
      <TableCell className="text-right text-sm">
        {formatarReais(row.currentMonthSpent)}
        <span className="block text-[11px] text-muted-foreground">
          de {formatarLimite(row.monthlyLimit)}
          {pctMes !== null ? ` · ${pctMes}%` : ''}
        </span>
      </TableCell>
      <TableCell className="text-right text-sm">
        {row.jobsTotal.toLocaleString('pt-BR')}
        <span className="block text-[11px] text-muted-foreground">
          {formatarReais(row.jobsCustoEstimado)}
        </span>
      </TableCell>
      <TableCell className="text-sm">
        {dataCurta(row.ultimoJob)}
        {atrasado && (
          <Badge variant="destructive" className="ml-1 align-middle text-[10px]">
            reset atrasado
          </Badge>
        )}
        {semLimite(row) && (
          <Badge variant="outline" className="ml-1 align-middle text-[10px]">
            sem teto
          </Badge>
        )}
      </TableCell>
      <TableCell className="text-right">
        <Button size="sm" variant="outline" onClick={onAjustar} data-testid="abrir-ajuste-credito">
          Ajustar
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="ml-1"
          onClick={onLimites}
          data-testid="abrir-limites-credito"
        >
          Limites
        </Button>
      </TableCell>
    </TableRow>
  );
}

export function MockupCreditosPanel() {
  const hojeISO = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const contas = useMockupCreditosPainel();
  const jobs = useMockupJobsRecentes();
  const extrato = useMockupExtrato();
  const templates = useMockupTemplates();
  const links = useMockupLinksAprovacao();

  const ajustar = useAjustarCreditoMockup();
  const limites = useDefinirLimitesMockup();
  const resetar = useResetarLimitesMockup();

  const [contaAjuste, setContaAjuste] = useState<MockupCreditoRow | null>(null);
  const [contaLimites, setContaLimites] = useState<MockupCreditoRow | null>(null);

  const rows = useMemo(() => contas.data ?? [], [contas.data]);
  const resumo = useMemo(() => resumirMockupCreditos(rows, hojeISO), [rows, hojeISO]);

  return (
    <Card data-testid="painel-creditos-mockup">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-primary" />
            Créditos do gerador de mockup
          </CardTitle>
          <CardDescription>
            Saldo, limites e consumo de IA por usuário. O custo estimado só existe desde que cada
            mockup gerado passou a abrir um job — a cobrança segue desligada.
          </CardDescription>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={resetar.isPending}
          onClick={() => resetar.mutate()}
          data-testid="resetar-limites-mockup"
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          {resetar.isPending ? 'Resetando…' : 'Rodar reset agora'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {contas.isError && (
          <p
            data-testid="erro-painel-creditos-mockup"
            className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {describeMockupCreditosError(contas.error)}
          </p>
        )}

        {contas.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            <Kpi
              icon={Wallet}
              label="Contas"
              value={resumo.contas.toLocaleString('pt-BR')}
              hint={`${formatarReais(resumo.saldoTotal)} em saldo`}
            />
            <Kpi
              icon={Coins}
              label="Gasto no mês"
              value={formatarReais(resumo.gastoMes)}
              hint={`${formatarReais(resumo.gastoDia)} hoje`}
            />
            <Kpi
              icon={Gauge}
              label="Jobs"
              value={resumo.jobs.toLocaleString('pt-BR')}
              hint={`${formatarReais(resumo.custoEstimado)} estimados`}
            />
            <Kpi
              icon={AlertTriangle}
              label="No limite do dia"
              value={resumo.noLimiteDiario.toLocaleString('pt-BR')}
              hint="contas que já bateram o teto diário"
              alerta={resumo.noLimiteDiario > 0}
            />
            <Kpi
              icon={AlertTriangle}
              label="Sem teto"
              value={resumo.semLimite.toLocaleString('pt-BR')}
              hint="nem limite diário nem mensal"
            />
            <Kpi
              icon={CalendarClock}
              label="Reset atrasado"
              value={resumo.resetAtrasado.toLocaleString('pt-BR')}
              hint="gasto de dia anterior ainda somado"
              alerta={resumo.resetAtrasado > 0}
            />
          </div>
        )}

        {!contas.isLoading && rows.length === 0 && !contas.isError && (
          <p data-testid="vazio-creditos-mockup" className="text-sm text-muted-foreground">
            Nenhuma conta de crédito de mockup. A conta nasce no primeiro job do usuário, ou aqui
            mesmo em um ajuste de saldo.
          </p>
        )}

        {rows.length > 0 && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuário</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  <TableHead className="text-right">Hoje</TableHead>
                  <TableHead className="text-right">Mês</TableHead>
                  <TableHead className="text-right">Jobs</TableHead>
                  <TableHead>Último job</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <LinhaConta
                    key={row.userId}
                    row={row}
                    hojeISO={hojeISO}
                    onAjustar={() => setContaAjuste(row)}
                    onLimites={() => setContaLimites(row)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Tabs defaultValue="jobs">
          <TabsList>
            <TabsTrigger value="jobs">Jobs ({jobs.data?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="extrato">Extrato ({extrato.data?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="templates">Templates ({templates.data?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="links">Aprovações ({links.data?.length ?? 0})</TabsTrigger>
          </TabsList>

          <TabsContent value="jobs" className="mt-3 space-y-1">
            {(jobs.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nenhum job ainda. Cada mockup gerado abre um job desde a migration.
              </p>
            )}
            {(jobs.data ?? []).map((j) => (
              <div
                key={j.id}
                data-testid="linha-job-mockup"
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">
                  {j.productName}
                  <span className="ml-1 text-xs text-muted-foreground">{j.techniqueName}</span>
                </span>
                <Badge variant={j.status === 'completed' ? 'secondary' : 'outline'}>
                  {j.status}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {j.completedMockups ?? 0}/{j.totalMockups} · {formatarReais(j.estimatedCost)} ·{' '}
                  {dataCurta(j.createdAt)}
                </span>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="extrato" className="mt-3 space-y-1">
            {(extrato.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">Sem lançamentos de crédito.</p>
            )}
            {(extrato.data ?? []).map((t) => (
              <div
                key={t.id}
                data-testid="linha-extrato-mockup"
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
              >
                <Badge variant={t.type === 'grant' ? 'secondary' : 'outline'}>{t.type}</Badge>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {t.description ?? '—'}
                </span>
                <span className="text-xs">
                  {formatarReais(t.amount)} → {formatarReais(t.balanceAfter)} ·{' '}
                  {dataCurta(t.createdAt)}
                </span>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="templates" className="mt-3 space-y-1">
            {(templates.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nenhum template cadastrado. `usage_count` só cresce quando existe job.
              </p>
            )}
            {(templates.data ?? []).map((t) => (
              <div
                key={t.id}
                data-testid="linha-template-mockup"
                className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">{t.name}</span>
                {t.isFeatured && <Badge variant="secondary">destaque</Badge>}
                {!t.isActive && <Badge variant="outline">inativo</Badge>}
                <span className="text-xs text-muted-foreground">{t.usageCount} uso(s)</span>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="links" className="mt-3 space-y-1">
            {(links.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nenhum link de aprovação de cliente. O fluxo público é a próxima fatia; aqui fica a
                visibilidade de quem já existe.
              </p>
            )}
            {(links.data ?? []).map((l) => (
              <div
                key={l.id}
                data-testid="linha-link-mockup"
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
              >
                <span className="font-mono text-xs">{l.jobId.slice(0, 8)}</span>
                <Badge variant={l.isActive ? 'secondary' : 'outline'}>
                  {l.approvedAt ? 'aprovado' : l.rejectedAt ? 'recusado' : 'aberto'}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {l.currentUses}/{l.maxUses ?? '∞'} usos · {l.accessCount} acesso(s) ·{' '}
                  {dataCurta(l.createdAt)}
                </span>
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </CardContent>

      <AjusteSaldoDialog
        conta={contaAjuste}
        pendente={ajustar.isPending}
        onFechar={() => setContaAjuste(null)}
        onConfirmar={(delta, motivo) => {
          if (!contaAjuste) return;
          ajustar.mutate(
            { userId: contaAjuste.userId, delta, motivo },
            { onSuccess: () => setContaAjuste(null) },
          );
        }}
      />
      <LimitesDialog
        conta={contaLimites}
        pendente={limites.isPending}
        onFechar={() => setContaLimites(null)}
        onConfirmar={(diario, mensal) => {
          if (!contaLimites) return;
          limites.mutate(
            { userId: contaLimites.userId, dailyLimit: diario, monthlyLimit: mensal },
            { onSuccess: () => setContaLimites(null) },
          );
        }}
      />
    </Card>
  );
}
