/**
 * Cotação de frete dentro do simulador (`/simulador-frete`).
 *
 * Mostra as opções que a transportadora devolveu, já ordenadas por preço, com
 * a chegada em data do calendário da Promo e a recomendação do `rankQuotes`.
 *
 * Estados: sem cotação (dica), cotando (botão em espera), recusada (mensagem
 * do contrato no `role="alert"`) e pronta (tabela de opções). Plano incompleto
 * desliga o botão: o motor não tem volume fechado para cotar.
 */
import { useState } from 'react';
import { Loader2, Truck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFreightQuote, type RankedQuotes } from '@/hooks/freight/useFreightQuote';
import { useFreightSettings } from '@/hooks/freight/useFreightSettings';
import type { FreightPlan } from '@/lib/freight';

export interface FreightQuotePanelProps {
  // `null` = o motor ainda não tem plano (sem itens, medidas ou configurações).
  plan: FreightPlan | null;
  /** CEP de destino é o mesmo campo do simulador: digitou em um, vale nos dois. */
  destinationCep: string;
  onDestinationCepChange: (cep: string) => void;
  /** Valor dos produtos, sugerido como valor declarado enquanto a pessoa não digitar outro. */
  suggestedDeclaredValue?: number;
  /** Presente = cada opção ganha o botão que leva o preço para quem abriu o painel. */
  onChoose?: (priceBrl: number, label: string) => void;
}

const CEP_RE = /^\d{5}-\d{3}$/;
const VALOR = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** `03377000` -> `03377-000`; texto parcial continua editável. */
function formatCep(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

/** `4800,50` -> `4800.5`; vazio vira `NaN` de propósito (o contrato recusa). */
function parseValor(raw: string): number {
  const limpo = raw.replace(/\./g, '').replace(',', '.').trim();
  if (limpo.length === 0) return Number.NaN;
  return Number(limpo);
}

function hojeEmSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

function dataBR(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return dia && mes && ano ? `${dia}/${mes}/${ano}` : iso;
}

function nomeDaOpcao(ranking: RankedQuotes, optionId: string): string[] {
  const marcas: string[] = [];
  if (ranking.recommended.option.option_id === optionId) marcas.push('Recomendada');
  if (ranking.cheapest.option.option_id === optionId) marcas.push('Mais barata');
  if (ranking.fastest.option.option_id === optionId) marcas.push('Mais rápida');
  return marcas;
}

export function FreightQuotePanel({
  plan,
  destinationCep: destino,
  onDestinationCepChange: setDestino,
  suggestedDeclaredValue = 0,
  onChoose,
}: FreightQuotePanelProps) {
  const { state, quoteFreight } = useFreightQuote();
  const { row: settings } = useFreightSettings();
  // `null` = ninguém digitou: vale o CEP de Configurações de frete e o valor sugerido.
  const [origemDigitada, setOrigem] = useState<string | null>(null);
  const [valorDigitado, setValor] = useState<string | null>(null);
  const origem = origemDigitada ?? formatCep(settings?.origin_cep ?? '');
  const valor =
    valorDigitado ?? (suggestedDeclaredValue > 0 ? VALOR.format(suggestedDeclaredValue) : '');
  const [prontidao, setProntidao] = useState(hojeEmSaoPaulo);
  const [dataPedida, setDataPedida] = useState('');

  const cepsValidos = CEP_RE.test(origem) && CEP_RE.test(destino);
  const cotando = state.kind === 'quoting';
  const podeCotar = plan?.status === 'ok' && cepsValidos && valor.trim().length > 0 && !cotando;

  const cotar = () => {
    if (plan === null) return;
    void quoteFreight({
      plan,
      params: {
        originCep: origem,
        destinationCep: destino,
        declaredValueBrl: parseValor(valor),
        ...(prontidao.length === 0 ? {} : { readyDate: prontidao }),
      },
      requestedDate: dataPedida.length === 0 ? null : dataPedida,
    });
  };

  return (
    <Card data-testid="freight-quote-panel">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Truck className="h-4 w-4" />
          Cotação de frete
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label htmlFor="freight-quote-origin" className="text-xs">
              CEP de origem
            </Label>
            <Input
              id="freight-quote-origin"
              value={origem}
              onChange={(event) => setOrigem(formatCep(event.target.value))}
              placeholder="00000-000"
              inputMode="numeric"
              data-testid="freight-quote-origin"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="freight-quote-destination" className="text-xs">
              CEP de destino
            </Label>
            <Input
              id="freight-quote-destination"
              value={destino}
              onChange={(event) => setDestino(formatCep(event.target.value))}
              placeholder="00000-000"
              inputMode="numeric"
              data-testid="freight-quote-destination"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="freight-quote-value" className="text-xs">
              Valor declarado (R$)
            </Label>
            <Input
              id="freight-quote-value"
              value={valor}
              onChange={(event) => setValor(event.target.value)}
              placeholder="0,00"
              inputMode="decimal"
              data-testid="freight-quote-value"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="freight-quote-ready" className="text-xs">
              Carga pronta em
            </Label>
            <Input
              id="freight-quote-ready"
              type="date"
              value={prontidao}
              onChange={(event) => setProntidao(event.target.value)}
              data-testid="freight-quote-ready"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="freight-quote-requested" className="text-xs">
              Cliente pediu para
            </Label>
            <Input
              id="freight-quote-requested"
              type="date"
              value={dataPedida}
              onChange={(event) => setDataPedida(event.target.value)}
              data-testid="freight-quote-requested"
            />
          </div>
        </div>

        <Button
          onClick={cotar}
          disabled={!podeCotar}
          data-testid="freight-quote-submit"
          className="w-full sm:w-auto"
        >
          {cotando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}
          Cotar frete
        </Button>

        {plan?.status !== 'ok' ? (
          <p className="text-xs text-muted-foreground" data-testid="freight-quote-plan-blocked">
            {plan === null
              ? 'Adicione produtos com medidas para montar o plano de volumes e liberar a cotação.'
              : 'Complete as medidas dos produtos para liberar a cotação.'}
          </p>
        ) : null}

        {!cepsValidos && plan?.status === 'ok' ? (
          <p className="text-xs text-muted-foreground" data-testid="freight-quote-cep-hint">
            Informe o CEP de origem e o de destino no formato 00000-000.
          </p>
        ) : null}

        {state.kind === 'invalid' || state.kind === 'failed' ? (
          <p className="text-sm text-destructive" role="alert" data-testid="freight-quote-error">
            {state.message}
          </p>
        ) : null}

        {state.kind === 'idle' ? (
          <p className="text-xs text-muted-foreground" data-testid="freight-quote-empty">
            Cote para ver as transportadoras, o preço e a data de chegada.
          </p>
        ) : null}

        {state.kind === 'ready' ? (
          <div className="space-y-2" data-testid="freight-quote-result">
            {state.ranking.noneOnTime ? (
              <p className="text-xs text-amber-600 dark:text-amber-500" role="status">
                Nenhuma opção chega na data pedida pelo cliente.
              </p>
            ) : null}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-1 pr-2">Transportadora</th>
                    <th className="py-1 pr-2">Serviço</th>
                    <th className="py-1 pr-2">Preço</th>
                    <th className="py-1 pr-2">Prazo</th>
                    <th className="py-1">Chega em</th>
                    {onChoose && <th className="py-1 text-right">Orçamento</th>}
                  </tr>
                </thead>
                <tbody>
                  {state.ranking.ranked.map(({ option, arrivalDate, onTime }) => (
                    <tr
                      key={option.option_id}
                      className="border-b last:border-0"
                      data-testid={`freight-quote-row-${option.option_id}`}
                    >
                      <td className="py-1 pr-2">
                        <span className="font-medium">{option.carrier}</span>
                        <span className="ml-1 inline-flex flex-wrap gap-1">
                          {nomeDaOpcao(state.ranking, option.option_id).map((marca) => (
                            <Badge key={marca} variant="secondary" className="text-[10px]">
                              {marca}
                            </Badge>
                          ))}
                        </span>
                      </td>
                      <td className="py-1 pr-2">{option.service}</td>
                      <td className="py-1 pr-2 tabular-nums">{MOEDA.format(option.price_brl)}</td>
                      <td className="py-1 pr-2 tabular-nums">
                        {option.transit_business_days} dias úteis
                      </td>
                      <td className="py-1 tabular-nums">
                        {dataBR(arrivalDate)}
                        {onTime === false ? (
                          <span className="text-amber-600"> (atrasado)</span>
                        ) : null}
                      </td>
                      {onChoose && (
                        <td className="py-1 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-label={`Usar ${option.carrier} ${option.service} no orçamento`}
                            onClick={() =>
                              onChoose(option.price_brl, `${option.carrier} ${option.service}`)
                            }
                          >
                            Usar
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Cotação {state.quoteId} em {new Date(state.computedAt).toLocaleString('pt-BR')}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
