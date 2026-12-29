/**
 * Linha de edição de alçada de desconto de um vendedor.
 * Extraída de SellerDiscountLimitsAdminPage para manter o arquivo da página
 * abaixo do limite de tamanho do repositório.
 *
 * `max_discount_percent` = a partir daqui o orçamento exige aprovação do gestor.
 * `approval_required_above` = alçada máxima; acima dela nem a aprovação libera.
 * `approval_required_above_amount` = alçada em reais; acima dela o orçamento exige
 * aprovação do coordenador (trigger fn_quotes_validate_discount_amount). NULL = sem teto.
 */
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Save, ShieldAlert } from 'lucide-react';

export interface SellerRow {
  user_id: string;
  full_name: string | null;
  email: string | null;
  max_discount_percent: number;
  approval_required_above: number | null;
  approval_required_above_amount: number | null;
  notes: string | null;
  hasCustomLimit: boolean;
}

export interface ImpactRow {
  seller_id: string;
  pending: number;
  approved: number;
  rejected: number;
  avg_requested: number;
  max_requested: number;
}

export interface SellerEditDraft {
  percent?: number;
  approvalAbove?: number | null;
  approvalAboveAmount?: number | null;
  notes?: string;
}

interface SellerDiscountLimitRowProps {
  row: SellerRow;
  edit: SellerEditDraft;
  impact?: ImpactRow;
  savePending: boolean;
  onChange: (patch: SellerEditDraft) => void;
  onSave: () => void;
  /** Só quem tem exceção pode voltar a seguir o padrão geral. */
  onUseDefault?: () => void;
}

export function ImpactPill({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'danger' | 'success' | 'warning';
}) {
  const toneCls =
    tone === 'success'
      ? 'border-emerald-500/30 text-emerald-700'
      : tone === 'warning'
        ? 'border-amber-500/30 text-amber-700'
        : 'border-destructive/30 text-destructive';
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 ${toneCls}`}>
      <b>{value}</b> {label}
    </span>
  );
}

export function SellerDiscountLimitRow({
  row,
  edit,
  impact: imp,
  savePending,
  onChange,
  onSave,
  onUseDefault,
}: SellerDiscountLimitRowProps) {
  const currentPct = edit.percent ?? row.max_discount_percent;
  const currentAbove =
    edit.approvalAbove !== undefined ? edit.approvalAbove : row.approval_required_above;
  const currentAboveAmount =
    edit.approvalAboveAmount !== undefined
      ? edit.approvalAboveAmount
      : row.approval_required_above_amount;
  const currentNotes = edit.notes ?? row.notes ?? '';
  const dirty =
    currentPct !== row.max_discount_percent ||
    currentAbove !== row.approval_required_above ||
    currentAboveAmount !== row.approval_required_above_amount ||
    currentNotes !== (row.notes ?? '');
  const stress = imp && imp.max_requested > row.max_discount_percent;

  return (
    <div className="space-y-3 rounded-lg border p-3 transition-colors hover:bg-muted/30">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[180px] flex-1">
          <p className="truncate text-sm font-medium">
            {row.full_name || 'Sem nome'}
            {!row.hasCustomLimit && (
              <Badge variant="outline" className="ml-2 text-[10px]">
                padrão
              </Badge>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">{row.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={currentPct}
            onChange={(e) => onChange({ percent: +e.target.value })}
            className="w-24"
            aria-label="Limite máximo de desconto em porcentagem"
          />
          <span className="text-xs text-muted-foreground">%</span>
          <Input
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={currentAbove ?? ''}
            placeholder="—"
            onChange={(e) =>
              onChange({ approvalAbove: e.target.value === '' ? null : +e.target.value })
            }
            className="w-24"
            aria-label="Alçada máxima de desconto — acima dela nem a aprovação do gestor libera"
            title="Alçada máxima: acima deste desconto o orçamento não pode ser enviado nem com aprovação. Em branco = não há bloqueio."
          />
          <span className="text-xs text-muted-foreground">% máx.</span>
          <Input
            type="number"
            min={0}
            step={10}
            value={currentAboveAmount ?? ''}
            placeholder="—"
            onChange={(e) =>
              onChange({ approvalAboveAmount: e.target.value === '' ? null : +e.target.value })
            }
            className="w-28"
            aria-label="Alçada de desconto em reais — acima dela o orçamento exige aprovação"
            title="Valor de desconto em reais a partir do qual o orçamento exige aprovação do coordenador. Em branco = sem alçada por valor."
          />
          <span className="text-xs text-muted-foreground">R$ aprov.</span>
          <Button size="sm" disabled={!dirty || savePending} onClick={onSave}>
            <Save className="mr-1 h-3.5 w-3.5" /> Salvar
          </Button>
          {row.hasCustomLimit && onUseDefault && (
            <Button
              size="sm"
              variant="ghost"
              disabled={savePending}
              onClick={onUseDefault}
              title="Volta a seguir o desconto padrão das regras gerais"
            >
              Usar padrão
            </Button>
          )}
        </div>
      </div>

      <Textarea
        placeholder="Observações internas (motivo da exceção, validade, etc.)"
        value={currentNotes}
        onChange={(e) => onChange({ notes: e.target.value })}
        rows={2}
        className="text-xs"
      />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <ImpactPill label="pendentes" value={imp?.pending ?? 0} tone="warning" />
        <ImpactPill label="aprovadas" value={imp?.approved ?? 0} tone="success" />
        <ImpactPill label="recusadas" value={imp?.rejected ?? 0} tone="danger" />
        {imp && imp.avg_requested > 0 && (
          <span className="text-muted-foreground">
            média solicitada: <b>{imp.avg_requested}%</b>
          </span>
        )}
        {imp && imp.max_requested > 0 && (
          <span className="text-muted-foreground">
            pico: <b>{imp.max_requested}%</b>
          </span>
        )}
        {stress && (
          <Badge variant="destructive" className="gap-1">
            <ShieldAlert className="h-3 w-3" />
            vendedor solicita acima do limite
          </Badge>
        )}
      </div>
    </div>
  );
}
