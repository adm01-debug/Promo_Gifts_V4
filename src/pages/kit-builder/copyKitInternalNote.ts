import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

/** Comentário do orçamento: só a equipe vê, e não entra na proposta. */
export async function copyInternalNote(quoteId: string, userId: string, note: string) {
  // Nunca lança: o orçamento já existe, e repetir a criação o duplicaria.
  try {
    const { error } = await supabase.from('quote_comments').insert({
      quote_id: quoteId,
      user_id: userId,
      content: `Observação interna do kit: ${note}`,
    });
    if (error) throw error;
  } catch (error) {
    logger.warn('[Kit Quote] Internal note was not copied:', error);
    toast.warning(
      'O orçamento foi criado, mas a observação interna não foi copiada para os comentários. Ela continua salva no kit.',
    );
  }
}
