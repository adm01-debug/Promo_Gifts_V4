import { Badge } from '@/components/ui/badge';

/** Aviso visível junto do número/lista que não vem de dado real do cliente. */
export function SimulatedDataBadge({ show }: { show: boolean | undefined }) {
  if (!show) return null;
  return (
    <Badge variant="secondary" className="text-[10px]" data-testid="bi-dados-simulados">
      Dados simulados
    </Badge>
  );
}
