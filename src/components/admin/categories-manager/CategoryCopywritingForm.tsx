/**
 * CategoryCopywritingForm — aba "Copywriting IA" da configuração de categoria.
 *
 * Edita `category_copywriting_config`, lida pela edge function `word-magic` (RPC get_copywriting_config)
 * para escrever descrições com IA. Mostra de onde a categoria herda a config quando não tem a própria.
 * Sem exclusão (só dev pode apagar): "desativar" é o switch Ativa.
 */
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  COPYWRITING_LIST_FIELDS,
  TOM_VOZ_LABELS,
  TOM_VOZ_VALUES,
  UNIT_MAX_LENGTH,
  emptyCopywritingForm,
  isTomVoz,
  normalizeList,
  useCategoryCopywriting,
  useResolvedCopywriting,
  useSaveCategoryCopywriting,
  validateCopywritingForm,
  type CopywritingForm,
  type CopywritingListField,
} from '@/hooks/admin/useCategoryCopywriting';

const LIST_LABELS: Record<CopywritingListField, string> = {
  personas: 'Personas',
  ocasioes: 'Ocasiões',
  keywords_seo: 'Palavras-chave de SEO',
  ctas: 'Chamadas para ação (CTAs)',
  diferenciais: 'Diferenciais',
  beneficios_emocionais: 'Benefícios emocionais',
  objecoes_comuns: 'Objeções comuns',
};

function ChipsField({
  id,
  label,
  values,
  onChange,
}: {
  id: string;
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const next = normalizeList([...values, draft]);
    setDraft('');
    if (next.length !== values.length) onChange(next);
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-wrap gap-1.5" data-testid={`chips-${id}`}>
        {values.map((value) => (
          <Badge key={value} variant="secondary" className="gap-1">
            {value}
            <button
              type="button"
              aria-label={`Remover ${value}`}
              className="rounded-full px-1 hover:bg-destructive/20"
              onClick={() => onChange(values.filter((v) => v !== value))}
            >
              ×
            </button>
          </Badge>
        ))}
      </div>
      <Input
        id={id}
        value={draft}
        placeholder="Digite e tecle Enter"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
      />
    </div>
  );
}

export function CategoryCopywritingForm({ categoryId }: { categoryId: string }) {
  const own = useCategoryCopywriting(categoryId);
  const resolved = useResolvedCopywriting(categoryId);
  const save = useSaveCategoryCopywriting(categoryId);
  const [form, setForm] = useState<CopywritingForm>(emptyCopywritingForm());

  useEffect(() => {
    if (own.isSuccess) setForm(own.data ?? emptyCopywritingForm());
  }, [own.isSuccess, own.data, categoryId]);

  if (own.isLoading) {
    return (
      <div className="space-y-2" data-testid="copywriting-loading">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (own.isError) {
    return (
      <div className="flex items-center gap-3 text-sm" data-testid="copywriting-error">
        <span className="text-destructive">Não foi possível carregar a configuração.</span>
        <Button size="sm" variant="outline" onClick={() => own.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const patch = (partial: Partial<CopywritingForm>) => setForm((prev) => ({ ...prev, ...partial }));
  const invalid = validateCopywritingForm(form);
  const hasOwn = own.data !== null && own.data !== undefined;

  const submit = async () => {
    try {
      await save.mutateAsync(form);
      toast.success('Configuração de copywriting salva');
    } catch (err) {
      toast.error('Erro ao salvar a configuração', { description: sanitizeError(err) });
    }
  };

  return (
    <div className="space-y-4" data-testid="copywriting-form">
      {!hasOwn && (
        <p
          className="rounded-md border border-dashed p-3 text-sm text-muted-foreground"
          data-testid="copywriting-inherit"
        >
          {resolved.isSuccess && resolved.data.inheritedFrom
            ? `Esta categoria ainda não tem configuração própria: a IA usa a de "${resolved.data.inheritedFrom}" (herdado do pai).`
            : resolved.isSuccess && resolved.data.isDefault
              ? 'Nenhuma categoria acima tem configuração: a IA usa o padrão do sistema. Preencha para criar a própria.'
              : 'Esta categoria ainda não tem configuração própria. Preencha para criar.'}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cw-tom">Tom de voz</Label>
          <select
            id="cw-tom"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={form.tom_voz}
            onChange={(e) => {
              if (isTomVoz(e.target.value)) patch({ tom_voz: e.target.value });
            }}
          >
            {TOM_VOZ_VALUES.map((tom) => (
              <option key={tom} value={tom}>
                {TOM_VOZ_LABELS[tom]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 pb-2">
          <Switch
            id="cw-active"
            checked={form.is_active}
            onCheckedChange={(checked) => patch({ is_active: checked })}
          />
          <Label htmlFor="cw-active">Ativa (a IA usa esta configuração)</Label>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {COPYWRITING_LIST_FIELDS.map((field) => (
          <ChipsField
            key={field}
            id={`cw-${field}`}
            label={LIST_LABELS[field]}
            values={form[field]}
            onChange={(next) => patch({ [field]: next })}
          />
        ))}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="cw-story">Modelo de storytelling</Label>
        <Textarea
          id="cw-story"
          rows={3}
          value={form.storytelling_template}
          onChange={(e) => patch({ storytelling_template: e.target.value })}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ['unidade_peso', 'Unidade de peso', 'cw-u-peso'],
            ['unidade_capacidade', 'Unidade de capacidade', 'cw-u-cap'],
            ['unidade_dimensao', 'Unidade de dimensão', 'cw-u-dim'],
          ] as const
        ).map(([field, label, id]) => (
          <div key={field} className="space-y-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Input
              id={id}
              maxLength={UNIT_MAX_LENGTH}
              value={form[field]}
              onChange={(e) => patch({ [field]: e.target.value })}
            />
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Button
          onClick={submit}
          disabled={save.isPending || invalid !== null}
          data-testid="copywriting-save"
        >
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Salvar
        </Button>
        {invalid && <span className="text-xs text-destructive">{invalid}</span>}
      </div>
    </div>
  );
}
