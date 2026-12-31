import { ehConflitoDeVersao } from '@/lib/db/eh-conflito-de-versao';

export class MagazineMutationError extends Error {
  readonly code: string | undefined;
  readonly operation: string;

  constructor(operation: string, message: string, code?: string) {
    super(message);
    this.name = 'MagazineMutationError';
    this.operation = operation;
    this.code = code;
  }
}

export function mutationError(operation: string, error: { code?: string; message: string }) {
  const conflict = ehConflitoDeVersao(error) || error.message.includes('magazine_edit_conflict');
  return new MagazineMutationError(
    operation,
    conflict
      ? 'Esta revista foi alterada em outra sessão. Recarregue antes de salvar novamente.'
      : `Não foi possível ${operation}: ${error.message}`,
    error.code,
  );
}
