import { format } from 'date-fns';
import type { EnvioRegistrado } from '@/lib/envio-cliente/emissao';
import { motivoEmPortugues, NOME_CANAL, NOME_SITUACAO } from '@/lib/envio-cliente/regras';

/** O que aconteceu com cada pedido, por canal, como o Zapp devolveu. */
export function SituacaoEnvios({
  envios,
  nomeDoContato,
}: {
  envios: EnvioRegistrado[];
  nomeDoContato: (id: string) => string | undefined;
}) {
  if (envios.length === 0) return null;
  return (
    <section aria-label="Envios já pedidos" className="space-y-1.5 border-t border-border pt-3">
      <h3 className="text-sm font-medium">Envios já pedidos</h3>
      <ul className="space-y-1.5">
        {envios.map((envio) => (
          <li key={envio.envio_id} className="text-xs">
            <span className="text-muted-foreground">
              {format(new Date(envio.criado_em), 'dd/MM HH:mm')}
              {nomeDoContato(envio.singu_contato_id)
                ? ` · ${nomeDoContato(envio.singu_contato_id)}`
                : ''}
            </span>
            {envio.canais.map((c) => (
              <span
                key={c.canal}
                className={`ml-2 ${c.situacao === 'falhou' ? 'text-destructive' : ''}`}
              >
                {NOME_CANAL[c.canal]}: {NOME_SITUACAO[c.situacao]}
                {c.situacao === 'falhou' && ` (${motivoEmPortugues(c.motivo_codigo, c.canal)})`}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
