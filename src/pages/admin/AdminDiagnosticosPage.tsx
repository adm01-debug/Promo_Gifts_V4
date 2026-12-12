import { useMemo } from 'react';
import { Stethoscope } from 'lucide-react';

import { BackendDiagnosticCard } from '@/components/admin/diagnostics/BackendDiagnosticCard';
import { PageSEO } from '@/components/seo/PageSEO';
import { useAuth } from '@/contexts/AuthContext';
import { DIAGNOSTICO_GRUPOS, diagnosticosVisiveis } from '@/lib/diagnostics/registry';

export default function AdminDiagnosticosPage() {
  const { isDev } = useAuth();
  const disponiveis = useMemo(() => diagnosticosVisiveis(isDev), [isDev]);

  return (
    <>
      <PageSEO
        title="Diagnósticos do sistema"
        description="Relatórios que o banco já calcula: saúde do catálogo, da infraestrutura e das permissões."
        path="/admin/diagnosticos"
      />
      <div className="container mx-auto max-w-7xl space-y-4 py-6">
        <header className="flex items-center gap-2">
          <Stethoscope className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-semibold">Diagnósticos do sistema</h1>
            <p className="text-sm text-muted-foreground">
              {disponiveis.length} relatórios que o banco já calculava sem ter tela. Cada um roda só
              quando você pede e nunca altera dado.
            </p>
          </div>
        </header>

        {DIAGNOSTICO_GRUPOS.map((grupo) => {
          const doGrupo = disponiveis.filter((d) => d.grupo === grupo.id);
          if (doGrupo.length === 0) return null;
          return (
            <section key={grupo.id} aria-label={grupo.titulo} className="space-y-3">
              <h2 className="text-lg font-medium">{grupo.titulo}</h2>
              {doGrupo.map((d) => (
                <BackendDiagnosticCard key={d.rpc} diagnostico={d} />
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
