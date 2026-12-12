import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCurrency } from '@/lib/format';
import { useLinkPackaging } from '@/hooks/products/useLinkPackaging';
import {
  usePackagingCoverage,
  type PackagingGapRow,
  type PackagingRow,
} from '@/hooks/products/usePackagingCoverage';

export type ProdutoSemCaixa = PackagingGapRow;

const MAX_LISTADAS = 50;

interface PackagingLinkDialogProps {
  produto: ProdutoSemCaixa | null;
  onOpenChange: (open: boolean) => void;
}

function temMedidas(h: number | null, w: number | null, l: number | null): boolean {
  return h !== null && w !== null && l !== null;
}

function medidas(h: number | null, w: number | null, l: number | null): string {
  return temMedidas(h, w, l) ? `${h} × ${w} × ${l} cm` : '—';
}

export function filtrarCaixas(embalagens: PackagingRow[], termo: string): PackagingRow[] {
  const t = termo.trim().toLowerCase();
  return embalagens
    .filter((e) => temMedidas(e.internal_height_cm, e.internal_width_cm, e.internal_length_cm))
    .filter(
      (e) =>
        t.length === 0 ||
        [e.sku, e.name, e.fornecedor].some((campo) => campo?.toLowerCase().includes(t)),
    );
}

/**
 * Vínculo manual caixa <-> produto (RPC fn_add_packaging_compatibility), aberto pelo botão
 * "Vincular caixa" da lista de produtos sem caixa em /admin/embalagens. Só admin vê o botão;
 * o banco confere de novo por RLS.
 */
export function PackagingLinkDialog({ produto, onOpenChange }: PackagingLinkDialogProps) {
  const [busca, setBusca] = useState('');
  const [recomendada, setRecomendada] = useState(false);
  const cobertura = usePackagingCoverage();
  const vincular = useLinkPackaging();

  const caixas = useMemo(
    () => filtrarCaixas(cobertura.data?.embalagens ?? [], busca),
    [cobertura.data, busca],
  );
  const produtoSemMedidas = produto
    ? !temMedidas(produto.height_cm, produto.width_cm, produto.length_cm)
    : false;

  function fechar(open: boolean) {
    if (!open) {
      setBusca('');
      setRecomendada(false);
      vincular.reset();
    }
    onOpenChange(open);
  }

  function escolher(caixa: PackagingRow) {
    if (!produto) return;
    vincular.mutate(
      { productId: produto.id, packagingId: caixa.id, recommended: recomendada },
      {
        onSuccess: (resultado) => {
          if (resultado.ok) {
            toast.success(`Caixa ${caixa.sku ?? caixa.name ?? ''} vinculada ao produto.`);
            fechar(false);
            return;
          }
          if (resultado.reason === 'nao_cabe') {
            const folga = resultado.fit?.gap_min_mm;
            toast.warning(
              typeof folga === 'number'
                ? `${resultado.message} Folga mínima: ${folga} mm.`
                : resultado.message,
            );
            return;
          }
          toast.error('Não foi possível vincular a caixa. Tente novamente.');
        },
        onError: (erro) => {
          const msg = erro instanceof Error ? erro.message : 'Erro desconhecido.';
          toast.error(`Não foi possível vincular a caixa: ${msg}`);
        },
      },
    );
  }

  return (
    <Dialog open={produto !== null} onOpenChange={fechar}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Vincular caixa ao produto</DialogTitle>
          <DialogDescription>
            {produto
              ? `${produto.sku ?? '—'} · ${produto.name ?? '—'} · medidas do produto: ${
                  produto.dimensoes ??
                  medidas(produto.height_cm, produto.width_cm, produto.length_cm)
                }`
              : ''}
          </DialogDescription>
        </DialogHeader>

        {produtoSemMedidas && (
          <p className="text-sm text-destructive" data-testid="vinculo-produto-sem-medidas">
            Este produto não tem medidas cadastradas, então não dá para calcular o encaixe. Cadastre
            altura, largura e comprimento antes de vincular uma caixa.
          </p>
        )}

        <Input
          placeholder="Buscar caixa por código, nome ou fornecedor"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          data-testid="vinculo-busca"
        />
        <div className="flex items-center gap-2">
          <Checkbox
            id="vinculo-recomendada"
            checked={recomendada}
            onCheckedChange={(v) => setRecomendada(v === true)}
          />
          <Label htmlFor="vinculo-recomendada" className="text-sm font-normal">
            Marcar como caixa recomendada para este produto
          </Label>
        </div>

        {cobertura.isLoading ? (
          <Skeleton className="h-24 w-full" data-testid="vinculo-loading" />
        ) : cobertura.isError ? (
          <div className="space-y-2" data-testid="vinculo-erro">
            <p className="text-sm text-destructive">Não foi possível carregar a lista de caixas.</p>
            <Button size="sm" variant="outline" onClick={() => cobertura.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : caixas.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="vinculo-vazio">
            {busca.trim().length > 0
              ? 'Nenhuma caixa com medidas nesta busca.'
              : 'Nenhuma caixa cadastrada com medidas.'}
          </p>
        ) : (
          <ul className="divide-y rounded-md border" data-testid="vinculo-lista">
            {caixas.slice(0, MAX_LISTADAS).map((caixa) => {
              const salvando = vincular.isPending && vincular.variables?.packagingId === caixa.id;
              return (
                <li key={caixa.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{caixa.name ?? caixa.sku ?? '—'}</p>
                    <p className="text-xs text-muted-foreground">
                      {caixa.sku ?? '—'} · {caixa.fornecedor ?? 'sem fornecedor'} · interna{' '}
                      {medidas(
                        caixa.internal_height_cm,
                        caixa.internal_width_cm,
                        caixa.internal_length_cm,
                      )}
                      {caixa.cost_price !== null && ` · ${formatCurrency(caixa.cost_price)}`}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    disabled={produtoSemMedidas || vincular.isPending}
                    onClick={() => escolher(caixa)}
                    data-testid="vinculo-escolher"
                  >
                    {salvando && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden />}
                    Vincular
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {caixas.length > MAX_LISTADAS && (
          <p className="text-xs text-muted-foreground">
            Mostrando {MAX_LISTADAS} de {caixas.length} caixas. Refine a busca.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
