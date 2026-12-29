import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle2, AlertTriangle, Loader2, CircleDashed } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  KitState,
  KitValidationCategory,
  KitValidationIssue,
  KitValidationTarget,
} from '@/lib/kit-builder';
import type { KitStockStatus } from '@/hooks/kit-builder/useKitStockValidation';

interface KitValidationChecklistProps {
  kitState: KitState;
  stockStatus: KitStockStatus;
  /** Leva ao passo do builder onde a pendência é corrigida. */
  onFixIssue?: (target: KitValidationTarget) => void;
}

type ChecklistState = 'alert' | 'ok' | 'pending';

interface ChecklistLine {
  label: string;
  state: ChecklistState;
  /** Primeira pendência da linha — define o destino do botão "Corrigir". */
  issue?: KitValidationIssue;
}

/** Uma linha por categoria de pendência; o agrupamento usa `category`, nunca o texto. */
const CATEGORY_LINES: Array<{ category: KitValidationCategory; label: string }> = [
  { category: 'cadastral', label: 'Caixa, itens e dimensões cadastrados' },
  { category: 'fisica', label: 'Itens compatíveis com a caixa (encaixe, volume e peso)' },
  { category: 'personalizacao', label: 'Personalização com técnica e área definidas' },
  { category: 'financeira', label: 'Preços do kit e da personalização confirmados' },
];

const ICON_BY_STATE: Record<ChecklistState, typeof CheckCircle2> = {
  ok: CheckCircle2,
  pending: CircleDashed,
  alert: AlertTriangle,
};

const CLASS_BY_STATE: Record<ChecklistState, string> = {
  ok: 'text-success',
  pending: 'text-muted-foreground',
  alert: 'text-warning',
};

export function KitValidationChecklist({
  kitState,
  stockStatus,
  onFixIssue,
}: KitValidationChecklistProps) {
  const { box, items, isValid } = kitState;
  const issues = kitState.validationIssues ?? [];

  const unmeasured = issues.some((issue) => issue.code.endsWith('_dimensions_unknown'));

  const lines: ChecklistLine[] = CATEGORY_LINES.map(({ category, label }) => {
    const issue = issues.find((candidate) => candidate.category === category);
    if (issue) return { label, state: 'alert', issue };
    // Sem caixa ou sem itens não há o que medir: a checagem física fica pendente.
    // Com medida desconhecida o encaixe também não foi conferido.
    if (category === 'fisica' && (!box || items.length === 0 || unmeasured))
      return { label, state: 'pending' };
    return { label, state: 'ok' };
  });

  lines.push({
    label: 'Produtos disponíveis em estoque',
    state:
      stockStatus === 'available'
        ? 'ok'
        : stockStatus === 'unavailable' || stockStatus === 'unknown'
          ? 'alert'
          : 'pending',
  });

  lines.push({
    label: 'Kit pronto para orçamento',
    state: isValid && stockStatus === 'available' ? 'ok' : 'pending',
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Checklist de validação</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {lines.map((line) => {
            const Icon =
              line.state === 'pending' && stockStatus === 'checking'
                ? Loader2
                : ICON_BY_STATE[line.state];
            const { issue } = line;
            return (
              <li
                key={line.label}
                data-state={line.state}
                className="flex items-start gap-2 text-sm"
              >
                <Icon
                  className={cn(
                    'mt-0.5 h-4 w-4 flex-shrink-0',
                    CLASS_BY_STATE[line.state],
                    line.state === 'pending' && stockStatus === 'checking' && 'animate-spin',
                  )}
                />
                <div className="min-w-0 flex-1">
                  <span className={line.state === 'alert' ? 'text-warning' : undefined}>
                    {line.label}
                  </span>
                  {issue && <p className="text-xs text-muted-foreground">{issue.message}</p>}
                </div>
                {issue && onFixIssue && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    aria-label={`Corrigir: ${issue.message}`}
                    onClick={() => onFixIssue(issue.target)}
                  >
                    Corrigir
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
