/**
 * AiNomesAutomaticosPanel — nomes repetidos: quantos restam, últimos completados
 * (antigo e novo), desfazer por produto e a chave geral.
 */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { AlertTriangle, Tags, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useAiNomesAutomaticos,
  useDesfazerNomeAutomatico,
  useLigarNomesAutomaticos,
} from '@/hooks/intelligence/useAiNomesAutomaticos';
import { avisoDoMotivo } from '@/lib/ai/textos-automaticos';
import { Numero } from '@/pages/admin/ai-usage/AiTextosAutomaticosPanel';

const inteiro = (n: number) => n.toLocaleString('pt-BR');

export function AiNomesAutomaticosPanel() {
  const { data, isLoading, error, refetch, isFetching } = useAiNomesAutomaticos();
  const ligar = useLigarNomesAutomaticos();
  const desfazer = useDesfazerNomeAutomatico();

  const alternar = async (ligado: boolean) => {
    try {
      await ligar.mutateAsync(ligado);
      toast.success(ligado ? 'Complemento de nomes ligado' : 'Complemento de nomes desligado');
    } catch {
      toast.error('Não foi possível mudar o complemento de nomes');
    }
  };

  const voltar = async (productId: string) => {
    try {
      if (await desfazer.mutateAsync(productId)) toast.success('Nome antigo de volta');
      else toast.info('O nome já tinha sido mudado; nada foi alterado');
    } catch {
      toast.error('Não foi possível desfazer');
    }
  };

  const aviso = avisoDoMotivo(data?.execucao?.motivo ?? null);

  return (
    <Card data-testid="ai-nomes-automaticos-panel">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-base">
            <Tags className="h-4 w-4 text-primary" />
            Nomes repetidos
          </CardTitle>
          <CardDescription>
            Completa o nome quando os dados do produto mostram a diferença. Canetas ficam de fora.
          </CardDescription>
        </div>
        {data && (
          <label className="flex items-center gap-2 text-sm">
            <span>{data.ligado ? 'Ligado' : 'Desligado'}</span>
            <Switch
              checked={data.ligado}
              disabled={ligar.isPending}
              onCheckedChange={alternar}
              aria-label="Completar nomes repetidos automaticamente"
            />
          </label>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-24 w-full" data-testid="ai-nomes-loading" />
        ) : data === null ? (
          <p className="text-sm text-muted-foreground">
            Ainda não disponível: falta aplicar a parte do banco.
          </p>
        ) : !data ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Não foi possível carregar os nomes repetidos</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>{error instanceof Error ? error.message : 'Erro desconhecido.'}</span>
              <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <>
            {aviso && data.ligado && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>A última execução parou</AlertTitle>
                <AlertDescription>{aviso}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Numero
                label="Produtos com nome repetido"
                value={inteiro(data.repetidos_produtos)}
                hint={`em ${inteiro(data.repetidos_nomes)} nomes`}
              />
              <Numero label="Na fila" value={inteiro(data.na_fila)} />
              <Numero label="Nomes completados" value={inteiro(data.trocados)} />
              <Numero
                label="Última execução"
                value={data.execucao ? inteiro(data.execucao.trocados) : '--'}
                hint={
                  data.execucao
                    ? new Date(data.execucao.em).toLocaleString('pt-BR')
                    : 'ainda não rodou'
                }
              />
            </div>
            {data.ultimos.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhum nome completado ainda.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50 text-xs text-muted-foreground">
                    <th className="px-2 py-1 text-left font-medium">Código</th>
                    <th className="px-2 py-1 text-left font-medium">Nome antigo</th>
                    <th className="px-2 py-1 text-left font-medium">Nome novo</th>
                    <th className="px-2 py-1 text-right font-medium">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ultimos.map((troca) => (
                    <tr key={troca.id} className="border-b border-border/20 align-top">
                      <td className="whitespace-nowrap px-2 py-1">{troca.codigo ?? '--'}</td>
                      <td className="px-2 py-1 text-muted-foreground">{troca.nome_antigo}</td>
                      <td className="px-2 py-1">{troca.nome_novo}</td>
                      <td className="px-2 py-1 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={desfazer.isPending}
                          onClick={() => voltar(troca.product_id)}
                          aria-label={`Desfazer o nome de ${troca.nome_novo}`}
                        >
                          <Undo2 className="mr-1 h-3.5 w-3.5" />
                          Desfazer
                        </Button>
                      </td>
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
