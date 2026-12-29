import { untypedFrom } from '@/lib/supabase-untyped';

/** Tira o mockup da lixeira. Os arquivos nunca saíram do storage. */
export async function restoreMockupFromDb(id: string, userId: string): Promise<void> {
  const { data, error } = await untypedFrom('generated_mockups')
    .update({ deleted_at: null })
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');
  if (error) throw error;
  // 0 linhas sem erro = RLS barrou ou o registro sumiu: não anunciar sucesso.
  if (!data?.length) throw new Error('Mockup não encontrado na lixeira');
}
