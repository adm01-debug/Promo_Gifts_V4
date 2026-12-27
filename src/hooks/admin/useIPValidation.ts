import { logger } from '@/lib/logger';
import { useState, useCallback } from 'react';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { zodValidator } from '@/lib/edge/zodValidator';
import { z } from 'zod';

export interface IPValidationResult {
  isAllowed: boolean;
  currentIP: string | null;
  hasRestrictions: boolean;
  error?: string;
  reason?: string;
  details?: Record<string, unknown>;
}

/**
 * Contrato de resposta de `validate-access` (supabase/functions/validate-access).
 * Sem isso, uma mudanca de formato na edge entrava na decisao de liberar ou
 * bloquear acesso a partir de campo undefined.
 */
const validateAccessResponseSchema = z.object({
  allowed: z.boolean(),
  reason: z.string(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export function useIPValidation() {
  const [isValidating, setIsValidating] = useState(false);

  // Buscar IP atual do usuário (Opcional - Edge Function já identifica via headers)
  const fetchCurrentIP = useCallback(async (): Promise<string | null> => {
    try {
      // Só a nossa função: o IP não sai para terceiros. Uma segunda tentativa cobre falha passageira.
      for (let attempt = 0; attempt < 2; attempt++) {
        const { data, error } = await invokeEdge<{ ip?: string }>('get-visitor-info');
        if (!error && data?.ip) return data.ip;
        logger.warn('get-visitor-info sem IP');
      }
      return null;
    } catch (error) {
      logger.error('Error fetching current IP:', error);
      return null;
    }
  }, []);

  // Validar IP para um usuário específico (por email) - pré-login
  const validateIPForUser = useCallback(
    async (_email: string): Promise<IPValidationResult> => {
      try {
        const currentIP = await fetchCurrentIP();
        return {
          isAllowed: true, // Validação completa acontece após login via edge function
          currentIP,
          hasRestrictions: false,
        };
      } catch (error: unknown) {
        return {
          isAllowed: false,
          currentIP: null,
          hasRestrictions: false,
          error: error instanceof Error ? error.message : 'Erro desconhecido',
        };
      }
    },
    [fetchCurrentIP],
  );

  // Validar IP e cidade para usuário autenticado via edge function
  const validateIPForAuthenticatedUser = useCallback(
    async (_userId: string): Promise<IPValidationResult> => {
      setIsValidating(true);

      try {
        const currentIP = await fetchCurrentIP();

        // Fail-secure when the IP cannot be identified (deliberate — covered by
        // useIPValidation.test "returns error when current IP cannot be identified").
        if (!currentIP) {
          return {
            isAllowed: false,
            currentIP: null,
            hasRestrictions: false,
            error: 'Não foi possível identificar seu IP',
          };
        }

        // Chamar edge function validate-access
        const { data, error } = await invokeEdge<z.output<typeof validateAccessResponseSchema>>(
          'validate-access',
          {
            body: {
              ip: currentIP,
              userAgent: navigator.userAgent,
            },
            validate: zodValidator(validateAccessResponseSchema),
          },
        );

        if (error) {
          logger.error('Error calling validate-access:', error);
          // Em caso de erro na validação, permitir acesso (fail-open)
          return {
            isAllowed: true,
            currentIP,
            hasRestrictions: false,
            error: error.message,
          };
        }

        if (!data) {
          return { isAllowed: true, currentIP, hasRestrictions: false };
        }

        const result = data;

        if (!result.allowed) {
          let errorMsg = 'Acesso negado';
          if (result.reason === 'ip_not_whitelisted') {
            errorMsg = `Seu IP (${currentIP}) não está autorizado para acessar o sistema.`;
          } else if (result.reason === 'city_not_whitelisted') {
            const details = result.details || {};
            errorMsg = `Acesso negado: sua localização (${details.detected_city || 'desconhecida'}) não está autorizada.`;
          } else if (result.reason === 'user_ip_not_allowed') {
            errorMsg = `Sua conta só pode ser usada em endereços autorizados, e este (${currentIP}) não está na lista. Fale com o administrador.`;
          } else if (result.reason === 'country_not_allowed') {
            const country = result.details?.detected_country;
            errorMsg = `Acesso negado: o sistema não aceita login a partir deste país${typeof country === 'string' ? ` (${country})` : ''}.`;
          } else if (result.reason === 'too_many_attempts') {
            const details = result.details || {};
            errorMsg = `IP bloqueado temporariamente por excesso de tentativas. Tente novamente em ${details.lockout_minutes || 15} minutos.`;
          }

          return {
            isAllowed: false,
            currentIP,
            hasRestrictions: true,
            error: errorMsg,
            reason: result.reason,
            details: result.details,
          };
        }

        return {
          isAllowed: true,
          currentIP,
          hasRestrictions: result.reason !== 'no_settings',
        };
      } catch (error: unknown) {
        logger.error('Error in IP validation:', error);
        // Fail-open: se não conseguir validar, permite
        return {
          isAllowed: true,
          currentIP: null,
          hasRestrictions: false,
          error: error instanceof Error ? error.message : 'Erro desconhecido',
        };
      } finally {
        setIsValidating(false);
      }
    },
    [fetchCurrentIP],
  );

  // Registrar tentativa de login
  const logLoginAttempt = useCallback(
    async (
      email: string,
      userId: string | null,
      success: boolean,
      failureReason?: string,
    ): Promise<void> => {
      try {
        // IP derivado da conexão pela edge — enviar ip_address no body é
        // forjável e o campo é ignorado (Onda 5, C1).
        // BUG-IPVALIDATION-LOGIN-LOG-SILENT-FAIL FIX: functions.invoke returns { data, error }
        // for application errors — bare await discarded them. try-catch only catches network failures.
        const { error: loginLogErr } = await invokeEdge('log-login-attempt', {
          body: {
            email,
            user_id: userId,
            success,
            failure_reason: failureReason || null,
            user_agent: navigator.userAgent,
          },
        });
        if (loginLogErr) logger.warn('Error logging login attempt (function error):', loginLogErr);
      } catch (error) {
        logger.error('Error logging login attempt (network):', error);
      }
    },
    [],
  );

  return {
    isValidating,
    fetchCurrentIP,
    validateIPForUser,
    validateIPForAuthenticatedUser,
    logLoginAttempt,
  };
}
