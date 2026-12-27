import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

/**
 * A guarda anti-loop só abortava e registrava no log. Avisa admin e dev, porque
 * laço abortado quer dizer que a limpeza não terminou. Falha no aviso não derruba a rotina.
 */
export async function alertStuckLoops(supabase: SupabaseClient, loops: string[]): Promise<void> {
  if (loops.length === 0) return;
  const { data: admins, error } = await supabase
    .from('user_roles')
    .select('user_id')
    .in('role', ['admin', 'dev']);
  const ids = [...new Set((admins ?? []).map((a) => a.user_id as string))];
  if (error || ids.length === 0) {
    console.error('cleanup-novelties: não foi possível achar quem avisar', error?.message);
    return;
  }
  const { error: insertError } = await supabase.from('workspace_notifications').insert(
    ids.map((user_id) => ({
      user_id,
      title: 'Limpeza de novidades não terminou',
      message: `A rotina parou pela proteção contra repetição em: ${loops.join(', ')}.`,
      type: 'error',
      category: 'integrations',
      metadata: { source: 'cleanup-novelties', incident_key: 'cleanup_novelties_stuck' },
      is_read: false,
    })),
  );
  if (insertError) console.error('cleanup-novelties: aviso não gravado', insertError.message);
}
