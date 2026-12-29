/**
 * Kits em destaque (cadastrados pela administração) no começo do montador.
 * Escolher um cria um kit novo: nunca grava por cima do que está aberto.
 */
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getKitTemplateIcon } from '@/components/kit-library/kit-template-icons';
import { useKitTemplates, type KitTemplateRow } from '@/hooks/kit-builder/useKitTemplates';

const SHOWN = 4;

export function KitTemplates({ visible }: { visible: boolean }) {
  return visible ? <FeaturedKits /> : null;
}

function FeaturedKits() {
  const navigate = useNavigate();
  const { templates, isLoading, templatesError, refetchTemplates, cloneTemplate, isCloning } =
    useKitTemplates();

  const open = async (template: KitTemplateRow) => {
    const created = await cloneTemplate(template);
    navigate(`/montar-kit?kit=${created.id}&origin=template`);
  };

  if (isLoading || (templates.length === 0 && !templatesError)) return null;

  return (
    <Card className="mb-4 border-dashed border-primary/20 bg-primary/5">
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Sparkles className="h-4 w-4 text-primary" />
          Comece por um kit em destaque
        </CardTitle>
        {templates.length > SHOWN && (
          <Link
            to="/meus-kits?tab=suggested"
            className="text-xs font-medium text-primary underline"
          >
            Ver todos
          </Link>
        )}
      </CardHeader>
      <CardContent className="pb-4">
        {templates.length === 0 ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
            <span>Não foi possível carregar os destaques.</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                refetchTemplates().catch(() => undefined);
              }}
            >
              Tentar novamente
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {templates.slice(0, SHOWN).map((template) => {
              const Icon = getKitTemplateIcon(template.icon);
              return (
                <button
                  key={template.id}
                  type="button"
                  disabled={isCloning}
                  // O erro já vira aviso em `useKitTemplates`.
                  onClick={() => {
                    open(template).catch(() => undefined);
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-lg border border-border/50 bg-card p-3 text-center transition-all hover:border-primary/30 hover:bg-accent disabled:opacity-60"
                >
                  <Icon className="h-5 w-5 text-primary" />
                  <span className="text-xs font-medium">{template.name}</span>
                  {template.description && (
                    <span className="line-clamp-2 text-[10px] leading-tight text-muted-foreground">
                      {template.description}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
