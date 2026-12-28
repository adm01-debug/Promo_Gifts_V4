import { SelectItem } from '@/components/ui/select';

/** Opção extra para o valor salvo (de um modelo, por exemplo) que não está na lista fixa. */
export function ValorForaDaLista({ valor, lista }: { valor: string; lista: readonly string[] }) {
  if (!valor || valor.startsWith('date:') || lista.includes(valor)) return null;
  return <SelectItem value={valor}>{valor}</SelectItem>;
}
