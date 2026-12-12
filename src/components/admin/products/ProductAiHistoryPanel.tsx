/**
 * Historico de versoes dos textos gerados por IA do produto + comparacao lado a lado.
 * Somente leitura (get_product_ai_history / compare_product_ai_versions).
 */
import { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertCircle, History } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SectionCard } from './ProductFormHelpers';
import {
  useProductAiHistory,
  useProductAiVersionDiff,
  type AiHistoryVersion,
} from '@/hooks/products/useProductAiHistory';

const FIELD_LABEL: Record<string, string> = {
  ai_title: 'Título',
  ai_description: 'Descrição',
  model: 'Modelo',
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : format(d, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

function VersionSummary({ v }: { v: AiHistoryVersion }) {
  return (
    <span className="flex flex-wrap items-center gap-2 text-left text-sm">
      <Badge variant="secondary">v{v.version}</Badge>
      <span>{formatDate(v.generatedAt)}</span>
      {v.model && <span className="text-muted-foreground">{v.model}</span>}
      {v.tokensUsed !== null && (
        <span className="text-xs text-muted-foreground">
          {v.tokensUsed.toLocaleString('pt-BR')} tokens
        </span>
      )}
    </span>
  );
}

function VersionDiff({
  productId,
  versionA,
  versionB,
}: {
  productId: string;
  versionA: number;
  versionB: number;
}) {
  const diff = useProductAiVersionDiff(productId, versionA, versionB);

  if (diff.isLoading) return <Skeleton className="h-24 w-full" data-testid="ai-diff-loading" />;
  if (diff.isError) {
    return (
      <div
        className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        data-testid="ai-diff-error"
      >
        <span className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4" /> Não foi possível comparar essas versões.
          <AlertCircle className="h-4 w-4" /> Não foi possível comparar as versões.
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => diff.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  const rows = diff.data ?? [];
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="ai-diff-empty">
        Uma das versões não foi encontrada.
      </p>
    );
  }
  return (
    <div className="space-y-3" data-testid="ai-diff">
      {rows.map((r) => (
        <div key={r.campo} className="space-y-1" data-testid="ai-diff-row">
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            {FIELD_LABEL[r.campo] ?? r.campo}
            {!r.differs && <Badge variant="outline">igual</Badge>}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <p
              className={`whitespace-pre-wrap rounded-md border p-2 text-sm ${r.differs ? 'bg-amber-500/5' : ''}`}
            >
              {r.versaoA || '—'}
            </p>
            <p
              className={`whitespace-pre-wrap rounded-md border p-2 text-sm ${r.differs ? 'bg-emerald-500/5' : ''}`}
            >
              {r.versaoB || '—'}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProductAiHistoryPanel({ productId }: { productId: string }) {
  const history = useProductAiHistory(productId);
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);

  const versions = history.data ?? [];

  return (
    <SectionCard
      id="ai-history"
      title="Histórico de versões da IA"
      icon={History}
      subtitle="Textos gerados por IA para este produto (somente leitura)"
    >
      {history.isLoading ? (
        <div className="space-y-2" data-testid="ai-history-loading">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : history.isError ? (
        <div
          className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          data-testid="ai-history-error"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" /> Não foi possível carregar o histórico.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => history.refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : versions.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="ai-history-empty">
          Este produto ainda não tem versões geradas por IA.
        </p>
      ) : (
        <div className="space-y-4">
          <Accordion type="single" collapsible data-testid="ai-history-list">
            {versions.map((v) => (
              <AccordionItem key={v.version} value={String(v.version)}>
                <AccordionTrigger className="py-2">
                  <VersionSummary v={v} />
                </AccordionTrigger>
                <AccordionContent className="space-y-2 text-sm">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Título</p>
                    <p>{v.aiTitle || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Descrição</p>
                    <p className="whitespace-pre-wrap">{v.aiDescription || '—'}</p>
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>

          {versions.length >= 2 && (
            <div className="space-y-3 border-t pt-3" data-testid="ai-compare">
              <p className="text-sm font-medium">Comparar duas versões</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['Versão A', a, setA],
                    ['Versão B', b, setB],
                  ] as const
                ).map(([label, value, setter]) => (
                  <Select
                    key={label}
                    value={value === null ? undefined : String(value)}
                    onValueChange={(v) => setter(Number(v))}
                  >
                    <SelectTrigger className="h-9 w-[180px]" aria-label={label}>
                      <SelectValue placeholder={label} />
                    </SelectTrigger>
                    <SelectContent>
                      {versions.map((v) => (
                        <SelectItem key={v.version} value={String(v.version)}>
                          v{v.version} · {formatDate(v.generatedAt)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ))}
              </div>
              {a !== null && b !== null && a === b && (
                <p className="text-xs text-muted-foreground">Escolha duas versões diferentes.</p>
              )}
              {a !== null && b !== null && a !== b && (
                <VersionDiff productId={productId} versionA={a} versionB={b} />
              )}
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}
