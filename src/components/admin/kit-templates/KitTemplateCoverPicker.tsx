/** Capa do destaque: foto da caixa ou de um item do kit, ou um endereço colado. */
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Fotos da caixa e dos itens guardados no destaque, sem repetição. */
export function kitCoverOptions(box: unknown, items: unknown): string[] {
  const urls = [box, ...(Array.isArray(items) ? items : [])].map((entry: unknown) =>
    entry && typeof entry === 'object' && 'imageUrl' in entry ? entry.imageUrl : null,
  );
  return [...new Set(urls.filter((url): url is string => typeof url === 'string' && url !== ''))];
}

interface KitTemplateCoverPickerProps {
  value: string;
  options: string[];
  onChange: (url: string) => void;
}

export function KitTemplateCoverPicker({ value, options, onChange }: KitTemplateCoverPickerProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="tpl-cover" className="text-xs">
        Capa
      </Label>
      {options.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {options.map((url, index) => (
            <button
              key={url}
              type="button"
              aria-label={`Usar a foto ${index + 1} como capa`}
              aria-pressed={value === url}
              onClick={() => onChange(url)}
              className={cn(
                'h-14 w-14 overflow-hidden rounded-md border-2',
                value === url ? 'border-primary' : 'border-border',
              )}
            >
              <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <Input
        id="tpl-cover"
        type="url"
        placeholder="https://… (opcional)"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
