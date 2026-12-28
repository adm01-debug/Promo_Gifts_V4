import { Button } from '@/components/ui/button';

export function PublicMagazineUnavailable({ loadFailed }: { loadFailed: boolean }) {
  return (
    <div className="flex h-screen items-center justify-center bg-neutral-950 p-6 text-center text-white">
      <div>
        <div className="mb-2 text-2xl font-semibold">Revista indisponível</div>
        <div className="max-w-md text-sm opacity-80">
          {loadFailed
            ? 'Não foi possível carregar a revista agora. Verifique a conexão e tente novamente.'
            : 'O link expirou ou a revista foi despublicada. Peça um novo link ao remetente.'}
        </div>
        {loadFailed && (
          <Button className="mt-4" onClick={() => window.location.reload()}>
            Tentar novamente
          </Button>
        )}
      </div>
    </div>
  );
}
