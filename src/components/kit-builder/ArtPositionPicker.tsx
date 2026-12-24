/**
 * Onde a arte fica na face do produto.
 *
 * O mockup posicionava a logo sempre no centro (`positionX/positionY` fixos em 50),
 * então o cliente aprovava uma peça com a gravação em um ponto que a fábrica não
 * necessariamente reproduz. Este seletor grava a posição escolhida em
 * `KitItemPersonalization.artPositionX/artPositionY` e ela vai no payload da edge
 * `generate-mockup` e no registro do mockup gerado.
 *
 * Fica em arquivo próprio porque `PersonalizationConfig.tsx` já está acima do
 * limite do gate de tamanho de arquivo.
 */
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Valores das três colunas/linhas: terço inicial, centro e terço final da face. */
const POSICOES = [25, 50, 75] as const;

const ROTULOS: Record<string, string> = {
  '25:25': 'Canto superior esquerdo',
  '50:25': 'Topo, centro',
  '75:25': 'Canto superior direito',
  '25:50': 'Meio, à esquerda',
  '50:50': 'Centro',
  '75:50': 'Meio, à direita',
  '25:75': 'Canto inferior esquerdo',
  '50:75': 'Base, centro',
  '75:75': 'Canto inferior direito',
};

interface ArtPositionPickerProps {
  /** Posição atual em % (0–100). Ausente = centro. */
  x?: number;
  y?: number;
  /** Nome da área de gravação selecionada, usado no texto de apoio. */
  positionName?: string;
  /** Medidas máximas da área em cm, quando conhecidas. */
  maxWidthCm?: number | null;
  maxHeightCm?: number | null;
  onChange: (x: number, y: number) => void;
}

/** Distância máxima (em pontos percentuais) para considerar uma posição "igual". */
const TOLERANCIA = 6;

function mesmoPonto(atual: number | undefined, esperado: number): boolean {
  return Math.abs((atual ?? 50) - esperado) <= TOLERANCIA;
}

export function ArtPositionPicker({
  x,
  y,
  positionName,
  maxWidthCm,
  maxHeightCm,
  onChange,
}: ArtPositionPickerProps) {
  const medidas =
    typeof maxWidthCm === 'number' && typeof maxHeightCm === 'number'
      ? `área de ${maxWidthCm}×${maxHeightCm} cm`
      : null;

  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-medium">Onde a arte fica</p>
        <p className="text-xs text-muted-foreground">
          {positionName ? `Ponto de gravação em ${positionName}` : 'Ponto de gravação'}
          {medidas ? ` · ${medidas}` : ''}
        </p>
      </div>
      <div
        className="grid w-fit grid-cols-3 gap-1"
        role="group"
        aria-label="Posição da arte na face do produto"
      >
        {POSICOES.map((linhaY) =>
          POSICOES.map((colunaX) => {
            const selecionado = mesmoPonto(x, colunaX) && mesmoPonto(y, linhaY);
            const rotulo = ROTULOS[`${colunaX}:${linhaY}`];
            return (
              <Button
                key={`${colunaX}:${linhaY}`}
                type="button"
                size="icon"
                variant={selecionado ? 'default' : 'outline'}
                className={cn('h-8 w-8', selecionado && 'ring-2 ring-primary/30')}
                aria-label={rotulo}
                aria-pressed={selecionado}
                title={rotulo}
                onClick={() => onChange(colunaX, linhaY)}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'block h-1.5 w-1.5 rounded-full bg-current',
                    selecionado ? 'opacity-100' : 'opacity-40',
                  )}
                />
              </Button>
            );
          }),
        )}
      </div>
    </div>
  );
}
