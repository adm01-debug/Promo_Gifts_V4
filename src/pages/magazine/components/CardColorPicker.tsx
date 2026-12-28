import { Check } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { ProductColor } from '@/types/product-catalog';

const VISIBLE = 3;

interface Props {
  productName: string;
  colors: ProductColor[];
  selected: string | undefined;
  /** Produto já na revista: a cor passa a ser trocada na lista "Na revista". */
  disabled?: boolean;
  onSelect: (colorName: string) => void;
}

/** Bolinhas de cor do card do catálogo: escolhem a variante que entra na revista. */
export function CardColorPicker({ productName, colors, selected, disabled, onSelect }: Props) {
  // O rodapé do card distribui três filhos: sem cores, fica o espaço vazio.
  if (colors.length === 0) return <span />;
  const first = colors.slice(0, VISIBLE);
  const chosen = colors.find((c) => c.name === selected);
  // A cor escolhida no "+N" continua visível no card.
  const visible = chosen && !first.includes(chosen) ? [...first.slice(0, -1), chosen] : first;
  const rest = colors.filter((c) => !visible.includes(c));

  return (
    <span className="flex items-center gap-0.5" role="group" aria-label={`Cores de ${productName}`}>
      {visible.map((c) => (
        <button
          key={c.name}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(c.name)}
          aria-label={`Cor ${c.name}`}
          aria-pressed={c.name === selected}
          title={c.name}
          className="flex h-6 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed"
        >
          <span
            aria-hidden
            className={cn(
              'h-3.5 w-3.5 rounded-full ring-1 ring-border-strong',
              c.name === selected && 'ring-2 ring-primary ring-offset-1 ring-offset-background',
            )}
            style={{ background: c.hex }}
          />
        </button>
      ))}
      {rest.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label={`Mais ${rest.length} cores de ${productName}`}
              className="h-6 rounded-sm px-1 text-[10px] text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              +{rest.length}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="pg-module max-h-64 w-44 overflow-y-auto rounded-lg border-border bg-popover p-1.5"
          >
            {rest.map((c) => (
              <DropdownMenuItem
                key={c.name}
                onSelect={() => onSelect(c.name)}
                className="h-8 gap-2 rounded-md text-[13px]"
              >
                <span
                  aria-hidden
                  className="h-3 w-3 rounded-full ring-1 ring-border-strong"
                  style={{ background: c.hex }}
                />
                <span className="truncate">{c.name}</span>
                {c.name === selected && <Check className="ml-auto h-3.5 w-3.5" aria-hidden />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </span>
  );
}
