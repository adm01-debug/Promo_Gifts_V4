import { Link2Off } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';

/**
 * Destino dos endereços de link público antigos (orçamento, kit, revista e coleção).
 * Não lê o endereço nem consulta o servidor: nada do material aparece.
 */
export default function LinkIndisponivelPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <PageSEO title="Link indisponível" noIndex />
      <div className="rounded-full bg-muted p-4">
        <Link2Off className="h-8 w-8 text-muted-foreground" aria-hidden />
      </div>
      <h1 className="text-xl font-semibold">Este link não está mais disponível</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Fale com o seu vendedor para receber o material.
      </p>
    </main>
  );
}
