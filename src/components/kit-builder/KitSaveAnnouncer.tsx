/**
 * Avisa o leitor de tela quando o rascunho está salvando, foi salvo ou falhou.
 * O selo do cabeçalho é só visual.
 */
interface KitSaveAnnouncerProps {
  isSaving: boolean;
  lastSavedAt: Date | null;
  autoSaveError?: string | null;
  isConflictError?: boolean;
}

export function KitSaveAnnouncer({
  isSaving,
  lastSavedAt,
  autoSaveError,
  isConflictError,
}: KitSaveAnnouncerProps) {
  const savedAt = lastSavedAt?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const saved = savedAt ? `Rascunho salvo às ${savedAt}.` : '';
  const progress = isSaving ? 'Salvando rascunho…' : autoSaveError ? '' : saved;

  return (
    <div className="sr-only">
      <p aria-live="polite" data-testid="kit-save-announcer">
        {progress}
      </p>
      {autoSaveError && !isSaving && (
        <p role="alert">
          {isConflictError
            ? 'Conflito de edição: as últimas alterações não foram salvas.'
            : 'O rascunho não foi salvo. Use o botão de tentar novamente no topo.'}
        </p>
      )}
    </div>
  );
}
