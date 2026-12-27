/** De onde o destaque novo nasce: do zero, de um kit salvo ou de outro destaque. */
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export const BLANK_SOURCE = 'blank';

export interface KitTemplateSourceOption {
  value: string;
  label: string;
}

interface KitTemplateSourcePickerProps {
  value: string;
  kits: KitTemplateSourceOption[];
  templates: KitTemplateSourceOption[];
  loadError: boolean;
  onChange: (value: string) => void;
}

export function KitTemplateSourcePicker({
  value,
  kits,
  templates,
  loadError,
  onChange,
}: KitTemplateSourcePickerProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="tpl-source">Começar a partir de</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="tpl-source">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={BLANK_SOURCE}>Do zero</SelectItem>
          {kits.length > 0 && (
            <SelectGroup>
              <SelectLabel>Meus kits</SelectLabel>
              {kits.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
          {templates.length > 0 && (
            <SelectGroup>
              <SelectLabel>Copiar um destaque</SelectLabel>
              {templates.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
        </SelectContent>
      </Select>
      {loadError && (
        <p role="status" className="text-xs text-destructive">
          Não foi possível carregar os seus kits salvos.
        </p>
      )}
    </div>
  );
}
