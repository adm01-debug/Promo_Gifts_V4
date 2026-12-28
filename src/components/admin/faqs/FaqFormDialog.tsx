import { useEffect, useState } from 'react';
import { CategorySelect } from '@/components/admin/products/CategorySelect';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useSimilarityProductSearch } from '@/hooks/products/useSimilarityGroups';
import {
  EMPTY_FAQ_FORM,
  FAQ_SCOPES,
  FAQ_SCOPE_LABEL,
  faqToForm,
  isFaqScope,
  toFaqPayload,
  validateFaq,
  type FaqErrors,
  type FaqForm,
  type FaqPayload,
} from './faqModel';
import type { AdminFaq } from '@/hooks/products/useProductFaqs';

interface Props {
  open: boolean;
  faq: AdminFaq | null;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: FaqPayload, id?: string) => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-destructive" role="alert">
      {message}
    </p>
  );
}

export function FaqFormDialog({ open, faq, saving, onClose, onSave }: Props) {
  const [form, setForm] = useState<FaqForm>(EMPTY_FAQ_FORM);
  const [errors, setErrors] = useState<FaqErrors>({});
  const [productTerm, setProductTerm] = useState('');
  const search = useSimilarityProductSearch(productTerm);

  useEffect(() => {
    if (open) {
      setForm(faq ? faqToForm(faq, faq.targetLabel ?? '') : EMPTY_FAQ_FORM);
      setErrors({});
      setProductTerm('');
    }
  }, [open, faq]);

  const set = <K extends keyof FaqForm>(key: K, value: FaqForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = () => {
    const found = validateFaq(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onSave(toFaqPayload(form), faq?.id);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-2xl" data-testid="faq-dialog">
        <DialogHeader>
          <DialogTitle>{faq ? 'Editar FAQ' : 'Nova FAQ'}</DialogTitle>
          <DialogDescription>
            A pergunta aparece na página do produto e entra no dado estruturado (FAQPage) do Google.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="faq-question">Pergunta</Label>
            <Input
              id="faq-question"
              value={form.question}
              onChange={(e) => set('question', e.target.value)}
            />
            <FieldError message={errors.question} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="faq-answer">Resposta (texto simples)</Label>
            <Textarea
              id="faq-answer"
              rows={4}
              value={form.answer}
              onChange={(e) => set('answer', e.target.value)}
            />
            <FieldError message={errors.answer} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="faq-scope">Vale para</Label>
              <Select
                value={form.faq_scope}
                onValueChange={(v) => {
                  if (isFaqScope(v)) set('faq_scope', v);
                }}
              >
                <SelectTrigger id="faq-scope" data-testid="faq-scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FAQ_SCOPES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {FAQ_SCOPE_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="faq-order">Ordem</Label>
              <Input
                id="faq-order"
                inputMode="numeric"
                value={form.display_order}
                onChange={(e) => set('display_order', e.target.value)}
              />
              <FieldError message={errors.display_order} />
            </div>
          </div>

          {form.faq_scope === 'product' && (
            <div className="space-y-1.5">
              <Label htmlFor="faq-product">Produto</Label>
              {form.product_id ? (
                <p className="text-sm">
                  {form.product_label || form.product_id}{' '}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setForm((p) => ({ ...p, product_id: '', product_label: '' }))}
                  >
                    Trocar
                  </Button>
                </p>
              ) : (
                <>
                  <Input
                    id="faq-product"
                    placeholder="Busque por SKU ou nome"
                    value={productTerm}
                    onChange={(e) => setProductTerm(e.target.value)}
                  />
                  <ul className="divide-y rounded-md border empty:hidden">
                    {(search.data ?? []).map((hit) => (
                      <li key={hit.id}>
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              product_id: hit.id,
                              product_label: `${hit.skuPromo} ${hit.name}`,
                            }))
                          }
                        >
                          <span className="font-mono text-xs text-muted-foreground">
                            {hit.skuPromo}
                          </span>{' '}
                          {hit.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <FieldError message={errors.product_id} />
            </div>
          )}

          {form.faq_scope === 'category' && (
            <div className="space-y-1.5">
              <Label id="faq-category-label">Categoria</Label>
              <CategorySelect
                value={form.category_id}
                onChange={(id) => set('category_id', id)}
                error={errors.category_id}
                labelledBy="faq-category-label"
              />
              <FieldError message={errors.category_id} />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="faq-keywords">Palavras-chave (separadas por vírgula)</Label>
            <Input
              id="faq-keywords"
              value={form.keywords}
              onChange={(e) => set('keywords', e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-6">
            <div className="flex items-center gap-2">
              <Switch
                id="faq-active"
                checked={form.is_active}
                onCheckedChange={(v) => set('is_active', v)}
              />
              <Label htmlFor="faq-active">Ativa</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="faq-featured"
                checked={form.is_featured}
                onCheckedChange={(v) => set('is_featured', v)}
              />
              <Label htmlFor="faq-featured">Destaque</Label>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving} data-testid="faq-save">
            {saving ? 'Salvando…' : 'Salvar FAQ'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
