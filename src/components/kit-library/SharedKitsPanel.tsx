/**
 * Aba "Compartilhados" da biblioteca: kits em que um colega me colocou como
 * colaborador. Quem tem `edit` abre o kit; quem tem `view` só pode duplicar para
 * si, porque o banco recusa o salvamento no original.
 */
import { Users } from 'lucide-react';
import { TabsTrigger } from '@/components/ui/tabs';
import { KitCard, type KitCardData } from '@/components/kit-library/KitCard';
import { KitCardSkeletonGrid } from '@/components/kit-library/KitCardSkeleton';
import type { CustomKitRow } from '@/hooks/kit-builder/useCustomKitPersistence';
import { useSharedKits } from '@/hooks/kit-builder/useSharedKits';
import { EmptyState, LoadErrorState } from '@/pages/kit-builder/KitLibraryStates';

interface Props {
  toCard: (kit: CustomKitRow) => KitCardData;
  onOpen: (kit: CustomKitRow) => void;
  onDuplicate: (kit: CustomKitRow) => void;
  isBusy: boolean;
}

export function SharedKitsTab() {
  const { data = [] } = useSharedKits();
  return (
    <TabsTrigger value="shared" className="gap-2">
      <Users className="h-4 w-4" /> Compartilhados
      <span className="ml-1 text-[10px] opacity-60">({data.length})</span>
    </TabsTrigger>
  );
}

export function SharedKitsPanel({ toCard, onOpen, onDuplicate, isBusy }: Props) {
  const { data: kits = [], isLoading, isError, refetch } = useSharedKits();

  if (isError) {
    return (
      <LoadErrorState
        message="Não foi possível carregar os kits compartilhados com você."
        onRetry={() => {
          refetch();
        }}
      />
    );
  }
  if (isLoading) return <KitCardSkeletonGrid count={4} />;
  if (kits.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-10 w-10" />}
        title="Nenhum kit compartilhado com você"
        description="Quando um colega convidar você para um kit, ele aparece aqui."
      />
    );
  }
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {kits.map(({ kit, permission }) => (
        <KitCard
          key={kit.id}
          variant="mine"
          data={{
            ...toCard(kit),
            isPinned: false,
            badge: permission === 'edit' ? 'Pode editar' : 'Somente leitura',
          }}
          shared
          readOnly={permission !== 'edit'}
          onEdit={() => onOpen(kit)}
          onDuplicate={() => onDuplicate(kit)}
          isBusy={isBusy}
        />
      ))}
    </div>
  );
}
