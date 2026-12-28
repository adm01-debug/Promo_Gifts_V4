/**
 * Aba "Gravação do fornecedor": chave geral, regra por fornecedor e exceções por
 * grupo, produto e técnica. Regras e chave são só de dev, admin e gestor; os
 * demais têm a prévia.
 */
import { useState } from 'react';
import { History, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { SupplierEngravingHistoryDialog } from './SupplierEngravingHistoryDialog';
import { SupplierEngravingPreview } from './SupplierEngravingPreview';
import { SupplierEngravingRuleDialog } from './SupplierEngravingRuleDialog';
import { SupplierEngravingSettings } from './SupplierEngravingSettings';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { useSupplierEngravingRules } from '@/hooks/gravacao/useSupplierEngravingRules';
import {
  findConflictingRule,
  rulePeriodLabel,
  rulePriority,
  ruleLevel,
  ruleStatusLabel,
} from '@/lib/engraving-supply/rules';
import {
  RULE_LEVEL_LABELS,
  techniqueGroupLabel,
  type SupplyRule,
} from '@/lib/engraving-supply/types';
import { todayInSaoPaulo } from '@/lib/lead-time/formatDate';

export function SupplierEngravingPanel() {
  const { isAdmin } = useAuth();
  const { rules, settings, suppliers, groups, productNames, save, saveSettings } =
    useSupplierEngravingRules(isAdmin);
  const [supplierFilter, setSupplierFilter] = useState('');
  const [editing, setEditing] = useState<{ rule: SupplyRule | null } | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const today = todayInSaoPaulo();

  if (rules.isError || settings.isError || suppliers.isError || groups.isError) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-destructive">
          Não foi possível carregar as regras de gravação do fornecedor.
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            rules.refetch();
            settings.refetch();
            suppliers.refetch();
            groups.refetch();
          }}
        >
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (rules.isLoading || settings.isLoading || suppliers.isLoading || groups.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (!isAdmin) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Só administrador vê e altera as regras. A prévia mostra o que o orçamento recebe.
        </p>
        <SupplierEngravingPreview suppliers={suppliers.data ?? []} />
      </div>
    );
  }
  if (!rules.data || !settings.data) {
    return (
      <p className="text-sm text-muted-foreground">
        Gravação do fornecedor ainda não disponível. Os orçamentos seguem com a gravação como custo.
      </p>
    );
  }

  const allRules = rules.data;
  const { enabled } = settings.data;
  const supplierName = (id: string) =>
    suppliers.data?.find((s) => s.id === id)?.name ?? 'Fornecedor inativo';
  const targetName = (rule: SupplyRule) => {
    if (rule.product_id) return productNames.data?.get(rule.product_id) ?? 'Produto';
    if (rule.product_group_id) {
      return groups.data?.find((g) => g.id === rule.product_group_id)?.group_name ?? 'Grupo';
    }
    return 'Todos os produtos';
  };
  const visible = allRules
    .filter((rule) => !supplierFilter || rule.supplier_id === supplierFilter)
    .sort(
      (a, b) =>
        supplierName(a.supplier_id).localeCompare(supplierName(b.supplier_id)) ||
        rulePriority(a) - rulePriority(b) ||
        targetName(a).localeCompare(targetName(b)),
    );

  const toggle = (rule: SupplyRule, isActive: boolean) => {
    if (isActive && !enabled) {
      toast.error('Ligue a chave geral antes de ligar uma regra.');
      return;
    }
    if (findConflictingRule({ ...rule, is_active: isActive }, allRules, rule.id)) {
      toast.error('Já existe uma regra ativa para o mesmo alvo e período.');
      return;
    }
    save.mutate({ input: { is_active: isActive }, id: rule.id });
  };

  return (
    <div className="space-y-4">
      <SupplierEngravingSettings
        key={String(settings.data.extra_multiplier)}
        settings={settings.data}
        saving={saveSettings.isPending}
        onSave={(patch) => saveSettings.mutate(patch)}
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Gravação feita pelo fornecedor</CardTitle>
          <p className="text-xs text-muted-foreground">
            Quando mais de uma regra serve, vence a de menor número: 1 produto e técnica, 2 produto,
            3 grupo e técnica, 4 grupo, 5 fornecedor e técnica, 6 fornecedor. Sem regra, a gravação
            entra como custo. Orçamento já salvo não muda.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              aria-label="Filtrar por fornecedor"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
            >
              <option value="">Todos os fornecedores</option>
              {(suppliers.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <Button size="sm" onClick={() => setEditing({ rule: null })}>
              <Plus className="mr-2 h-4 w-4" />
              Nova regra
            </Button>
          </div>
          {visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma regra: a gravação entra como custo.
            </p>
          ) : (
            <Table aria-label="Regras de gravação do fornecedor">
              <TableHeader>
                <TableRow>
                  <TableHead>Fornecedor</TableHead>
                  <TableHead>Vence</TableHead>
                  <TableHead>Vale para</TableHead>
                  <TableHead>Gravação</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((rule) => {
                  const label = `${supplierName(rule.supplier_id)}, ${targetName(rule)}`;
                  return (
                    <TableRow key={rule.id}>
                      <TableCell className="text-sm">{supplierName(rule.supplier_id)}</TableCell>
                      <TableCell className="text-xs">
                        {rulePriority(rule)}. {RULE_LEVEL_LABELS[ruleLevel(rule)]}
                      </TableCell>
                      <TableCell className="text-sm">
                        {targetName(rule)}
                        <span className="block text-xs text-muted-foreground">
                          {techniqueGroupLabel(rule.technique_group)}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">
                        {rule.mode === 'inclusa' ? 'Inclusa' : 'Como custo'}
                        {rule.included_text && (
                          <span className="block text-xs text-muted-foreground">
                            {rule.included_text}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{ruleStatusLabel(rule, today)}</Badge>
                        <span className="block text-xs text-muted-foreground">
                          {rulePeriodLabel(rule)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Switch
                            aria-label={`Regra ligada: ${label}`}
                            checked={rule.is_active}
                            disabled={save.isPending}
                            onCheckedChange={(checked) => toggle(rule, checked)}
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar regra: ${label}`}
                            onClick={() => setEditing({ rule })}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Histórico da regra: ${label}`}
                            onClick={() => setHistoryId(rule.id)}
                          >
                            <History className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <SupplierEngravingPreview suppliers={suppliers.data ?? []} />

      {editing && (
        <SupplierEngravingRuleDialog
          rule={editing.rule}
          rules={allRules}
          enabled={enabled}
          suppliers={suppliers.data ?? []}
          groups={groups.data ?? []}
          initialSupplierId={supplierFilter}
          initialProductName={
            editing.rule?.product_id
              ? (productNames.data?.get(editing.rule.product_id) ?? 'Produto')
              : ''
          }
          saving={save.isPending}
          onSave={(input) =>
            save.mutate(
              { input, id: editing.rule?.id ?? null },
              { onSuccess: () => setEditing(null) },
            )
          }
          onClose={() => setEditing(null)}
        />
      )}
      {historyId && (
        <SupplierEngravingHistoryDialog ruleId={historyId} onClose={() => setHistoryId(null)} />
      )}
    </div>
  );
}
