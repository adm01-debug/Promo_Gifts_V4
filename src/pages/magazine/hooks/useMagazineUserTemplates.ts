/** Templates pessoais de revista (tabela `magazine_templates`) — lista + mutações com invalidação. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { magazineUserTemplatesService } from '@/services/magazineUserTemplatesService';

export const magazineUserTemplatesKey = (userId: string | undefined) =>
  ['magazine-user-templates', userId] as const;

export function useMagazineUserTemplates(userId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = magazineUserTemplatesKey(userId);
  const invalidate = () => queryClient.invalidateQueries({ queryKey });

  const query = useQuery({
    queryKey,
    queryFn: () => magazineUserTemplatesService.list(),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      magazineUserTemplatesService.rename(id, name),
    onSuccess: invalidate,
  });
  const setShared = useMutation({
    mutationFn: ({ id, shared }: { id: string; shared: boolean }) =>
      magazineUserTemplatesService.setShared(id, shared),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => magazineUserTemplatesService.remove(id),
    onSuccess: invalidate,
  });

  return { query, rename, setShared, remove };
}
