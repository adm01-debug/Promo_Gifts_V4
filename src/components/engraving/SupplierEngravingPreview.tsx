/** Prévia: o que o orçamento recebe do banco para um produto e uma quantidade. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SupplierProductPicker } from './SupplierProductPicker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fetchItemEngraving } from '@/lib/engraving-supply/api';
import {
  BLOCK_MESSAGES,
  RULE_LEVEL_LABELS,
  TECHNIQUE_GROUP_LABELS,
  type ItemEngraving,
} from '@/lib/engraving-supply/types';
import { formatCurrency } from '@/lib/format';

const SELECT_CLASS = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

function Result({ result }: { result: ItemEngraving }) {
  return (
    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="text-muted-foreground">Vence</dt>
      <dd>{RULE_LEVEL_LABELS[result.origem]}</dd>
      <dt className="text-muted-foreground">Gravação</dt>
      <dd>{result.mode === 'inclusa' ? 'Inclusa pelo fornecedor' : 'Cálculo da Promo'}</dd>
      {result.bloqueio && (
        <>
          <dt className="text-muted-foreground">Não se aplica</dt>
          <dd className="text-warning">{BLOCK_MESSAGES[result.bloqueio]}</dd>
        </>
      )}
      {result.included_text && (
        <>
          <dt className="text-muted-foreground">O que vem gravado</dt>
          <dd>{result.included_text}</dd>
        </>
      )}
      {result.supplier_lead_days !== null && (
        <>
          <dt className="text-muted-foreground">Prazo do fornecedor</dt>
          <dd>{result.supplier_lead_days} dias úteis</dd>
        </>
      )}
      {result.mode === 'inclusa' && (
        <>
          <dt className="text-muted-foreground">Gravações inclusas</dt>
          <dd>{result.max_engravings}</dd>
          <dt className="text-muted-foreground">Limite de cores</dt>
          <dd>{result.max_colors ?? 'sem limite'}</dd>
          <dt className="text-muted-foreground">Tamanho máximo</dt>
          <dd>
            {result.max_width_cm ?? 'sem limite'} × {result.max_height_cm ?? 'sem limite'} cm
          </dd>
        </>
      )}
      {result.min_quantity !== null && (
        <>
          <dt className="text-muted-foreground">Quantidade mínima</dt>
          <dd>{result.min_quantity}</dd>
        </>
      )}
      {result.mode === 'inclusa' && !result.bloqueio && (
        <>
          <dt className="text-muted-foreground">Acréscimo na venda, por peça</dt>
          <dd>{formatCurrency(result.sale_unit_extra ?? 0)}</dd>
        </>
      )}
    </dl>
  );
}

export function SupplierEngravingPreview({
  suppliers,
}: {
  suppliers: ReadonlyArray<{ id: string; name: string }>;
}) {
  const [supplierId, setSupplierId] = useState('');
  const [product, setProduct] = useState<{ id: string; name: string } | null>(null);
  const [quantity, setQuantity] = useState('100');
  const [technique, setTechnique] = useState('');
  const [art, setArt] = useState({ colors: '', width: '', height: '' });
  const optional = (value: string) => {
    const parsed = Number(value.trim().replace(',', '.'));
    return parsed > 0 ? parsed : null;
  };
  const colors = optional(art.colors);
  const widthCm = optional(art.width);
  const heightCm = optional(art.height);
  const parsedQuantity = Number(quantity);
  const ready = !!product && Number.isInteger(parsedQuantity) && parsedQuantity > 0;
  const preview = useQuery({
    queryKey: [
      'supplier-engraving-item',
      product?.id,
      null,
      technique || null,
      parsedQuantity,
      colors,
      widthCm,
      heightCm,
    ],
    queryFn: () =>
      fetchItemEngraving({
        productId: product?.id ?? '',
        variantId: null,
        techniqueGroup: technique || null,
        quantity: parsedQuantity,
        colors,
        widthCm,
        heightCm,
      }),
    enabled: ready,
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Prévia em um produto</CardTitle>
        <p className="text-xs text-muted-foreground">
          Mostra o resultado das regras já salvas. Com a chave geral desligada, é sempre o cálculo
          da Promo.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="preview-supplier">Fornecedor</Label>
            <select
              id="preview-supplier"
              className={SELECT_CLASS}
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value);
                setProduct(null);
              }}
            >
              <option value="">Escolha</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="preview-quantity">Quantidade</Label>
            <Input
              id="preview-quantity"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="preview-technique">Técnica pedida</Label>
            <select
              id="preview-technique"
              className={SELECT_CLASS}
              value={technique}
              onChange={(e) => setTechnique(e.target.value)}
            >
              <option value="">Nenhuma</option>
              {Object.entries(TECHNIQUE_GROUP_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ['preview-colors', 'Cores (opcional)', 'colors'],
              ['preview-width', 'Largura em cm (opcional)', 'width'],
              ['preview-height', 'Altura em cm (opcional)', 'height'],
            ] as const
          ).map(([id, label, key]) => (
            <div key={id} className="space-y-1">
              <Label htmlFor={id}>{label}</Label>
              <Input
                id={id}
                inputMode="decimal"
                value={art[key]}
                onChange={(e) => setArt((prev) => ({ ...prev, [key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <SupplierProductPicker
          id="preview-product"
          supplierId={supplierId}
          selectedName={product?.name ?? ''}
          onSelect={setProduct}
        />
        {!ready ? null : preview.isLoading ? (
          <p className="text-sm text-muted-foreground">Calculando…</p>
        ) : preview.isError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              Não foi possível calcular a prévia.
            </p>
            <Button size="sm" variant="outline" onClick={() => preview.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : !preview.data ? (
          <p className="text-sm text-muted-foreground">Prévia ainda não disponível.</p>
        ) : (
          <Result result={preview.data} />
        )}
      </CardContent>
    </Card>
  );
}
