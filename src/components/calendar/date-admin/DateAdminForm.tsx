import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { validateDateForm, type DateForm } from '@/hooks/calendar/useCommemorativeDateAdmin';

const CATEGORIES = [
  'comercial',
  'cultural',
  'geral',
  'profissional',
  'religioso',
  'sustentabilidade',
];

type TextField = {
  [K in keyof DateForm]: DateForm[K] extends string ? K : never;
}[keyof DateForm];

interface DateAdminFormProps {
  form: DateForm;
  isSaving: boolean;
  onChange: (form: DateForm) => void;
  onCancel: () => void;
  onSave: () => void;
}

export function DateAdminForm({ form, isSaving, onChange, onCancel, onSave }: DateAdminFormProps) {
  const [error, setError] = useState<string | null>(null);

  const field = (key: TextField, label: string, type = 'text') => (
    <div>
      <Label className="text-xs font-semibold" htmlFor={`data-${key}`}>
        {label}
      </Label>
      <Input
        id={`data-${key}`}
        type={type}
        value={form[key] ?? ''}
        className="mt-1 h-9"
        onChange={(e) => onChange({ ...form, [key]: e.target.value })}
      />
    </div>
  );

  const toggle = (key: 'isActive' | 'isFeatured' | 'isFixed', label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <Switch checked={form[key]} onCheckedChange={(v) => onChange({ ...form, [key]: v })} />
      {label}
    </label>
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateDateForm(form);
    setError(problem);
    if (!problem) onSave();
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      {field('name', 'Nome')}
      <div className="flex flex-wrap gap-4">
        {toggle('isFixed', 'Mesmo dia todo ano')}
        {toggle('isFeatured', 'Destaque')}
        {toggle('isActive', 'Ativa')}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {form.isFixed ? field('day', 'Dia', 'number') : field('variableRule', 'Regra da data')}
        {field('month', 'Mês', 'number')}
        {field('campaignStartDays', 'Antecedência da campanha (dias)', 'number')}
        <div>
          <Label className="text-xs font-semibold" htmlFor="data-categoria">
            Categoria
          </Label>
          <select
            id="data-categoria"
            value={form.category}
            className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm"
            onChange={(e) => onChange({ ...form, category: e.target.value })}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        {field('iconName', 'Ícone')}
        {field('colorHex', 'Cor', 'color')}
        {field('imageUrl', 'Endereço da imagem', 'url')}
        {field('bannerUrl', 'Endereço do banner', 'url')}
      </div>
      <div>
        <Label className="text-xs font-semibold" htmlFor="data-descricao">
          Descrição
        </Label>
        <Textarea
          id="data-descricao"
          value={form.description}
          className="mt-1"
          onChange={(e) => onChange({ ...form, description: e.target.value })}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Voltar
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}
