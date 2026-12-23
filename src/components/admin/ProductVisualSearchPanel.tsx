/**
 * Aba "Busca por foto" de /admin/cadastros.
 *
 * Manda a imagem para a edge function `product-visual-search` e mostra os
 * produtos do catálogo que batem — idênticos primeiro, depois parecidos.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ImageOff, Loader2, Search, X } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  MATCH_LABELS,
  mensagemDeErro,
  useProductVisualSearch,
  type VisualMatch,
} from '@/hooks/admin/useProductVisualSearch';

function reais(v: number | null): string {
  if (v === null) return '—';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Prévia da foto escolhida.
 *
 * Desenha a imagem num canvas em vez de pôr a URL do arquivo num `<img src>`:
 * o arquivo vem do disco do usuário e não deve virar atributo de HTML.
 */
function Previa({ file }: { file: File }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const lado = Math.min(img.width, img.height) || 1;
        ctx.drawImage(
          img,
          (img.width - lado) / 2,
          (img.height - lado) / 2,
          lado,
          lado,
          0,
          0,
          canvas.width,
          canvas.height,
        );
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div
      role="img"
      aria-label="Prévia da imagem enviada"
      data-testid="previa-busca-foto"
      className="h-28 w-28 overflow-hidden rounded-md border bg-muted"
    >
      <canvas ref={canvasRef} width={112} height={112} className="h-full w-full" />
    </div>
  );
}

function Resultado({ item }: { item: VisualMatch }) {
  const capa = item.images[0];
  return (
    <div className="rounded-lg border bg-card p-3" data-testid="resultado-busca-foto">
      <div className="flex gap-3">
        {capa ? (
          <img
            src={capa}
            alt={item.name}
            loading="lazy"
            className="h-20 w-20 shrink-0 rounded-md border object-cover"
          />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-md border bg-muted">
            <ImageOff className="h-5 w-5 text-muted-foreground" aria-hidden />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{item.name}</p>
          <p className="font-mono text-xs text-muted-foreground">{item.sku || '—'}</p>
          <p className="mt-1 text-sm font-semibold">{reais(item.price)}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <Badge
              variant={item.matchType === 'exact_hash' ? 'default' : 'outline'}
              className="text-[11px]"
            >
              {MATCH_LABELS[item.matchType]}
            </Badge>
            {item.categoryName && (
              <span className="truncate text-[11px] text-muted-foreground">
                {item.categoryName}
              </span>
            )}
          </div>
        </div>
      </div>
      {item.matchReason && (
        <p className="mt-2 line-clamp-2 text-[11px] text-muted-foreground">{item.matchReason}</p>
      )}
      {item.id && (
        <Button asChild size="sm" variant="outline" className="mt-2 w-full">
          <Link to={`/admin/cadastros/produto/${item.id}`}>Abrir cadastro</Link>
        </Button>
      )}
    </div>
  );
}

export function ProductVisualSearchPanel() {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busca = useProductVisualSearch();
  const resultado = busca.data;

  function escolher(file: File | null) {
    busca.reset();
    setArquivo(file);
  }

  function limpar() {
    escolher(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <Card data-testid="painel-busca-foto">
      <CardHeader className="space-y-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-primary" />
            <CardTitle className="text-base font-semibold">Busca por foto</CardTitle>
          </div>
          <CardDescription>
            Mande a imagem que o cliente enviou e veja se o item já existe no catálogo — idênticos
            primeiro, depois parecidos. Até 20 buscas por minuto.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="max-w-xs text-sm"
            aria-label="Imagem do produto"
            data-testid="input-imagem-busca"
            onChange={(e) => escolher(e.target.files?.[0] ?? null)}
          />
          <Button
            size="sm"
            disabled={!arquivo || busca.isPending}
            onClick={() => arquivo && busca.mutate(arquivo)}
            data-testid="botao-buscar-foto"
          >
            {busca.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Search className="mr-2 h-4 w-4" aria-hidden />
            )}
            Buscar no catálogo
          </Button>
          {arquivo && (
            <Button size="sm" variant="ghost" onClick={limpar}>
              <X className="mr-1 h-4 w-4" aria-hidden />
              Limpar
            </Button>
          )}
        </div>

        {arquivo && <Previa file={arquivo} />}
      </CardHeader>

      <CardContent className="space-y-3">
        {busca.isError && (
          <div
            role="alert"
            data-testid="busca-foto-error"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
          >
            {mensagemDeErro(busca.error)}
          </div>
        )}

        {resultado && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary">
                detectado: {resultado.detectedClass} ({Math.round(resultado.confidence * 100)}%)
              </Badge>
              <span>
                {resultado.products.length} de {resultado.totalCandidates} candidatos
              </span>
              {resultado.searchTerms.length > 0 && (
                <span className="truncate">termos: {resultado.searchTerms.join(', ')}</span>
              )}
            </div>

            {resultado.products.length === 0 ? (
              <p className="rounded-lg border p-4 text-sm text-muted-foreground">
                Nenhum produto do catálogo bateu com esta imagem. Vale cadastrar como item novo.
              </p>
            ) : (
              <div
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                data-testid="resultados-busca-foto"
              >
                {resultado.products.map((item) => (
                  <Resultado key={`${item.id}-${item.matchType}`} item={item} />
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
