/** Vitrine de kits sugeridos vazia: quem administra chega ao cadastro daqui. */
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';

export function KitTemplatesAdminLink() {
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
      <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      Nenhum kit sugerido cadastrado.
      <Link to="/admin/kit-templates" className="font-medium text-primary underline">
        Cadastrar kits sugeridos
      </Link>
    </p>
  );
}
