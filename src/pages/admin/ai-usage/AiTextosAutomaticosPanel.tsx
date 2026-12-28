/**
 * AiTextosAutomaticosPanel — geração automática do texto de venda dos produtos:
 * fila, feitos hoje, falhas com motivo, gasto contra o teto e botão de pausa.
 */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { AlertTriangle, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import {
  useAiTextosAutomaticos,
  usePausarTextosAutomaticos,
} from '@/hooks/intelligence/useAiTextosAutomaticos';
import { avisoDoMotivo } from '@/lib/ai/textos-automaticos';

const inteiro = (n: number) => n.toLocaleString('pt-BR');
const dolar = (n: number, casas = 2) =>
  `US$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}`;

export function Numero({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border/50 bg-card/60 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function AiTextosAutomaticosPanel() {
  const { data, isLoading, error, refetch, isFetching } = useAiTextosAutomaticos();
  const pausar = usePausarTextosAutomaticos();

  const alternar = async (ligado: boolean) => {
    try {
      await pausar.mutateAsync(!ligado);
      toast.success(ligado ? 'Geração automática ligada' : 'Geração automática pausada');
    } catch {
      toast.error('Não foi possível mudar a geração automática');
    }
  };

  const aviso = avisoDoMotivo(data?.execucao?.motivo ?? null);

  return (
    <Card data-testid="ai-textos-automaticos-panel">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-base">
            <PenLine className="h-4 w-4 text-primary" />
            Textos automáticos de produto
          </CardTitle>
          <CardDescription>
            A cada 10 minutos o sistema escreve o texto de venda dos produtos que estão na fila.
          </CardDescription>
        </div>
        {data && (
          <label className="flex items-center gap-2 text-sm">
            <span>{data.config.pausado ? 'Pausado' : 'Ligado'}</span>
            <Switch
              checked={!data.config.pausado}
              disabled={pausar.isPending}
              onCheckedChange={alternar}
              aria-label="Gerar textos automaticamente"
            />
          </label>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-24 w-full" data-testid="ai-textos-loading" />
        ) : !data ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Não foi possível carregar os textos automáticos</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>{error instanceof Error ? error.message : 'Erro desconhecido.'}</span>
              <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <>
            {aviso && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>A última execução parou</AlertTitle>
                <AlertDescription>{aviso}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Numero label="Na fila" value={inteiro(data.naFila)} />
              <Numero label="Feitos hoje" value={inteiro(data.feitosHoje)} />
              <Numero label="Com erro" value={inteiro(data.comErro)} />
              <Numero
                label="Gasto hoje"
                value={dolar(data.gasto.hoje, 4)}
                hint={`teto de ${dolar(data.config.tetoDiarioUsd)} por dia`}
              />
              <Numero
                label="Gasto da carga inicial"
                value={dolar(data.gasto.inicial, 4)}
                hint={`teto de ${dolar(data.config.tetoCargaInicialUsd)}`}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {data.execucao
                ? `Última execução em ${new Date(data.execucao.em).toLocaleString('pt-BR')}: ${inteiro(data.execucao.gravados)} gravados, ${inteiro(data.execucao.recusados)} recusados.`
                : 'O agendamento ainda não rodou.'}
            </p>
            {data.falhas.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhuma falha registrada.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50 text-xs text-muted-foreground">
                    <th className="px-2 py-1 text-left font-medium">Produto</th>
                    <th className="px-2 py-1 text-left font-medium">Situação</th>
                    <th className="px-2 py-1 text-left font-medium">Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {data.falhas.map((f) => (
                    <tr key={f.id} className="border-b border-border/20 align-top">
                      <td className="px-2 py-1">{f.produto}</td>
                      <td className="whitespace-nowrap px-2 py-1">
                        {f.vaiTentarDeNovo ? `Vai tentar de novo (${f.tentativas})` : 'Desistiu'}
                      </td>
                      <td className="px-2 py-1 text-muted-foreground">{f.motivo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
