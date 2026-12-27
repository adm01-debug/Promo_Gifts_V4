/**
 * "Catálogo para este cliente": abre o Super Filtro já com as cores da marca e
 * o ramo dele, pelos mesmos filtros que o vendedor usa à mão.
 */
import { Palette } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useClientBrandSignals } from '@/hooks/assistant/useClientBrandSignals';
import { useRamosAtividade } from '@/hooks/crm/useRamoAtividade';
import { useColorSystem } from '@/hooks/products/useColorSystem';

export function ClientCatalogButton({ clientId }: { clientId: string | undefined }) {
  const navigate = useNavigate();
  const { sinais, isLoading, isError } = useClientBrandSignals(clientId);
  const ramos = useRamosAtividade();
  const cores = useColorSystem();

  const colorSlugs = (cores.data?.groups ?? [])
    .filter((group) => sinais.colorGroupIds.includes(group.id))
    .map((group) => group.slug);
  const ramoSlug = ramos.data?.find((ramo) => ramo.id === sinais.ramoPaiId)?.slug;

  const params = new URLSearchParams();
  if (colorSlugs.length > 0) params.set('colorGroups', colorSlugs.join(','));
  if (ramoSlug) params.set('ramosAtividade', ramoSlug);
  const query = params.toString();

  const hint = isError
    ? 'Não foi possível ler as cores e o ramo do cliente.'
    : !isLoading && !query
      ? 'Cadastre a cor da marca ou o ramo do cliente para usar.'
      : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={isLoading || !query}
        onClick={() => navigate(`/filtros?${query}`)}
      >
        <Palette className="mr-1.5 h-4 w-4" />
        Catálogo para este cliente
      </Button>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}
