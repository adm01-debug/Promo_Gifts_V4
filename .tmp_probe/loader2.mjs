export async function load(url, context, nextLoad) {
  const r = await nextLoad(url, context);
  if (url.endsWith('src/integrations/supabase/client.ts') && r.source) {
    r.source = String(r.source).replace(/import\.meta\.env/g, '({})');
  }
  return r;
}
export async function resolve(spec, ctx, next) {
  if (spec === 'jspdf') return { url: 'file:///home/joaquim_ataides/projetos/_worktrees/Promo_Gifts_V4/e747-cliente-pdf-kit/.tmp_probe/jspdf-shim.mjs', shortCircuit: true };
  if (spec === 'jspdf-autotable') return { url: 'file:///home/joaquim_ataides/projetos/Promo_Gifts_V4/node_modules/jspdf-autotable/dist/jspdf.plugin.autotable.mjs', shortCircuit: true };
  return next(spec, ctx);
}
