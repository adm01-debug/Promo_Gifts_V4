import { supabase } from '@/integrations/supabase/client';

export async function a() {
  const r = await supabase
    .from('b2b_collections')
    .select('id,name,slug,description,image_url,is_public,is_featured,display_order,b2b_collection_products(count)')
    .order('name');
  return r;
}
