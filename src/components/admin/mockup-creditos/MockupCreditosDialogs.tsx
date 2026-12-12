/**
 * Dialogos de ajuste de saldo e de limites do painel de creditos de mockup.
 *
 * Toda a validacao de valor vive em `@/lib/mockup/creditos` (puro e testado):
 * aqui so ficam o formulario e o estado controlado.
 */
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  formatarLimite,
  formatarReais,
  validarAjuste,
  validarLimites,
  type MockupCreditoRow,
} from '@/lib/mockup/creditos';

function paraNumero(texto: string): number {
  const limpo = texto.trim().replace(',', '.');
  if (limpo === '') return Number.NaN;
  return Number(limpo);
}

interface AjusteProps {
  conta: MockupCreditoRow | null;
  pendente: boolean;
  onFechar: () => void;
  onConfirmar: (delta: number, motivo: string) => void;
}

export function AjusteSaldoDialog({ conta, pendente, onFechar, onConfirmar }: AjusteProps) {
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');

  useEffect(() => {
    if (conta) {
      setValor('');
      setMotivo('');
    }
  }, [conta]);

  const delta = paraNumero(valor);
  const erro = conta ? validarAjuste(conta, delta) : null;

  return (
    <Dialog open={conta !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent data-testid="dialog-ajuste-credito-mockup">
        <DialogHeader>
          <DialogTitle>Ajustar saldo de credito</DialogTitle>
          <DialogDescription>
            {conta
              ? `${conta.email ?? conta.userId} — saldo atual ${formatarReais(conta.balance)}.`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="ajuste-credito-valor">Valor (negativo retira)</Label>
            <Input
              id="ajuste-credito-valor"
              inputMode="decimal"
              placeholder="25.00"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ajuste-credito-motivo">Motivo (vai para o extrato)</Label>
            <Input
              id="ajuste-credito-motivo"
              placeholder="Credito promocional de dezembro"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </div>
          {valor.trim() !== '' && erro && (
            <p data-testid="erro-ajuste-credito" className="text-sm text-destructive">
              {erro}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={pendente}>
            Cancelar
          </Button>
          <Button
            data-testid="confirmar-ajuste-credito"
            disabled={pendente || erro !== null}
            onClick={() => onConfirmar(delta, motivo)}
          >
            {pendente ? 'Aplicando…' : 'Aplicar ajuste'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface LimitesProps {
  conta: MockupCreditoRow | null;
  pendente: boolean;
  onFechar: () => void;
  onConfirmar: (diario: number, mensal: number) => void;
}

export function LimitesDialog({ conta, pendente, onFechar, onConfirmar }: LimitesProps) {
  const [diario, setDiario] = useState('');
  const [mensal, setMensal] = useState('');

  useEffect(() => {
    if (conta) {
      setDiario(String(conta.dailyLimit ?? 0));
      setMensal(String(conta.monthlyLimit ?? 0));
    }
  }, [conta]);

  const vDiario = paraNumero(diario);
  const vMensal = paraNumero(mensal);
  const erro = validarLimites(vDiario, vMensal);

  return (
    <Dialog open={conta !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent data-testid="dialog-limites-credito-mockup">
        <DialogHeader>
          <DialogTitle>Limites de gasto</DialogTitle>
          <DialogDescription>
            {conta
              ? `${conta.email ?? conta.userId} — hoje ${formatarLimite(conta.dailyLimit)} por dia e ${formatarLimite(conta.monthlyLimit)} por mes. Zero significa sem teto.`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="limite-diario">Limite diario (R$)</Label>
            <Input
              id="limite-diario"
              inputMode="decimal"
              value={diario}
              onChange={(e) => setDiario(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="limite-mensal">Limite mensal (R$)</Label>
            <Input
              id="limite-mensal"
              inputMode="decimal"
              value={mensal}
              onChange={(e) => setMensal(e.target.value)}
            />
          </div>
          {erro && (
            <p data-testid="erro-limites-credito" className="text-sm text-destructive">
              {erro}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={pendente}>
            Cancelar
          </Button>
          <Button
            data-testid="confirmar-limites-credito"
            disabled={pendente || erro !== null}
            onClick={() => onConfirmar(vDiario, vMensal)}
          >
            {pendente ? 'Salvando…' : 'Salvar limites'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
