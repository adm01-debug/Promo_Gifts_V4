import { useMemo, useState } from 'react';
import { HelpCircle, Pencil, Plus, Search } from 'lucide-react';
import { FaqFormDialog } from '@/components/admin/faqs/FaqFormDialog';
import { FAQ_SCOPES, FAQ_SCOPE_LABEL, isFaqScope } from '@/components/admin/faqs/faqModel';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useAdminFaqs,
  useSaveFaq,
  useUpdateFaqFlags,
  type AdminFaq,
} from '@/hooks/products/useProductFaqs';

const ALL_SCOPES = '__all__';

export default function AdminFaqsPage() {
  const query = useAdminFaqs();
  const save = useSaveFaq();
  const flags = useUpdateFaqFlags();
  const [scope, setScope] = useState(ALL_SCOPES);
  const [term, setTerm] = useState('');
  const [editing, setEditing] = useState<AdminFaq | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const visible = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (query.data ?? []).filter(
      (f) =>
        (scope === ALL_SCOPES || f.faq_scope === scope) &&
        (needle === '' ||
          f.question.toLowerCase().includes(needle) ||
          f.answer.toLowerCase().includes(needle)),
    );
  }, [query.data, scope, term]);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (faq: AdminFaq) => {
    setEditing(faq);
    setDialogOpen(true);
  };

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="FAQ dos produtos" noIndex />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
            <HelpCircle className="h-6 w-6" aria-hidden />
            Perguntas frequentes
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Perguntas e respostas mostradas na página do produto (do produto, da categoria dele e as
            sem alvo: geral, personalização, frete e pagamento). Também entram no dado estruturado
            do Google e na nota de SEO do produto.
          </p>
        </div>
        <Button onClick={openNew} data-testid="new-faq-button">
          <Plus className="mr-2 h-4 w-4" />
          Nova FAQ
        </Button>
      </header>

      {query.isLoading && (
        <div className="space-y-2" data-testid="faqs-loading">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      )}

      {query.isError && (
        <Card data-testid="faqs-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar a lista de FAQs.</p>
            <Button className="mt-4" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {query.data && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger className="w-48" data-testid="filter-scope">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_SCOPES}>Todos os escopos</SelectItem>
                {FAQ_SCOPES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {FAQ_SCOPE_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground"
                aria-hidden
              />
              <Input
                className="w-72 pl-8"
                placeholder="Buscar na pergunta ou resposta"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                data-testid="filter-search"
              />
            </div>
            <span className="text-sm text-muted-foreground">
              {visible.length} de {query.data.length}
            </span>
          </div>

          {visible.length === 0 ? (
            <Card data-testid="faqs-empty">
              <CardContent className="p-6 text-sm text-muted-foreground">
                Nenhuma FAQ com esses filtros. Use “Nova FAQ” para cadastrar.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table data-testid="faqs-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ordem</TableHead>
                      <TableHead>Pergunta</TableHead>
                      <TableHead>Vale para</TableHead>
                      <TableHead>Destaque</TableHead>
                      <TableHead>Ativa</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((f) => (
                      <TableRow key={f.id} data-testid="faq-row">
                        <TableCell className="tabular-nums">{f.display_order ?? 0}</TableCell>
                        <TableCell className="max-w-xl truncate font-medium">
                          {f.question}
                        </TableCell>
                        <TableCell className="text-sm">
                          <Badge variant="outline">
                            {isFaqScope(f.faq_scope) ? FAQ_SCOPE_LABEL[f.faq_scope] : f.faq_scope}
                          </Badge>{' '}
                          {f.targetLabel && (
                            <span className="text-muted-foreground">{f.targetLabel}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={f.is_featured ?? false}
                            onCheckedChange={(v) =>
                              flags.mutate({ id: f.id, changes: { is_featured: v } })
                            }
                            aria-label={`Destacar FAQ ${f.question}`}
                          />
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={f.is_active ?? false}
                            onCheckedChange={(v) =>
                              flags.mutate({ id: f.id, changes: { is_active: v } })
                            }
                            aria-label={`Ativar FAQ ${f.question}`}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEdit(f)}
                            aria-label={`Editar FAQ ${f.question}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}

      <FaqFormDialog
        open={dialogOpen}
        faq={editing}
        saving={save.isPending}
        onClose={() => setDialogOpen(false)}
        onSave={(payload, id) =>
          save.mutate({ id, payload }, { onSuccess: () => setDialogOpen(false) })
        }
      />
    </div>
  );
}
