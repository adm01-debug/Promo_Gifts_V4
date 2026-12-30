import { supabase } from '@/integrations/supabase/client';

export async function colunas() {
  return supabase.from('b2b_collections').select('id,name');
}
