export async function load(url, context, nextLoad) {
  const r = await nextLoad(url, context);
  if (url.endsWith('src/integrations/supabase/client.ts') && r.source) {
    r.source = String(r.source).replace(/import\.meta\.env/g, '({})');
  }
  return r;
}
