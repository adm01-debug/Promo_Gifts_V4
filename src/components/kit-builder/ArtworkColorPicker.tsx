/** Cores da arte: amostras prontas e campo para informar hexadecimal ou Pantone. */
import { useId, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ARTWORK_COLOR_PRESETS,
  isHexColor,
  normalizeArtworkColor,
} from '@/lib/kit-builder/artwork-color';
import { cn } from '@/lib/utils';

interface ArtworkColorPickerProps {
  value: string[];
  /** Marca ou desmarca a cor; o limite de cores é de quem chama. */
  onToggle: (color: string) => void;
}

export function ArtworkColorPicker({ value, onToggle }: ArtworkColorPickerProps) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);
  const custom = value.filter((color) => !ARTWORK_COLOR_PRESETS.some((preset) => preset === color));

  const addColor = () => {
    const color = normalizeArtworkColor(draft);
    if (!color) {
      setInvalid(true);
      return;
    }
    if (!value.includes(color)) onToggle(color);
    setDraft('');
    setInvalid(false);
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Cores da arte</Label>
      <div className="flex flex-wrap gap-2">
        {ARTWORK_COLOR_PRESETS.map((color) => {
          const selected = value.includes(color);
          return (
            <button
              key={color}
              type="button"
              aria-label={`Cor ${color}`}
              aria-pressed={selected}
              onClick={() => onToggle(color)}
              className={cn(
                'h-8 w-8 rounded-full border-2 shadow-sm',
                selected ? 'border-primary ring-2 ring-primary/30' : 'border-border',
              )}
              style={{ backgroundColor: color }}
            />
          );
        })}
      </div>
      {custom.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Cores informadas">
          {custom.map((color) => (
            <li key={color}>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-8 gap-1.5 text-xs"
                aria-label={`Remover cor ${color}`}
                onClick={() => onToggle(color)}
              >
                {isHexColor(color) && (
                  <span
                    className="h-3.5 w-3.5 rounded-full border"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                )}
                {color}
                <X className="h-3 w-3" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex max-w-xs gap-2">
        <Input
          id={id}
          value={draft}
          maxLength={32}
          placeholder="#0057b8 ou Pantone 286 C"
          aria-invalid={invalid}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            setDraft(event.target.value);
            setInvalid(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            addColor();
          }}
        />
        <Button type="button" variant="outline" onClick={addColor} disabled={!draft.trim()}>
          Adicionar
        </Button>
      </div>
      <p
        id={`${id}-hint`}
        role={invalid ? 'alert' : undefined}
        className={cn('text-xs', invalid ? 'text-destructive' : 'text-muted-foreground')}
      >
        {invalid
          ? 'Cor não reconhecida. Use hexadecimal (#0057b8) ou Pantone (Pantone 286 C).'
          : 'A quantidade selecionada alimenta o cálculo; a produção valida as cores finais.'}
      </p>
    </div>
  );
}
