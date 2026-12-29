/** Copy pt-BR dos erros de login (extraída de Auth.tsx — ratchet de tamanho). */

import { TURNSTILE_GATE_UNAVAILABLE_MESSAGE } from '@/lib/auth/checkLoginGate';

export interface LoginErrorCopy {
  title: string;
  description: string;
  hint: string;
  /** Segundos p/ o countdown visual de rate-limit; ausente fora do 429. */
  waitSeconds?: number;
}

/**
 * Tempo de espera que o CAMINHO já calculou (gate `check-login` pelo
 * `blocked_until`, ou o bloqueio local do AuthContext). É a fonte da verdade:
 * o login continua com status 400 ("Invalid login credentials") mesmo com o
 * lockout aberto, então sem isto a tela mostrava "senha incorreta" e nenhuma
 * espera enquanto o servidor recusava.
 */
export interface LoginErrorCopyOptions {
  waitSeconds?: number;
}

export function loginErrorCopy(
  error: { message: string; status?: number },
  opts: LoginErrorCopyOptions = {},
): LoginErrorCopy {
  const copy: LoginErrorCopy = {
    title: 'Não foi possível entrar',
    description: 'Ocorreu um erro ao validar seu acesso. Por favor, tente novamente.',
    hint: 'Se o erro persistir, tente redefinir sua senha ou use o login social.',
  };

  if (error.message.includes('Invalid login credentials') || error.status === 400) {
    copy.title = 'E-mail ou Senha Incorretos';
    copy.description =
      'Não encontramos uma conta com esses dados. Verifique se digitou corretamente ou use "Esqueci minha senha".';
    copy.hint = 'Dica: Verifique se o Caps Lock está ativado.';
  } else if (error.message.includes('Email not confirmed')) {
    copy.title = 'E-mail não confirmado';
    copy.description =
      'Sua conta ainda não foi ativada. Verifique sua caixa de entrada e spam pelo e-mail de confirmação.';
    copy.hint = 'Ainda não recebeu? Aguarde alguns minutos antes de solicitar um novo envio.';
  } else if (error.status === 403) {
    // Bloqueio do gate server-side (check-login) — error.message já é o
    // texto pt-BR com blocked_until montado em AuthContext.signIn.
    copy.title = 'Acesso Bloqueado';
    copy.description = error.message;
    copy.hint = 'Se você acredita que isto é um engano, contate o administrador.';
  } else if (error.message.includes('rate limit') || error.status === 429) {
    copy.title = 'Acesso Temporariamente Suspenso';
    copy.description =
      'Detectamos muitas tentativas seguidas. Por segurança, sua conta foi bloqueada por alguns minutos.';
    // Extrai o tempo de espera da mensagem do Supabase (ex: "after 47 seconds")
    const secondsMatch = /after (\d+) seconds?/i.exec(error.message);
    copy.waitSeconds = secondsMatch ? parseInt(secondsMatch[1], 10) : 60;
    copy.hint = `Aguarde ${copy.waitSeconds} segundos antes de tentar novamente.`;
  } else if (
    error.status === 0 ||
    error.message.includes('network') ||
    error.message.includes('Fetch')
  ) {
    copy.title = 'Erro de Conexão';
    copy.description =
      'Parece que você está sem internet ou nosso servidor está temporariamente inacessível.';
    copy.hint = 'Verifique sua conexão Wi-Fi ou dados móveis.';
  } else if (error.status === 503 && error.message === TURNSTILE_GATE_UNAVAILABLE_MESSAGE) {
    // Só o 503 sintético do gate Turnstile (AuthContext) — um 503 real do
    // GoTrue/PostgREST cai no branch genérico de manutenção abaixo.
    copy.title = 'Verificação de segurança';
    copy.description = error.message;
    copy.hint = 'Tente novamente em instantes.';
  } else if (
    error.message.includes('Database error') ||
    (error.status !== undefined && error.status >= 500)
  ) {
    copy.title = 'Sistema em Manutenção';
    copy.description =
      'Estamos ajustando os motores das nossas galáxias. O serviço deve voltar ao normal em breve.';
    copy.hint = 'Nossa equipe técnica já foi notificada.';
  }

  // Espera vinda do servidor/local: vira o countdown e passa a ser o texto
  // principal, senão a tela diria "senha incorreta" durante um lockout real.
  if (opts.waitSeconds !== undefined && opts.waitSeconds > 0) {
    copy.title = 'Acesso Temporariamente Suspenso';
    copy.description = `Por segurança, novas tentativas de login ficam bloqueadas por mais ${formatWaitSeconds(opts.waitSeconds)}.`;
    copy.waitSeconds = opts.waitSeconds;
    copy.hint = 'O bloqueio termina sozinho; não é preciso redefinir a senha.';
  }

  return copy;
}

/** 30 → "30 segundos"; 90 e 150 → "2 minutos" (arredonda para cima). */

function formatWaitSeconds(total: number): string {

  const seconds = Math.max(0, Math.ceil(total));
  if (seconds < 60) return `${seconds} segundo${seconds === 1 ? '' : 's'}`;
  const minutes = Math.round(seconds / 60);
  return `${minutes === 1 ? '1 minuto' : `${minutes} minutos`}`;
}
