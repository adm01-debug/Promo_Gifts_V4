import { supabase } from '@/integrations/supabase/client';
import { safeMfaCall } from '@/lib/auth/safeMfaCall';

/** Confere o código do autenticador e eleva a sessão. Devolve a mensagem de erro, ou `null`. */
export async function verifyTotp(code: string): Promise<string | null> {
  const factors = await safeMfaCall(() => supabase.auth.mfa.listFactors(), {
    op: 'mfaListFactors',
  });
  if (factors.kind === 'err') return factors.userMessage;
  const factorId = factors.data?.totp?.find((f) => f.status === 'verified')?.id;
  if (!factorId) return 'Nenhum autenticador verificado foi encontrado.';

  const challenge = await safeMfaCall(() => supabase.auth.mfa.challenge({ factorId }), {
    op: 'mfaChallenge',
  });
  if (challenge.kind === 'err') return challenge.userMessage;
  const challengeId = challenge.data?.id;
  if (!challengeId) return 'Não foi possível conferir o código. Tente novamente.';

  // verify não repete: reenviar o mesmo código queima o OTP.
  const verified = await safeMfaCall(
    () => supabase.auth.mfa.verify({ factorId, challengeId, code }),
    { op: 'mfaVerify', maxRetries: 1 },
  );
  return verified.kind === 'err' ? verified.userMessage : null;
}
