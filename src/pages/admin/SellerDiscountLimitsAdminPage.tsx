/**
 * SellerDiscountLimitsAdminPage — Tela admin para configurar `seller_discount_limits`
 * e visualizar o impacto direto nas `discount_approval_requests`.
 *
 * Estrutura:
 *  • Header explicativo + regras gerais (como o limite afeta o fluxo)
 *  • Tabela de vendedores: limite editável, notas, métricas de impacto (pendentes/aprovadas/negadas)
 *  • Painel de requisições recentes que excederam o limite
 */
import { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageSEO } from '@/components/seo/PageSEO';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { type ImpactRow, type SellerRow, SellerDiscountLimitRow } from './SellerDiscountLimitRow';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Percent,
  ShieldAlert,
  Info,
  ArrowLeft,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { CommercialRulesCard } from '@/components/admin/CommercialRulesCard';
import { DEFAULT_COMMERCIAL_RULES, useCommercialRules } from '@/hooks/quotes/useCommercialRules';

const DEFAULT_LIMIT = DEFAULT_COMMERCIAL_RULES.defaultDiscountPercent;

interface ExceededRequest {
  id: string;
  seller_id: string;
  requested_discount_percent: number;
  max_allowed_percent: number;
  status: string;
  created_at: string;
  quote_id: string;
}

export default function SellerDiscountLimitsAdminPage() {
  const qc = useQueryClient();
  const { isAdmin, rolesLoaded } = useAuth(); // FIX 2026-06-18: guard de auth
  const { rules } = useCommercialRules();
  const [edits, setEdits] = useState<
    Record<
      string,
      {
        percent?: number;
        approvalAbove?: number | null;
        approvalAboveAmount?: number | null;
        notes?: string;
      }
    >
  >({});

  // ---------- Vendedores + limites ----------
  const { data: sellers, isLoading: loadingSellers } = useQuery({
    queryKey: ['admin-seller-discount-limits'],
    enabled: rolesLoaded && Boolean(isAdmin),
    retry: 0,
    queryFn: async (): Promise<SellerRow[]> => {
      const { data: roleRows, error: rErr } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'vendedor');
      if (rErr) throw rErr;
      const sellerIds = (roleRows ?? []).map((r) => r.user_id);
      if (!sellerIds.length) return [];

      const { data: profiles, error: pErr } = await supabase
        .from('profiles')
        .select('user_id, full_name, email, role, is_active')
        .in('user_id', sellerIds)
        .eq('is_active', true)
        .order('full_name');
      if (pErr) throw pErr;

      const sellerProfiles = (profiles ?? []).filter(
        (p): p is typeof p & { user_id: string } => p.user_id !== null,
      );
      const ids = sellerProfiles.map((p) => p.user_id);
      if (!ids.length) return [];

      const { data: limits } = await supabase
        .from('seller_discount_limits')
        .select(
          'user_id, max_discount_percent, approval_required_above, approval_required_above_amount, notes, uses_default',
        )
        .in('user_id', ids);

      const byId = new Map(
        (limits ?? []).map((l) => [
          l.user_id,
          {
            pct: Number(l.max_discount_percent),
            approvalAbove:
              l.approval_required_above === null ? null : Number(l.approval_required_above),
            approvalAboveAmount:
              l.approval_required_above_amount === null
                ? null
                : Number(l.approval_required_above_amount),
            notes: l.notes ?? null,
            usesDefault: l.uses_default,
          },
        ]),
      );

      return sellerProfiles.map((p) => {
        const lim = byId.get(p.user_id);
        return {
          user_id: p.user_id,
          full_name: p.full_name,
          email: p.email,
          max_discount_percent: lim?.pct ?? DEFAULT_LIMIT,
          approval_required_above: lim?.approvalAbove ?? null,
          approval_required_above_amount: lim?.approvalAboveAmount ?? null,
          notes: lim?.notes ?? null,
          // quem segue o padrão geral não é exceção na tela
          hasCustomLimit: !!lim && !lim.usesDefault,
        };
      });
    },
  });

  // ---------- Impacto: agregados de discount_approval_requests ----------
  const { data: impact } = useQuery({
    queryKey: ['admin-discount-impact'],
    enabled: rolesLoaded && Boolean(isAdmin),
    retry: 0,
    queryFn: async (): Promise<Map<string, ImpactRow>> => {
      const { data, error } = await supabase
        // rls-allow: admin-only; RLS filtra
        .from('discount_approval_requests')
        .select('seller_id, status, requested_discount_percent');
      if (error) throw error;

      const map = new Map<string, ImpactRow>();
      for (const r of data ?? []) {
        const cur = map.get(r.seller_id) ?? {
          seller_id: r.seller_id,
          pending: 0,
          approved: 0,
          rejected: 0,
          avg_requested: 0,
          max_requested: 0,
        };
        if (r.status === 'pending') cur.pending++;
        else if (r.status === 'approved') cur.approved++;
        else if (r.status === 'rejected') cur.rejected++;
        const pct = Number(r.requested_discount_percent);
        cur.avg_requested += pct;
        cur.max_requested = Math.max(cur.max_requested, pct);
        map.set(r.seller_id, cur);
      }
      // converter soma em média
      for (const v of map.values()) {
        const total = v.pending + v.approved + v.rejected;
        v.avg_requested = total ? +(v.avg_requested / total).toFixed(2) : 0;
      }
      return map;
    },
  });

  // ---------- Requisições recentes que excederam limite ----------
  const { data: exceeded } = useQuery({
    queryKey: ['admin-discount-exceeded'],
    enabled: rolesLoaded && Boolean(isAdmin),
    retry: 0,
    queryFn: async (): Promise<ExceededRequest[]> => {
      const { data, error } = await supabase
        // rls-allow: admin-only; RLS filtra
        .from('discount_approval_requests')
        .select(
          'id, seller_id, requested_discount_percent, max_allowed_percent, status, created_at, quote_id',
        )
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []).filter(
        (r) => Number(r.requested_discount_percent) > Number(r.max_allowed_percent),
      );
    },
  });

  // ---------- Mutation: salvar limite + notas ----------
  const save = useMutation({
    mutationFn: async ({
      userId,
      percent,
      approvalAbove,
      approvalAboveAmount,
      notes,
      usesDefault,
    }: {
      userId: string;
      percent: number;
      approvalAbove: number | null;
      approvalAboveAmount: number | null;
      notes: string;
      usesDefault: boolean;
    }) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error('Não autenticado');
      const { error } = await supabase.from('seller_discount_limits').upsert(
        {
          user_id: userId,
          max_discount_percent: percent,
          approval_required_above: approvalAbove,
          approval_required_above_amount: approvalAboveAmount,
          notes: notes || null,
          uses_default: usesDefault,
          set_by: u.user.id,
        },
        { onConflict: 'user_id' },
      );
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      toast.success('Limite atualizado');
      setEdits((prev) => {
        const { [vars.userId]: _, ...rest } = prev;
        return rest;
      });
      qc.invalidateQueries({ queryKey: ['admin-seller-discount-limits'] });
      qc.invalidateQueries({ queryKey: ['admin-discount-impact'] });
      // Mesmo limite lido pelo builder de orçamento (useSellerDiscountLimits).
      qc.invalidateQueries({ queryKey: ['seller-discount-limits'] });
    },
    onError: (e: unknown) => toast.error(sanitizeError(e)),
  });

  const sellerNameById = useMemo(() => {
    const m = new Map<string, string>();
    (sellers ?? []).forEach((s) =>
      m.set(s.user_id, s.full_name ?? s.email ?? s.user_id.slice(0, 8)),
    );
    return m;
  }, [sellers]);

  const totals = useMemo(() => {
    let pending = 0,
      approved = 0,
      rejected = 0;
    impact?.forEach((v) => {
      pending += v.pending;
      approved += v.approved;
      rejected += v.rejected;
    });
    return { pending, approved, rejected, total: pending + approved + rejected };
  }, [impact]);

  return (
    <>
      <PageSEO
        title="Limites de Desconto — Admin"
        description="Configure os limites máximos de desconto por vendedor e visualize o impacto nas solicitações de aprovação."
        path="/admin/limites-desconto"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-4 px-3 py-3 pb-24 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/10 p-3">
              <Percent className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h1
                data-testid="page-title-seller-discount-limits"
                className="font-display text-3xl font-bold tracking-tight"
              >
                Limites de desconto
              </h1>
              <p className="text-muted-foreground">
                Defina o teto de desconto por vendedor — solicitações acima do limite exigem
                aprovação.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/usuarios">
              <ArrowLeft className="mr-1 h-4 w-4" /> Voltar
            </Link>
          </Button>
        </div>

        {/* Regras gerais */}
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Como o limite afeta as requisições</AlertTitle>
          <AlertDescription className="mt-2 space-y-1 text-sm">
            <p>
              • <b>Desconto ≤ limite</b>: aplicado direto no orçamento, sem aprovação.
            </p>
            <p>
              • <b>Desconto &gt; limite</b>: cria uma <code>discount_approval_request</code>{' '}
              pendente que precisa ser aprovada por supervisor/admin.
            </p>
            <p>
              • <b>Sem limite definido</b>: o vendedor herda o padrão global de{' '}
              <b>{DEFAULT_LIMIT}%</b>.
            </p>
            <p>
              • Alterações de limite valem apenas para <b>novas</b> solicitações; pendentes
              existentes mantêm o teto registrado no momento da criação.
            </p>
          </AlertDescription>
        </Alert>

        {/* Regras gerais do orçamento (padrão de desconto, pedido mínimo, validade) */}
        {isAdmin && <CommercialRulesCard />}

        {/* KPIs */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <KpiCard
            icon={<Clock className="h-4 w-4" />}
            label="Pendentes"
            value={totals.pending}
            tone="warning"
          />
          <KpiCard
            icon={<CheckCircle2 className="h-4 w-4" />}
            label="Aprovadas"
            value={totals.approved}
            tone="success"
          />
          <KpiCard
            icon={<XCircle className="h-4 w-4" />}
            label="Recusadas"
            value={totals.rejected}
            tone="danger"
          />
          <KpiCard
            icon={<TrendingUp className="h-4 w-4" />}
            label="Total histórico"
            value={totals.total}
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Tabela de vendedores */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Limites por vendedor</CardTitle>
              <CardDescription>
                Edite o percentual e adicione observações para justificar exceções. Métricas mostram
                o impacto histórico.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingSellers ? (
                <div className="space-y-2">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-20" />
                  ))}
                </div>
              ) : (sellers?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum vendedor ativo encontrado.</p>
              ) : (
                <div className="space-y-2">
                  {(sellers ?? []).map((row) => (
                    <SellerDiscountLimitRow
                      key={row.user_id}
                      row={row}
                      edit={edits[row.user_id] ?? {}}
                      impact={impact?.get(row.user_id)}
                      savePending={save.isPending}
                      onChange={(patch) =>
                        setEdits((p) => ({
                          ...p,
                          [row.user_id]: { ...p[row.user_id], ...patch },
                        }))
                      }
                      onSave={() => {
                        const e = edits[row.user_id] ?? {};
                        const percent = e.percent ?? row.max_discount_percent;
                        save.mutate({
                          userId: row.user_id,
                          percent,
                          // editar só a observação de quem segue o padrão não o transforma em exceção
                          usesDefault: !row.hasCustomLimit && percent === row.max_discount_percent,
                          approvalAbove:
                            e.approvalAbove !== undefined
                              ? e.approvalAbove
                              : row.approval_required_above,
                          approvalAboveAmount:
                            e.approvalAboveAmount !== undefined
                              ? e.approvalAboveAmount
                              : row.approval_required_above_amount,
                          notes: e.notes ?? row.notes ?? '',
                        });
                      }}
                      onUseDefault={() =>
                        save.mutate({
                          userId: row.user_id,
                          percent: rules.defaultDiscountPercent,
                          usesDefault: true,
                          approvalAbove: row.approval_required_above,
                          approvalAboveAmount: row.approval_required_above_amount,
                          notes: row.notes ?? '',
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Requisições que excederam */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="h-4 w-4 text-destructive" />
                Requisições acima do limite
              </CardTitle>
              <CardDescription>
                Últimas 20 solicitações criadas — destaque para as que estouraram.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!exceeded ? (
                <Skeleton className="h-32" />
              ) : exceeded.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma solicitação recente excedeu o limite. ✅
                </p>
              ) : (
                <ul className="divide-y">
                  {exceeded.map((r) => (
                    <li key={r.id} className="space-y-0.5 py-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          {sellerNameById.get(r.seller_id) ?? r.seller_id.slice(0, 8)}
                        </span>
                        <Badge
                          variant={
                            r.status === 'approved'
                              ? 'default'
                              : r.status === 'rejected'
                                ? 'destructive'
                                : 'outline'
                          }
                          className="text-[10px]"
                        >
                          {r.status}
                        </Badge>
                      </div>
                      <div className="text-muted-foreground">
                        solicitou{' '}
                        <b className="text-destructive">{r.requested_discount_percent}%</b> / teto{' '}
                        <b>{r.max_allowed_percent}%</b>
                      </div>
                      <div className="text-muted-foreground">
                        {new Date(r.created_at).toLocaleString()} ·{' '}
                        <Link to={`/orcamentos/${r.quote_id}`} className="underline">
                          ver orçamento
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

// ---------- subcomponentes ----------
function KpiCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone?: 'danger' | 'success' | 'warning';
}) {
  const toneCls =
    tone === 'success'
      ? 'text-emerald-600 bg-emerald-500/10'
      : tone === 'warning'
        ? 'text-amber-600 bg-amber-500/10'
        : tone === 'danger'
          ? 'text-destructive bg-destructive/10'
          : 'text-muted-foreground bg-muted';
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`rounded-lg p-2 ${toneCls}`}>{icon}</div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}
