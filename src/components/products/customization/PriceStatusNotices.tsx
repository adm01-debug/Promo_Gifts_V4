import { AlertCircle, Info, Loader2 } from 'lucide-react';
import { MENSAGEM_A_CONFIRMAR } from '@/types/customization';

interface PriceStatusNoticesProps {
  loading: boolean;
  error: string | null | undefined;
  /** Tabela de preço desligada: sem preço, a produção confirma. */
  aConfirmar: boolean;
  hasPrice: boolean;
  /** Faltam largura/altura numa técnica que cobra por dimensão. */
  faltaDimensao: boolean;
}

/**
 * Avisos do cálculo de preço do ConfigurationPanelV6: calculando, "a confirmar com a
 * produção", erro e aguardando dados. O resultado com preço continua no painel.
 */
export function PriceStatusNotices({
  loading,
  error,
  aConfirmar,
  hasPrice,
  faltaDimensao,
}: PriceStatusNoticesProps) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Calculando preço...
      </div>
    );
  }
  if (aConfirmar) {
    return (
      <div
        className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[12px] text-foreground"
        data-testid="customization-a-confirmar"
        aria-live="polite"
      >
        <Info className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
        {MENSAGEM_A_CONFIRMAR}
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-[12px] text-destructive">
        <AlertCircle className="h-3.5 w-3.5" />
        {error}
      </div>
    );
  }
  if (!hasPrice) {
    return (
      <div className="rounded-lg bg-muted/30 p-3 text-center text-xs text-muted-foreground">
        {faltaDimensao
          ? 'Preencha largura e altura para calcular o preço'
          : 'Aguardando cálculo...'}
      </div>
    );
  }
  return null;
}

/** Texto do aviso quando o vendedor tenta confirmar sem preço válido. */
export function mensagemSemPreco(
  dimensionError: string | null | undefined,
  aConfirmar: boolean,
  error: string | null | undefined,
): string {
  if (dimensionError) return dimensionError;
  if (aConfirmar) return MENSAGEM_A_CONFIRMAR;
  return error ? 'Erro ao calcular preço' : 'Aguarde o cálculo do preço';
}
