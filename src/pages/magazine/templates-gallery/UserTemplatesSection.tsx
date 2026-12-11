/**
 * UserTemplatesSection — abas "Meus templates" e "Da organização" na galeria /magazine/templates.
 * "Usar" cria a revista a partir do template base (magazine_create_v2) e aplica cores e
 * opções de conteúdo salvas (magazineService.updateBranding/updateContent).
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Share2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { magazineService } from '@/services/magazineService';
import {
  USER_TEMPLATE_NAME_MAX,
  type MagazineUserTemplate,
} from '@/services/magazineUserTemplatesService';
import { magazineContentSettingsSchema } from '@/types/magazine';
import { cn } from '@/lib/utils';
import { useMagazineUserTemplates } from '../hooks/useMagazineUserTemplates';
import { getTemplate, listTemplates } from '../components/templates/TemplateRegistry';
import { PG_BTN_OUTLINE, PG_PANEL, PG_SECTION_TITLE, pgPill } from '../pg';

type Tab = 'mine' | 'org';

/** Mesmo fallback visual de `getTemplate` para ids que o catálogo não conhece mais. */
function resolveTemplate(templateId: string) {
  return listTemplates().find((entry) => entry.id === templateId) ?? getTemplate('editorial-vogue');
}

function errMsg(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function UserTemplatesSection({ userId }: { userId: string | undefined }) {
  const navigate = useNavigate();
  const { query, rename, setShared, remove } = useMagazineUserTemplates(userId);
  const [tab, setTab] = useState<Tab>('mine');
  const [usingId, setUsingId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleting, setDeleting] = useState<MagazineUserTemplate | null>(null);

  const all = query.data ?? [];
  const mine = all.filter((t) => t.ownerId === userId);
  const org = all.filter((t) => t.ownerId !== userId);
  const visible = tab === 'mine' ? mine : org;

  const handleUse = async (template: MagazineUserTemplate) => {
    if (!userId || usingId) return;
    setUsingId(template.id);
    try {
      const content = magazineContentSettingsSchema.safeParse(template.content);
      if (!content.success) throw new Error('As opções de conteúdo do template são inválidas.');
      const magazine = await magazineService.create({
        ownerId: userId,
        organizationId: template.organizationId,
        templateId: resolveTemplate(template.templateId).id,
      });
      const brandingPatch: Parameters<typeof magazineService.updateBranding>[1] = {};
      if (template.branding.colors) {
        brandingPatch.colors = template.branding.colors;
      }
      if (template.branding.category !== undefined)
        brandingPatch.category = template.branding.category;
      if (Object.keys(brandingPatch).length > 0) {
        await magazineService.updateBranding(magazine.id, brandingPatch);
      }
      if (Object.keys(template.content).length > 0) {
        await magazineService.updateContent(magazine.id, content.data);
      }
      navigate(`/magazine/${magazine.id}`);
    } catch (error) {
      toast.error(errMsg(error, 'Não foi possível criar a revista a partir do template.'));
    } finally {
      setUsingId(null);
    }
  };

  const submitRename = (template: MagazineUserTemplate) => {
    rename.mutate(
      { id: template.id, name: renameValue },
      {
        onSuccess: () => {
          setRenamingId(null);
          toast.success('Template renomeado.');
        },
        onError: (e) => toast.error(errMsg(e, 'Não foi possível renomear.')),
      },
    );
  };

  return (
    <section
      aria-labelledby="user-templates-heading"
      className="mt-10"
      data-testid="user-templates"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="user-templates-heading" className={PG_SECTION_TITLE}>
          Templates salvos
        </h2>
        <div role="group" aria-label="Origem dos templates salvos" className="flex gap-2">
          <button
            type="button"
            aria-pressed={tab === 'mine'}
            onClick={() => setTab('mine')}
            className={pgPill(tab === 'mine', 'h-9 px-4')}
          >
            Meus templates ({mine.length})
          </button>
          <button
            type="button"
            aria-pressed={tab === 'org'}
            onClick={() => setTab('org')}
            className={pgPill(tab === 'org', 'h-9 px-4')}
          >
            Da organização ({org.length})
          </button>
        </div>
      </div>

      {query.isLoading ? (
        <div
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          data-testid="user-templates-loading"
        >
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <div
          className={cn(PG_PANEL, 'flex items-center justify-between gap-3 p-4 text-[13px]')}
          role="alert"
        >
          <span>Não foi possível carregar seus templates.</span>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div
          className={cn(
            PG_PANEL,
            'border-dashed p-8 text-center text-[13px] text-muted-foreground',
          )}
        >
          {tab === 'mine'
            ? 'Você ainda não salvou templates. No editor da revista, use "Salvar como meu template".'
            : 'Nenhum template compartilhado pela sua organização.'}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((t) => {
            const isOwner = t.ownerId === userId;
            const base = resolveTemplate(t.templateId);
            return (
              <li
                key={t.id}
                className={cn(PG_PANEL, 'flex flex-col gap-3 p-4')}
                data-testid="user-template-card"
              >
                {renamingId === t.id ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitRename(t);
                    }}
                  >
                    <Input
                      value={renameValue}
                      maxLength={USER_TEMPLATE_NAME_MAX}
                      onChange={(e) => setRenameValue(e.target.value)}
                      aria-label="Novo nome do template"
                      autoFocus
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={rename.isPending || !renameValue.trim()}
                    >
                      Salvar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRenamingId(null)}
                    >
                      Cancelar
                    </Button>
                  </form>
                ) : (
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-foreground">{t.name}</p>
                    <p className="text-[12px] text-muted-foreground">
                      Base: {base.name}
                      {t.sharedInOrg ? ' · compartilhado com a organização' : ''}
                    </p>
                  </div>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => handleUse(t)} disabled={usingId !== null}>
                    {usingId === t.id ? 'Criando revista…' : 'Usar template'}
                  </Button>
                  {isOwner && (
                    <>
                      <Button
                        variant="outline"
                        size="icon"
                        className={cn(PG_BTN_OUTLINE, 'h-8 w-8')}
                        aria-label={`Renomear ${t.name}`}
                        onClick={() => {
                          setRenamingId(t.id);
                          setRenameValue(t.name);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                      {t.organizationId && (
                        <Button
                          variant="outline"
                          size="icon"
                          className={cn(PG_BTN_OUTLINE, 'h-8 w-8')}
                          aria-label={
                            t.sharedInOrg
                              ? `Parar de compartilhar ${t.name}`
                              : `Compartilhar ${t.name} com a organização`
                          }
                          aria-pressed={t.sharedInOrg}
                          disabled={setShared.isPending}
                          onClick={() =>
                            setShared.mutate(
                              { id: t.id, shared: !t.sharedInOrg },
                              {
                                onError: (e) => toast.error(errMsg(e, 'Não foi possível alterar.')),
                              },
                            )
                          }
                        >
                          <Share2 className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="icon"
                        className={cn(PG_BTN_OUTLINE, 'h-8 w-8')}
                        aria-label={`Excluir ${t.name}`}
                        onClick={() => setDeleting(t)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir template?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.name}" será removido, inclusive para quem usa o compartilhamento da
              organização. As revistas já criadas com ele não mudam.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!deleting) return;
                remove.mutate(deleting.id, {
                  onSuccess: () => toast.success('Template excluído.'),
                  onError: (e) => toast.error(errMsg(e, 'Não foi possível excluir.')),
                });
                setDeleting(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
