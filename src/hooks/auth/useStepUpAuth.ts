/**
 * useStepUpAuth — Client hook que orquestra o fluxo step-up (senha + OTP)
 * via edge function `step-up-verify`. Estado interno é consumido pelo
 * `StepUpAuthDialog`.
 *
 * Onda 19.1: chamadas migradas para `invokeEdge` (SSOT `invokeEdgeSafe`).
 */
import { useCallback, useRef, useState } from 'react';
import { invokeEdge, newIdempotencyKey } from '@/lib/edge/safeInvokeCall';
import { logger } from '@/lib/logger';

export type StepUpAction =
  | 'demote_dev'
  | 'mcp_full_escalate'
  | 'mcp_full_issue'
  | 'mcp_key_revoke'
  | 'mcp_key_rotate'
  | 'promote_dev'
  | 'secret_revoke'
  | 'secret_rotation';

interface ChallengeRequest {
  action: StepUpAction;
  actionLabel: string;
  targetRef?: string | null;
}

interface StepUpState {
  challengeId: string | null;
  passwordVerified: boolean;
  loading: boolean;
  error: string | null;
}

const INITIAL_STATE: StepUpState = {
  challengeId: null,
  passwordVerified: false,
  loading: false,
  error: null,
};

/**
 * Códigos que a edge devolve e que não podem chegar crus na tela.
 * `otp_email_dispatch_failed` existe desde 2026-12-02: antes, quando o envio do
 * OTP falhava, a edge devolvia 200 e o usuário ficava esperando um código que
 * nunca foi enviado.
 */
const ERRO_LEGIVEL: Record<string, string> = {
  otp_email_dispatch_failed:
    'Não conseguimos enviar o código de confirmação para o seu e-mail. Tente de novo em instantes; se continuar, avise o administrador.',
  challenge_failed: 'Não foi possível iniciar a verificação. Tente de novo.',
  rate_limit_exceeded:
    'Você pediu códigos demais em pouco tempo. Aguarde alguns minutos e tente de novo.',
  otp_invalid: 'Código incorreto. Confira os 6 dígitos do e-mail e digite de novo.',
  challenge_expired:
    'Este código venceu. Peça um novo código e use o mais recente que chegou no seu e-mail.',
  max_attempts:
    'Número de tentativas esgotado. Peça um novo código para continuar a verificação.',
  password_required:
    'Confirme sua senha antes de digitar o código de verificação.',
};

function readError(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const obj = data as { error?: unknown; message?: unknown };
    if (typeof obj.error === 'string') return ERRO_LEGIVEL[obj.error] ?? obj.error;
    if (typeof obj.message === 'string') return ERRO_LEGIVEL[obj.message] ?? obj.message;
  }
  return fallback;
}

export function useStepUpAuth() {
  const [state, setState] = useState<StepUpState>(INITIAL_STATE);
  const challengeIdRef = useRef<string | null>(null);

  const reset = useCallback(() => {
    challengeIdRef.current = null;
    setState(INITIAL_STATE);
  }, []);

  const requestChallenge = useCallback(async (req: ChallengeRequest) => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { data, error } = await invokeEdge<{ challenge_id?: string }>('step-up-verify', {
        op: 'step-up.request',
        body: {
          step: 'request',
          action: req.action,
          action_label: req.actionLabel,
          target_ref: req.targetRef ?? null,
        },
        idempotencyKey: newIdempotencyKey(),
      });
      if (error || !data?.challenge_id) {
        setState({
          challengeId: null,
          passwordVerified: false,
          loading: false,
          error: readError(data ?? error, 'Não foi possível iniciar a verificação.'),
        });
        return;
      }
      challengeIdRef.current = data.challenge_id;
      setState({
        challengeId: data.challenge_id,
        passwordVerified: false,
        loading: false,
        error: null,
      });
    } catch {
      setState({
        challengeId: null,
        passwordVerified: false,
        loading: false,
        error: 'Falha de rede ao iniciar verificação.',
      });
    }
  }, []);

  const verifyPassword = useCallback(async (password: string) => {
    const challengeId = challengeIdRef.current;
    if (!challengeId) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { data, error } = await invokeEdge<{ password_verified?: boolean }>('step-up-verify', {
        op: 'step-up.verify_password',
        body: { step: 'verify_password', challenge_id: challengeId, password },
        idempotencyKey: newIdempotencyKey(),
      });
      if (error || !data?.password_verified) {
        setState((s) => ({
          ...s,
          loading: false,
          error: readError(data ?? error, 'Senha incorreta.'),
        }));
        return;
      }
      setState((s) => ({ ...s, passwordVerified: true, loading: false, error: null }));
    } catch {
      setState((s) => ({ ...s, loading: false, error: 'Falha de rede ao validar senha.' }));
    }
  }, []);

  const verifyOtp = useCallback(async (otp: string): Promise<string | null> => {
    const challengeId = challengeIdRef.current;
    if (!challengeId) return null;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { data, error } = await invokeEdge<{ token?: string }>('step-up-verify', {
        op: 'step-up.verify_otp',
        body: { step: 'verify_otp', challenge_id: challengeId, otp },
        idempotencyKey: newIdempotencyKey(),
      });
      if (error || !data?.token) {
        setState((s) => ({
          ...s,
          loading: false,
          error: readError(data ?? error, 'Código inválido ou expirado.'),
        }));
        return null;
      }
      setState((s) => ({ ...s, loading: false, error: null }));
      return data.token;
    } catch {
      setState((s) => ({ ...s, loading: false, error: 'Falha de rede ao validar código.' }));
      return null;
    }
  }, []);

  const cancel = useCallback(async (reason?: string) => {
    const challengeId = challengeIdRef.current;
    if (!challengeId) return;
    try {
      const { error: cancelErr } = await invokeEdge('step-up-verify', {
        op: 'step-up.cancel',
        body: { step: 'cancel', challenge_id: challengeId, cancel_reason: reason ?? null },
        idempotencyKey: newIdempotencyKey(),
      });
      if (cancelErr) logger.warn('[step-up] cancel RPC failed:', cancelErr);
    } catch {
      /* best-effort */
    }
  }, []);

  return { state, reset, requestChallenge, verifyPassword, verifyOtp, cancel };
}
