import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { ColunaInfo, LinhaTabela } from '@/hooks/admin/useBackendTable';

interface Props {
  titulo: string;
  colunas: ColunaInfo[];
  linha: LinhaTabela | null;
  onClose: () => void;
}

function valorCompleto(valor: LinhaTabela[string]): string {
  if (valor === null || valor === undefined) return '—';
  if (typeof valor === 'object') return JSON.stringify(valor, null, 2);
  if (typeof valor === 'boolean') return valor ? 'sim' : 'não';
  return String(valor);
}

export function BackendRowSheet({ titulo, colunas, linha, onClose }: Props) {
  return (
    <Sheet open={!!linha} onOpenChange={(aberto) => !aberto && onClose()}>
      <SheetContent className="w-full sm:max-w-xl" data-testid="backend-row-sheet">
        <SheetHeader>
          <SheetTitle>{titulo}</SheetTitle>
          <SheetDescription>Todos os campos do registro. Somente leitura.</SheetDescription>
        </SheetHeader>
        <ScrollArea className="mt-4 h-[calc(100vh-8rem)] pr-3">
          <dl className="space-y-3">
            {linha &&
              colunas.map((c) => (
                <div key={c.nome} className="rounded-md border p-2">
                  <dt className="text-xs font-medium text-muted-foreground">{c.nome}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words font-mono text-sm">
                    {valorCompleto(linha[c.nome])}
                  </dd>
                </div>
              ))}
          </dl>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
