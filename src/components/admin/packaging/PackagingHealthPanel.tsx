/**
 * PackagingHealthPanel — saude da embalagem, apurada no banco.
 *
 * Le `vw_packaging_health` (27 metricas). A view existia sem grant de
 * aplicacao: nenhuma tela conseguia abri-la antes da migration 20261206094800.
 */
import { AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { usePackagingHealth } from '@/hooks/products/usePackagingCoverage';

function inteiro(valor: number): string {
  return valor.toLocaleString('pt-BR');
}

function pct(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

interface LinhaProps {
  rotulo: string;
  valor: string;
  detalhe?: string;
}

function Linha({ rotulo, valor, detalhe }: LinhaProps) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="text-lg font-semibold text-foreground">{valor}</p>
      {detalhe === undefined ? null : <p className="text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  );
}

export function PackagingHealthPanel() {
  const { data, isLoading, isError, error } = usePackagingHealth();

  if (isLoading) {
    return <Skeleton data-testid="saude-embalagem-loading" className="h-48 w-full" />;
  }

  if (isError) {
    return (
      <Card data-testid="saude-embalagem-error" className="border-destructive/40">
        <CardContent className="flex items-start gap-3 py-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 text-destructive" />
          <div>
            <p className="font-medium text-foreground">
              Não foi possível ler a saúde da embalagem
            </p>
            <p className="text-sm text-muted-foreground">
              {error instanceof Error ? error.message : 'Erro desconhecido'}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (data === null || data === undefined) {
    return (
      <Card data-testid="saude-embalagem-vazio">
        <CardContent className="py-6 text-muted-foreground">
          O banco não devolveu nenhum snapshot de saúde de embalagem.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="saude-embalagem">
      <CardHeader>
        <CardTitle className="text-base">Saúde da embalagem</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <p className="text-sm text-muted-foreground">
              Produtos ativos com alguma caixa compatível
            </p>
            <p className="text-sm font-semibold text-foreground">
              {pct(data.cobertura_compat_pct)}
            </p>
          </div>
          <Progress data-testid="saude-embalagem-cobertura" value={data.cobertura_compat_pct} />
          <p className="mt-1 text-xs text-muted-foreground">
            {inteiro(data.produtos_com_compat)} de {inteiro(data.produtos_ativos_total)} ·{' '}
            {inteiro(data.produtos_sem_compat)} sem nenhuma opção
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Linha
            rotulo="Pares produto × caixa"
            valor={inteiro(data.compat_total)}
            detalhe={`${inteiro(data.compat_recomendados)} recomendados (${pct(data.compat_recom_pct)})`}
          />
          <Linha
            rotulo="Encaixe justo / bom / folgado"
            valor={`${inteiro(data.compat_tight)} / ${inteiro(data.compat_good)} / ${inteiro(data.compat_loose)}`}
            detalhe={`folga aceita de ${data.config_min_gap} a ${data.config_max_gap}`}
          />
          <Linha
            rotulo="Indicados pelo fornecedor"
            valor={inteiro(data.compat_supplier_indicated)}
            detalhe="o resto vem do cálculo de medidas"
          />
          <Linha
            rotulo="Caixas no catálogo"
            valor={inteiro(data.pkgs_catalogados)}
            detalhe={`${inteiro(data.pkgs_com_dims_internas)} com medida interna`}
          />
          <Linha
            rotulo="Embalagens inclusas"
            valor={inteiro(data.pip_total)}
            detalhe={`${inteiro(data.pip_com_material)} com material (${pct(data.pip_material_pct)})`}
          />
          <Linha
            rotulo="Inclusas com medida interna"
            valor={inteiro(data.pip_dims_internas)}
            detalhe={`${inteiro(data.pip_personalizaveis)} personalizáveis`}
          />
          <Linha
            rotulo="Áreas de gravação"
            valor={inteiro(data.areas_gravacao_total)}
            detalhe={`${inteiro(data.tecnicas_total)} técnicas cadastradas`}
          />
          <Linha
            rotulo="Vínculos de fornecedor"
            valor={inteiro(data.supplier_packagings_entries)}
            detalhe={`${inteiro(data.packagings_catalog_entries)} entradas no catálogo`}
          />
        </div>
      </CardContent>
    </Card>
  );
}
